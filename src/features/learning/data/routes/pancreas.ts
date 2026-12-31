import type { OrganRoute, SimResult, SimValues } from '../../types.ts';
import { clamp, fmt, sample, TINT } from '../../engine/math.ts';

export function pancreas(v: SimValues) {
  const ins = (v.beta / 100) * (1 - v.deficit / 100);
  const efecto = ins * (v.sens / 100);
  const gluc = clamp(70 + 150 / (0.22 + efecto * 1.5) - 70, 70, 620);
  const cetonas = clamp((1 - ins) * 6.5 * (gluc > 180 ? 1 : 0.15), 0, 9);
  const ph = clamp(7.42 - cetonas * 0.035, 6.85, 7.45);
  const hco3 = clamp(25 - cetonas * 2.3, 3, 28);
  return { gluc, cetonas, ph, hco3, ins: ins * 100 };
}

const NORMAL = { beta: 100, deficit: 0, sens: 100 };

function compute(v: SimValues): SimResult {
  const r = pancreas(v);
  const reading = [`Insulina efectiva ${fmt(r.ins)} % sobre una sensibilidad de ${fmt(v.sens)} %: la glucosa se estabiliza en ${fmt(r.gluc)} mg/dL.`];
  if (r.cetonas >= 3) reading.push(`Sin insulina, la grasa se moviliza y el hígado fabrica cetonas: ${fmt(r.cetonas, 1)} mmol/L de betahidroxibutirato, con pH ${fmt(r.ph, 2)}.`);
  else if (v.sens < 60 && r.ins > 40) reading.push('Queda insulina suficiente para frenar la cetogénesis: hay hiperglucemia sin cetoacidosis.');
  if (r.gluc >= 126 && r.gluc < 200) reading.push('Glucosa en ayunas de 126 mg/dL o más cumple criterio diagnóstico de diabetes si se confirma.');
  return {
    outputs: [
      { id: 'gluc', label: 'Glucosa', unit: 'mg/dL', value: r.gluc, digits: 0, normal: [70, 99] },
      { id: 'cet', label: 'Betahidroxibutirato', unit: 'mmol/L', value: r.cetonas, digits: 1, normal: [0, 0.6] },
      { id: 'ph', label: 'pH arterial', unit: '', value: r.ph, digits: 2, normal: [7.35, 7.45] },
      { id: 'hco3', label: 'Bicarbonato', unit: 'mEq/L', value: r.hco3, digits: 0, normal: [22, 26] },
    ],
    chart: {
      title: 'Glucosa según la insulina efectiva',
      x: 'Insulina efectiva (%)', y: 'Glucosa (mg/dL)', xRange: [0, 100], yRange: [60, 620],
      series: [{ label: 'Curva', points: sample((x) => pancreas({ beta: x, deficit: 0, sens: v.sens }).gluc, 1, 100, 50), tone: 'main' }],
      bands: [{ from: 60, to: 99, label: 'Normal', tone: 'ok' }, { from: 126, to: 200, label: 'Diabetes', tone: 'warn' }, { from: 200, to: 620, label: 'Riesgo de cetoacidosis', tone: 'bad' }],
      marker: { x: clamp(r.ins * (v.sens / 100), 0, 100), y: r.gluc, label: `${fmt(r.gluc)} mg/dL` },
    },
    reading,
    visual: {
      highlight: ['Páncreas'],
      tint: r.cetonas >= 3 ? TINT.bad : r.gluc >= 126 ? TINT.warn : TINT.ok,
      pulse: { bpm: 12, amp: 0.015, kind: 'breath' },
    },
  };
}

export const pancreasRoute: OrganRoute = {
  id: 'pancreas',
  name: 'Páncreas',
  system: 'Digestivo y endocrino',
  hook: 'Dos pacientes con glucosa de 450. Uno llega caminando, el otro en coma. ¿Qué los separa?',
  show: ['Páncreas', 'Conducto pancreático (de Wirsung)', 'Duodeno', 'Estómago', 'Bazo', 'Vesícula biliar', 'Hígado', 'Arteria esplénica'],
  ghost: ['Estómago', 'Hígado'],
  frame: ['Páncreas', 'Duodeno'],
  match: { names: ['Páncreas', 'Conducto pancreático (de Wirsung)'], groups: ['Glándulas endocrinas'] },
  structures: [
    { names: ['Páncreas'], label: 'Páncreas', fn: 'Islotes que secretan insulina y glucagón, y acinos que producen enzimas digestivas.', path: 'Si faltan células beta hay diabetes; si las enzimas se activan dentro, pancreatitis.' },
    { names: ['Conducto pancreático (de Wirsung)'], label: 'Conducto de Wirsung', fn: 'Lleva el jugo pancreático al duodeno, junto al colédoco.', path: 'Un cálculo en la ampolla obstruye ambos: pancreatitis biliar.' },
    { names: ['Duodeno'], label: 'Duodeno', fn: 'Recibe enzimas y bicarbonato, y libera incretinas que potencian la insulina.', path: 'La inflamación pancreática vecina produce íleo y vómitos.' },
    { names: ['Bazo'], label: 'Bazo', fn: 'Vecino de la cola del páncreas; comparten la arteria esplénica.', path: 'Una pancreatitis grave puede trombosar la vena esplénica.' },
  ],
  sim: {
    title: 'Insulina, glucosa y cetonas',
    question: '¿Por qué hay hiperglucemia con cetonas en un caso y sin ellas en otro?',
    params: [
      { id: 'beta', label: 'Células beta funcionantes', unit: '%', min: 0, max: 100, step: 5, help: 'Capacidad de producir insulina.' },
      { id: 'deficit', label: 'Insulina omitida', unit: '%', min: 0, max: 100, step: 5, help: 'Dosis que el paciente dejó de aplicarse.' },
      { id: 'sens', label: 'Sensibilidad a la insulina', unit: '%', min: 10, max: 100, step: 5, help: 'Baja con obesidad, infección o estrés.' },
    ],
    scenarios: [
      { id: 'normal', label: 'Sano', values: NORMAL, setup: 'Metabolismo normal.', mechanism: 'La insulina mantiene la glucosa en rango y frena la liberación de grasa.' },
      {
        id: 'cad', label: 'Cetoacidosis diabética', values: { beta: 10, deficit: 90, sens: 55 },
        setup: 'Joven con diabetes tipo 1 que dejó la insulina por falta de dinero. Lleva dos días con vómitos.',
        predict: {
          q: 'Sin insulina, ¿qué hace el cuerpo para obtener energía y con qué consecuencia?',
          options: [
            { t: 'Libera grasa y el hígado la convierte en cetonas, que son ácidas', ok: true, why: 'Sin insulina la lipólisis se desinhibe. Los cuerpos cetónicos consumen bicarbonato y producen acidosis metabólica con anión gap alto.' },
            { t: 'Consume solo proteínas, sin cambio en el pH', why: 'Hay proteólisis, pero la acidosis la producen las cetonas.' },
            { t: 'Almacena glucógeno', why: 'Requiere insulina. Sin ella predomina la degradación.' },
          ],
        },
        mechanism: 'La respiración de Kussmaul elimina CO₂ para compensar. El consenso de 2024 define el cuadro por glucosa de 200 mg/dL o más (o diabetes conocida), cetonas en sangre de 3,0 mmol/L o más, y pH menor de 7,3 o bicarbonato menor de 18.',
      },
      {
        id: 'hhs', label: 'Hiperglucemia sin cetonas', values: { beta: 45, deficit: 0, sens: 18 },
        setup: 'Adulto mayor con diabetes tipo 2 e infección urinaria. Glucosa muy alta, sin aliento cetónico.',
        predict: {
          q: '¿Por qué no hace cetoacidosis si su glucosa es más alta?',
          options: [
            { t: 'Conserva insulina suficiente para frenar la producción de cetonas', ok: true, why: 'Basta muy poca insulina para inhibir la lipólisis, aunque no alcance para controlar la glucosa.' },
            { t: 'Porque es mayor y produce menos ácidos', why: 'La edad no protege por sí sola.' },
            { t: 'Porque la infección consume las cetonas', why: 'La infección es el desencadenante, no un consumidor de cetonas.' },
          ],
        },
        mechanism: 'Aquí el peligro es la deshidratación extrema por diuresis osmótica, con hiperosmolaridad y alteración del sensorio.',
      },
      {
        id: 'prediabetes', label: 'Resistencia a la insulina', values: { beta: 100, deficit: 0, sens: 42 },
        setup: 'Obesidad abdominal, sin síntomas. El páncreas todavía compensa.',
        predict: {
          q: '¿Qué pasará con el tiempo si no cambia nada?',
          options: [
            { t: 'Las células beta se agotarán y la glucosa subirá', ok: true, why: 'La diabetes tipo 2 aparece cuando la secreción ya no compensa la resistencia.' },
            { t: 'La sensibilidad se recuperará sola', why: 'Mejora con pérdida de peso y ejercicio, no por sí sola.' },
            { t: 'Hará cetoacidosis', why: 'Mientras haya insulina, la cetogénesis está frenada.' },
          ],
        },
        mechanism: 'Baja la sensibilidad y verás que, con células beta al 100 %, la glucosa ya sube: la reserva tiene un límite.',
      },
    ],
    compute,
    model: 'Estado estable: la glucosa es inversamente proporcional a la insulina efectiva (secreción × sensibilidad). Las cetonas aparecen cuando la insulina no alcanza a frenar la lipólisis.',
    limits: 'Didáctico y estático. No reproduce la cinética real ni sirve para calcular dosis.',
  },
  cases: [
    {
      id: 'pan-1', title: 'Vómitos y respiración profunda en una joven de 19 años', level: 'Intermedio',
      vignette: 'Estudiante de 19 años con diabetes tipo 1 desde los 12. Dejó de aplicarse la insulina hace tres días porque se le acabó. Hoy: dolor abdominal, vómitos, mucha sed y respiración profunda y rápida. Su aliento tiene olor afrutado.',
      vitals: [{ k: 'PA', v: '96/58', alert: true }, { k: 'FC', v: '126', alert: true }, { k: 'FR', v: '30', alert: true }, { k: 'SatO₂', v: '99 %' }, { k: 'T°', v: '36,8' }],
      steps: [
        { id: 'a', kind: 'Estructura', q: 'Toca el órgano cuya hormona falta.', tap: { names: ['Páncreas'], answer: 'Páncreas', why: 'En la diabetes tipo 1 las células beta de los islotes fueron destruidas por autoinmunidad. Sin insulina exógena no hay freno a la lipólisis.' }, focus: ['Páncreas'] },
        { id: 'b', kind: 'Mecanismo', reveal: 'Glucosa 468 mg/dL. Betahidroxibutirato 5,4 mmol/L. pH 7,12. Bicarbonato 8 mEq/L. Potasio sérico 5,4 mEq/L. Sodio 131 mEq/L.', q: '¿Por qué respira tan profundo?', options: [
          { t: 'Compensa la acidosis metabólica eliminando CO₂', ok: true, why: 'Es la respiración de Kussmaul. Al bajar la PaCO₂ sube el pH hacia lo normal.' },
          { t: 'Tiene neumonía', why: 'No hay fiebre ni hipoxemia; la saturación es 99 %.' },
          { t: 'Es ansiedad', why: 'La acidosis documentada explica el patrón.' },
          { t: 'Obstrucción de la vía aérea', why: 'Daría estridor y dificultad, no respiración profunda y regular.' },
        ], focus: ['Páncreas'], sim: 'cad' },
        { id: 'c', kind: 'Diagnóstico', q: 'Con esos valores, ¿el diagnóstico es?', options: [
          { t: 'Cetoacidosis diabética', ok: true, why: 'Cumple los tres componentes del consenso de 2024: glucosa de 200 mg/dL o más con diabetes conocida, cetonas de 3,0 mmol/L o más y pH menor de 7,3 con bicarbonato menor de 18.' },
          { t: 'Estado hiperosmolar hiperglucémico', why: 'Cursa sin cetoacidosis significativa y con osmolaridad muy alta.' },
          { t: 'Acidosis láctica', why: 'Habría hipoperfusión marcada y lactato alto, sin cetonas tan elevadas.' },
          { t: 'Intoxicación por salicilatos', why: 'Daría alcalosis respiratoria con acidosis metabólica y acúfenos.' },
        ] },
        { id: 'd', kind: 'Manejo', q: 'El potasio sérico es 5,4 mEq/L. ¿Cuál es el orden correcto de tratamiento?', options: [
          { t: 'Suero fisiológico primero, verificar el potasio y recién entonces iniciar insulina', ok: true, why: 'La insulina mete potasio a la célula. Si el potasio es menor de 3,5 mEq/L se repone antes de empezar la insulina, porque el déficit corporal total es grande aunque el valor en sangre parezca alto.' },
          { t: 'Bolo de insulina de inmediato, antes del suero', why: 'Agrava la hipovolemia y puede precipitar hipopotasemia peligrosa.' },
          { t: 'Bicarbonato endovenoso de entrada', why: 'No se usa de rutina; se reserva para acidosis extrema.' },
          { t: 'Solo suero glucosado', why: 'Empeora la hiperglucemia. La glucosa se añade después, cuando desciende, para seguir infundiendo insulina.' },
        ], focus: ['Páncreas'] },
        { id: 'e', kind: 'Estudios', q: '¿Qué más buscas aunque no haya fiebre?', options: [
          { t: 'El desencadenante: infección, infarto, embarazo o falta de adherencia', ok: true, why: 'Aquí es evidente, pero siempre se busca: tratar solo la cetoacidosis y no la causa lleva a recaída.' },
          { t: 'Nada más: el diagnóstico está hecho', why: 'El diagnóstico no es el final del razonamiento.' },
          { t: 'Tomografía cerebral de rutina', why: 'Se reserva si hay deterioro neurológico, sobre todo en niños por riesgo de edema cerebral.' },
          { t: 'Colonoscopia', why: 'El dolor abdominal de la cetoacidosis cede al corregirla.' },
        ] },
      ],
      script: { dx: 'Cetoacidosis diabética por omisión de insulina', chain: ['Sin insulina', 'Lipólisis desinhibida', 'El hígado produce cuerpos cetónicos', 'Acidosis metabólica con anión gap alto', 'Kussmaul, deshidratación y dolor abdominal'], pearl: 'El potasio sérico engaña: puede estar alto mientras el déficit corporal total es grande. Mídelo antes de iniciar la insulina.' },
      source: 'Consenso internacional sobre hiperglucemia aguda, 2024. Criterios diagnósticos de diabetes: ADA, Standards of Care.',
    },
  ],
  review: [
    { id: 'pan-r1', axis: 'Función', q: 'La insulina frena la cetogénesis porque…', options: [{ t: 'inhibe la lipólisis y limita el sustrato del hígado', ok: true, why: 'Basta muy poca insulina para ese efecto: por eso en la tipo 2 hay hiperglucemia sin cetoacidosis.' }, { t: 'neutraliza las cetonas en sangre', why: 'No actúa como un amortiguador.' }, { t: 'aumenta la eliminación renal', why: 'No es su mecanismo.' }] },
    { id: 'pan-r2', axis: 'Clínica', q: 'En cetoacidosis con potasio de 3,2 mEq/L, lo correcto es…', options: [{ t: 'reponer potasio antes de iniciar la insulina', ok: true, why: 'La insulina lo desplaza al interior de la célula y puede causar arritmia.' }, { t: 'iniciar insulina de inmediato', why: 'Es el error clásico.' }, { t: 'administrar bicarbonato', why: 'No corrige el potasio y lo baja aún más.' }] },
    { id: 'pan-r3', axis: 'Función', q: 'La respiración de Kussmaul aparece para…', options: [{ t: 'eliminar CO₂ y compensar la acidosis', ok: true, why: 'Es la compensación respiratoria de una acidosis metabólica.' }, { t: 'eliminar cetonas por el aliento', why: 'La acetona da el olor, pero el objetivo es el CO₂.' }, { t: 'mejorar la oxigenación', why: 'La saturación suele ser normal.' }] },
    { id: 'pan-r4', axis: 'Clínica', q: 'Un cálculo impactado en la ampolla de Vater puede causar pancreatitis porque…', options: [{ t: 'obstruye el conducto pancreático junto al colédoco', ok: true, why: 'Las enzimas se activan dentro de la glándula.' }, { t: 'infecta el páncreas directamente', why: 'La infección es una complicación tardía.' }, { t: 'destruye los islotes', why: 'El daño inicial es del tejido exocrino.' }], focus: ['Conducto pancreático (de Wirsung)'] },
    { id: 'pan-r5', axis: 'Estructura', q: 'La cola del páncreas se relaciona con…', options: [{ t: 'el hilio del bazo', ok: true, why: 'Por eso una esplenectomía puede lesionarla.' }, { t: 'el riñón derecho', why: 'La cabeza se relaciona con el lado derecho, abrazada por el duodeno.' }, { t: 'el ciego', why: 'Está muy por debajo.' }], focus: ['Bazo', 'Páncreas'] },
  ],
};
