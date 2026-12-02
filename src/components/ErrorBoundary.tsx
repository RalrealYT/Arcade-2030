import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    let readable = 'Ha ocurrido un error inesperado en Arcade 2030.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed?.error) {
        readable = `Error de sincronización en la nube (${parsed.operationType ?? 'datos'}): ${parsed.error}`;
      }
    } catch {
      if (error.message) {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary caught:', error, info);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center bg-[#111618] p-6 text-[#f4f1ea]">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#1a2124] p-7">
            <div className="mb-4 flex items-center gap-3 text-amber-300">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h1 className="text-lg font-bold tracking-tight">Problema de conexión</h1>
            </div>
            <p className="mb-6 text-sm leading-relaxed text-[#b7c0bd]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#d8f780] px-4 py-3 text-sm font-bold text-[#182114] transition hover:bg-[#e4fb9e]"
            >
              <RotateCcw className="h-4 w-4" />
              Reintentar
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
