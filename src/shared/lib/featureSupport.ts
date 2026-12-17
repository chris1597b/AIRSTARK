export interface BrowserFeatureSupport {
  camera: boolean;
  cameraReason: string | null;
  speechRecognition: boolean;
  mediaRecorder: boolean;
}

/**
 * Devuelve el motivo por el que la cámara no se puede usar, o null si está disponible.
 * Cubre contexto inseguro (HTTP en LAN), API ausente y bloqueo por Permissions-Policy
 * cuando la app se abre embebida dentro de otra aplicación (p. ej. eShare).
 */
export function getCameraBlockReason(): string | null {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return null;

  if (!window.isSecureContext) {
    return 'La cámara solo funciona en HTTPS o localhost. Abre AIRSTARK con https://';
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    return 'Este navegador no permite acceder a la cámara (getUserMedia no disponible).';
  }

  // Chromium expone document.featurePolicy; si un contenedor externo (eShare, iframe)
  // no delega "camera", la cámara queda bloqueada aunque la app la pida.
  const policy: any = (document as any).featurePolicy || (document as any).permissionsPolicy;
  if (policy && typeof policy.allowsFeature === 'function') {
    try {
      if (!policy.allowsFeature('camera')) {
        return 'La aplicación externa que contiene AIRSTARK (p. ej. eShare) bloquea la cámara. Debe abrir AIRSTARK en una pestaña propia o añadir allow="camera; microphone; display-capture" al iframe.';
      }
    } catch {
      /* allowsFeature puede lanzar en navegadores antiguos: ignorar */
    }
  }

  return null;
}

export function getFeatureSupport(): BrowserFeatureSupport {
  const cameraReason = getCameraBlockReason();
  return {
    camera: cameraReason === null,
    cameraReason,
    speechRecognition:
      !!(window as any).SpeechRecognition || !!(window as any).webkitSpeechRecognition,
    mediaRecorder: typeof MediaRecorder !== 'undefined',
  };
}
