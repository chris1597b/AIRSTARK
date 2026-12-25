/**
 * Módulo de Anatomía, al costado de Explorar.
 *
 * - Módulo aislado del store, del corazón y del quiz.
 * - Visor 3D con el modelo de BodyParts3D y activar/ocultar por ID de concepto FMA.
 * - Ficha anatómica basada en datos de texto de BodyParts3D.
 */

export { AnatomyModule } from './AnatomyModule.tsx';
export { AnatomyPanel } from './components/AnatomyPanel.tsx';
export { AnatomyTopBar } from './components/AnatomyTopBar.tsx';
export { AnatomyViewer, ANATOMY_MODEL_SRC } from './components/AnatomyViewer.tsx';
export { AnatomyWhiteboard } from './components/AnatomyWhiteboard.tsx';
export { BODY_PARTS_3D_SAMPLE } from './data/bodyParts3d.ts';
export type { BodyParts3dPartMetadata } from './data/bodyParts3d.ts';
export { BODY_PARTS_3D_SOURCE } from './data/bodyParts3dMetadata.ts';
