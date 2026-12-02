import { useEffect, useMemo, useRef, useState } from 'react';
import type { EcoBlowerState } from '../types/arcade';
import { buildEcoBlowerSrcDoc, getArcadeAssets } from '../utils/ecoBridge';

interface EcoBlowerGameProps {
  uid: string;
  initialState: EcoBlowerState | null;
  onStateChange: (nextState: EcoBlowerState) => void;
}

export function EcoBlowerGame({ uid, initialState, onStateChange }: EcoBlowerGameProps) {
  const [templateHtml, setTemplateHtml] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialRef = useRef<EcoBlowerState | null>(initialState);
  const onStateChangeRef = useRef(onStateChange);

  useEffect(() => {
    onStateChangeRef.current = onStateChange;
  }, [onStateChange]);

  useEffect(() => {
    let active = true;
    getArcadeAssets()
      .then((assets) => {
        if (active) setTemplateHtml(assets.ecoHtmlTemplate);
      })
      .catch((err: unknown) => {
        if (active) {
          setLoadError(
            err instanceof Error ? err.message : 'Error al cargar Eco Blower 2030.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'ECO_STATE_SAVED' && event.data.state) {
        onStateChangeRef.current(event.data.state as EcoBlowerState);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      try {
        iframeRef.current?.contentWindow?.postMessage({ type: 'ECO_REQUEST_SAVE' }, '*');
      } catch {
        // Ignore if iframe already detached
      }
      window.removeEventListener('message', handleMessage);
    };
  }, []);

  const srcDoc = useMemo(() => {
    if (!templateHtml) return null;
    return buildEcoBlowerSrcDoc(templateHtml, uid, initialRef.current);
  }, [templateHtml, uid]);

  if (loadError) {
    return (
      <div className="flex h-[calc(100dvh-3.5rem)] items-center justify-center p-6 text-center text-sm text-rose-200">
        {loadError}
      </div>
    );
  }

  if (!srcDoc) {
    return (
      <div className="flex h-[calc(100dvh-3.5rem)] items-center justify-center text-sm text-[#b4bdba]">
        Cargando Eco Blower 2030...
      </div>
    );
  }

  return (
    <section aria-label="Eco Blower 2030" className="w-full h-[calc(100dvh-3.5rem)] bg-[#10261d]">
      <iframe
        ref={iframeRef}
        title="Eco Blower 2030"
        srcDoc={srcDoc}
        className="block h-full w-full border-0"
      />
    </section>
  );
}
