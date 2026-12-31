import type { OrganRoute, SimResult, SimValues } from '../../types.ts';
import { clamp, fmt, sample, TINT } from '../../engine/math.ts';

/** Actividad de la pepsina: máxima cerca de pH 2 y nula por encima de 6. */
export const pepsin = (ph: number) => clamp(100 * Math.exp(-((ph - 2) ** 2) / 2.2) * (ph > 6 ? 0 : 1), 0, 100);

export function stomach(v: SimValues) {
  const acido = (v.pariet / 100) * (1 - v.ibp / 100);
  const ph = clamp(7.4 - 5.6 * Math.pow(Math.max(0.001, acido), 0.38), 1, 7);
  const defensa = (v.moco / 100) * (1 - 0.55 * (v.aine / 100)) * (1 - 0.4 * (v.hp / 100));
  const agresion = pepsin(ph) / 100 + 0.5 * (v.hp / 100) + 0.35 * (v.aine / 100);
  const riesgo = clamp((agresion / Math.max(0.12, defensa)) * 22, 0, 100);
  return { ph, pepsina: pepsin(ph), defensa: defensa * 100, riesgo };
}

const NORMAL = { pariet: 100, ibp: 0, moco: 100, aine: 0, hp: 0 };

function compute(v: SimValues): SimResult {
  const r = stomach(v);
  const reading = [`Con ${fmt(v.pariet)} % de células parietales y ${fmt(v.ibp)} % de bloqueo, el pH es ${fmt(r.ph, 1)} y la pepsina trabaja al ${fmt(r.pepsina)} %.`];
  if (v.aine > 0) reading.push('El antiinflamatorio bloquea la COX-1: menos prostaglandinas, menos moco y bicarbonato. La barrera cede aunque el ácido no aumente.');
  if (v.hp > 0) reading.push('Helicobacter pylori inflama la mucosa y altera la regulación del ácido.');
  if (r.ph > 4) reading.push('Por encima de pH 4 la pepsina casi no actúa y el coágulo se estabiliza: ese es el objetivo del inhibidor de bomba en una hemorragia.');
  return {
    outputs: [
      { id: 'ph', label: 'pH gástrico', unit: '', value: r.ph, digits: 1, normal: [1.5, 3.5] },
      { id: 'pep', label: 'Actividad de pepsina', unit: '%', value: r.pepsina, digits: 0, normal: [60, 100] },
      { id: 'def', label: 'Barrera mucosa', unit: '%', value: r.defensa, digits: 0, normal: [80, 100] },
      { id: 'risk', label: 'Riesgo de úlcera', unit: '%', value: r.riesgo, digits: 0, normal: [0, 25], normalText: 'Índice didáctico' },
    ],
    chart: {
      title: 'Actividad de la pepsina según el pH',
      x: 'pH', y: 'Actividad (%)', xRange: [1, 7], yRange: [0, 100],
      series: [{ label: 'Pepsina', points: sample(pepsin, 1, 7, 50), tone: 'ref' }],
      bands: [{ from: 4, to: 7, label: 'pH > 4: la pepsina se inactiva', tone: 'ok' }],
      marker: { x: r.ph, y: r.pepsina, label: `pH ${fmt(r.ph, 1)}` },
    },
    reading,
    visual: {
      highlight: r.riesgo > 45 ? ['Estómago', 'Duodeno'] : ['Estómago'],
      tint: r.riesgo > 60 ? TINT.bad : r.riesgo > 35 ? TINT.warn : TINT.ok,
      pulse: { bpm: 12, amp: 0.02, kind: 'breath', targets: ['Estómago'] },
    },
  };
}

export const estomago: OrganRoute = {
  id: 'estomago',
  name: 'Estómago y duodeno',
  system: 'Digestivo',
  hook: 'El estómago fabrica ácido capaz de disolver carne. ¿Por qué no se digiere a sí mismo?',
  show: ['Estómago', 'Duodeno', 'Esófago', 'Hígado', 'Páncreas', 'Vesícula biliar', 'Arteria gástrica izquierda', 'Tronco celíaco'],
  ghost: ['Hígado'],
  frame: ['Estómago', 'Duodeno'],
  match: { names: ['Estómago', 'Duodeno', 'Esófago', 'Arteria gástrica izquierda'], groups: ['Tubo digestivo'] },
  structures: [
    { names: ['Estómago'], label: 'Estómago', fn: 'Sus células parietales secretan ácido y el moco con bicarbonato protege la pared.', path: 'Si la agresión supera a la defensa aparece la úlcera; su base puede erosionar una arteria.' },
    { names: ['Duodeno'], label: 'Duodeno', fn: 'Recibe el quimo ácido, la bilis y el jugo pancreático, y neutraliza el ácido.', path: 'Es la localización más frecuente de úlcera péptica, sobre todo en el bulbo.' },
    { names: ['Arteria gástrica izquierda'], label: 'Arteria gástrica izquierda', fn: 'Irriga la curvatura menor.', path: 'Una úlcera profunda en la curvatura menor puede erosionarla y sangrar.' },
    { names: ['Esófago'], label: 'Esófago', fn: 'El esfínter inferior impide el reflujo del contenido ácido.', path: 'Si se relaja de más: pirosis y, con el tiempo, esofagitis.' },
    { names: ['Páncreas'], label: 'Páncreas', fn: 'Aporta bicarbonato que neutraliza el ácido al entrar al duodeno.', path: 'Una úlcera de la pared posterior puede penetrar hacia él.' },
  ],
  sim: {
    title: 'Ácido y defensa',
    question: '¿La úlcera es por exceso de ácido o por falta de defensa?',
    params: [
      { id: 'pariet', label: 'Células parietales activas', unit: '%', min: 20, max: 160, step: 5, help: 'Producción de ácido.' },
      { id: 'ibp', label: 'Bloqueo por inhibidor de bomba', unit: '%', min: 0, max: 95, step: 5, help: 'Bloquea la bomba de protones.' },
      { id: 'moco', label: 'Moco y bicarbonato', unit: '%', min: 20, max: 100, step: 5, help: 'Barrera que protege la pared.' },
      { id: 'aine', label: 'Antiinflamatorio', unit: '%', min: 0, max: 100, step: 5, help: 'Bloquea las prostaglandinas que mantienen la barrera.' },
      { id: 'hp', label: 'Helicobacter pylori', unit: '%', min: 0, max: 100, step: 5, help: 'Carga de la infección.' },
    ],
    scenarios: [
      { id: 'normal', label: 'Estómago sano', values: NORMAL, setup: 'Sin infección ni fármacos.', mechanism: 'Hay ácido suficiente para digerir, y el moco con bicarbonato mantiene la pared a un pH casi neutro.' },
      {
        id: 'aine', label: 'Antiinflamatorio crónico', values: { pariet: 100, ibp: 0, moco: 55, aine: 85, hp: 0 },
        setup: 'Toma diclofenaco a diario por dolor articular. El ácido es el de siempre.',
        predict: {
          q: 'Si el ácido no aumentó, ¿por qué aparece la úlcera?',
          options: [
            { t: 'Cayó la defensa: sin prostaglandinas hay menos moco y bicarbonato', ok: true, why: 'La úlcera surge del desequilibrio. Baja el lado de la defensa y el mismo ácido de siempre se vuelve dañino.' },
            { t: 'El antiinflamatorio aumenta la producción de ácido', why: 'No la aumenta: daña la barrera y además irrita de forma directa.' },
            { t: 'El antiinflamatorio activa la pepsina', why: 'La pepsina depende del pH, que no cambia.' },
          ],
        },
        mechanism: 'Por eso se añade un inhibidor de bomba a quien toma antiinflamatorios con factores de riesgo: no corrige la barrera, pero reduce la agresión.',
      },
      {
        id: 'hp', label: 'Infección por H. pylori', values: { pariet: 125, ibp: 0, moco: 60, aine: 0, hp: 85 },
        setup: 'Infección crónica del antro. En el Perú la prevalencia es alta.',
        predict: {
          q: '¿Qué dos cosas hace esta bacteria a la vez?',
          options: [
            { t: 'Daña la barrera e inflama, y altera la regulación del ácido', ok: true, why: 'Golpea los dos lados de la balanza. Por eso erradicarla cura la úlcera y evita que recurra.' },
            { t: 'Solo neutraliza el ácido con ureasa', why: 'La ureasa la protege a ella, no al estómago.' },
            { t: 'Solo produce sangrado', why: 'El sangrado es una complicación de la úlcera, no el mecanismo.' },
          ],
        },
        mechanism: 'También es un factor de riesgo de cáncer gástrico, la primera causa de muerte por cáncer en el Perú.',
      },
      {
        id: 'ibp', label: 'Con inhibidor de bomba', values: { pariet: 100, ibp: 85, moco: 70, aine: 60, hp: 0 },
        setup: 'El mismo paciente con antiinflamatorio, ahora con omeprazol.',
        predict: {
          q: 'En un sangrado digestivo alto, ¿por qué ayuda subir el pH?',
          options: [
            { t: 'Por encima de pH 4 la pepsina se inactiva y el coágulo se mantiene', ok: true, why: 'El coágulo se disuelve en medio muy ácido. Estabilizarlo reduce el resangrado.' },
            { t: 'El ácido es el que provoca la hemorragia', why: 'La hemorragia viene de la arteria erosionada en la base de la úlcera.' },
            { t: 'Porque cicatriza la arteria', why: 'No cierra el vaso: eso lo hace la endoscopia.' },
          ],
        },
        mechanism: 'La defensa sigue baja mientras continúe el antiinflamatorio: el tratamiento completo incluye retirarlo si se puede.',
      },
    ],
    compute,
    model: 'pH como función decreciente de la secreción ácida. Pepsina: campana centrada en pH 2, nula sobre pH 6. El índice de riesgo es didáctico, no clínico.',
    limits: 'No es un modelo de secreción real ni predice riesgo en un paciente. Enseña la balanza agresión-defensa.',
  },
  cases: [
    {
      id: 'est-1', title: 'Heces negras y mareo en un varón de 58 años', level: 'Intermedio',
      vignette: 'Obrero de construcción de José Leonardo Ortiz, 58 años. Dos meses con ardor en el epigastrio que calma al comer. Toma naproxeno por lumbalgia. Hace dos días tiene heces negras, pegajosas y de olor fétido; hoy se mareó al levantarse.',
      vitals: [{ k: 'PA', v: '98/60', alert: true }, { k: 'FC', v: '110', alert: true }, { k: 'FR', v: '20' }, { k: 'SatO₂', v: '98 %' }, { k: 'T°', v: '36,5' }],
      steps: [
        { id: 'a', kind: 'Estructura', q: 'El ardor calma al comer: eso orienta al bulbo duodenal. Tócalo en el modelo.', tap: { names: ['Duodeno'], answer: 'Duodeno', why: 'En la úlcera duodenal el dolor aparece con el estómago vacío y mejora al comer, porque el alimento amortigua el ácido. En la gástrica suele empeorar al comer.' }, focus: ['Duodeno'] },
        { id: 'b', kind: 'Mecanismo', q: '¿Por qué las heces son negras y no rojas?', options: [
          { t: 'La hemoglobina se degrada con el ácido y las bacterias durante el tránsito', ok: true, why: 'Es melena: indica sangrado alto o lento. Basta con unos 50 mL para que aparezca.' },
          { t: 'El sangrado es del colon derecho', why: 'Daría sangre más roja o marrón y no explicaría el ardor epigástrico.' },
          { t: 'Es bilis en exceso', why: 'La bilis da heces verdosas, no negras y pegajosas.' },
          { t: 'Es hierro de la dieta', why: 'El hierro oral oscurece las heces, pero no causa mareo ni taquicardia.' },
        ], focus: ['Estómago', 'Duodeno'], sim: 'aine' },
        { id: 'c', kind: 'Diagnóstico', reveal: 'Hemoglobina 8,4 g/dL. Urea 78 mg/dL. Creatinina 0,9 mg/dL.', q: 'La urea está alta con creatinina normal. ¿Qué indica?', options: [
          { t: 'Sangre digerida y absorbida como proteína, más hipoperfusión', ok: true, why: 'Es un dato típico de hemorragia digestiva alta y uno de los componentes del puntaje de Glasgow-Blatchford.' },
          { t: 'Insuficiencia renal aguda', why: 'La creatinina es normal.' },
          { t: 'Deshidratación aislada', why: 'Contribuye, pero no explica un cociente tan desproporcionado.' },
          { t: 'Error de laboratorio', why: 'Es un hallazgo esperado en este cuadro.' },
        ] },
        { id: 'd', kind: 'Manejo', q: '¿Qué haces antes de la endoscopia?', options: [
          { t: 'Dos vías gruesas, reposición, pruebas cruzadas, inhibidor de bomba endovenoso y transfusión restrictiva', ok: true, why: 'El umbral para transfundir es 7 g/dL en la mayoría. La endoscopia se realiza dentro de las primeras 24 horas.' },
          { t: 'Endoscopia inmediata sin reanimar', why: 'Primero se estabiliza.' },
          { t: 'Transfundir hasta 11 g/dL', why: 'La estrategia liberal no mejora los resultados en el sangrado no varicoso.' },
          { t: 'Alta con omeprazol oral', why: 'Tiene hipotensión, taquicardia y anemia: necesita hospitalizarse.' },
        ] },
        { id: 'e', kind: 'Estudios', reveal: 'Endoscopia: úlcera en el bulbo duodenal con vaso visible, tratada con hemostasia.', q: 'Antes del alta, ¿qué no debe faltar?', options: [
          { t: 'Buscar H. pylori, tratarlo si está presente y retirar el naproxeno', ok: true, why: 'Sin erradicar la bacteria y sin quitar el antiinflamatorio, la úlcera reaparece. Una prueba negativa durante el sangrado debe repetirse después.' },
          { t: 'Solo omeprazol de por vida', why: 'Reduce el ácido, pero deja las dos causas en pie.' },
          { t: 'Dieta blanda y leche', why: 'La leche estimula la secreción de ácido por rebote.' },
          { t: 'Cambiar naproxeno por ibuprofeno', why: 'Comparten el mecanismo de daño.' },
        ], focus: ['Estómago'] },
      ],
      script: { dx: 'Hemorragia digestiva alta por úlcera duodenal asociada a antiinflamatorios', chain: ['Antiinflamatorio bloquea prostaglandinas', 'Menos moco y bicarbonato', 'El ácido habitual vence la barrera', 'Úlcera que erosiona un vaso', 'Melena y anemia aguda'], pearl: 'Urea alta con creatinina normal, en un paciente con melena, orienta a sangrado digestivo alto.' },
      source: 'Guía ACG 2021 de hemorragia digestiva alta no varicosa.',
    },
  ],
  review: [
    { id: 'est-r1', axis: 'Función', q: 'El inhibidor de bomba ayuda en el sangrado por úlcera porque…', options: [{ t: 'sube el pH e inactiva la pepsina, y el coágulo se mantiene', ok: true, why: 'Por encima de pH 4 la pepsina pierde actividad.' }, { t: 'contrae la arteria sangrante', why: 'No tiene efecto vascular directo.' }, { t: 'erradica H. pylori', why: 'Forma parte del esquema, pero se necesitan antibióticos.' }] },
    { id: 'est-r2', axis: 'Clínica', q: 'Dolor epigástrico que mejora al comer orienta a úlcera…', options: [{ t: 'duodenal', ok: true, why: 'El alimento amortigua el ácido que llega al bulbo.' }, { t: 'gástrica', why: 'Suele empeorar con la comida.' }, { t: 'esofágica', why: 'Se manifiesta como pirosis y dolor al tragar.' }], focus: ['Duodeno'] },
    { id: 'est-r3', axis: 'Función', q: 'El antiinflamatorio daña la mucosa sobre todo porque…', options: [{ t: 'bloquea las prostaglandinas que sostienen moco y bicarbonato', ok: true, why: 'Es inhibición de la COX-1: cae la defensa, no sube el ácido.' }, { t: 'aumenta la secreción de ácido', why: 'No es su mecanismo principal.' }, { t: 'infecta el estómago', why: 'La infección corresponde a H. pylori.' }] },
    { id: 'est-r4', axis: 'Clínica', q: 'En el Perú, erradicar H. pylori importa además porque…', options: [{ t: 'es factor de riesgo de cáncer gástrico, primera causa de muerte por cáncer en el país', ok: true, why: 'La prevalencia local es alta.' }, { t: 'previene la apendicitis', why: 'No guarda relación.' }, { t: 'reduce la presión portal', why: 'Depende del hígado.' }], focus: ['Estómago'] },
    { id: 'est-r5', axis: 'Estructura', q: 'Una úlcera que sangra de forma masiva en la pared posterior del bulbo suele erosionar…', options: [{ t: 'la arteria gastroduodenal', ok: true, why: 'Corre justo por detrás del bulbo duodenal.' }, { t: 'la vena porta', why: 'Está más posterior y su sangrado sería venoso.' }, { t: 'la arteria esplénica', why: 'Irriga el bazo, por detrás del estómago.' }] },
  ],
};
