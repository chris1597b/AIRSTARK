/**
 * Ruta integrada por órgano: Estructura → Función → Clínica → Repaso.
 *
 * Un solo archivo de datos por órgano describe las cuatro etapas. Los nombres de
 * estructura son los del atlas (`public/anatomy/data/anatomia.js`); un nombre con
 * «@» delante designa un grupo completo del atlas.
 */

export type OrganId =
  | 'corazon' | 'pulmon' | 'higado' | 'rinon' | 'estomago'
  | 'pancreas' | 'encefalo' | 'apendice' | 'hombro';

export type Stage = 'estructura' | 'simulacion' | 'caso' | 'repaso';

export interface RouteStructure {
  /** Nombres en el atlas que cuentan como esta estructura. */
  names: string[];
  label: string;
  /** Qué hace (fisiología, una frase). */
  fn: string;
  /** Qué ocurre cuando falla (patología, una frase). */
  path: string;
}

export interface Option {
  t: string;
  ok?: boolean;
  why: string;
}

/* ── Simulación ── */

export type SimValues = Record<string, number>;

export interface SimParam {
  id: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  /** Texto corto que dice qué representa y dónde ocurre. */
  help: string;
  digits?: number;
}

export interface SimOutput {
  id: string;
  label: string;
  unit: string;
  value: number;
  digits: number;
  normal: [number, number];
  /** Texto del rango de referencia si no conviene mostrar los números tal cual. */
  normalText?: string;
}

export interface SimSeries {
  label: string;
  points: [number, number][];
  tone: 'main' | 'alt' | 'ref';
  closed?: boolean;
}

export interface SimChart {
  title: string;
  x: string;
  y: string;
  xRange: [number, number];
  yRange: [number, number];
  series: SimSeries[];
  /** Punto que representa el estado actual. */
  marker?: { x: number; y: number; label: string };
  bands?: { from: number; to: number; label: string; tone: 'ok' | 'warn' | 'bad' }[];
}

export interface SimResult {
  outputs: SimOutput[];
  chart: SimChart;
  /** Cadena causal explicada con los valores actuales. */
  reading: string[];
  /** Cómo se ve el órgano en 3D con estos valores. */
  visual: {
    highlight: string[];
    tint: string;
    pulse?: { bpm: number; amp: number; kind: 'beat' | 'breath'; targets?: string[] };
  };
}

export interface SimScenario {
  id: string;
  label: string;
  values: SimValues;
  /** Contexto que lee el estudiante antes de predecir. */
  setup: string;
  predict?: { q: string; options: Option[] };
  /** Mecanismo tras ver el resultado. */
  mechanism: string;
}

export interface Simulation {
  title: string;
  question: string;
  params: SimParam[];
  scenarios: SimScenario[];
  compute: (v: SimValues) => SimResult;
  model: string;
  limits: string;
}

/* ── Casos clínicos ── */

export interface CaseStep {
  id: string;
  kind: 'Estructura' | 'Mecanismo' | 'Diagnóstico' | 'Estudios' | 'Manejo';
  /** Datos nuevos que aparecen al llegar a este paso. */
  reveal?: string;
  q: string;
  /** Paso de respuesta en el modelo 3D. */
  tap?: { names: string[]; answer: string; why: string };
  options?: Option[];
  /** Estructuras que se resaltan al dar la explicación. */
  focus?: string[];
  /** Escenario del simulador que demuestra este mecanismo. */
  sim?: string;
}

export interface ClinicalCase {
  id: string;
  /** Título neutro: no adelanta el diagnóstico. */
  title: string;
  level: 'Básico' | 'Intermedio' | 'Avanzado';
  vignette: string;
  vitals: { k: string; v: string; alert?: boolean }[];
  steps: CaseStep[];
  /** Guion de enfermedad: se muestra al cerrar el caso. */
  script: { dx: string; chain: string[]; pearl: string };
  source: string;
}

/* ── Repaso ── */

export interface ReviewQuestion {
  id: string;
  axis: 'Función' | 'Clínica' | 'Estructura';
  q: string;
  options: Option[];
  focus?: string[];
}

export interface OrganRoute {
  id: OrganId;
  name: string;
  system: string;
  /** Pregunta que abre la ruta. */
  hook: string;
  /** Qué piezas del atlas se muestran en la estación. */
  show: string[];
  /** Piezas translúcidas para dejar ver las internas. */
  ghost?: string[];
  /** Piezas usadas para encuadrar la cámara (por defecto, todas). */
  frame?: string[];
  view?: [number, number, number];
  /** Sistemas o grupos del atlas que abren esta ruta. */
  match: { names?: string[]; groups?: string[]; systems?: string[] };
  structures: RouteStructure[];
  sim: Simulation;
  cases: ClinicalCase[];
  review: ReviewQuestion[];
}

/** Pieza que envía el atlas al elegirla. */
export interface AtlasPart {
  id: string;
  name: string;
  group: string;
  sys: string;
  side: string;
}

/** Configuración que recibe el atlas en modo ruta. */
export interface AtlasLearnConfig {
  key: string;
  show: string[];
  ghost?: string[];
  frame?: string[];
  highlight?: string[];
  tint?: string;
  view?: [number, number, number];
  pulse?: { bpm: number; amp: number; kind: 'beat' | 'breath'; targets?: string[] };
  inset?: { left?: number; right?: number; top?: number; bottom?: number };
  hideNames?: boolean;
  clearSelection?: boolean;
  refocus?: boolean;
}
