import type { OrganRoute, SimResult, SimValues } from '../../types.ts';
import { fmt, sample, TINT } from '../../engine/math.ts';

export function liver(v: SimValues) {
  const gpvh = 4 * v.res * v.flujo;
  const f = v.func / 100;
  const bi = (0.6 * v.prod) / Math.max(0.15, f);
  const bd = (0.2 * v.prod) / Math.max(0.025, v.via / 100);
  return { gpvh, alb: 1.8 + 2.4 * f, inr: 1 + 1.6 * Math.pow(1 - f, 1.5), bi, bd };
}

const NORMAL = { res: 1, flujo: 1, func: 100, via: 100, prod: 1 };

function compute(v: SimValues): SimResult {
  const r = liver(v);
  const reading = [`Presión = flujo × resistencia: ${fmt(v.flujo, 1)} × ${fmt(v.res, 1)} veces lo normal da un gradiente portal de ${fmt(r.gpvh)} mmHg.`];
  if (r.gpvh >= 12) reading.push('Con 12 mmHg o más, las várices esofágicas pueden romperse.');
  else if (r.gpvh >= 10) reading.push('Desde 10 mmHg la hipertensión portal es clínicamente significativa: aparecen várices y ascitis.');
  if (r.alb < 3.5) reading.push(`Con menos hepatocitos útiles, la albúmina baja a ${fmt(r.alb, 1)} g/dL y el INR sube a ${fmt(r.inr, 1)}.`);
  if (r.bd > 1 && r.bd > r.bi) reading.push('La bilirrubina se conjuga pero no sale: predomina la directa, con coluria y acolia.');
  else if (r.bi > 1.2) reading.push('Predomina la bilirrubina indirecta: llega más de la que el hígado puede conjugar.');
  const obst = v.via < 40;
  return {
    outputs: [
      { id: 'gpvh', label: 'Gradiente portal', unit: 'mmHg', value: r.gpvh, digits: 0, normal: [1, 5] },
      { id: 'alb', label: 'Albúmina', unit: 'g/dL', value: r.alb, digits: 1, normal: [3.5, 5] },
      { id: 'inr', label: 'INR', unit: '', value: r.inr, digits: 1, normal: [0.8, 1.2] },
      { id: 'bi', label: 'Bilirrubina indirecta', unit: 'mg/dL', value: r.bi, digits: 1, normal: [0.1, 0.9] },
      { id: 'bd', label: 'Bilirrubina directa', unit: 'mg/dL', value: r.bd, digits: 1, normal: [0, 0.3] },
    ],
    chart: {
      title: 'Gradiente portal según la resistencia del hígado',
      x: 'Resistencia intrahepática (veces lo normal)', y: 'Gradiente (mmHg)', xRange: [1, 6], yRange: [0, 30],
      series: [
        { label: 'Flujo normal', points: sample((x) => 4 * x, 1, 6, 20), tone: 'ref' },
        { label: 'Tu flujo portal', points: sample((x) => 4 * x * v.flujo, 1, 6, 20), tone: 'main' },
      ],
      bands: [{ from: 10, to: 12, label: '≥ 10: várices y ascitis', tone: 'warn' }, { from: 12, to: 30, label: '≥ 12: riesgo de sangrado', tone: 'bad' }],
      marker: { x: v.res, y: r.gpvh, label: `${fmt(r.gpvh)} mmHg` },
    },
    reading,
    visual: {
      highlight: obst ? ['Vesícula biliar', 'Hígado'] : r.gpvh >= 10 ? ['Hígado', 'Vena esplénica', 'Vena mesentérica superior', 'Bazo'] : ['Hígado'],
      tint: obst ? TINT.bile : r.gpvh >= 12 ? TINT.bad : r.gpvh > 5 || r.bi > 1.2 ? TINT.warn : TINT.ok,
      pulse: { bpm: 14, amp: 0.012, kind: 'breath' },
    },
  };
}

export const higado: OrganRoute = {
  id: 'higado',
  name: 'Hígado y vía biliar',
  system: 'Digestivo',
  hook: 'Un hígado con cicatrices, ¿por qué hace sangrar al esófago?',
  show: ['Hígado', 'Vesícula biliar', 'Bazo', 'Vena esplénica', 'Vena mesentérica superior', 'Esófago', 'Estómago', 'Duodeno', 'Arteria hepática común', 'Tronco celíaco'],
  ghost: ['Estómago', 'Duodeno'],
  frame: ['Hígado', 'Bazo', 'Vesícula biliar'],
  view: [0.1, 0.05, 1],
  match: { names: ['Hígado', 'Vesícula biliar', 'Bazo', 'Arteria hepática común', 'Tronco celíaco', 'Arteria esplénica'], groups: ['Grandes venas (sistema porta)'] },
  structures: [
    { names: ['Hígado'], label: 'Hígado', fn: 'Sintetiza albúmina y factores de coagulación, conjuga la bilirrubina y filtra la sangre portal.', path: 'La fibrosis reduce la síntesis y frena el flujo portal: ascitis, ictericia y sangrado.' },
    { names: ['Vesícula biliar'], label: 'Vesícula biliar', fn: 'Almacena y concentra la bilis, y la expulsa al comer grasas.', path: 'Un cálculo en su cuello causa cólico. Si persiste la obstrucción, colecistitis.' },
    { names: ['Vena mesentérica superior'], label: 'Vena mesentérica superior', fn: 'Lleva los nutrientes del intestino. Al unirse con la esplénica forma la vena porta.', path: 'Si la presión portal sube, su sangre busca otros caminos hacia la cava.' },
    { names: ['Vena esplénica'], label: 'Vena esplénica', fn: 'Drena el bazo hacia la vena porta.', path: 'Su congestión agranda el bazo y secuestra plaquetas.' },
    { names: ['Bazo'], label: 'Bazo', fn: 'Filtra eritrocitos viejos, que son la fuente de bilirrubina.', path: 'En la hipertensión portal crece: esplenomegalia y plaquetopenia.' },
    { names: ['Esófago'], label: 'Esófago distal', fn: 'Sus venas comunican el sistema porta con la ácigos.', path: 'Con presión portal alta se dilatan: son las várices esofágicas.' },
  ],
  sim: {
    title: 'Presión portal y bilirrubina',
    question: '¿El problema es el paso de sangre, la célula hepática o la salida de bilis?',
    params: [
      { id: 'res', label: 'Resistencia intrahepática', unit: '× normal', min: 1, max: 6, step: 0.1, digits: 1, help: 'Aumenta con la fibrosis y los nódulos.' },
      { id: 'flujo', label: 'Flujo portal', unit: '× normal', min: 0.7, max: 1.6, step: 0.05, digits: 2, help: 'Aumenta por vasodilatación esplácnica.' },
      { id: 'func', label: 'Hepatocitos útiles', unit: '%', min: 20, max: 100, step: 5, help: 'Síntesis y conjugación.' },
      { id: 'via', label: 'Salida de bilis', unit: '%', min: 3, max: 100, step: 1, help: 'Permeabilidad del colédoco.' },
      { id: 'prod', label: 'Producción de bilirrubina', unit: '× normal', min: 1, max: 6, step: 0.5, digits: 1, help: 'Aumenta en la hemólisis.' },
    ],
    scenarios: [
      { id: 'normal', label: 'Sano', values: NORMAL, setup: 'Hígado sano.', mechanism: 'El hígado recibe todo el flujo portal casi sin oponer resistencia.' },
      {
        id: 'cirrosis', label: 'Cirrosis', values: { res: 3.6, flujo: 1.3, func: 45, via: 80, prod: 1 },
        setup: 'Años de inflamación dejaron fibrosis y nódulos. Los sinusoides están comprimidos.',
        predict: {
          q: 'Si la sangre portal no puede atravesar el hígado, ¿qué hará?',
          options: [
            { t: 'Volverá al corazón por venas colaterales, como las del esófago', ok: true, why: 'Busca el camino de menor resistencia: esófago, recto y pared abdominal. Son vasos finos que no están hechos para esa presión.' },
            { t: 'Se acumulará solo dentro del hígado', why: 'El hígado cirrótico suele estar pequeño y duro. La presión se transmite hacia atrás.' },
            { t: 'Pasará a la arteria hepática', why: 'La arteria trabaja a una presión mucho mayor: no puede recibir flujo portal.' },
          ],
        },
        mechanism: 'La presión sube por dos vías: más resistencia y más flujo por vasodilatación esplácnica. Por eso el propranolol o el carvedilol, que reducen el flujo portal, previenen el sangrado.',
      },
      {
        id: 'obstruccion', label: 'Cálculo en el colédoco', values: { res: 1, flujo: 1, func: 95, via: 4, prod: 1 },
        setup: 'Un cálculo salió de la vesícula y quedó en el colédoco. El hepatocito funciona bien.',
        predict: {
          q: '¿Qué bilirrubina predominará y de qué color será la orina?',
          options: [
            { t: 'Directa, con orina oscura', ok: true, why: 'Ya está conjugada, es soluble y se filtra en el riñón: coluria. Como no llega al intestino, las heces son pálidas.' },
            { t: 'Indirecta, con orina oscura', why: 'La indirecta viaja unida a albúmina y no se filtra en la orina.' },
            { t: 'Indirecta, con orina clara', why: 'Ese patrón es el de la hemólisis.' },
          ],
        },
        mechanism: 'Función de síntesis conservada con bilirrubina directa alta: el problema está después del hepatocito.',
      },
      {
        id: 'hemolisis', label: 'Hemólisis', values: { res: 1, flujo: 1, func: 100, via: 100, prod: 4 },
        setup: 'Destrucción acelerada de eritrocitos. El hígado y la vía biliar están sanos.',
        predict: {
          q: '¿Qué parte del perfil hepático cambiará más?',
          options: [
            { t: 'La bilirrubina indirecta', ok: true, why: 'Llega más pigmento del que el hepatocito alcanza a conjugar.' },
            { t: 'El INR', why: 'La síntesis de factores está conservada.' },
            { t: 'El gradiente portal', why: 'No hay cambio en la resistencia del hígado.' },
          ],
        },
        mechanism: 'Ictericia leve sin coluria, con hígado sano. Se busca anemia, reticulocitos y haptoglobina baja.',
      },
    ],
    compute,
    model: 'Gradiente portal = flujo × resistencia (base 4 mmHg). Bilirrubinas en estado estable: producción ÷ capacidad de conjugar o excretar.',
    limits: 'Las curvas de albúmina, INR y bilirrubina son didácticas: muestran la dirección y el orden del cambio, no valores para un paciente.',
  },
  cases: [
    {
      id: 'hig-1', title: 'Vómito con sangre en un varón de 54 años', level: 'Intermedio',
      vignette: 'Mototaxista de Lambayeque, 54 años, consumo diario de alcohol por más de 20 años. Hace dos horas vomitó sangre roja abundante en dos ocasiones. Su esposa cuenta que el abdomen le crece desde hace meses.',
      vitals: [{ k: 'PA', v: '88/54', alert: true }, { k: 'FC', v: '118', alert: true }, { k: 'FR', v: '22' }, { k: 'SatO₂', v: '96 %' }, { k: 'T°', v: '36,8' }],
      steps: [
        { id: 'a', kind: 'Estructura', reveal: 'Examen: ictericia, arañas vasculares, ascitis y bazo palpable.', q: 'Toca en el modelo el órgano cuya cicatrización es el origen del problema.', tap: { names: ['Hígado'], answer: 'Hígado', why: 'Las arañas vasculares, la ictericia y la ascitis hablan de cirrosis. El sangrado ocurre lejos del hígado, pero empieza en él.' }, focus: ['Hígado'] },
        { id: 'b', kind: 'Mecanismo', q: '¿Cómo llega un hígado cicatrizado a producir sangrado en el esófago?', options: [
          { t: 'Sube la resistencia al flujo portal → colaterales hacia la ácigos → várices que se rompen', ok: true, why: 'Las venas del esófago distal comunican ambos sistemas. Con un gradiente de 12 mmHg o más, la pared puede ceder.' },
          { t: 'Baja la presión portal → isquemia de la mucosa esofágica', why: 'La presión portal está alta. El bazo palpable lo confirma.' },
          { t: 'El alcohol perfora directamente el esófago', why: 'El alcohol irrita la mucosa, pero no explica la ascitis ni la esplenomegalia.' },
          { t: 'La falta de factores de coagulación basta para que sangre', why: 'La coagulopatía empeora el sangrado, pero la causa es la presión sobre un vaso dilatado.' },
        ], focus: ['Hígado', 'Vena esplénica', 'Vena mesentérica superior', 'Esófago'], sim: 'cirrosis' },
        { id: 'c', kind: 'Manejo', q: 'Hemoglobina 7,8 g/dL. Tras asegurar la vía aérea y dos accesos venosos, ¿qué combinación inicias antes de la endoscopia?', options: [
          { t: 'Vasoconstrictor esplácnico, antibiótico profiláctico y transfusión restrictiva', ok: true, why: 'Terlipresina, octreótida o somatostatina bajan el flujo portal. La ceftriaxona reduce infecciones y muerte. La meta de hemoglobina es 7 a 8 g/dL, porque transfundir de más eleva la presión portal.' },
          { t: 'Transfundir hasta llegar a 12 g/dL', why: 'La estrategia liberal aumenta la presión portal y el resangrado.' },
          { t: 'Propranolol endovenoso', why: 'Los betabloqueadores previenen el sangrado, pero están contraindicados con choque y sangrado activo.' },
          { t: 'Solo inhibidor de bomba de protones', why: 'Es útil si el origen es péptico. Aquí no trata la presión portal.' },
        ], focus: ['Esófago'] },
        { id: 'd', kind: 'Estudios', q: '¿Cuándo debe hacerse la endoscopia y con qué objetivo?', options: [
          { t: 'Dentro de las 12 horas, tras la reanimación, para confirmar y ligar las várices', ok: true, why: 'La ligadura con bandas es el tratamiento endoscópico de elección en várices esofágicas.' },
          { t: 'A las 72 horas, cuando deje de sangrar', why: 'El riesgo de resangrado y muerte se concentra en los primeros días.' },
          { t: 'De inmediato, sin reanimar', why: 'Sin estabilidad ni protección de la vía aérea, el procedimiento es peligroso.' },
          { t: 'No es necesaria si mejora con fármacos', why: 'Se necesita para confirmar el origen y tratarlo.' },
        ], focus: ['Esófago'] },
        { id: 'e', kind: 'Diagnóstico', reveal: 'Líquido ascítico: albúmina 0,8 g/dL. Albúmina sérica: 2,6 g/dL. Neutrófilos 90/mm³.', q: 'El gradiente albúmina suero-ascitis es 1,8 g/dL. ¿Qué significa?', options: [
          { t: 'Ascitis por hipertensión portal, sin peritonitis bacteriana', ok: true, why: 'Un gradiente de 1,1 g/dL o más indica hipertensión portal. Menos de 250 neutrófilos/mm³ descarta peritonitis bacteriana espontánea.' },
          { t: 'Ascitis por carcinomatosis peritoneal', why: 'Suele tener un gradiente menor de 1,1 g/dL.' },
          { t: 'Peritonitis bacteriana espontánea', why: 'Requiere 250 neutrófilos/mm³ o más.' },
          { t: 'Ascitis tuberculosa', why: 'Da un gradiente bajo y predominio de linfocitos.' },
        ], focus: ['Hígado'] },
      ],
      script: { dx: 'Hemorragia por várices esofágicas en cirrosis alcohólica', chain: ['Alcohol e inflamación crónica', 'Fibrosis y nódulos: sube la resistencia', 'Hipertensión portal', 'Colaterales en el esófago', 'Rotura de la várice'], pearl: 'Esplenomegalia y plaquetas bajas en un paciente con hepatopatía sugieren hipertensión portal antes del primer sangrado.' },
      source: 'Consenso Baveno VII, J Hepatol 2022.',
    },
    {
      id: 'hig-2', title: 'Ictericia, fiebre y dolor en una mujer de 45 años', level: 'Avanzado',
      vignette: 'Docente de Chiclayo, 45 años, con cólicos después de comer frituras desde hace un año. Hace dos días tiene dolor intenso en el hipocondrio derecho, escalofríos y ojos amarillos. Notó la orina oscura y las heces pálidas.',
      vitals: [{ k: 'PA', v: '110/70' }, { k: 'FC', v: '108', alert: true }, { k: 'FR', v: '20' }, { k: 'SatO₂', v: '97 %' }, { k: 'T°', v: '38,9', alert: true }],
      steps: [
        { id: 'a', kind: 'Estructura', q: 'Toca el órgano donde se formó el cálculo.', tap: { names: ['Vesícula biliar'], answer: 'Vesícula biliar', why: 'La bilis se concentra aquí y precipita. El cálculo que migra al colédoco obstruye toda la salida de bilis.' }, focus: ['Vesícula biliar'] },
        { id: 'b', kind: 'Mecanismo', reveal: 'Bilirrubina total 6,8 mg/dL (directa 5,6). Fosfatasa alcalina 420 U/L. Leucocitos 17 000/mm³.', q: '¿Qué explica la orina oscura con heces pálidas?', options: [
          { t: 'La bilirrubina directa no llega al intestino y se filtra en la orina', ok: true, why: 'Es soluble en agua. Sin pigmento en el intestino, las heces pierden su color.' },
          { t: 'Hemólisis con exceso de bilirrubina indirecta', why: 'La indirecta no aparece en la orina y las heces serían oscuras.' },
          { t: 'Necrosis masiva de hepatocitos', why: 'Predominarían las transaminasas muy altas y el INR alterado.' },
          { t: 'Insuficiencia renal', why: 'No explica la acolia ni la fosfatasa alcalina elevada.' },
        ], focus: ['Vesícula biliar', 'Hígado'], sim: 'obstruccion' },
        { id: 'c', kind: 'Diagnóstico', q: 'Fiebre, ictericia y dolor en hipocondrio derecho. ¿Qué cuadro es?', options: [
          { t: 'Colangitis aguda', ok: true, why: 'Es la tríada de Charcot. Se suman inflamación, colestasis y, por la ecografía, dilatación de la vía biliar.' },
          { t: 'Colecistitis aguda no complicada', why: 'Da dolor y fiebre, pero no ictericia marcada, porque el colédoco está libre.' },
          { t: 'Cólico biliar simple', why: 'No cursa con fiebre ni leucocitosis y cede en horas.' },
          { t: 'Hepatitis viral aguda', why: 'No suele dar leucocitosis con fosfatasa tan alta ni escalofríos intensos.' },
        ] },
        { id: 'd', kind: 'Manejo', reveal: 'Ecografía: colédoco de 12 mm con un cálculo distal.', q: '¿Cuál es el tratamiento que resuelve la causa?', options: [
          { t: 'Antibiótico y drenaje biliar endoscópico (CPRE), y colecistectomía después', ok: true, why: 'Bilis infectada a presión no se cura solo con antibiótico: hay que drenarla. La urgencia del drenaje depende de la gravedad.' },
          { t: 'Colecistectomía inmediata sin drenar el colédoco', why: 'No resuelve la obstrucción y aumenta el riesgo quirúrgico durante la sepsis.' },
          { t: 'Analgésico y alta con dieta', why: 'Es una infección potencialmente mortal.' },
          { t: 'Ácido ursodesoxicólico', why: 'No actúa a tiempo ni disuelve un cálculo que obstruye.' },
        ], focus: ['Vesícula biliar'] },
      ],
      script: { dx: 'Colangitis aguda por coledocolitiasis', chain: ['Cálculo formado en la vesícula', 'Migración al colédoco', 'Obstrucción: sube la presión biliar', 'Bacterias del duodeno pasan a la sangre', 'Tríada de Charcot'], pearl: 'Si se agregan hipotensión y confusión (péntada de Reynolds), el drenaje es urgente.' },
      source: 'Guías de Tokio 2018 para colangitis aguda.',
    },
  ],
  review: [
    { id: 'hig-r1', axis: 'Función', q: '¿Qué par de pruebas refleja mejor la capacidad de síntesis del hígado?', options: [{ t: 'Albúmina e INR', ok: true, why: 'Dependen de proteínas que fabrica el hepatocito.' }, { t: 'ALT y AST', why: 'Miden daño celular, no función.' }, { t: 'Fosfatasa alcalina y GGT', why: 'Orientan a colestasis.' }], focus: ['Hígado'] },
    { id: 'hig-r2', axis: 'Clínica', q: 'Coluria con acolia indica…', options: [{ t: 'obstrucción de la vía biliar', ok: true, why: 'La bilirrubina conjugada sale por la orina y no llega al intestino.' }, { t: 'hemólisis', why: 'La indirecta no tiñe la orina.' }, { t: 'síndrome de Gilbert', why: 'Es un defecto leve de conjugación, sin coluria.' }], focus: ['Vesícula biliar'] },
    { id: 'hig-r3', axis: 'Estructura', q: 'La vena porta se forma por la unión de…', options: [{ t: 'la esplénica y la mesentérica superior', ok: true, why: 'Se unen detrás del cuello del páncreas.' }, { t: 'la mesentérica superior y la cava inferior', why: 'La cava pertenece al sistema sistémico.' }, { t: 'las venas hepáticas', why: 'Drenan el hígado hacia la cava.' }], focus: ['Vena esplénica', 'Vena mesentérica superior'] },
    { id: 'hig-r4', axis: 'Clínica', q: 'En el sangrado variceal, la meta de hemoglobina al transfundir es…', options: [{ t: '7 a 8 g/dL', ok: true, why: 'Transfundir de más eleva la presión portal y favorece el resangrado.' }, { t: '10 a 12 g/dL', why: 'Aumenta el riesgo de resangrado.' }, { t: 'No se debe transfundir', why: 'Se transfunde con un umbral restrictivo.' }], focus: ['Esófago'] },
    { id: 'hig-r5', axis: 'Función', q: 'El carvedilol previene el sangrado variceal porque…', options: [{ t: 'reduce el flujo portal y la resistencia intrahepática', ok: true, why: 'Bloquea receptores beta y tiene efecto alfa-1: actúa en ambos términos de la ecuación.' }, { t: 'aumenta los factores de coagulación', why: 'No modifica la síntesis.' }, { t: 'regenera los hepatocitos', why: 'No tiene ese efecto.' }] },
  ],
};
