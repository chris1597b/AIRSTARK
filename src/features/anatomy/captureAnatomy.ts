import html2canvas from 'html2canvas';

/**
 * Captura de pantalla del módulo Anatomía (PNG).
 *
 * Compone capas en un canvas final:
 * 1. Fondo del atlas.
 * 2. Canvas 3D del atlas (iframe) + su interfaz (paneles, etiquetas...).
 * 3. Trazos de la pizarra (Excalidraw) del documento principal.
 * 4. Interfaz React propia (selector de módulos, barra de pizarra, botones).
 *
 * Devuelve el PNG como data URL `image/png`.
 */
export async function captureAnatomyPng(iframe: HTMLIFrameElement | null): Promise<string> {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const dpr = window.devicePixelRatio || 1;

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = Math.round(W * dpr);
  finalCanvas.height = Math.round(H * dpr);
  const ctx = finalCanvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo crear el lienzo de captura.');
  ctx.scale(dpr, dpr);

  // Fondo base del atlas (mismo tono que #stage).
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.45, Math.max(W, H) * 0.8);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(0.52, '#090e1a');
  bg.addColorStop(1, '#060b14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 1. Atlas (iframe): render 3D y su interfaz.
  const idoc = iframe?.contentDocument ?? null;
  if (idoc) {
    const atlasCanvas = idoc.querySelector('#stage canvas') as HTMLCanvasElement | null;
    if (atlasCanvas) {
      ctx.drawImage(atlasCanvas, 0, 0, W, H);
    }

    // Con la pizarra abierta el atlas oculta su interfaz (body.wb-open): no hace falta
    // capturarla y html2canvas la dibuja sin estilos en ese estado.
    const wbOpen = idoc.body.classList.contains('wb-open');
    if (!wbOpen) {
      // Fondos transparentes con estilos en línea (un <style> nuevo rompe el clonado de html2canvas).
      const htmlEl = idoc.documentElement;
      const bodyEl = idoc.body;
      const stageEl = idoc.getElementById('stage');
      const prevHtmlBg = htmlEl.style.background;
      const prevBodyBg = bodyEl.style.background;
      const prevStageBg = stageEl ? stageEl.style.background : '';
      htmlEl.style.background = 'transparent';
      bodyEl.style.background = 'transparent';
      if (stageEl) stageEl.style.background = 'none';
      try {
        const uiCanvas = await html2canvas(idoc.body, {
          backgroundColor: null,
          scale: dpr,
          useCORS: true,
          allowTaint: false,
          logging: false,
          // No ignorar STYLE: html2canvas perdería todo el CSS del atlas.
          ignoreElements: (el) => el.tagName === 'CANVAS' || el.tagName === 'VIDEO',
        });
        ctx.drawImage(uiCanvas, 0, 0, W, H);
      } finally {
        htmlEl.style.background = prevHtmlBg;
        bodyEl.style.background = prevBodyBg;
        if (stageEl) stageEl.style.background = prevStageBg;
      }
    }
  }

  // 2. Pizarra (Excalidraw) del documento principal, con el filtro del tema oscuro.
  const excalidrawCanvases = Array.from(document.querySelectorAll('.excalidraw canvas')) as HTMLCanvasElement[];
  if (excalidrawCanvases.length > 0) {
    ctx.save();
    // ctx.filter no existe en Safari < 17; se ignora sin romper la captura.
    ctx.filter = 'invert(93%) hue-rotate(180deg)';
    excalidrawCanvases.forEach((c) => ctx.drawImage(c, 0, 0, W, H));
    ctx.restore();
  }

  // 3. Interfaz React propia, encima de todo.
  const rootEl = document.querySelector('.anatomy-root') as HTMLElement | null;
  const prevRootBg = rootEl ? rootEl.style.getPropertyValue('background-color') : '';
  const prevRootBgPriority = rootEl ? rootEl.style.getPropertyPriority('background-color') : '';
  if (rootEl) rootEl.style.setProperty('background-color', 'transparent', 'important');
  const originalOpacities = excalidrawCanvases.map((c) => c.style.opacity);
  excalidrawCanvases.forEach((c) => (c.style.opacity = '0'));
  try {
    const domCanvas = await html2canvas(rootEl ?? document.body, {
      useCORS: true,
      allowTaint: false,
      scale: dpr,
      backgroundColor: null,
      logging: false,
      // Excalidraw se excluye: su interfaz no se dibuja bien con html2canvas.
      // Sus trazos ya van en la capa anterior (canvas de Excalidraw).
      ignoreElements: (el) =>
        el.tagName === 'IFRAME' ||
        el.tagName === 'MODEL-VIEWER' ||
        !!(el as Element).closest?.('.excalidraw'),
    });
    ctx.drawImage(domCanvas, 0, 0, W, H);
  } finally {
    if (rootEl) {
      if (prevRootBg) rootEl.style.setProperty('background-color', prevRootBg, prevRootBgPriority);
      else rootEl.style.removeProperty('background-color');
    }
    excalidrawCanvases.forEach((c, i) => (c.style.opacity = originalOpacities[i]));
  }

  return finalCanvas.toDataURL('image/png');
}

/** Descarga la captura como archivo PNG. */
export async function downloadAnatomyPng(iframe: HTMLIFrameElement | null): Promise<void> {
  const dataUrl = await captureAnatomyPng(iframe);
  const link = document.createElement('a');
  link.download = `AIRSTARK_Captura_${Date.now()}.png`;
  link.href = dataUrl;
  link.click();
}
