import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { BloquesPhase, BloquesPiece, BloquesSessionState } from '../types/arcade';
import { arcadeAudio } from '../utils/audio';

export const SHAPES: number[][][] = [
  [[1, 1, 1, 1]],
  [
    [1, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, 0, 1],
    [1, 1, 1],
  ],
  [
    [1, 1],
    [1, 1],
  ],
  [
    [0, 1, 1],
    [1, 1, 0],
  ],
  [
    [0, 1, 0],
    [1, 1, 1],
  ],
  [
    [1, 1, 0],
    [0, 1, 1],
  ],
];

export const BLOCK_COLORS = [
  '#8de3ba',
  '#db9aff',
  '#ffae81',
  '#9ab6ff',
  '#f2d470',
  '#70dbe6',
  '#ff98b0',
  '#c3df87',
];

export function drawCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: number,
  alpha = 1,
): void {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = BLOCK_COLORS[color - 1] ?? BLOCK_COLORS[0];
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 1, size - 2, size - 2, Math.max(2, size * 0.15));
  ctx.fill();
  ctx.fillStyle = '#ffffff38';
  ctx.fillRect(x + size * 0.19, y + size * 0.18, size * 0.6, Math.max(1, size * 0.09));
  ctx.globalAlpha = 1;
}

export function drawPiece(
  ctx: CanvasRenderingContext2D,
  piece: BloquesPiece,
  size: number,
  alpha = 1,
  ox = 0,
  oy = 0,
): void {
  piece.shape.forEach((row, j) => {
    row.forEach((val, i) => {
      if (val) {
        drawCell(ctx, ox + (piece.x + i) * size, oy + (piece.y + j) * size, size, piece.color, alpha);
      }
    });
  });
}

class BlocksEngine {
  field: number[][] = [];
  score = 0;
  lines = 0;
  level = 1;
  over = false;
  bag: number[] = [];
  next = 0;
  piece: BloquesPiece = { shape: SHAPES[0], color: 1, x: 3, y: 0 };

  constructor(initial?: BloquesSessionState | null) {
    if (initial && initial.hasActiveSession && initial.phase !== 'over') {
      this.field = initial.field.map((row) => [...row]);
      this.score = initial.score;
      this.lines = initial.lines;
      this.level = initial.level;
      this.over = false;
      this.bag = [...initial.bag];
      this.next = initial.next;
      this.piece = {
        shape: initial.piece.shape.map((row) => [...row]),
        color: initial.piece.color,
        x: initial.piece.x,
        y: initial.piece.y,
      };
    } else {
      this.reset();
    }
  }

  reset(): void {
    this.field = Array.from({ length: 20 }, () => Array(10).fill(0));
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.over = false;
    this.bag = [];
    this.next = this.draw();
    this.spawn();
  }

  draw(): number {
    if (!this.bag.length) {
      this.bag = SHAPES.map((_, i) => i);
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    return this.bag.pop() ?? 0;
  }

  spawn(): void {
    const shape = SHAPES[this.next] ?? SHAPES[0];
    this.piece = {
      shape: shape.map((row) => [...row]),
      color: this.next + 1,
      x: Math.floor((10 - shape[0].length) / 2),
      y: 0,
    };
    this.next = this.draw();
    this.over = !this.fits(this.piece);
  }

  fits({ shape, x, y }: BloquesPiece): boolean {
    return shape.every((row, j) =>
      row.every(
        (v, i) =>
          !v ||
          (x + i >= 0 &&
            x + i < 10 &&
            y + j >= 0 &&
            y + j < 20 &&
            !this.field[y + j][x + i]),
      ),
    );
  }

  move(dx: number, dy: number): boolean {
    const p: BloquesPiece = { ...this.piece, x: this.piece.x + dx, y: this.piece.y + dy };
    if (!this.fits(p)) return false;
    this.piece = p;
    return true;
  }

  turn(direction: 1 | -1 = 1): boolean {
    const current = this.piece.shape;
    const shape = current[0].map((_, i) =>
      direction === 1
        ? current.map((row) => row[i]).reverse()
        : current.map((row) => row[current[0].length - 1 - i]),
    );
    const offsets: [number, number][] = [
      [0, 0],
      [-1, 0],
      [1, 0],
      [-2, 0],
      [2, 0],
      [0, -1],
      [-1, -1],
      [1, -1],
      [0, -2],
      [-1, -2],
      [1, -2],
      [-2, -2],
      [2, -2],
      [0, -3],
    ];
    for (const [dx, dy] of offsets) {
      const p: BloquesPiece = { ...this.piece, shape, x: this.piece.x + dx, y: this.piece.y + dy };
      if (this.fits(p)) {
        this.piece = p;
        return true;
      }
    }
    return false;
  }

  tick(soft = false): { locked: boolean; cleared: number } {
    if (this.move(0, 1)) {
      if (soft) this.score++;
      return { locked: false, cleared: 0 };
    }
    const cleared = this.lock();
    return { locked: true, cleared };
  }

  drop(): number {
    while (this.move(0, 1)) {
      this.score += 2;
    }
    return this.lock();
  }

  lock(): number {
    const p = this.piece;
    p.shape.forEach((row, j) => {
      row.forEach((v, i) => {
        if (v && p.y + j >= 0 && p.y + j < 20 && p.x + i >= 0 && p.x + i < 10) {
          this.field[p.y + j][p.x + i] = p.color;
        }
      });
    });
    const kept = this.field.filter((row) => row.some((v) => !v));
    const n = 20 - kept.length;
    while (kept.length < 20) {
      kept.unshift(Array(10).fill(0));
    }
    this.field = kept;
    this.score += n * n * 100 * this.level;
    this.lines += n;
    this.level = 1 + Math.floor(this.lines / 6);
    this.spawn();
    return n;
  }
}

interface BloquesGameProps {
  initialState: BloquesSessionState | null;
  onSaveProgress: (nextState: BloquesSessionState, immediate?: boolean) => void;
}

export function BloquesGame({ initialState, onSaveProgress }: BloquesGameProps) {
  const boardRef = useRef<HTMLCanvasElement | null>(null);
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BlocksEngine>(new BlocksEngine(initialState));
  const bestScoreRef = useRef<number>(initialState?.bestScore ?? 0);
  const gamesPlayedRef = useRef<number>(initialState?.gamesPlayed ?? 0);
  const totalLinesRef = useRef<number>(initialState?.totalLinesCleared ?? 0);
  const lastDropTimeRef = useRef<number>(performance.now());
  const onSaveRef = useRef(onSaveProgress);

  const initialPhase: BloquesPhase =
    initialState?.hasActiveSession && initialState.phase !== 'ready' && initialState.phase !== 'over'
      ? 'paused'
      : 'ready';

  const [phase, setPhase] = useState<BloquesPhase>(initialPhase);
  const [hud, setHud] = useState({
    score: engineRef.current.score,
    best: bestScoreRef.current,
    lines: engineRef.current.lines,
    level: engineRef.current.level,
  });
  const [muted, setMuted] = useState<boolean>(arcadeAudio.isMuted());

  const phaseRef = useRef<BloquesPhase>(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    onSaveRef.current = onSaveProgress;
  }, [onSaveProgress]);

  const buildSnapshot = useCallback((targetPhase: BloquesPhase): BloquesSessionState => {
    const g = engineRef.current;
    bestScoreRef.current = Math.max(bestScoreRef.current, g.score);
    return {
      bestScore: bestScoreRef.current,
      gamesPlayed: gamesPlayedRef.current,
      totalLinesCleared: totalLinesRef.current,
      hasActiveSession: targetPhase === 'playing' || targetPhase === 'paused',
      phase: targetPhase,
      score: g.score,
      lines: g.lines,
      level: g.level,
      next: g.next,
      bag: [...g.bag],
      field: g.field.map((r) => [...r]),
      piece: {
        shape: g.piece.shape.map((r) => [...r]),
        color: g.piece.color,
        x: g.piece.x,
        y: g.piece.y,
      },
    };
  }, []);

  const renderCanvases = useCallback(() => {
    const board = boardRef.current;
    const preview = previewRef.current;
    const g = engineRef.current;
    if (!board || !preview) return;
    const ctx = board.getContext('2d');
    const pCtx = preview.getContext('2d');
    if (!ctx || !pCtx) return;

    ctx.clearRect(0, 0, 264, 528);
    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 10; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#19202e' : '#171e2b';
        ctx.fillRect(x * 26.4, y * 26.4, 26.4, 26.4);
        const color = g.field[y][x];
        if (color) drawCell(ctx, x * 26.4, y * 26.4, 26.4, color);
      }
    }

    if (!g.over) {
      const shadow: BloquesPiece = { ...g.piece };
      while (g.fits({ ...shadow, y: shadow.y + 1 })) {
        shadow.y++;
      }
      drawPiece(ctx, shadow, 26.4, 0.22);
      drawPiece(ctx, g.piece, 26.4);
    }

    pCtx.clearRect(0, 0, 86, 69);
    const nextShape = SHAPES[g.next] ?? SHAPES[0];
    drawPiece(
      pCtx,
      { shape: nextShape, color: g.next + 1, x: 0, y: 0 },
      17,
      1,
      (86 - nextShape[0].length * 17) / 2,
      (69 - nextShape.length * 17) / 2,
    );

    if (g.score > bestScoreRef.current) {
      bestScoreRef.current = g.score;
    }
    setHud({
      score: g.score,
      best: bestScoreRef.current,
      lines: g.lines,
      level: g.level,
    });
  }, []);

  const triggerGameOver = useCallback(() => {
    gamesPlayedRef.current += 1;
    phaseRef.current = 'over';
    setPhase('over');
    arcadeAudio.gameOver();
    renderCanvases();
    onSaveRef.current(buildSnapshot('over'), true);
  }, [buildSnapshot, renderCanvases]);

  const setPhaseAndSync = useCallback(
    (nextPhase: BloquesPhase, immediateSave = false) => {
      phaseRef.current = nextPhase;
      setPhase(nextPhase);
      lastDropTimeRef.current = performance.now();
      renderCanvases();
      if (immediateSave) {
        onSaveRef.current(buildSnapshot(nextPhase), true);
      }
    },
    [buildSnapshot, renderCanvases],
  );

  const handleStartOrResume = useCallback(() => {
    const current = phaseRef.current;
    if (current === 'over' || current === 'ready') {
      if (current === 'over') {
        engineRef.current.reset();
      }
      setPhaseAndSync('playing', true);
    } else if (current === 'paused') {
      setPhaseAndSync('playing', false);
    }
  }, [setPhaseAndSync]);

  const handleTogglePause = useCallback(() => {
    const current = phaseRef.current;
    if (current === 'playing') {
      setPhaseAndSync('paused', true);
    } else if (current === 'paused') {
      setPhaseAndSync('playing', false);
    }
  }, [setPhaseAndSync]);

  const performCommand = useCallback(
    (command: 'left' | 'right' | 'turn' | 'turnBack' | 'down' | 'drop') => {
      if (phaseRef.current !== 'playing') return;
      const g = engineRef.current;
      let locked = false;
      let cleared = 0;

      if (command === 'left') {
        if (g.move(-1, 0)) arcadeAudio.move();
      } else if (command === 'right') {
        if (g.move(1, 0)) arcadeAudio.move();
      } else if (command === 'turn') {
        if (g.turn(1)) arcadeAudio.rotate();
      } else if (command === 'turnBack') {
        if (g.turn(-1)) arcadeAudio.rotate();
      } else if (command === 'down') {
        const res = g.tick(true);
        locked = res.locked;
        cleared = res.cleared;
        lastDropTimeRef.current = performance.now();
      } else if (command === 'drop') {
        cleared = g.drop();
        locked = true;
        arcadeAudio.drop();
        lastDropTimeRef.current = performance.now();
      }

      if (cleared > 0) {
        totalLinesRef.current += cleared;
        arcadeAudio.clear(cleared);
      } else if (locked && command !== 'drop') {
        arcadeAudio.lock();
      }

      if (g.over) {
        triggerGameOver();
        return;
      }

      renderCanvases();
      if (locked) {
        onSaveRef.current(buildSnapshot('playing'), false);
      }
    },
    [buildSnapshot, renderCanvases, triggerGameOver],
  );

  // Initial canvas render + flush save on unmount
  useEffect(() => {
    renderCanvases();
    return () => {
      const current = phaseRef.current;
      if (current === 'playing' || current === 'paused') {
        onSaveRef.current(buildSnapshot('paused'), true);
      }
    };
  }, [buildSnapshot, renderCanvases]);

  // Main game loop with clamped frame timing
  useEffect(() => {
    let rafId = 0;
    let lastFrame = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(now - lastFrame, 50);
      lastFrame = now;
      if (phaseRef.current === 'playing') {
        const g = engineRef.current;
        const speed = Math.max(95, 700 - (g.level - 1) * 58);
        if (now - lastDropTimeRef.current >= speed) {
          lastDropTimeRef.current = now - Math.min(dt, 16);
          const { locked, cleared } = g.tick(false);
          if (cleared > 0) {
            totalLinesRef.current += cleared;
            arcadeAudio.clear(cleared);
          } else if (locked) {
            arcadeAudio.lock();
          }
          if (g.over) {
            triggerGameOver();
          } else {
            renderCanvases();
            if (locked) {
              onSaveRef.current(buildSnapshot('playing'), false);
            }
          }
        }
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [buildSnapshot, renderCanvases, triggerGameOver]);

  // Periodic cloud auto-save every 10s while actively playing
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (phaseRef.current === 'playing') {
        onSaveRef.current(buildSnapshot('playing'), false);
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, [buildSnapshot]);

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'p' || event.key === 'P') {
        if (phaseRef.current === 'playing' || phaseRef.current === 'paused') {
          event.preventDefault();
          handleTogglePause();
        }
        return;
      }

      const map: Record<string, 'left' | 'right' | 'down' | 'turn' | 'turnBack' | 'drop'> = {
        ArrowLeft: 'left',
        ArrowRight: 'right',
        ArrowDown: 'down',
        ArrowUp: 'turn',
        x: 'turn',
        X: 'turn',
        z: 'turnBack',
        Z: 'turnBack',
        ' ': 'drop',
      };
      const cmd = map[event.key];
      if (!cmd) return;

      if (phaseRef.current === 'playing') {
        event.preventDefault();
        performCommand(cmd);
      } else if (event.key === ' ') {
        event.preventDefault();
        handleStartOrResume();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleStartOrResume, handleTogglePause, performCommand]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    arcadeAudio.setMuted(next);
  };

  const overlayTitle = {
    ready: 'Bloques 2030',
    paused: 'En pausa',
    over: 'Fin de la partida',
    playing: '',
  }[phase];

  const overlayButton = {
    ready: 'Empezar',
    paused: 'Continuar',
    over: 'Jugar otra vez',
    playing: '',
  }[phase];

  return (
    <section
      aria-label="Bloques 2030"
      className="mx-auto max-w-3xl px-3 py-4 sm:px-6 sm:py-6"
    >
      <div className="grid grid-cols-[auto_minmax(120px,195px)] justify-center gap-3 sm:gap-5 items-start">
        <div className="relative">
          <canvas
            ref={boardRef}
            width={264}
            height={528}
            aria-label="Tablero de bloques"
            className="block w-[min(56vw,280px)] max-h-[calc(100dvh-11rem)] sm:max-h-[calc(100dvh-10rem)] aspect-[1/2] rounded-xl border border-[#566179] bg-[#111720]"
          />
          {phase !== 'playing' && (
            <div className="absolute inset-0 grid place-content-center rounded-xl bg-[#121721eb] p-4 text-center">
              <h2 className="mb-3 text-xl font-extrabold tracking-tight text-[#f4f1ea]">
                {overlayTitle}
              </h2>
              {phase === 'over' && (
                <p className="mb-4 text-sm text-[#c3cbe0] tabular-nums">
                  Puntuación final: <strong className="text-[#d4c2ff]">{hud.score}</strong>
                </p>
              )}
              <button
                type="button"
                onClick={handleStartOrResume}
                className="rounded-xl bg-[#d4c2ff] px-5 py-2.5 text-sm font-extrabold text-[#281e41] transition hover:bg-[#e3d7ff]"
              >
                {overlayButton}
              </button>
            </div>
          )}
        </div>

        <aside className="rounded-xl border border-white/10 bg-[#232736] p-3 sm:p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#f4f1ea]">Partida</h2>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Activar sonido' : 'Silenciar'}
              className="rounded-lg border border-white/15 bg-[#1b1f2c] p-1.5 text-[#d3d5e0] hover:text-white"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>

          <dl className="space-y-2 text-sm tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#b8bdd1]">Puntos</dt>
              <dd className="font-mono font-bold text-[#f4f1ea]">{hud.score}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#b8bdd1]">Récord</dt>
              <dd className="font-mono font-bold text-[#d4c2ff]">{hud.best}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#b8bdd1]">Líneas</dt>
              <dd className="font-mono font-bold text-[#f4f1ea]">{hud.lines}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#b8bdd1]">Nivel</dt>
              <dd className="font-mono font-bold text-[#8de3ba]">{hud.level}</dd>
            </div>
          </dl>

          <div>
            <strong className="block text-xs font-bold uppercase tracking-wider text-[#b8bdd1]">
              Siguiente
            </strong>
            <canvas
              ref={previewRef}
              width={86}
              height={69}
              className="mt-1.5 block w-[74px] sm:w-[86px] rounded-lg bg-[#161c28]"
            />
          </div>

          <button
            type="button"
            disabled={phase === 'ready' || phase === 'over'}
            onClick={handleTogglePause}
            className="w-full rounded-lg border border-white/20 bg-[#2c3345] px-3 py-2 text-xs font-bold text-[#f4f1ea] transition hover:bg-[#384158] disabled:opacity-45"
          >
            {phase === 'paused' ? 'Continuar' : 'Pausa'}
          </button>

          <p className="hidden sm:block text-[11px] leading-relaxed text-[#b8bdd1]">
            ← → Mover
            <br />
            ↑ / X · Girar derecha
            <br />
            Z · Girar izquierda
            <br />
            ↓ Bajar · Espacio Soltar
            <br />P · Pausa
          </p>
        </aside>

        <div
          aria-label="Controles táctiles"
          className="col-span-2 grid grid-cols-6 gap-1.5 max-w-md w-full mx-auto pt-1"
        >
          <button
            type="button"
            aria-label="Izquierda"
            onClick={() => performCommand('left')}
            className="min-h-12 rounded-lg border border-white/20 bg-[#262d31] text-base font-bold text-[#f4f1ea] active:bg-[#46526b]"
          >
            ←
          </button>
          <button
            type="button"
            aria-label="Derecha"
            onClick={() => performCommand('right')}
            className="min-h-12 rounded-lg border border-white/20 bg-[#262d31] text-base font-bold text-[#f4f1ea] active:bg-[#46526b]"
          >
            →
          </button>
          <button
            type="button"
            aria-label="Girar a la izquierda"
            onClick={() => performCommand('turnBack')}
            className="min-h-12 rounded-lg border border-white/20 bg-[#262d31] text-base font-bold text-[#f4f1ea] active:bg-[#46526b]"
          >
            ↶
          </button>
          <button
            type="button"
            aria-label="Girar a la derecha"
            onClick={() => performCommand('turn')}
            className="min-h-12 rounded-lg border border-white/20 bg-[#262d31] text-base font-bold text-[#f4f1ea] active:bg-[#46526b]"
          >
            ↷
          </button>
          <button
            type="button"
            aria-label="Bajar"
            onClick={() => performCommand('down')}
            className="min-h-12 rounded-lg border border-white/20 bg-[#262d31] text-base font-bold text-[#f4f1ea] active:bg-[#46526b]"
          >
            ↓
          </button>
          <button
            type="button"
            onClick={() => performCommand('drop')}
            className="min-h-12 rounded-lg border border-white/20 bg-[#262d31] px-1 text-xs font-bold text-[#f4f1ea] active:bg-[#46526b]"
          >
            Soltar
          </button>
        </div>
      </div>
    </section>
  );
}
