import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import type {
  AuthProviderType,
  BloquesCloudDoc,
  BloquesPiece,
  BloquesSessionState,
  DebrisKind,
  EcoBlowerCloudDoc,
  EcoBlowerState,
  EcoFieldItem,
  EcoTankMap,
  UserProfile,
} from '../types/arcade';

const DEBRIS_KINDS: DebrisKind[] = [
  'paper',
  'carton',
  'bottle',
  'can',
  'leaf',
  'twig',
  'glass',
  'chip',
];

const MAX_SAFE = Number.MAX_SAFE_INTEGER;

function clampInt(value: unknown, min: number, max: number): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : min;
  return Math.min(max, Math.max(min, num));
}

function clampNum(value: unknown, min: number, max: number): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, num));
}

function fixedIntArray(arr: unknown, length: number, min: number, max: number): number[] {
  return Array.from({ length }, (_, i) =>
    clampInt(Array.isArray(arr) ? arr[i] : min, min, max),
  );
}

function sanitizeTank(raw: unknown): EcoTankMap {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    paper: clampInt(obj.paper, 0, 1000000),
    carton: clampInt(obj.carton, 0, 1000000),
    bottle: clampInt(obj.bottle, 0, 1000000),
    can: clampInt(obj.can, 0, 1000000),
    leaf: clampInt(obj.leaf, 0, 1000000),
    twig: clampInt(obj.twig, 0, 1000000),
    glass: clampInt(obj.glass, 0, 1000000),
    chip: clampInt(obj.chip, 0, 1000000),
  };
}

function sanitizeFieldList(raw: unknown): EcoFieldItem[] {
  if (!Array.isArray(raw)) return [];
  const validKinds = new Set<string>(DEBRIS_KINDS);
  return raw
    .slice(0, 125)
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .filter(
      (item) =>
        typeof item.kind === 'string' &&
        validKinds.has(item.kind) &&
        Number.isFinite(Number(item.x)) &&
        Number.isFinite(Number(item.y)),
    )
    .map((item) => ({
      kind: item.kind as DebrisKind,
      zone: clampInt(item.zone, 0, 3),
      x: clampNum(Number(item.x), 0, 1600),
      y: clampNum(Number(item.y), 0, 980),
      vx: clampNum(Number(item.vx ?? 0), -520, 520),
      vy: clampNum(Number(item.vy ?? 0), -520, 520),
      angle: clampNum(Number(item.angle ?? 0), -100, 100),
    }));
}

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 32);
}

export function validateUsername(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length < 3) {
    return 'El nombre de usuario debe tener al menos 3 caracteres.';
  }
  if (trimmed.length > 24) {
    return 'El nombre de usuario no puede superar los 24 caracteres.';
  }
  const normalized = normalizeUsername(trimmed);
  if (normalized.length < 3) {
    return 'Usa letras o números válidos en el nombre de usuario.';
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < 6) {
    return 'La contraseña de acceso debe tener al menos 6 caracteres.';
  }
  if (password.length > 64) {
    return 'La contraseña no puede superar los 64 caracteres.';
  }
  return null;
}

function usernameToEmail(username: string): string {
  return `${normalizeUsername(username)}@arcade2030.app`;
}

export interface AuthActionResult {
  user: User;
  profile: UserProfile;
}

export class AuthActionError extends Error {
  readonly code: string;
  readonly needsEmailPasswordConsoleSetup: boolean;
  readonly needsGoogleConsoleSetup: boolean;
  readonly needsAuthorizedDomainSetup: boolean;

  constructor(
    message: string,
    code: string,
    options?: {
      needsEmailPasswordConsoleSetup?: boolean;
      needsGoogleConsoleSetup?: boolean;
      needsAuthorizedDomainSetup?: boolean;
    },
  ) {
    super(message);
    this.code = code;
    this.needsEmailPasswordConsoleSetup = Boolean(options?.needsEmailPasswordConsoleSetup);
    this.needsGoogleConsoleSetup = Boolean(options?.needsGoogleConsoleSetup);
    this.needsAuthorizedDomainSetup = Boolean(options?.needsAuthorizedDomainSetup);
  }
}

function mapFirebaseAuthError(
  error: unknown,
  context: 'login' | 'register' | 'google',
): AuthActionError {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : 'auth/unknown';

  console.warn('Firebase Auth notice:', code);

  switch (code) {
    case 'auth/operation-not-allowed':
      if (context === 'google') {
        return new AuthActionError(
          'El inicio de sesión con Google no está habilitado en este proyecto de Firebase Authentication.',
          code,
          { needsGoogleConsoleSetup: true },
        );
      }
      return new AuthActionError(
        'El acceso con usuario y contraseña requiere activar el proveedor "Correo electrónico/contraseña" en Firebase Authentication.',
        code,
        { needsEmailPasswordConsoleSetup: true },
      );
    case 'auth/unauthorized-domain':
      return new AuthActionError(
        'Este dominio no está autorizado para iniciar sesión con Google en Firebase Authentication.',
        code,
        { needsAuthorizedDomainSetup: true },
      );
    case 'auth/popup-blocked':
      return new AuthActionError(
        'El navegador bloqueó la ventana emergente de Google. Permite las ventanas emergentes para este sitio e inténtalo de nuevo.',
        code,
      );
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return new AuthActionError(
        'Se cerró o canceló la ventana de Google antes de completar el inicio de sesión.',
        code,
      );
    case 'auth/account-exists-with-different-credential':
      return new AuthActionError(
        'Ya existe una cuenta con ese correo usando otro método de acceso.',
        code,
      );
    case 'auth/network-request-failed':
      return new AuthActionError(
        'Error de red al conectar con Google/Firebase. Comprueba tu conexión e inténtalo de nuevo.',
        code,
      );
    case 'auth/email-already-in-use':
      return new AuthActionError(
        'Ese nombre de usuario ya existe. Inicia sesión con tu contraseña.',
        code,
      );
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return new AuthActionError(
        'Nombre de usuario o contraseña incorrectos.',
        code,
      );
    case 'auth/weak-password':
      return new AuthActionError(
        'La contraseña debe tener al menos 6 caracteres.',
        code,
      );
    case 'auth/too-many-requests':
      return new AuthActionError(
        'Demasiados intentos seguidos. Espera unos segundos e inténtalo de nuevo.',
        code,
      );
    default:
      return new AuthActionError(
        context === 'register'
          ? `No se pudo crear la cuenta en este momento (${code}).`
          : context === 'google'
            ? `No se pudo iniciar sesión con Google (${code}).`
            : `No se pudo iniciar sesión (${code}).`,
        code,
      );
  }
}

const inFlightProfileSync = new Map<string, Promise<UserProfile>>();
const pendingProfileUsernames = new Map<string, string>();

export function ensureUserProfile(
  user: User,
  preferredUsername: string,
  authProvider: AuthProviderType,
): Promise<UserProfile> {
  const existingPromise = inFlightProfileSync.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const run = (async (): Promise<UserProfile> => {
    const path = `users/${user.uid}`;
    const ref = doc(db, 'users', user.uid);
    const queuedName = pendingProfileUsernames.get(user.uid);
    const chosenName = (queuedName || preferredUsername).trim().slice(0, 32) || 'jugador2030';
    const normalized = normalizeUsername(chosenName) || `jugador_${user.uid.slice(0, 6)}`;

    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const existing = snap.data() as UserProfile;
        if (
          chosenName.length >= 2 &&
          existing.username !== chosenName &&
          existing.usernameLower === normalized
        ) {
          await updateDoc(ref, {
            username: chosenName,
            usernameLower: normalized,
            updatedAt: serverTimestamp(),
          });
          return { ...existing, username: chosenName, usernameLower: normalized };
        }
        return existing;
      }

      const newProfile: UserProfile = {
        uid: user.uid,
        username: chosenName.length >= 2 ? chosenName : normalized,
        usernameLower: normalized.length >= 2 ? normalized : `u_${user.uid.slice(0, 8)}`,
        authProvider,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(ref, newProfile);
        return newProfile;
      } catch (writeErr) {
        const retrySnap = await getDoc(ref);
        if (retrySnap.exists()) {
          return retrySnap.data() as UserProfile;
        }
        throw writeErr;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      pendingProfileUsernames.delete(user.uid);
      inFlightProfileSync.delete(user.uid);
    }
  })();

  inFlightProfileSync.set(user.uid, run);
  return run;
}

export async function signInWithUsername(
  username: string,
  password: string,
): Promise<AuthActionResult> {
  try {
    const cred = await signInWithEmailAndPassword(auth, usernameToEmail(username), password);
    const displayUsername = cred.user.displayName || username.trim();
    pendingProfileUsernames.set(cred.user.uid, displayUsername);
    const profile = await ensureUserProfile(cred.user, displayUsername, 'password');
    return { user: cred.user, profile };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('{"error":')) {
      throw error;
    }
    throw mapFirebaseAuthError(error, 'login');
  }
}

export async function registerWithUsername(
  username: string,
  password: string,
): Promise<AuthActionResult> {
  try {
    const cleanName = username.trim().slice(0, 32);
    const cred = await createUserWithEmailAndPassword(auth, usernameToEmail(cleanName), password);
    pendingProfileUsernames.set(cred.user.uid, cleanName);
    await updateProfile(cred.user, { displayName: cleanName });
    const profile = await ensureUserProfile(cred.user, cleanName, 'password');
    return { user: cred.user, profile };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('{"error":')) {
      throw error;
    }
    throw mapFirebaseAuthError(error, 'register');
  }
}

export async function signInWithGoogle(): Promise<AuthActionResult> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    const fallbackName =
      cred.user.displayName ||
      cred.user.email?.split('@')[0] ||
      `jugador_${cred.user.uid.slice(0, 6)}`;
    pendingProfileUsernames.set(cred.user.uid, fallbackName);
    const profile = await ensureUserProfile(cred.user, fallbackName, 'google');
    return { user: cred.user, profile };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('{"error":')) {
      throw error;
    }
    throw mapFirebaseAuthError(error, 'google');
  }
}

export async function logoutArcade(): Promise<void> {
  await signOut(auth);
}

export interface LoadedCloudSaves {
  profile: UserProfile | null;
  ecoBlower: EcoBlowerState | null;
  bloques: BloquesSessionState | null;
}

export function hydrateEcoBlowerFromCloud(docData: EcoBlowerCloudDoc): EcoBlowerState {
  const flatClean = Array.isArray(docData.clean) ? docData.clean : [];
  const clean: number[][] = [0, 1, 2, 3].map((r) =>
    [0, 1, 2, 3].map((z) => clampInt(flatClean[r * 4 + z], 0, 10000)),
  );
  const seeded = Array.isArray(docData.fieldsSeeded) ? docData.fieldsSeeded : [false, false, false, false];
  const rf = docData.regionFields;
  const rawLists = [rf?.r0, rf?.r1, rf?.r2, rf?.r3];
  const fields: (EcoFieldItem[] | null)[] = [0, 1, 2, 3].map((idx) =>
    seeded[idx] ? sanitizeFieldList(rawLists[idx]) : null,
  );

  return {
    version: 3,
    started: docData.started === true,
    ec: clampNum(docData.ec, 0, MAX_SAFE),
    pi: clampNum(docData.pi, 0, MAX_SAFE),
    unlocked: clampInt(docData.unlocked, 0, 3),
    region: clampInt(docData.region, 0, 3),
    counts: fixedIntArray(docData.counts, 4, 0, 10000000),
    levels: fixedIntArray(docData.levels, 8, 0, 6),
    types: fixedIntArray(docData.types, 5, 0, 10000000),
    ach: fixedIntArray(docData.ach, 9, 0, 1),
    education: fixedIntArray(docData.education, 4, 0, 1),
    owned: fixedIntArray(docData.owned, 8, 0, 1),
    equipped: clampInt(docData.equipped, 0, 7),
    tank: sanitizeTank(docData.tank),
    pending: [0, 1, 2, 3].map((z) => sanitizeTank(docData.pending?.[z])),
    clean,
    fields,
    rebirth: clampInt(docData.rebirth, 0, 50),
    gems: clampInt(docData.gems, 0, 10000),
    permanent: fixedIntArray(docData.permanent, 4, 0, 5),
    stats: {
      seconds: clampNum(docData.stats?.seconds, 0, MAX_SAFE),
      suctioned: clampNum(docData.stats?.suctioned, 0, MAX_SAFE),
      recycled: clampNum(docData.stats?.recycled, 0, MAX_SAFE),
      earned: clampNum(docData.stats?.earned, 0, MAX_SAFE),
      runEarned: clampNum(docData.stats?.runEarned, 0, MAX_SAFE),
      deliveries: clampNum(docData.stats?.deliveries, 0, MAX_SAFE),
      maps: clampNum(docData.stats?.maps, 0, MAX_SAFE),
      vacuums: Math.max(1, clampNum(docData.stats?.vacuums, 1, MAX_SAFE)),
    },
    lang: docData.lang === 1 ? 1 : 0,
    sound: docData.sound !== false,
    music: docData.music === true,
    fx: docData.fx !== false,
    zoom: clampNum(docData.zoom, 0.5, 2),
    volume: clampNum(docData.volume, 0, 1),
  };
}

export function hydrateBloquesFromCloud(docData: BloquesCloudDoc): BloquesSessionState {
  const flat = Array.isArray(docData.fieldCells) ? docData.fieldCells : [];
  const field: number[][] = Array.from({ length: 20 }, (_, y) =>
    Array.from({ length: 10 }, (_, x) => clampInt(flat[y * 10 + x], 0, 7)),
  );
  const w = clampInt(docData.pieceWidth, 1, 4);
  const h = clampInt(docData.pieceHeight, 1, 4);
  const flatPiece = Array.isArray(docData.pieceCells) ? docData.pieceCells : [1];
  const shape: number[][] = Array.from({ length: h }, (_, j) =>
    Array.from({ length: w }, (_, i) => (flatPiece[j * w + i] ? 1 : 0)),
  );
  const piece: BloquesPiece = {
    shape,
    color: clampInt(docData.pieceColor, 1, 7),
    x: clampInt(docData.pieceX, -4, 10),
    y: clampInt(docData.pieceY, -4, 20),
  };

  return {
    bestScore: clampInt(docData.bestScore, 0, 999999999),
    gamesPlayed: clampInt(docData.gamesPlayed, 0, 1000000),
    totalLinesCleared: clampInt(docData.totalLinesCleared, 0, 10000000),
    hasActiveSession: Boolean(docData.hasActiveSession),
    phase: docData.phase === 'playing' ? 'paused' : docData.phase,
    score: clampInt(docData.score, 0, 999999999),
    lines: clampInt(docData.lines, 0, 1000000),
    level: clampInt(docData.level, 1, 1000),
    next: clampInt(docData.next, 0, 6),
    bag: Array.isArray(docData.bag)
      ? docData.bag.slice(0, 7).map((n) => clampInt(n, 0, 6))
      : [],
    field,
    piece,
  };
}

export async function loadAllPlayerCloudData(user: User): Promise<LoadedCloudSaves> {
  const userPath = `users/${user.uid}`;
  const ecoPath = `users/${user.uid}/ecoBlower/current`;
  const bloquesPath = `users/${user.uid}/bloques/current`;

  let profile: UserProfile | null = null;
  try {
    const profileSnap = await getDoc(doc(db, 'users', user.uid));
    if (profileSnap.exists()) {
      profile = profileSnap.data() as UserProfile;
    } else {
      const provider: AuthProviderType = user.providerData.some(
        (p) => p.providerId === 'google.com',
      )
        ? 'google'
        : 'password';
      profile = await ensureUserProfile(
        user,
        user.displayName || user.email?.split('@')[0] || 'jugador2030',
        provider,
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  let ecoBlower: EcoBlowerState | null = null;
  try {
    const ecoSnap = await getDoc(doc(db, 'users', user.uid, 'ecoBlower', 'current'));
    if (ecoSnap.exists()) {
      ecoBlower = hydrateEcoBlowerFromCloud(ecoSnap.data() as EcoBlowerCloudDoc);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, ecoPath);
  }

  let bloques: BloquesSessionState | null = null;
  try {
    const bloquesSnap = await getDoc(doc(db, 'users', user.uid, 'bloques', 'current'));
    if (bloquesSnap.exists()) {
      bloques = hydrateBloquesFromCloud(bloquesSnap.data() as BloquesCloudDoc);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, bloquesPath);
  }

  return { profile, ecoBlower, bloques };
}

function buildEcoBlowerPayload(uid: string, raw: EcoBlowerState): Omit<EcoBlowerCloudDoc, 'createdAt' | 'updatedAt'> {
  const flatClean: number[] = [];
  for (let r = 0; r < 4; r++) {
    for (let z = 0; z < 4; z++) {
      flatClean.push(clampInt(raw.clean?.[r]?.[z], 0, 10000));
    }
  }

  const fieldsArr = Array.isArray(raw.fields) ? raw.fields : [null, null, null, null];
  const fieldsSeeded = [0, 1, 2, 3].map((i) => Array.isArray(fieldsArr[i]));

  return {
    ownerId: uid,
    version: 3,
    started: raw.started === true,
    ec: clampNum(raw.ec, 0, MAX_SAFE),
    pi: clampNum(raw.pi, 0, MAX_SAFE),
    unlocked: clampInt(raw.unlocked, 0, 3),
    region: clampInt(raw.region, 0, 3),
    counts: fixedIntArray(raw.counts, 4, 0, 10000000),
    levels: fixedIntArray(raw.levels, 8, 0, 6),
    types: fixedIntArray(raw.types, 5, 0, 10000000),
    ach: fixedIntArray(raw.ach, 9, 0, 1),
    education: fixedIntArray(raw.education, 4, 0, 1),
    owned: fixedIntArray(raw.owned, 8, 0, 1),
    equipped: clampInt(raw.equipped, 0, 7),
    tank: sanitizeTank(raw.tank),
    pending: [0, 1, 2, 3].map((z) => sanitizeTank(raw.pending?.[z])),
    clean: flatClean,
    fieldsSeeded,
    regionFields: {
      r0: sanitizeFieldList(fieldsArr[0]),
      r1: sanitizeFieldList(fieldsArr[1]),
      r2: sanitizeFieldList(fieldsArr[2]),
      r3: sanitizeFieldList(fieldsArr[3]),
    },
    rebirth: clampInt(raw.rebirth, 0, 50),
    gems: clampInt(raw.gems, 0, 10000),
    permanent: fixedIntArray(raw.permanent, 4, 0, 5),
    stats: {
      seconds: clampNum(raw.stats?.seconds, 0, MAX_SAFE),
      suctioned: clampNum(raw.stats?.suctioned, 0, MAX_SAFE),
      recycled: clampNum(raw.stats?.recycled, 0, MAX_SAFE),
      earned: clampNum(raw.stats?.earned, 0, MAX_SAFE),
      runEarned: clampNum(raw.stats?.runEarned, 0, MAX_SAFE),
      deliveries: clampNum(raw.stats?.deliveries, 0, MAX_SAFE),
      maps: clampNum(raw.stats?.maps, 0, MAX_SAFE),
      vacuums: Math.max(1, clampNum(raw.stats?.vacuums, 1, MAX_SAFE)),
    },
    lang: raw.lang === 1 ? 1 : 0,
    sound: raw.sound !== false,
    music: raw.music === true,
    fx: raw.fx !== false,
    zoom: clampNum(raw.zoom, 0.5, 2.0),
    volume: clampNum(raw.volume, 0, 1),
  };
}

export async function saveEcoBlowerToCloud(uid: string, rawState: EcoBlowerState): Promise<void> {
  const path = `users/${uid}/ecoBlower/current`;
  const docRef = doc(db, 'users', uid, 'ecoBlower', 'current');
  const payload = buildEcoBlowerPayload(uid, rawState);

  try {
    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { ownerId: _omitOwner, ...updateFields } = payload;
      void _omitOwner;
      await updateDoc(docRef, {
        ...updateFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function buildBloquesPayload(
  uid: string,
  state: BloquesSessionState,
): Omit<BloquesCloudDoc, 'createdAt' | 'updatedAt'> {
  const fieldCells: number[] = [];
  for (let y = 0; y < 20; y++) {
    for (let x = 0; x < 10; x++) {
      fieldCells.push(clampInt(state.field?.[y]?.[x], 0, 7));
    }
  }

  const shape = Array.isArray(state.piece?.shape) && state.piece.shape.length > 0
    ? state.piece.shape
    : [[1, 1], [1, 1]];
  const pieceHeight = clampInt(shape.length, 1, 4);
  const pieceWidth = clampInt(shape[0]?.length ?? 1, 1, 4);
  const pieceCells: number[] = [];
  for (let j = 0; j < pieceHeight; j++) {
    for (let i = 0; i < pieceWidth; i++) {
      pieceCells.push(shape[j]?.[i] ? 1 : 0);
    }
  }

  return {
    ownerId: uid,
    bestScore: clampInt(state.bestScore, 0, 999999999),
    gamesPlayed: clampInt(state.gamesPlayed, 0, 1000000),
    totalLinesCleared: clampInt(state.totalLinesCleared, 0, 10000000),
    hasActiveSession: Boolean(state.hasActiveSession),
    phase: state.phase,
    score: clampInt(state.score, 0, 999999999),
    lines: clampInt(state.lines, 0, 1000000),
    level: clampInt(state.level, 1, 1000),
    next: clampInt(state.next, 0, 6),
    bag: Array.isArray(state.bag)
      ? state.bag.slice(0, 7).map((n) => clampInt(n, 0, 6))
      : [],
    fieldCells,
    pieceCells,
    pieceWidth,
    pieceHeight,
    pieceColor: clampInt(state.piece?.color, 1, 7),
    pieceX: clampInt(state.piece?.x, -4, 10),
    pieceY: clampInt(state.piece?.y, -4, 20),
  };
}

export async function saveBloquesToCloud(uid: string, state: BloquesSessionState): Promise<void> {
  const path = `users/${uid}/bloques/current`;
  const docRef = doc(db, 'users', uid, 'bloques', 'current');
  const payload = buildBloquesPayload(uid, state);

  try {
    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { ownerId: _omitOwner, ...updateFields } = payload;
      void _omitOwner;
      await updateDoc(docRef, {
        ...updateFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
