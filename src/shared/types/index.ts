export type AsyncState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; data: T };

/** Módulos de la app. */
export enum AppMode {
  HOME = 'HOME',
  ANATOMY = 'ANATOMY',
  EVALUATION = 'EVALUATION',
}
