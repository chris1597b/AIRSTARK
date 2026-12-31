import type { OrganRoute, SimResult, SimValues } from '../../types.ts';
import { clamp, fmt, sample, solve, TINT } from '../../engine/math.ts';

const VCO2 = 230; // mL/min
const HB = 15; // g/dL
const DAV = 5; // diferencia arteriovenosa de O₂, mL/dL

/** Curva de disociación de la hemoglobina (Severinghaus, 1979). */
export const satO2 = (po2: number) => (po2 <= 0 ? 0 : 100 / (1 + 23400 / (po2 ** 3 + 150 * po2)));
const content = (po2: number) => (1.34 * HB * satO2(po2)) / 100 + 0.0031 * po2;

export function lung(v: SimValues) {
  const pb = 760 * Math.exp(-v.alt / 8400);
  const va = (v.fr * Math.max(v.vt - v.vd, 30)) / 1000;
  const paco2 = (0.863 * VCO2) / va;
  const pAo2 = Math.max(20, v.fio2 / 100 * (pb - 47) - paco2 / 0.8);
  const s = v.shunt / 100;
  const cc = content(pAo2);
  const ca = Math.max(1, cc - (DAV * s) / (1 - s));
  const pao2 = solve((p) => content(p) - ca, 1, 650);
  return { pb, va, paco2, pAo2, pao2, sat: satO2(pao2), aa: pAo2 - pao2 };
}

const NORMAL = { fr: 14, vt: 500, vd: 150, shunt: 3, fio2: 21, alt: 30 };

function compute(v: SimValues): SimResult {
  const r = lung(v);
  const reading: string[] = [`Ventilación alveolar: ${fmt(v.fr)} × (${fmt(v.vt)} − ${fmt(v.vd)}) mL = ${fmt(r.va, 1)} L/min, que fija la PaCO₂ en ${fmt(r.paco2)} mmHg.`,
    `Con presión barométrica de ${fmt(r.pb)} mmHg, el alvéolo tiene ${fmt(r.pAo2)} mmHg de O₂ y la arteria ${fmt(r.pao2)} mmHg.`];
  if (r.aa > 25) reading.push(`El gradiente alvéolo-arterial es de ${fmt(r.aa)} mmHg: el oxígeno llega al alvéolo, pero parte de la sangre no pasa por él.`);
  else if (r.sat < 92) reading.push('El gradiente alvéolo-arterial es normal: el pulmón intercambia bien, pero al alvéolo llega poco oxígeno.');
  if (r.paco2 > 45) reading.push('La PaCO₂ alta indica hipoventilación: aparece acidosis respiratoria.');
  return {
    outputs: [
      { id: 'pao2', label: 'PaO₂', unit: 'mmHg', value: r.pao2, digits: 0, normal: [80, 100] },
      { id: 'sat', label: 'SatO₂', unit: '%', value: r.sat, digits: 0, normal: [95, 100] },
      { id: 'paco2', label: 'PaCO₂', unit: 'mmHg', value: r.paco2, digits: 0, normal: [35, 45] },
      { id: 'aa', label: 'Gradiente A-a', unit: 'mmHg', value: r.aa, digits: 0, normal: [0, 20] },
    ],
    chart: {
      title: 'Curva de disociación de la hemoglobina',
      x: 'PO₂ (mmHg)', y: 'Saturación (%)', xRange: [0, 120], yRange: [0, 100],
      series: [{ label: 'Hemoglobina', points: sample(satO2, 0, 120, 60), tone: 'ref' }],
      bands: [{ from: 0, to: 60, label: 'Zona empinada', tone: 'bad' }],
      marker: { x: clamp(r.pao2, 0, 120), y: r.sat, label: `${fmt(r.pao2)} mmHg · ${fmt(r.sat)} %` },
    },
    reading,
    visual: {
      highlight: v.shunt > 12 ? ['Lóbulo inferior del pulmón derecho'] : ['@Pulmones'],
      tint: r.sat < 88 ? TINT.blue : v.shunt > 12 ? TINT.bad : r.sat < 94 || r.paco2 > 45 ? TINT.warn : TINT.ok,
      pulse: { bpm: v.fr, amp: clamp(v.vt / 500, 0.5, 1.8) * 0.06, kind: 'breath', targets: ['@Pulmones'] },
    },
  };
}

export const pulmon: OrganRoute = {
  id: 'pulmon',
  name: 'Pulmones',
  system: 'Respiratorio',
  hook: 'Dos pacientes saturan 85 %. ¿Por qué a uno le basta el oxígeno y al otro no?',
  show: ['@Pulmones', 'Bronquios', 'Tráquea'],
  frame: ['@Pulmones', 'Bronquios'],
  view: [0.2, 0.1, 1],
  match: { systems: ['res'] },
  structures: [
    { names: ['Tráquea'], label: 'Tráquea', fn: 'Conduce y calienta el aire. No intercambia gases: es espacio muerto.', path: 'Su obstrucción impide ventilar ambos pulmones: estridor e hipoxemia rápida.' },
    { names: ['Bronquios'], label: 'Bronquios', fn: 'Reparten el aire. El derecho es más ancho, corto y vertical.', path: 'Un cuerpo extraño suele ir al derecho. El broncoespasmo reduce el flujo espiratorio.' },
    { names: ['Lóbulo inferior del pulmón derecho'], label: 'Lóbulo inferior derecho', fn: 'Recibe más ventilación y mucha más perfusión por su posición baja.', path: 'Lleno de exudado, la sangre lo atraviesa sin oxigenarse: cortocircuito.' },
    { names: ['Lóbulo superior del pulmón derecho'], label: 'Lóbulo superior derecho', fn: 'Tiene una relación ventilación/perfusión alta y más oxígeno.', path: 'Zona típica de cavitación en la reactivación de la tuberculosis.' },
    { names: ['Lóbulo medio del pulmón derecho'], label: 'Lóbulo medio', fn: 'Contacta con el borde derecho del corazón.', path: 'Su consolidación borra el borde cardíaco derecho en la radiografía.' },
    { names: ['Lóbulo inferior del pulmón izquierdo'], label: 'Lóbulo inferior izquierdo', fn: 'Queda detrás del corazón en la radiografía frontal.', path: 'Una neumonía retrocardíaca pasa inadvertida si no se busca.' },
  ],
  sim: {
    title: 'Intercambio de gases',
    question: '¿Falla la ventilación, el oxígeno del aire o el paso a la sangre?',
    params: [
      { id: 'fr', label: 'Frecuencia respiratoria', unit: 'rpm', min: 6, max: 40, step: 1, help: 'El modelo 3D respira a este ritmo.' },
      { id: 'vt', label: 'Volumen corriente', unit: 'mL', min: 250, max: 800, step: 10, help: 'Aire que entra en cada respiración.' },
      { id: 'vd', label: 'Espacio muerto', unit: 'mL', min: 100, max: 300, step: 10, help: 'Aire que no participa en el intercambio.' },
      { id: 'shunt', label: 'Cortocircuito', unit: '%', min: 0, max: 45, step: 1, help: 'Sangre que atraviesa alvéolos sin aire.' },
      { id: 'fio2', label: 'Oxígeno inspirado', unit: '%', min: 21, max: 100, step: 1, help: 'Aire ambiente: 21 %.' },
      { id: 'alt', label: 'Altitud', unit: 'm', min: 0, max: 4500, step: 10, help: 'Chiclayo 30 m, Huancayo 3 250 m, Cerro de Pasco 4 330 m.' },
    ],
    scenarios: [
      { id: 'normal', label: 'Chiclayo, sano', values: NORMAL, setup: 'Adulto sano a nivel del mar.', mechanism: 'La ventilación elimina el CO₂ que se produce y casi toda la sangre pasa por alvéolos ventilados.' },
      {
        id: 'neumonia', label: 'Neumonía lobar', values: { fr: 26, vt: 420, vd: 160, shunt: 27, fio2: 21, alt: 30 },
        setup: 'El lóbulo inferior derecho está lleno de exudado. La sangre sigue pasando por él.',
        predict: {
          q: 'Si le damos oxígeno al 60 %, ¿cuánto mejorará la PaO₂?',
          options: [
            { t: 'Poco, menos de lo esperado', ok: true, why: 'La sangre del lóbulo consolidado nunca toca el oxígeno extra. Al mezclarse arrastra hacia abajo a toda la sangre arterial.' },
            { t: 'Se normalizará por completo', why: 'Eso ocurre cuando el problema es hipoventilación o altitud, no cortocircuito.' },
            { t: 'Empeorará', why: 'El oxígeno no empeora la PaO₂. Mejora algo, sobre todo por las zonas con aire parcial.' },
          ],
        },
        mechanism: 'Hipoxemia con gradiente alvéolo-arterial alto y PaCO₂ normal o baja, porque el paciente hiperventila las zonas sanas. Sube el oxígeno inspirado al 60 % y compruébalo.',
      },
      {
        id: 'altura', label: 'Viaje a Huancayo', values: { fr: 18, vt: 520, vd: 150, shunt: 3, fio2: 21, alt: 3250 },
        setup: 'Una estudiante de Chiclayo llega hoy a Huancayo, a 3 250 m. Sus pulmones están sanos.',
        predict: {
          q: '¿Cómo estará su gradiente alvéolo-arterial?',
          options: [
            { t: 'Normal', ok: true, why: 'El pulmón intercambia bien. Lo que baja es la presión barométrica, y con ella el oxígeno que llega al alvéolo.' },
            { t: 'Muy aumentado', why: 'Indicaría un problema de intercambio, como cortocircuito o alteración V/Q.' },
            { t: 'No se puede calcular en altura', why: 'La ecuación del gas alveolar usa la presión barométrica del lugar.' },
          ],
        },
        mechanism: 'La hipoxemia estimula los quimiorreceptores y la hiperventilación baja la PaCO₂. Los rangos normales de SatO₂ cambian con la altitud: no apliques en Huancayo el corte del nivel del mar.',
      },
      {
        id: 'hipoventilacion', label: 'Hipoventilación', values: { fr: 8, vt: 420, vd: 150, shunt: 3, fio2: 21, alt: 30 },
        setup: 'Paciente somnoliento tras una dosis alta de opioide. Respira 8 veces por minuto.',
        predict: {
          q: '¿Cuál es la causa directa de su hipoxemia?',
          options: [
            { t: 'El CO₂ acumulado desplaza al oxígeno en el alvéolo', ok: true, why: 'Por cada mmHg que sube la PaCO₂, la PO₂ alveolar baja algo más de 1 mmHg.' },
            { t: 'Sangre que atraviesa alvéolos sin aire', why: 'Ese mecanismo daría un gradiente alvéolo-arterial alto.' },
            { t: 'Menor presión barométrica', why: 'Está a nivel del mar.' },
          ],
        },
        mechanism: 'Gradiente normal con PaCO₂ alta. Lo que cura es ventilar: el oxígeno puede corregir la saturación y ocultar la retención de CO₂.',
      },
    ],
    compute,
    model: 'PACO₂ = 0,863 · VCO₂ / VA. PAO₂ = FiO₂ · (PB − 47) − PaCO₂/0,8. Cortocircuito por mezcla de contenidos. Curva de Severinghaus.',
    limits: 'Hemoglobina, metabolismo y pH fijos. Trata el pulmón como dos compartimentos, sin zonas V/Q intermedias.',
  },
  cases: [
    {
      id: 'pul-1', title: 'Fiebre y dolor torácico en una mujer de 68 años', level: 'Básico',
      vignette: 'Comerciante del mercado Moshoqueque, 68 años, diabética. Cuatro días de fiebre, escalofríos, tos con esputo herrumbroso y dolor en el costado derecho al respirar. Desde esta mañana su hija la nota confundida.',
      vitals: [{ k: 'PA', v: '102/64' }, { k: 'FC', v: '112', alert: true }, { k: 'FR', v: '31', alert: true }, { k: 'SatO₂', v: '87 %', alert: true }, { k: 'T°', v: '39,1', alert: true }],
      steps: [
        { id: 'a', kind: 'Estructura', reveal: 'Examen: matidez, vibraciones vocales aumentadas y soplo tubárico en la base derecha, por detrás.', q: 'Toca en el modelo el lóbulo que está consolidado.', tap: { names: ['Lóbulo inferior del pulmón derecho'], answer: 'Lóbulo inferior derecho', why: 'La base posterior derecha corresponde al lóbulo inferior. El sonido se transmite mejor por el pulmón sólido: por eso aumentan las vibraciones y aparece el soplo.' }, focus: ['Lóbulo inferior del pulmón derecho'] },
        { id: 'b', kind: 'Mecanismo', q: '¿Por qué tiene SatO₂ de 87 % si respira 31 veces por minuto?', options: [
          { t: 'Cortocircuito: la sangre atraviesa alvéolos llenos de exudado', ok: true, why: 'Hiperventilar las zonas sanas elimina CO₂, pero casi no añade oxígeno, porque esa sangre ya sale saturada.' },
          { t: 'Hipoventilación por fatiga', why: 'Con 31 rpm la ventilación es alta. Habría que preocuparse si la PaCO₂ empieza a subir.' },
          { t: 'Baja presión barométrica', why: 'Está en Chiclayo, a nivel del mar.' },
          { t: 'Obstrucción de una arteria pulmonar', why: 'La embolia aumenta el espacio muerto y no da consolidación con soplo tubárico.' },
        ], focus: ['Lóbulo inferior del pulmón derecho'], sim: 'neumonia' },
        { id: 'c', kind: 'Diagnóstico', reveal: 'Radiografía: opacidad homogénea con broncograma aéreo en la base derecha. Urea 52 mg/dL (BUN 24 mg/dL).', q: 'Calcula CURB-65: confusión, urea alta, FR ≥ 30, presión baja (PAS < 90 o PAD ≤ 60) y edad ≥ 65. ¿Cuánto suma?', options: [
          { t: '4 puntos: neumonía grave', ok: true, why: 'Confusión, BUN mayor de 19 mg/dL, FR 31 y edad 68. La presión 102/64 no puntúa. Con 3 a 5 puntos corresponde hospitalizar y valorar cuidados intensivos.' },
          { t: '5 puntos', why: 'La presión no cumple: la sistólica no es menor de 90 ni la diastólica llega a 60 o menos.' },
          { t: '2 puntos', why: 'Revisa la urea y la frecuencia respiratoria: ambas puntúan.' },
          { t: '1 punto: manejo ambulatorio', why: 'La edad sola ya da 1 punto y tiene otros tres criterios.' },
        ] },
        { id: 'd', kind: 'Estudios', q: 'En el Perú, además de hemocultivos y Gram, ¿qué estudio no debes olvidar en alguien diabético con tos y esputo?', options: [
          { t: 'Prueba molecular rápida o baciloscopía para tuberculosis', ok: true, why: 'La diabetes aumenta el riesgo y la carga de tuberculosis en el país es alta. Puede simular o acompañar a una neumonía bacteriana.' },
          { t: 'Espirometría', why: 'No se realiza en un cuadro agudo grave y no cambiaría la conducta.' },
          { t: 'Prueba de esfuerzo', why: 'No aporta y es riesgosa con hipoxemia.' },
          { t: 'Ninguno: el cuadro es típico', why: 'Un cuadro típico no excluye tuberculosis en un paciente con factores de riesgo.' },
        ], focus: ['Lóbulo superior del pulmón derecho'] },
        { id: 'e', kind: 'Manejo', q: '¿Cuál es la conducta inicial?', options: [
          { t: 'Hospitalizar, oxígeno, antibiótico endovenoso precoz y valoración por UCI', ok: true, why: 'Es grave por CURB-65 y por hipoxemia. En neumonía grave se combina un betalactámico con un macrólido o con una fluoroquinolona respiratoria.' },
          { t: 'Amoxicilina oral y control en 48 horas', why: 'Es una opción en pacientes ambulatorios de bajo riesgo.' },
          { t: 'Esperar el cultivo para elegir antibiótico', why: 'Retrasar el antibiótico empeora el pronóstico. El cultivo sirve para ajustar después.' },
          { t: 'Solo oxígeno a alto flujo', why: 'Mejora poco un cortocircuito y no trata la causa.' },
        ] },
      ],
      script: { dx: 'Neumonía adquirida en la comunidad, grave (CURB-65 = 4)', chain: ['Bacteria alcanza el lóbulo inferior derecho', 'Exudado llena los alvéolos', 'Perfusión sin ventilación: cortocircuito', 'Hipoxemia que responde poco al oxígeno', 'Taquipnea, confusión y sepsis'], pearl: 'En una persona mayor, la confusión aguda puede ser el primer signo de neumonía.' },
      source: 'Guía ATS/IDSA de neumonía adquirida en la comunidad, 2019. CURB-65: Lim y col., Thorax 2003.',
    },
  ],
  review: [
    { id: 'pul-r1', axis: 'Función', q: 'Hipoxemia con gradiente alvéolo-arterial normal y PaCO₂ alta indica…', options: [{ t: 'hipoventilación', ok: true, why: 'El CO₂ acumulado ocupa el lugar del oxígeno en el alvéolo. El intercambio está intacto.' }, { t: 'cortocircuito', why: 'Daría un gradiente alto.' }, { t: 'fibrosis pulmonar', why: 'Altera difusión y V/Q, con gradiente alto.' }] },
    { id: 'pul-r2', axis: 'Clínica', q: 'Una hipoxemia que casi no mejora con oxígeno al 60 % sugiere…', options: [{ t: 'cortocircuito', ok: true, why: 'La sangre que no pasa por alvéolos ventilados no recibe el oxígeno añadido.' }, { t: 'hipoventilación simple', why: 'Corrige bien la oxigenación con poco oxígeno.' }, { t: 'exposición a la altura', why: 'También corrige con oxígeno.' }], focus: ['Lóbulo inferior del pulmón derecho'] },
    { id: 'pul-r3', axis: 'Estructura', q: 'Un niño aspira un maní. ¿A dónde irá con mayor probabilidad y por qué?', options: [{ t: 'Al bronquio derecho, más ancho y vertical', ok: true, why: 'Su ángulo con la tráquea es menor.' }, { t: 'Al bronquio izquierdo, más largo', why: 'Es más largo, pero más estrecho y horizontal.' }, { t: 'A ambos por igual', why: 'La anatomía favorece el derecho.' }], focus: ['Bronquios'] },
    { id: 'pul-r4', axis: 'Función', q: 'Si se duplica la ventilación alveolar con el mismo metabolismo, la PaCO₂…', options: [{ t: 'baja a la mitad', ok: true, why: 'La PaCO₂ es inversamente proporcional a la ventilación alveolar.' }, { t: 'se duplica', why: 'Eso pasa si la ventilación baja a la mitad.' }, { t: 'no cambia', why: 'Es la variable que mejor refleja la ventilación alveolar.' }] },
    { id: 'pul-r5', axis: 'Clínica', q: 'Una consolidación borra el borde derecho del corazón en la radiografía. ¿Qué lóbulo es?', options: [{ t: 'Lóbulo medio', ok: true, why: 'Está en contacto con la aurícula derecha: es el signo de la silueta.' }, { t: 'Lóbulo inferior derecho', why: 'Borra el diafragma, no el borde cardíaco.' }, { t: 'Lóbulo superior derecho', why: 'Borra el borde del mediastino superior.' }], focus: ['Lóbulo medio del pulmón derecho'] },
  ],
};
