import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { ArcadeView, BloquesSessionState, EcoBlowerState } from '../types/arcade';
import { getArcadeAssets } from '../utils/ecoBridge';
import { drawPiece, SHAPES } from './BloquesGame';

interface ArcadeHubProps {
  username: string;
  ecoState: EcoBlowerState | null;
  bloquesState: BloquesSessionState | null;
  onSelectGame: (view: Exclude<ArcadeView, 'menu'>) => void;
}

export function ArcadeHub({
  username,
  ecoState,
  bloquesState,
  onSelectGame,
}: ArcadeHubProps) {
  const [ecoCoverUrl, setEcoCoverUrl] = useState<string>('');
  const decorRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    getArcadeAssets()
      .then((assets) => {
        if (active && assets.ecoCoverDataUrl) {
          setEcoCoverUrl(assets.ecoCoverDataUrl);
        }
      })
      .catch(() => {
        // Fallback gradient cover remains visible
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const canvas = decorRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const pieces: [number, number, number, number, number][] = [
      [4, 1, 44, 114, 0.17],
      [0, 2, 216, 63, -0.17],
      [1, 3, 382, 111, 0.24],
      [2, 4, 126, 180, -0.22],
      [5, 5, 316, 185, -0.15],
    ];
    pieces.forEach(([s, color, x, y, angle]) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      drawPiece(ctx, { shape: SHAPES[s], color, x: 0, y: 0 }, 29);
      ctx.restore();
    });
  }, []);

  const ecoCredits = ecoState ? Math.floor(ecoState.ec) : 0;
  const ecoMapsCleared = ecoState ? ecoState.education.filter((n) => n === 1).length : 0;
  const bloquesBest = bloquesState?.bestScore ?? 0;

  return (
    <main className="mx-auto max-w-5xl px-6 py-10 sm:py-14">
      <div className="mb-8 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d8f780]">
          Sesión activa · {username}
        </p>
        <h1 className="text-4xl font-extrabold tracking-tight text-[#f4f1ea] sm:text-6xl leading-[0.95]">
          Menú de juegos
        </h1>
        <p className="text-base text-[#b4bdba]">
          Limpia el parque o encaja bloques antes de que se llene el tablero. Tu progreso se guarda
          automáticamente en la nube.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <article className="overflow-hidden rounded-3xl border border-white/15 bg-[#1e2626] flex flex-col">
          <div className="relative h-56 w-full overflow-hidden bg-[#547d47]">
            {ecoCoverUrl && (
              <img
                src={ecoCoverUrl}
                alt="Vista previa de Eco Blower 2030"
                className="h-full w-full object-cover"
              />
            )}
          </div>
          <div className="flex flex-1 flex-col justify-between p-6">
            <div>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h2 className="text-2xl font-bold tracking-tight text-[#f4f1ea]">
                  Eco Blower 2030
                </h2>
                {ecoState && (
                  <span className="font-mono text-xs font-bold text-[#d8f780] tabular-nums">
                    {ecoCredits} EC · {ecoMapsCleared}/4 zonas
                  </span>
                )}
              </div>
              <p className="mb-6 text-sm leading-relaxed text-[#c3cbc6]">
                Aspira residuos del parque, recíclalos en su contenedor y desbloquea nuevas
                regiones y mejoras.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectGame('eco')}
              className="inline-flex w-fit items-center gap-2 rounded-xl bg-[#d8f780] px-4 py-2.5 text-sm font-extrabold text-[#1f291a] transition hover:bg-[#e6fb9f]"
            >
              Jugar a Eco Blower
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </article>

        <article className="overflow-hidden rounded-3xl border border-white/15 bg-[#252532] flex flex-col">
          <div
            className="relative h-56 w-full overflow-hidden"
            style={{
              background: 'radial-gradient(ellipse at 48% 58%, #525574, #202236 75%)',
            }}
          >
            <canvas
              ref={decorRef}
              width={520}
              height={250}
              aria-hidden="true"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="flex flex-1 flex-col justify-between p-6">
            <div>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h2 className="text-2xl font-bold tracking-tight text-[#f4f1ea]">
                  Bloques 2030
                </h2>
                <span className="font-mono text-xs font-bold text-[#d4c2ff] tabular-nums">
                  Récord: {bloquesBest}
                </span>
              </div>
              <p className="mb-6 text-sm leading-relaxed text-[#c7c6d8]">
                Gira piezas que caen, completa líneas y supera tu récord con guardado automático de
                partida.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectGame('blocks')}
              className="inline-flex w-fit items-center gap-2 rounded-xl bg-[#d4c2ff] px-4 py-2.5 text-sm font-extrabold text-[#281e41] transition hover:bg-[#e5d9ff]"
            >
              Jugar a Bloques
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </article>
      </div>
    </main>
  );
}
