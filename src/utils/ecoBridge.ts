import type { EcoBlowerState } from '../types/arcade';

interface ExtractedArcadeAssets {
  ecoHtmlTemplate: string;
  ecoCoverDataUrl: string;
}

let cachedAssetsPromise: Promise<ExtractedArcadeAssets> | null = null;

function decodeBase64Utf8(base64: string): string {
  const binary = atob(base64);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}

export async function getArcadeAssets(): Promise<ExtractedArcadeAssets> {
  if (!cachedAssetsPromise) {
    cachedAssetsPromise = (async () => {
      const response = await fetch('/assets/aistudio/Arcade2030_f5c282cc.html');
      if (!response.ok) {
        throw new Error('No se pudieron cargar los recursos base de Arcade 2030.');
      }
      const html = await response.text();
      const iframeMatch = html.match(/atob\('([^']+)'\)/);
      if (!iframeMatch?.[1]) {
        throw new Error('No se encontró el módulo de Eco Blower 2030.');
      }
      const ecoHtmlTemplate = decodeBase64Utf8(iframeMatch[1]);
      const coverMatch = html.match(
        /<div class="cover"><img src="(data:image\/png;base64,[^"]+)"/,
      );
      const ecoCoverDataUrl = coverMatch?.[1] ?? '';
      return { ecoHtmlTemplate, ecoCoverDataUrl };
    })();
  }
  return cachedAssetsPromise;
}

export function buildEcoBlowerSrcDoc(
  templateHtml: string,
  uid: string,
  initialCloudState: EcoBlowerState | null,
): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '_');
  const storageKey = `ecoblower2030-v3-${safeUid}`;
  const prevKey = `ecoblower2030-v2-${safeUid}`;
  const legacyKey = `ecoblower2030-v1-${safeUid}`;

  const seedScript = `<script>
(function(){
  try {
    var k = ${JSON.stringify(storageKey)};
    var cloud = ${JSON.stringify(initialCloudState)};
    if (cloud && typeof cloud === 'object') {
      localStorage.setItem(k, JSON.stringify(cloud));
    } else {
      localStorage.removeItem(k);
    }
  } catch (e) {}
})();
</script>`;

  let patched = templateHtml.replace('<head>', `<head>${seedScript}`);

  patched = patched.replace(
    `const key='ecoblower2030-v3', previousKey='ecoblower2030-v2', legacyKey='ecoblower2030-v1';`,
    `const key=${JSON.stringify(storageKey)}, previousKey=${JSON.stringify(prevKey)}, legacyKey=${JSON.stringify(legacyKey)};`,
  );

  patched = patched.replace(
    `function save(state){`,
    `function save(state){
  try{
    if(window.parent&&window.parent!==window){
      window.parent.postMessage({type:'ECO_STATE_SAVED',state:JSON.parse(JSON.stringify(state))},'*');
    }
  }catch{}`,
  );

  patched = patched.replace(
    `window.addEventListener('pagehide',()=>save(state));`,
    `window.addEventListener('pagehide',()=>save(state));
window.addEventListener('message',(ev)=>{
  if(ev.data&&ev.data.type==='ECO_REQUEST_SAVE'){save(state);}
});`,
  );

  return patched;
}
