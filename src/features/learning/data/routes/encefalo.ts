import type { OrganRoute, SimResult, SimValues } from '../../types.ts';
import { clamp, fmt, sample, TINT } from '../../engine/math.ts';

/** Curva presión-volumen intracraneal: plana hasta agotar la compensación, luego exponencial. */
export const icpOf = (vol: number, reserva: number) => clamp(7 + 1.6 * Math.exp((vol - reserva) / 9), 4, 90);
/** Reactividad al CO₂: el flujo cambia cerca de 2-3 % por cada mmHg de PaCO₂. */
export const cbfOf = (paco2: number, ppc: number) => clamp(50 * (1 + 0.025 * (paco2 - 40)) * clamp((ppc - 20) / 40, 0, 1.15), 0, 110);

export function brain(v: SimValues) {
  const pic = icpOf(v.vol, v.reserva) * (1 + 0.012 * (v.paco2 - 40));
  const ppc = v.pam - pic;
  return { pic, ppc, fsc: cbfOf(v.paco2, ppc) };
}

const NORMAL = { vol: 0, reserva: 28, pam: 90, paco2: 40 };

function compute(v: SimValues): SimResult {
  const r = brain(v);
  const reading = [`Presión de perfusión cerebral = PAM ${fmt(v.pam)} − PIC ${fmt(r.pic)} = ${fmt(r.ppc)} mmHg.`];
  if (v.vol > v.reserva - 6) reading.push('La reserva se agotó: el cráneo es rígido y cada mililitro extra dispara la presión.');
  if (r.pic > 22) reading.push('Por encima de 22 mmHg el tratamiento de la presión intracraneal mejora los resultados.');
  if (r.ppc < 60) reading.push(`Con ${fmt(r.ppc)} mmHg de presión de perfusión, el flujo cae por debajo del umbral de isquemia.`);
  if (v.paco2 < 35) reading.push('La hipocapnia contrae las arterias cerebrales: baja la presión, pero a costa del flujo. Es una medida de rescate, no sostenida.');
  return {
    outputs: [
      { id: 'pic', label: 'Presión intracraneal', unit: 'mmHg', value: r.pic, digits: 0, normal: [5, 15] },
      { id: 'ppc', label: 'Presión de perfusión', unit: 'mmHg', value: r.ppc, digits: 0, normal: [60, 70] },
      { id: 'fsc', label: 'Flujo cerebral', unit: 'mL/100 g/min', value: r.fsc, digits: 0, normal: [45, 60] },
    ],
    chart: {
      title: 'Curva presión-volumen intracraneal',
      x: 'Volumen añadido (mL)', y: 'PIC (mmHg)', xRange: [0, 60], yRange: [0, 80],
      series: [
        { label: 'Reserva normal', points: sample((x) => icpOf(x, NORMAL.reserva), 0, 60, 40), tone: 'ref' },
        { label: 'Tu paciente', points: sample((x) => icpOf(x, v.reserva), 0, 60, 40), tone: 'main' },
      ],
      bands: [{ from: 22, to: 80, label: 'Umbral de tratamiento: 22 mmHg', tone: 'bad' }],
      marker: { x: v.vol, y: r.pic, label: `${fmt(r.pic)} mmHg` },
    },
    reading,
    visual: {
      highlight: r.pic > 22 ? ['@Encéfalo: sistema ventricular', 'Mesencéfalo'] : ['Sustancia blanca de los hemisferios cerebrales'],
      tint: r.ppc < 50 || r.pic > 30 ? TINT.bad : r.pic > 22 ? TINT.warn : TINT.ok,
    },
  };
}

export const encefalo: OrganRoute = {
  id: 'encefalo',
  name: 'Encéfalo',
  system: 'Nervioso',
  hook: 'El cerebro vive en una caja que no cede. ¿Qué pasa cuando algo más quiere entrar?',
  show: ['@Encéfalo: corteza cerebral', '@Encéfalo: sustancia blanca', '@Encéfalo: núcleos profundos', '@Encéfalo: sistema ventricular', '@Encéfalo: tronco del encéfalo y cerebelo', '@Vía óptica'],
  ghost: ['@Encéfalo: corteza cerebral'],
  frame: ['@Encéfalo: corteza cerebral', '@Encéfalo: tronco del encéfalo y cerebelo'],
  view: [0.75, 0.15, 0.6],
  match: { systems: ['ner'] },
  structures: [
    { names: ['Mesencéfalo'], label: 'Mesencéfalo', fn: 'Contiene los núcleos del III par y vías motoras hacia la médula.', path: 'La herniación del uncus lo comprime: pupila dilatada del mismo lado y hemiparesia.' },
    { names: ['Bulbo raquídeo'], label: 'Bulbo raquídeo', fn: 'Centros respiratorio y cardiovascular.', path: 'Su compresión produce la tríada de Cushing y paro respiratorio.' },
    { names: ['Ventrículo lateral'], label: 'Ventrículo lateral', fn: 'Produce y contiene líquido cefalorraquídeo.', path: 'Se colapsa o desvía con una masa; si el flujo se bloquea, hidrocefalia.' },
    { names: ['Acueducto del mesencéfalo (de Silvio)'], label: 'Acueducto de Silvio', fn: 'Conecta el tercer y el cuarto ventrículo. Es el punto más estrecho.', path: 'Su obstrucción causa hidrocefalia obstructiva.' },
    { names: ['Circunvolución precentral'], label: 'Circunvolución precentral', fn: 'Corteza motora primaria, organizada en homúnculo.', path: 'Su lesión da debilidad del lado contrario del cuerpo.' },
    { names: ['Nervio óptico (II)', 'Quiasma óptico'], label: 'Vía óptica', fn: 'Las fibras nasales se cruzan en el quiasma.', path: 'Una lesión del quiasma produce hemianopsia bitemporal.' },
    { names: ['Cerebelo'], label: 'Cerebelo', fn: 'Coordina el movimiento y el equilibrio.', path: 'Una masa en la fosa posterior puede herniarse por el agujero magno.' },
  ],
  sim: {
    title: 'Presión intracraneal y perfusión',
    question: '¿Por qué un hematoma pequeño puede matar y otro grande no?',
    params: [
      { id: 'vol', label: 'Volumen añadido', unit: 'mL', min: 0, max: 60, step: 1, help: 'Sangre, edema o tumor dentro del cráneo.' },
      { id: 'reserva', label: 'Reserva de compensación', unit: 'mL', min: 10, max: 45, step: 1, help: 'Líquido cefalorraquídeo y sangre venosa que pueden desplazarse. Mayor en el anciano con atrofia.' },
      { id: 'pam', label: 'Presión arterial media', unit: 'mmHg', min: 50, max: 140, step: 1, help: 'Presión que empuja la sangre al cerebro.' },
      { id: 'paco2', label: 'PaCO₂', unit: 'mmHg', min: 20, max: 60, step: 1, help: 'Dilata o contrae las arterias cerebrales.' },
    ],
    scenarios: [
      { id: 'normal', label: 'Normal', values: NORMAL, setup: 'Cráneo sin lesión.', mechanism: 'Presión baja y perfusión holgada: hay margen para compensar.' },
      {
        id: 'compensado', label: 'Primeros mililitros', values: { vol: 14, reserva: 28, pam: 92, paco2: 40 },
        setup: 'Un hematoma empieza a crecer. El paciente está despierto y orientado.',
        predict: {
          q: '¿Por qué la presión casi no ha subido todavía?',
          options: [
            { t: 'Sale líquido cefalorraquídeo y sangre venosa para hacer sitio', ok: true, why: 'Es la doctrina de Monro-Kellie: el contenido total debe mantenerse constante dentro de un cráneo rígido.' },
            { t: 'El cerebro se encoge', why: 'No se comprime de forma apreciable en agudo.' },
            { t: 'El cráneo se expande', why: 'En el adulto está soldado: por eso en el lactante la fontanela cambia todo.' },
          ],
        },
        mechanism: 'Aquí está el peligro del intervalo lúcido: el paciente se ve bien mientras dura la reserva. Sube el volumen de a poco y observa dónde se dispara la curva.',
      },
      {
        id: 'descompensado', label: 'Reserva agotada', values: { vol: 34, reserva: 28, pam: 95, paco2: 40 },
        setup: 'El hematoma siguió creciendo. El paciente se deteriora de forma rápida.',
        predict: {
          q: 'Con la presión alta y la perfusión cayendo, ¿qué hará el organismo?',
          options: [
            { t: 'Subir la presión arterial para mantener la perfusión', ok: true, why: 'Es el reflejo de Cushing: hipertensión, bradicardia y respiración irregular. Avisa de herniación inminente.' },
            { t: 'Bajar la presión arterial', why: 'Eso empeoraría aún más la perfusión.' },
            { t: 'Aumentar la producción de líquido cefalorraquídeo', why: 'Ocurre lo contrario: se desplaza para compensar.' },
          ],
        },
        mechanism: 'Sube la PAM en el simulador y verás que mejora la perfusión. Por eso en trauma craneal la hipotensión es tan dañina.',
      },
      {
        id: 'hiperventilacion', label: 'Hiperventilación de rescate', values: { vol: 34, reserva: 28, pam: 95, paco2: 28 },
        setup: 'Mientras llega el neurocirujano, se hiperventila al paciente.',
        predict: {
          q: '¿Qué se gana y qué se pierde?',
          options: [
            { t: 'Baja la presión intracraneal, pero también el flujo cerebral', ok: true, why: 'La hipocapnia contrae las arterias: menos volumen sanguíneo dentro del cráneo, pero riesgo de isquemia.' },
            { t: 'Mejora las dos cosas', why: 'Si así fuera, sería tratamiento de rutina.' },
            { t: 'No cambia nada', why: 'La reactividad al CO₂ es uno de los mecanismos más potentes del cerebro.' },
          ],
        },
        mechanism: 'Es una medida temporal, de puente hasta el tratamiento definitivo. Compara el flujo cerebral con el del escenario anterior.',
      },
    ],
    compute,
    model: 'Curva presión-volumen exponencial tras agotar la reserva (Monro-Kellie). PPC = PAM − PIC. Reactividad al CO₂ de cerca de 2,5 % por mmHg.',
    limits: 'Modelo conceptual con constantes elegidas para la docencia. No reproduce valores de un paciente concreto.',
  },
  cases: [
    {
      id: 'enc-1', title: 'Caída de moto y deterioro tras una hora, varón de 24 años', level: 'Avanzado',
      vignette: 'Mototaxista de 24 años, choque sin casco en la carretera a Lambayeque. Perdió el conocimiento un minuto, despertó y conversó con normalidad. Una hora después, en emergencia, está somnoliento y vomita.',
      vitals: [{ k: 'PA', v: '168/92', alert: true }, { k: 'FC', v: '52', alert: true }, { k: 'FR', v: '10, irregular', alert: true }, { k: 'SatO₂', v: '95 %' }, { k: 'Glasgow', v: '9', alert: true }],
      steps: [
        { id: 'a', kind: 'Diagnóstico', q: 'Hipertensión, bradicardia y respiración irregular. ¿Qué nombre tiene y qué significa?', options: [
          { t: 'Tríada de Cushing: presión intracraneal muy alta con herniación inminente', ok: true, why: 'El organismo eleva la presión arterial para sostener la perfusión. Es un signo tardío y grave.' },
          { t: 'Choque hipovolémico', why: 'Daría hipotensión y taquicardia.' },
          { t: 'Choque neurogénico medular', why: 'Cursa con hipotensión y bradicardia, no con hipertensión.' },
          { t: 'Reacción vagal', why: 'No explica el deterioro progresivo del sensorio ni la respiración irregular.' },
        ] },
        { id: 'b', kind: 'Mecanismo', reveal: 'Pupila derecha dilatada y sin respuesta a la luz. Hemiparesia izquierda.', q: '¿Qué estructura está siendo comprimida?', tap: { names: ['Mesencéfalo', 'Pedúnculo cerebral'], answer: 'Mesencéfalo', why: 'El uncus del lóbulo temporal se hernia sobre la tienda y comprime el III par del mismo lado (pupila dilatada derecha) y el pedúnculo cerebral, cuyas fibras cruzan más abajo: de ahí la hemiparesia del lado opuesto.' }, focus: ['Mesencéfalo'], sim: 'descompensado' },
        { id: 'c', kind: 'Mecanismo', q: 'Estuvo lúcido una hora. ¿Qué explica ese intervalo?', options: [
          { t: 'La reserva de líquido cefalorraquídeo y sangre venosa compensó el volumen inicial', ok: true, why: 'Mientras hay reserva, la presión sube poco. Al agotarse, la curva se vuelve exponencial y el deterioro es brusco.' },
          { t: 'El sangrado comenzó recién una hora después', why: 'El sangrado arterial del epidural es inmediato.' },
          { t: 'Fue una conmoción que se resolvió', why: 'Entonces no habría deterioro posterior.' },
          { t: 'El dolor enmascaró los síntomas', why: 'No explica la pupila ni la tríada de Cushing.' },
        ], focus: ['@Encéfalo: sistema ventricular'], sim: 'compensado' },
        { id: 'd', kind: 'Estudios', q: '¿Qué estudio pides y qué esperas encontrar?', options: [
          { t: 'Tomografía de cráneo sin contraste: colección biconvexa que no cruza suturas', ok: true, why: 'Es la forma del hematoma epidural, limitado por la inserción dural en las suturas. Suele venir de la arteria meníngea media con fractura temporal.' },
          { t: 'Resonancia magnética urgente', why: 'Es más lenta y menos disponible en una emergencia con deterioro rápido.' },
          { t: 'Punción lumbar', why: 'Contraindicada con hipertensión intracraneal: puede precipitar la herniación.' },
          { t: 'Radiografía de cráneo', why: 'Puede mostrar la fractura, pero no la colección ni su efecto de masa.' },
        ] },
        { id: 'e', kind: 'Manejo', reveal: 'Tomografía: hematoma epidural temporal derecho de 42 cm³, con desviación de la línea media de 8 mm.', q: '¿Cuál es la conducta?', options: [
          { t: 'Evacuación quirúrgica urgente, con medidas para la presión mientras tanto', ok: true, why: 'Un volumen mayor de 30 cm³ se evacúa sin importar el Glasgow. Mientras se prepara: cabecera elevada, oxigenación, normotensión y osmoterapia.' },
          { t: 'Observación con tomografías seriadas', why: 'Es una opción solo en hematomas pequeños, sin déficit focal ni desviación significativa.' },
          { t: 'Corticoides en dosis altas', why: 'No tienen indicación en trauma craneoencefálico; empeoran el pronóstico.' },
          { t: 'Hiperventilación profunda sostenida', why: 'Solo como puente breve: mantenida provoca isquemia.' },
        ], focus: ['Mesencéfalo'], sim: 'hiperventilacion' },
      ],
      script: { dx: 'Hematoma epidural agudo con herniación uncal', chain: ['Trauma y fractura temporal', 'Sangrado arterial epidural', 'Se agota la reserva intracraneal', 'Sube la presión y se hernia el uncus', 'III par y pedúnculo comprimidos; tríada de Cushing'], pearl: 'Intervalo lúcido seguido de deterioro con pupila dilatada: sospecha hematoma epidural hasta demostrar lo contrario.' },
      source: 'Brain Trauma Foundation, 4.ª edición. Criterios de evacuación: guías de manejo quirúrgico del trauma craneoencefálico.',
    },
  ],
  review: [
    { id: 'enc-r1', axis: 'Función', q: 'La presión de perfusión cerebral se calcula como…', options: [{ t: 'PAM menos PIC', ok: true, why: 'La meta en trauma suele situarse entre 60 y 70 mmHg.' }, { t: 'PAM más PIC', why: 'La presión intracraneal se opone al flujo.' }, { t: 'PAS menos PAD', why: 'Esa es la presión de pulso.' }] },
    { id: 'enc-r2', axis: 'Clínica', q: 'Pupila dilatada derecha con hemiparesia izquierda indica compresión…', options: [{ t: 'del III par derecho y del pedúnculo cerebral derecho', ok: true, why: 'Herniación uncal: la pupila es del mismo lado y la debilidad del lado opuesto.' }, { t: 'del III par izquierdo', why: 'La pupila afectada marca el lado de la lesión.' }, { t: 'de la médula cervical', why: 'No afecta la pupila de ese modo.' }], focus: ['Mesencéfalo'] },
    { id: 'enc-r3', axis: 'Función', q: 'La hiperventilación baja la presión intracraneal porque…', options: [{ t: 'la hipocapnia contrae las arterias cerebrales', ok: true, why: 'Reduce el volumen de sangre dentro del cráneo, con riesgo de isquemia.' }, { t: 'aumenta la reabsorción de líquido cefalorraquídeo', why: 'No es el mecanismo inmediato.' }, { t: 'sube la presión arterial', why: 'No es el efecto buscado.' }] },
    { id: 'enc-r4', axis: 'Estructura', q: 'Una colección biconvexa que no cruza las suturas corresponde a…', options: [{ t: 'hematoma epidural', ok: true, why: 'La duramadre está adherida en las suturas y limita la extensión.' }, { t: 'hematoma subdural', why: 'Es en semiluna y sí cruza suturas.' }, { t: 'hemorragia subaracnoidea', why: 'Se distribuye por las cisternas y los surcos.' }] },
    { id: 'enc-r5', axis: 'Clínica', q: 'En trauma craneoencefálico, la hipotensión es grave porque…', options: [{ t: 'baja la presión de perfusión y agrega isquemia al daño', ok: true, why: 'El daño secundario por hipotensión e hipoxia empeora el pronóstico tanto como la lesión inicial.' }, { t: 'aumenta la presión intracraneal', why: 'Su efecto directo es sobre la perfusión.' }, { t: 'no tiene mayor efecto', why: 'Es uno de los predictores más fuertes de mal resultado.' }] },
  ],
};
