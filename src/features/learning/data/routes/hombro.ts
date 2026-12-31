import type { OrganRoute, SimResult, SimValues } from '../../types.ts';
import { clamp, fmt, sample, TINT } from '../../engine/math.ts';

/** Par de fuerzas: el deltoides eleva y el manguito estabiliza la cabeza humeral. */
export const ascenso = (abd: number, sup: number) => clamp((1 - sup / 100) * 9 * Math.sin((clamp(abd, 0, 120) / 120) * Math.PI), 0, 9);

export function shoulder(v: SimValues) {
  const sup = v.supra;
  const subir = ascenso(v.abd, sup);
  const espacio = clamp(v.espacio - subir, 0, 14);
  const dolor = clamp((v.abd > 55 && v.abd < 125 ? 1 : 0.25) * (espacio < 7 ? (7 - espacio) * 16 : 0), 0, 100);
  const fuerza = clamp(28 + sup * 0.45 - (dolor * 0.25), 0, 100);
  return { subir, espacio, dolor, fuerza };
}

const NORMAL = { abd: 60, supra: 100, espacio: 10 };

function compute(v: SimValues): SimResult {
  const r = shoulder(v);
  const reading = [`Con el supraespinoso al ${fmt(v.supra)} %, la cabeza del húmero asciende ${fmt(r.subir, 1)} mm y el espacio subacromial queda en ${fmt(r.espacio, 1)} mm.`];
  if (v.supra < 100) reading.push('El deltoides tira hacia arriba. Sin el componente que comprime y centra la cabeza, ésta sube y choca contra el acromion.');
  if (r.dolor > 30 && v.abd > 55 && v.abd < 125) reading.push('El dolor se concentra entre 60° y 120°: es el arco doloroso, porque ahí el espacio es mínimo.');
  if (r.espacio < 6) reading.push('Espacio muy reducido: pinzamiento del tendón y de la bolsa subacromial.');
  return {
    outputs: [
      { id: 'esp', label: 'Espacio subacromial', unit: 'mm', value: r.espacio, digits: 1, normal: [7, 14] },
      { id: 'dol', label: 'Dolor estimado', unit: '%', value: r.dolor, digits: 0, normal: [0, 20], normalText: 'Índice didáctico' },
      { id: 'fza', label: 'Fuerza de abducción', unit: '%', value: r.fuerza, digits: 0, normal: [80, 100] },
    ],
    chart: {
      title: 'Espacio subacromial a lo largo de la abducción',
      x: 'Abducción (grados)', y: 'Espacio (mm)', xRange: [0, 180], yRange: [0, 14],
      series: [
        { label: 'Manguito sano', points: sample((a) => clamp(v.espacio - ascenso(a, 100), 0, 14), 0, 180, 45), tone: 'ref' },
        { label: 'Tu paciente', points: sample((a) => clamp(v.espacio - ascenso(a, v.supra), 0, 14), 0, 180, 45), tone: 'main' },
      ],
      bands: [{ from: 0, to: 6, label: 'Pinzamiento', tone: 'bad' }],
      marker: { x: v.abd, y: r.espacio, label: `${fmt(r.espacio, 1)} mm` },
    },
    reading,
    visual: {
      highlight: ['Músculo supraespinoso', 'Músculo deltoides — porción acromial (media)', 'Músculo deltoides — porción clavicular (anterior)', 'Músculo deltoides — porción espinal (posterior)'],
      tint: r.dolor > 55 ? TINT.bad : r.dolor > 25 ? TINT.warn : TINT.ok,
    },
  };
}

export const hombro: OrganRoute = {
  id: 'hombro',
  name: 'Hombro',
  system: 'Locomotor',
  hook: 'Levanta el brazo y duele solo en la mitad del recorrido. ¿Por qué ahí y no antes ni después?',
  show: ['@Miembro superior: hombro', '@Miembro superior: hombro (manguito rotador)', '@Miembro superior'],
  frame: ['@Miembro superior: hombro (manguito rotador)', '@Miembro superior: hombro'],
  view: [1, 0.2, 0.55],
  match: { groups: ['Miembro superior: hombro', 'Miembro superior: hombro (manguito rotador)', 'Miembro superior', 'Miembro superior: brazo'] },
  structures: [
    { names: ['Músculo supraespinoso'], label: 'Supraespinoso', fn: 'Participa en la abducción junto con el deltoides y comprime la cabeza humeral contra la glena para centrarla.', path: 'Su lesión deja que la cabeza ascienda: pinzamiento, dolor y debilidad.' },
    { names: ['Músculo infraespinoso'], label: 'Infraespinoso', fn: 'Rotador externo y estabilizador posterior.', path: 'Su rotura debilita la rotación externa y altera el ritmo del hombro.' },
    { names: ['Músculo subescapular'], label: 'Subescapular', fn: 'Único rotador interno del manguito; estabiliza por delante.', path: 'Su rotura permite el desplazamiento anterior de la cabeza humeral.' },
    { names: ['Músculo redondo menor'], label: 'Redondo menor', fn: 'Completa la rotación externa.', path: 'Se afecta en roturas posterosuperiores extensas.' },
    { names: ['Músculo deltoides — porción acromial (media)', 'Músculo deltoides — porción clavicular (anterior)', 'Músculo deltoides — porción espinal (posterior)'], label: 'Deltoides', fn: 'Motor principal de la elevación; su tracción es hacia arriba.', path: 'Sin el manguito que la contrarreste, esa tracción provoca el ascenso de la cabeza.' },
  ],
  sim: {
    title: 'Par de fuerzas del hombro',
    question: '¿Por qué un tendón pequeño cambia todo el movimiento?',
    params: [
      { id: 'abd', label: 'Grado de abducción', unit: '°', min: 0, max: 180, step: 5, help: 'Ángulo del brazo respecto del cuerpo.' },
      { id: 'supra', label: 'Función del supraespinoso', unit: '%', min: 0, max: 100, step: 5, help: 'Capacidad del tendón de comprimir y centrar la cabeza.' },
      { id: 'espacio', label: 'Espacio subacromial en reposo', unit: 'mm', min: 5, max: 14, step: 0.5, digits: 1, help: 'Distancia entre acromio y cabeza humeral.' },
    ],
    scenarios: [
      { id: 'normal', label: 'Hombro sano', values: NORMAL, setup: 'Manguito íntegro.', mechanism: 'El deltoides eleva y el manguito mantiene la cabeza centrada: el espacio se conserva en todo el arco.' },
      {
        id: 'parcial', label: 'Tendinopatía', values: { abd: 85, supra: 55, espacio: 9 },
        setup: 'Pintor de 52 años que trabaja con los brazos en alto. El tendón está degenerado, no roto.',
        predict: {
          q: '¿Dónde dolerá más al levantar el brazo?',
          options: [
            { t: 'Entre 60° y 120°, y menos al inicio y al final', ok: true, why: 'Es el arco doloroso: el espacio subacromial se estrecha al máximo en ese tramo.' },
            { t: 'Solo en los primeros 15°', why: 'Ahí el tendón aún no pasa bajo el acromion.' },
            { t: 'Solo por encima de 150°', why: 'Pasado el pinzamiento, el dolor suele ceder.' },
          ],
        },
        mechanism: 'Mueve el ángulo de abducción y observa cómo el espacio se cierra y vuelve a abrirse: eso dibuja el arco.',
      },
      {
        id: 'rotura', label: 'Rotura completa', values: { abd: 60, supra: 10, espacio: 9 },
        setup: 'Tras una caída, el tendón se rompió por completo.',
        predict: {
          q: '¿Qué se pierde: la fuerza para elevar o la estabilidad?',
          options: [
            { t: 'Sobre todo la estabilidad, y con ella la eficiencia del deltoides', ok: true, why: 'El deltoides sigue activo, pero sin el componente que comprime la cabeza ésta asciende y el movimiento se vuelve débil y doloroso.' },
            { t: 'Solo la fuerza: el deltoides no puede elevar sin él', why: 'El deltoides puede elevar; el problema es que la cabeza se desplaza.' },
            { t: 'Nada importante: otros músculos compensan', why: 'Compensan en parte, pero con dolor y un ritmo alterado.' },
          ],
        },
        mechanism: 'Puede aparecer el signo del brazo caído: no logra sostener el brazo al bajarlo despacio. Nota que el modelo no empieza en los primeros grados: la idea de que el supraespinoso inicia la abducción en solitario no se sostiene con la evidencia actual.',
      },
    ],
    compute,
    model: 'Par de fuerzas deltoides-manguito: el ascenso de la cabeza humeral es proporcional a la pérdida del supraespinoso y máximo en la mitad del arco.',
    limits: 'Modelo cualitativo con valores ilustrativos. El rango de 7 a 14 mm es orientativo y varía entre estudios y personas.',
  },
  cases: [
    {
      id: 'hom-1', title: 'Dolor al levantar el brazo en un pintor de 52 años', level: 'Básico',
      vignette: 'Pintor de 52 años, trabaja con los brazos por encima de la cabeza. Seis meses de dolor en la cara lateral del hombro derecho que empeora al pintar techos y lo despierta cuando duerme sobre ese lado. Sin trauma.',
      vitals: [{ k: 'PA', v: '126/78' }, { k: 'FC', v: '76' }, { k: 'FR', v: '16' }, { k: 'SatO₂', v: '98 %' }, { k: 'T°', v: '36,5' }],
      steps: [
        { id: 'a', kind: 'Estructura', q: 'Toca el músculo del manguito que pasa por debajo del acromion.', tap: { names: ['Músculo supraespinoso'], answer: 'Supraespinoso', why: 'Su tendón discurre por el espacio subacromial, bajo el acromion y el ligamento coracoacromial. Es el sitio del roce repetido.' }, focus: ['Músculo supraespinoso', 'Músculo deltoides — porción acromial (media)', 'Músculo deltoides — porción clavicular (anterior)', 'Músculo deltoides — porción espinal (posterior)'] },
        { id: 'b', kind: 'Mecanismo', reveal: 'Examen: dolor entre 60° y 120° de abducción que disminuye después. Prueba de Jobe dolorosa, con fuerza conservada. Sin atrofia.', q: '¿Por qué duele solo en ese tramo?', options: [
          { t: 'En ese rango el espacio subacromial alcanza su mínimo y el tendón se pinza', ok: true, why: 'Antes de 60° el tendón aún no pasa bajo el acromion y después de 120° el húmero rota y lo libera.' },
          { t: 'Porque el deltoides se fatiga a esa altura', why: 'La fatiga no produce un patrón tan delimitado y reproducible.' },
          { t: 'Por compresión de un nervio cervical', why: 'Daría dolor irradiado al brazo con alteración sensitiva.' },
          { t: 'Por artrosis glenohumeral', why: 'Limitaría el movimiento en todas las direcciones, incluida la rotación pasiva.' },
        ], focus: ['Músculo supraespinoso'], sim: 'parcial' },
        { id: 'c', kind: 'Diagnóstico', q: 'Con fuerza conservada y dolor en el arco medio, ¿qué es más probable?', options: [
          { t: 'Síndrome de pinzamiento con tendinopatía del supraespinoso', ok: true, why: 'El dolor domina sobre la debilidad y no hay atrofia ni signo del brazo caído.' },
          { t: 'Rotura completa del manguito', why: 'Esperaríamos debilidad franca o brazo caído.' },
          { t: 'Capsulitis adhesiva', why: 'Limita de forma marcada el movimiento pasivo, sobre todo la rotación externa.' },
          { t: 'Luxación recidivante', why: 'Cursa con sensación de inestabilidad y antecedente de luxación.' },
        ] },
        { id: 'd', kind: 'Manejo', q: '¿Cuál es el tratamiento de primera línea?', options: [
          { t: 'Rehabilitación dirigida al manguito y a la escápula, con analgesia y cambios en la postura de trabajo', ok: true, why: 'El ejercicio supervisado es el pilar inicial. Las infiltraciones y la cirugía quedan para casos que no responden.' },
          { t: 'Cirugía artroscópica de entrada', why: 'No es el primer paso en una tendinopatía sin rotura completa.' },
          { t: 'Reposo absoluto por tres meses', why: 'La inmovilidad prolongada favorece la rigidez.' },
          { t: 'Resonancia magnética urgente', why: 'Se solicita si no mejora o si se sospecha rotura que requiera cirugía.' },
        ], focus: ['Músculo supraespinoso', 'Músculo infraespinoso'] },
      ],
      script: { dx: 'Síndrome de pinzamiento subacromial con tendinopatía del supraespinoso', chain: ['Trabajo repetido por encima de la cabeza', 'Degeneración del tendón', 'Menor estabilización de la cabeza humeral', 'Ascenso y estrechamiento subacromial', 'Dolor en el arco de 60° a 120°'], pearl: 'Dolor con fuerza conservada apunta a tendinopatía; dolor con debilidad verdadera obliga a descartar rotura completa.' },
      source: 'Evidencia electromiográfica sobre la función del supraespinoso: Reed y col., 2013.',
    },
  ],
  review: [
    { id: 'hom-r1', axis: 'Función', q: 'Sobre el supraespinoso, la afirmación correcta hoy es que…', options: [{ t: 'actúa junto con el deltoides y centra la cabeza humeral', ok: true, why: 'La idea de que inicia en solitario los primeros 15° no se sostiene con los estudios electromiográficos actuales.' }, { t: 'solo actúa en los primeros 15° de abducción', why: 'Es la versión clásica de los textos, corregida por la evidencia.' }, { t: 'es un rotador interno', why: 'El rotador interno del manguito es el subescapular.' }], focus: ['Músculo supraespinoso'] },
    { id: 'hom-r2', axis: 'Clínica', q: 'El arco doloroso de 60° a 120° se explica porque…', options: [{ t: 'ahí el espacio subacromial es mínimo', ok: true, why: 'El tendón y la bolsa quedan comprimidos bajo el acromion.' }, { t: 'el deltoides alcanza su máxima tensión', why: 'La tensión no produce ese patrón delimitado.' }, { t: 'se estira el plexo braquial', why: 'Daría síntomas neurológicos.' }] },
    { id: 'hom-r3', axis: 'Estructura', q: 'El manguito rotador está formado por…', options: [{ t: 'supraespinoso, infraespinoso, redondo menor y subescapular', ok: true, why: 'Tres rotadores externos o abductores y uno interno.' }, { t: 'deltoides, bíceps y tríceps', why: 'Son motores del brazo, no del manguito.' }, { t: 'trapecio y romboides', why: 'Estabilizan la escápula.' }], focus: ['Músculo supraespinoso', 'Músculo infraespinoso', 'Músculo subescapular'] },
    { id: 'hom-r4', axis: 'Clínica', q: 'Un paciente no puede sostener el brazo al bajarlo despacio. Esto sugiere…', options: [{ t: 'rotura completa del manguito', ok: true, why: 'Es el signo del brazo caído.' }, { t: 'tendinopatía leve', why: 'Conservaría la fuerza.' }, { t: 'bursitis aislada', why: 'Da dolor, no pérdida de fuerza.' }] },
    { id: 'hom-r5', axis: 'Función', q: 'El par de fuerzas del hombro consiste en que…', options: [{ t: 'el deltoides eleva y el manguito comprime y centra la cabeza', ok: true, why: 'Si falta uno de los dos componentes, el movimiento pierde eficiencia.' }, { t: 'el manguito eleva y el deltoides estabiliza', why: 'Es al revés.' }, { t: 'ambos elevan en la misma dirección', why: 'Entonces la cabeza ascendería siempre.' }], focus: ['Músculo deltoides — porción acromial (media)', 'Músculo deltoides — porción clavicular (anterior)', 'Músculo deltoides — porción espinal (posterior)', 'Músculo supraespinoso'] },
  ],
};
