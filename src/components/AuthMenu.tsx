import { useState, type FormEvent } from 'react';
import { Cloud, Eye, EyeOff, KeyRound, Lock, Sparkles, UserCheck } from 'lucide-react';
import { FIREBASE_PROJECT_ID } from '../firebase';
import {
  AuthActionError,
  registerWithUsername,
  signInWithGoogle,
  signInWithUsername,
  validatePassword,
  validateUsername,
  type AuthActionResult,
} from '../services/cloudSave';

interface AuthMenuProps {
  onAuthenticated: (result: AuthActionResult) => void;
}

export function AuthMenu({ onAuthenticated }: AuthMenuProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [guideType, setGuideType] = useState<'none' | 'email' | 'google' | 'domain'>('none');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setGuideType('none');

    const userErr = validateUsername(username);
    if (userErr) {
      setErrorMsg(userErr);
      return;
    }
    const passErr = validatePassword(password);
    if (passErr) {
      setErrorMsg(passErr);
      return;
    }

    setSubmitting(true);
    try {
      const result =
        mode === 'login'
          ? await signInWithUsername(username, password)
          : await registerWithUsername(username, password);
      onAuthenticated(result);
    } catch (err) {
      if (err instanceof AuthActionError) {
        setErrorMsg(err.message);
        if (err.needsEmailPasswordConsoleSetup) {
          setGuideType('email');
        }
      } else if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('No se pudo completar el acceso.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setGuideType('none');
    setSubmitting(true);
    try {
      const result = await signInWithGoogle();
      onAuthenticated(result);
    } catch (err) {
      if (err instanceof AuthActionError) {
        setErrorMsg(err.message);
        if (err.needsGoogleConsoleSetup) {
          setGuideType('google');
        } else if (err.needsAuthorizedDomainSetup) {
          setGuideType('domain');
        }
      } else if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('No se pudo iniciar sesión con Google.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-[#111618] text-[#f4f1ea] flex flex-col justify-between">
      <header className="border-b border-white/10">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <span className="text-lg font-extrabold tracking-[0.14em] text-[#f4f1ea]">
              ARCADE <span className="text-[#d8f780]">2030</span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#b5c2be]">
            <Cloud className="h-4 w-4 text-[#d8f780]" />
            <span>Guardado automático en la nube</span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-6 py-10 lg:grid-cols-[1.15fr_0.85fr] lg:py-14">
        <section className="space-y-7">
          <div className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#d8f780]">
              Acceso de jugador
            </p>
            <h1 className="text-4xl font-extrabold tracking-tight text-[#f4f1ea] sm:text-6xl leading-[0.98]">
              Tu progreso, siempre guardado en la nube.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-[#b4bdba] sm:text-lg">
              Introduce tu nombre de usuario y contraseña para continuar tu partida de{' '}
              <strong className="font-semibold text-[#f4f1ea]">Eco Blower 2030</strong> o{' '}
              <strong className="font-semibold text-[#f4f1ea]">Bloques 2030</strong> desde
              cualquier dispositivo.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-[#192122] p-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-bold text-[#d8f780]">Eco Blower 2030</span>
                <Sparkles className="h-4 w-4 text-[#d8f780]" />
              </div>
              <p className="text-sm leading-relaxed text-[#b4bdba]">
                Limpia parques y playas, mejora tu equipo de aspiración y guarda mapas, mejoras y
                créditos automáticamente.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#1c1c28] p-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-bold text-[#d4c2ff]">Bloques 2030</span>
                <Lock className="h-4 w-4 text-[#d4c2ff]" />
              </div>
              <p className="text-sm leading-relaxed text-[#c1bdd6]">
                Encaja piezas, completa líneas y conserva tanto tu récord histórico como tu partida
                en curso.
              </p>
            </div>
          </div>
        </section>

        <section
          aria-label="Menú principal de acceso"
          className="rounded-2xl border border-white/15 bg-[#182022] p-6 sm:p-8"
        >
          <div className="mb-6 flex border-b border-white/10">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className={`flex-1 pb-3 text-sm font-bold transition border-b-2 ${
                mode === 'login'
                  ? 'border-[#d8f780] text-[#f4f1ea]'
                  : 'border-transparent text-[#98a6a2] hover:text-[#f4f1ea]'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
              }}
              className={`flex-1 pb-3 text-sm font-bold transition border-b-2 ${
                mode === 'register'
                  ? 'border-[#d8f780] text-[#f4f1ea]'
                  : 'border-transparent text-[#98a6a2] hover:text-[#f4f1ea]'
              }`}
            >
              Crear cuenta
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="arcade-username"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#b7c4c0]"
              >
                Nombre de usuario
              </label>
              <div className="relative">
                <UserCheck className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#83948f]" />
                <input
                  id="arcade-username"
                  type="text"
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={24}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Ej. jugador2030"
                  disabled={submitting}
                  className="w-full rounded-xl border border-white/15 bg-[#101618] py-3 pl-10 pr-4 text-sm text-[#f4f1ea] placeholder-[#657570] focus:border-[#d8f780] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="arcade-password"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#b7c4c0]"
              >
                Contraseña de acceso
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#83948f]" />
                <input
                  id="arcade-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={6}
                  maxLength={64}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  disabled={submitting}
                  className="w-full rounded-xl border border-white/15 bg-[#101618] py-3 pl-10 pr-11 text-sm text-[#f4f1ea] placeholder-[#657570] focus:border-[#d8f780] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#83948f] hover:text-[#f4f1ea]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-rose-400/35 bg-rose-950/40 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
              >
                {errorMsg}
              </div>
            )}

            {guideType === 'email' && (
              <div className="rounded-xl border border-amber-300/35 bg-amber-950/35 p-3.5 text-xs leading-relaxed text-amber-100 space-y-2">
                <p className="font-bold text-amber-200">
                  Cómo activar Usuario/Contraseña en Firebase:
                </p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>
                    Abre Firebase Console para el proyecto{' '}
                    <code className="font-mono text-amber-200">{FIREBASE_PROJECT_ID}</code>.
                  </li>
                  <li>
                    Ve a <strong>Authentication → Sign-in method</strong>.
                  </li>
                  <li>
                    Habilita <strong>Correo electrónico/contraseña</strong> y guarda.
                  </li>
                </ol>
                <a
                  href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block font-bold text-[#d8f780] underline underline-offset-2 hover:text-white"
                >
                  Abrir Sign-in method en Firebase Console →
                </a>
              </div>
            )}

            {guideType === 'google' && (
              <div className="rounded-xl border border-amber-300/35 bg-amber-950/35 p-3.5 text-xs leading-relaxed text-amber-100 space-y-2">
                <p className="font-bold text-amber-200">
                  Cómo activar Google Sign-In en Firebase:
                </p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>
                    Abre Firebase Console para el proyecto{' '}
                    <code className="font-mono text-amber-200">{FIREBASE_PROJECT_ID}</code>.
                  </li>
                  <li>
                    Ve a <strong>Authentication → Sign-in method → Agregar proveedor nuevo</strong>.
                  </li>
                  <li>
                    Selecciona <strong>Google</strong>, activa el interruptor, elige un correo de asistencia y guarda.
                  </li>
                </ol>
                <a
                  href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block font-bold text-[#d8f780] underline underline-offset-2 hover:text-white"
                >
                  Abrir Sign-in method en Firebase Console →
                </a>
              </div>
            )}

            {guideType === 'domain' && (
              <div className="rounded-xl border border-amber-300/35 bg-amber-950/35 p-3.5 text-xs leading-relaxed text-amber-100 space-y-2">
                <p className="font-bold text-amber-200">
                  Cómo autorizar este dominio para Google Sign-In:
                </p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>
                    Abre Firebase Console en el proyecto{' '}
                    <code className="font-mono text-amber-200">{FIREBASE_PROJECT_ID}</code>.
                  </li>
                  <li>
                    Ve a <strong>Authentication → Settings → Authorized domains</strong>.
                  </li>
                  <li>
                    Agrega el dominio actual:{' '}
                    <code className="font-mono break-all text-amber-200">
                      {typeof window !== 'undefined' ? window.location.hostname : ''}
                    </code>
                  </li>
                </ol>
                <a
                  href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block font-bold text-[#d8f780] underline underline-offset-2 hover:text-white"
                >
                  Abrir Authorized domains en Firebase Console →
                </a>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#d8f780] px-4 py-3.5 text-sm font-extrabold text-[#182114] transition hover:bg-[#e5fb9e] disabled:opacity-60"
            >
              {submitting
                ? 'Conectando...'
                : mode === 'login'
                  ? 'Entrar al Arcade'
                  : 'Crear cuenta y jugar'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-xs text-[#7d8d88]">
            <span className="h-px flex-1 bg-white/10" />
            <span>o acceso rápido</span>
            <span className="h-px flex-1 bg-white/10" />
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleGoogleLogin}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-white/15 bg-[#222b2e] px-4 py-3 text-sm font-semibold text-[#f4f1ea] transition hover:bg-[#2b3639] disabled:opacity-60"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 10.2v3.9h5.5c-.2 1.2-1.4 3.6-5.5 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.6 0 9.4-3.9 9.4-9.5 0-.6-.1-1.1-.2-1.6H12z"
              />
            </svg>
            Continuar con Google
          </button>
        </section>
      </main>
    </div>
  );
}
