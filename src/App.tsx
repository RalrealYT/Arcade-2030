import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ArrowLeft, Cloud, CloudOff, LogOut, Maximize2, Minimize2 } from 'lucide-react';
import { ArcadeHub } from './components/ArcadeHub';
import { AuthMenu } from './components/AuthMenu';
import { BloquesGame } from './components/BloquesGame';
import { EcoBlowerGame } from './components/EcoBlowerGame';
import { ErrorBoundary } from './components/ErrorBoundary';
import { auth } from './firebase';
import {
  loadAllPlayerCloudData,
  logoutArcade,
  saveBloquesToCloud,
  saveEcoBlowerToCloud,
  type AuthActionResult,
} from './services/cloudSave';
import type {
  ArcadeView,
  BloquesSessionState,
  EcoBlowerState,
  SyncStatus,
  UserProfile,
} from './types/arcade';

function ArcadeShell() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [view, setView] = useState<ArcadeView>('menu');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [ecoState, setEcoState] = useState<EcoBlowerState | null>(null);
  const [bloquesState, setBloquesState] = useState<BloquesSessionState | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    state: 'idle',
    lastSavedAt: null,
  });
  const [fatalCloudError, setFatalCloudError] = useState<Error | null>(null);

  const ecoPendingRef = useRef<EcoBlowerState | null>(null);
  const ecoTimerRef = useRef<number | null>(null);
  const bloquesPendingRef = useRef<BloquesSessionState | null>(null);
  const bloquesTimerRef = useRef<number | null>(null);
  const activeUidRef = useRef<string | null>(null);

  if (fatalCloudError) {
    throw fatalCloudError;
  }

  const hydrateUserCloudData = useCallback(async (firebaseUser: User, knownProfile?: UserProfile) => {
    setLoadingCloud(true);
    try {
      const data = await loadAllPlayerCloudData(firebaseUser);
      setProfile(knownProfile ?? data.profile);
      setEcoState(data.ecoBlower);
      setBloquesState(data.bloques);
      setSyncStatus({ state: 'saved', lastSavedAt: Date.now() });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('{"error":')) {
        setFatalCloudError(err);
      } else {
        setSyncStatus({
          state: 'error',
          lastSavedAt: null,
          message: 'No se pudo cargar tu progreso de la nube.',
        });
      }
    } finally {
      setLoadingCloud(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      activeUidRef.current = firebaseUser?.uid ?? null;
      setAuthReady(true);
      if (firebaseUser) {
        void hydrateUserCloudData(firebaseUser);
      } else {
        setProfile(null);
        setEcoState(null);
        setBloquesState(null);
        setView('menu');
        setSyncStatus({ state: 'idle', lastSavedAt: null });
      }
    });
    return () => unsubscribe();
  }, [hydrateUserCloudData]);

  useEffect(() => {
    const syncFs = () => {
      const docWithWebkit = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || docWithWebkit.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
    };
  }, []);

  const toggleFullscreen = async () => {
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    const docAny = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void>;
    };
    try {
      if (document.fullscreenElement || docAny.webkitFullscreenElement) {
        const exitFn = document.exitFullscreen || docAny.webkitExitFullscreen;
        if (exitFn) await exitFn.call(document);
      } else {
        const reqFn = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
        if (reqFn) await reqFn.call(docEl);
      }
    } catch {
      // Ignore fullscreen denial inside restricted iframes
    }
  };

  const flushEcoSave = useCallback(async (uid: string, state: EcoBlowerState) => {
    setSyncStatus((prev) => ({ ...prev, state: 'saving' }));
    try {
      await saveEcoBlowerToCloud(uid, state);
      if (activeUidRef.current === uid) {
        setSyncStatus({ state: 'saved', lastSavedAt: Date.now() });
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('{"error":')) {
        setFatalCloudError(err);
        return;
      }
      setSyncStatus({
        state: 'error',
        lastSavedAt: Date.now(),
        message: 'Sin conexión temporal; reintentando al guardar.',
      });
    }
  }, []);

  const flushBloquesSave = useCallback(async (uid: string, state: BloquesSessionState) => {
    setSyncStatus((prev) => ({ ...prev, state: 'saving' }));
    try {
      await saveBloquesToCloud(uid, state);
      if (activeUidRef.current === uid) {
        setSyncStatus({ state: 'saved', lastSavedAt: Date.now() });
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('{"error":')) {
        setFatalCloudError(err);
        return;
      }
      setSyncStatus({
        state: 'error',
        lastSavedAt: Date.now(),
        message: 'Sin conexión temporal; reintentando al guardar.',
      });
    }
  }, []);

  const handleEcoStateChange = useCallback(
    (nextState: EcoBlowerState) => {
      const uid = activeUidRef.current;
      if (!uid) return;
      setEcoState(nextState);
      ecoPendingRef.current = nextState;
      if (ecoTimerRef.current !== null) {
        window.clearTimeout(ecoTimerRef.current);
      }
      ecoTimerRef.current = window.setTimeout(() => {
        ecoTimerRef.current = null;
        const pending = ecoPendingRef.current;
        if (pending && activeUidRef.current === uid) {
          ecoPendingRef.current = null;
          void flushEcoSave(uid, pending);
        }
      }, 900);
    },
    [flushEcoSave],
  );

  const handleBloquesSave = useCallback(
    (nextState: BloquesSessionState, immediate = false) => {
      const uid = activeUidRef.current;
      if (!uid) return;
      setBloquesState(nextState);
      bloquesPendingRef.current = nextState;
      if (bloquesTimerRef.current !== null) {
        window.clearTimeout(bloquesTimerRef.current);
        bloquesTimerRef.current = null;
      }
      if (immediate) {
        bloquesPendingRef.current = null;
        void flushBloquesSave(uid, nextState);
      } else {
        bloquesTimerRef.current = window.setTimeout(() => {
          bloquesTimerRef.current = null;
          const pending = bloquesPendingRef.current;
          if (pending && activeUidRef.current === uid) {
            bloquesPendingRef.current = null;
            void flushBloquesSave(uid, pending);
          }
        }, 1200);
      }
    },
    [flushBloquesSave],
  );

  const flushAllPending = useCallback(async () => {
    const uid = activeUidRef.current;
    if (!uid) return;
    if (ecoTimerRef.current !== null) {
      window.clearTimeout(ecoTimerRef.current);
      ecoTimerRef.current = null;
    }
    if (bloquesTimerRef.current !== null) {
      window.clearTimeout(bloquesTimerRef.current);
      bloquesTimerRef.current = null;
    }
    if (ecoPendingRef.current) {
      const s = ecoPendingRef.current;
      ecoPendingRef.current = null;
      await flushEcoSave(uid, s);
    }
    if (bloquesPendingRef.current) {
      const b = bloquesPendingRef.current;
      bloquesPendingRef.current = null;
      await flushBloquesSave(uid, b);
    }
  }, [flushBloquesSave, flushEcoSave]);

  useEffect(() => {
    const onPageHide = () => {
      void flushAllPending();
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [flushAllPending]);

  const handleBackToMenu = async () => {
    setView('menu');
    await flushAllPending();
  };

  const handleSignOut = async () => {
    await flushAllPending();
    await logoutArcade();
  };

  const handleAuthenticated = (result: AuthActionResult) => {
    setUser(result.user);
    setProfile(result.profile);
    activeUidRef.current = result.user.uid;
  };

  if (!authReady) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#111618] text-sm text-[#b4bdba]">
        Iniciando Arcade 2030...
      </div>
    );
  }

  if (!user) {
    return <AuthMenu onAuthenticated={handleAuthenticated} />;
  }

  const displayUsername =
    profile?.username || user.displayName || user.email?.split('@')[0] || 'Jugador';

  const syncLabel =
    syncStatus.state === 'saving'
      ? 'Guardando en la nube...'
      : syncStatus.state === 'error'
        ? syncStatus.message || 'Error al sincronizar'
        : 'Guardado en la nube';

  return (
    <div className="min-h-dvh w-full bg-[#111618] text-[#f4f1ea] flex flex-col">
      <header className="border-b border-white/10 bg-[#141a1c]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            {view !== 'menu' && (
              <button
                type="button"
                onClick={handleBackToMenu}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#20282b] px-3 py-1.5 text-xs font-bold text-[#f4f1ea] transition hover:bg-[#2a3438]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Juegos
              </button>
            )}
            <span className="text-sm sm:text-base font-extrabold tracking-[0.13em] text-[#f4f1ea]">
              ARCADE <span className="text-[#d8f780]">2030</span>
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#b5c2be]"
              aria-live="polite"
            >
              {syncStatus.state === 'error' ? (
                <CloudOff className="h-3.5 w-3.5 text-amber-300" />
              ) : (
                <Cloud className="h-3.5 w-3.5 text-[#d8f780]" />
              )}
              {syncLabel}
            </span>

            {view !== 'menu' && (
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#20282b] px-2.5 py-1.5 text-xs font-semibold text-[#f4f1ea] transition hover:bg-[#2a3438]"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
                <span className="hidden md:inline">
                  {isFullscreen ? 'Salir' : 'Pantalla completa'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#20282b] px-2.5 py-1.5 text-xs font-semibold text-[#d3dbd8] transition hover:bg-[#2a3438] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Salir</span>
            </button>
          </div>
        </div>
      </header>

      {loadingCloud ? (
        <div className="flex flex-1 items-center justify-center p-8 text-sm text-[#b4bdba]">
          Cargando tu progreso guardado desde la nube...
        </div>
      ) : view === 'menu' ? (
        <ArcadeHub
          username={displayUsername}
          ecoState={ecoState}
          bloquesState={bloquesState}
          onSelectGame={setView}
        />
      ) : view === 'eco' ? (
        <EcoBlowerGame
          uid={user.uid}
          initialState={ecoState}
          onStateChange={handleEcoStateChange}
        />
      ) : (
        <BloquesGame
          initialState={bloquesState}
          onSaveProgress={handleBloquesSave}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ArcadeShell />
    </ErrorBoundary>
  );
}
