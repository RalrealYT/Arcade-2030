export type AuthProviderType = 'password' | 'google';

export interface UserProfile {
  uid: string;
  username: string;
  usernameLower: string;
  authProvider: AuthProviderType;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DebrisKind =
  | 'paper'
  | 'carton'
  | 'bottle'
  | 'can'
  | 'leaf'
  | 'twig'
  | 'glass'
  | 'chip';

export type EcoTankMap = Record<DebrisKind, number>;

export interface EcoFieldItem {
  kind: DebrisKind;
  zone: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
}

export interface EcoStats {
  seconds: number;
  suctioned: number;
  recycled: number;
  earned: number;
  runEarned: number;
  deliveries: number;
  maps: number;
  vacuums: number;
}

export interface EcoBlowerState {
  version: 3;
  started: boolean;
  ec: number;
  pi: number;
  unlocked: number;
  region: number;
  counts: number[];
  levels: number[];
  types: number[];
  ach: number[];
  education: number[];
  owned: number[];
  equipped: number;
  tank: EcoTankMap;
  pending: EcoTankMap[];
  clean: number[][];
  fields: (EcoFieldItem[] | null)[];
  rebirth: number;
  gems: number;
  permanent: number[];
  stats: EcoStats;
  lang: number;
  sound: boolean;
  music: boolean;
  fx: boolean;
  zoom: number;
  volume: number;
}

export interface EcoBlowerCloudDoc {
  ownerId: string;
  version: 3;
  started: boolean;
  ec: number;
  pi: number;
  unlocked: number;
  region: number;
  counts: number[];
  levels: number[];
  types: number[];
  ach: number[];
  education: number[];
  owned: number[];
  equipped: number;
  tank: EcoTankMap;
  pending: EcoTankMap[];
  clean: number[];
  fieldsSeeded: boolean[];
  regionFields: {
    r0: EcoFieldItem[];
    r1: EcoFieldItem[];
    r2: EcoFieldItem[];
    r3: EcoFieldItem[];
  };
  rebirth: number;
  gems: number;
  permanent: number[];
  stats: EcoStats;
  lang: number;
  sound: boolean;
  music: boolean;
  fx: boolean;
  zoom: number;
  volume: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type BloquesPhase = 'ready' | 'playing' | 'paused' | 'over';

export interface BloquesPiece {
  shape: number[][];
  color: number;
  x: number;
  y: number;
}

export interface BloquesSessionState {
  bestScore: number;
  gamesPlayed: number;
  totalLinesCleared: number;
  hasActiveSession: boolean;
  phase: BloquesPhase;
  score: number;
  lines: number;
  level: number;
  next: number;
  bag: number[];
  field: number[][];
  piece: BloquesPiece;
}

export interface BloquesCloudDoc {
  ownerId: string;
  bestScore: number;
  gamesPlayed: number;
  totalLinesCleared: number;
  hasActiveSession: boolean;
  phase: BloquesPhase;
  score: number;
  lines: number;
  level: number;
  next: number;
  bag: number[];
  fieldCells: number[];
  pieceCells: number[];
  pieceWidth: number;
  pieceHeight: number;
  pieceColor: number;
  pieceX: number;
  pieceY: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SyncState = 'idle' | 'saving' | 'saved' | 'error';

export interface SyncStatus {
  state: SyncState;
  lastSavedAt: number | null;
  message?: string;
}

export type ArcadeView = 'menu' | 'eco' | 'blocks';
