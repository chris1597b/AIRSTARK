import type { OrganRoute, SimResult, SimValues } from '../../types.ts';
import { fmt, sample, TINT } from '../../engine/math.ts';

const V0 = 10; // volumen sin tensión, mL
const PVC = 5; // presión venosa central, mmHg

/** Acoplamiento ventrículo-arterial: Ees (contractilidad) frente a Ea (carga arterial). */
export function heart(v: SimValues) {
  const ea = (v.rvs * v.fc) / 60;
  const vs = (v.ees * (v.vtd - V0)) / (v.ees + ea);
  const vts = v.vtd - vs;
  const gc = (vs * v.fc) / 1000;
  const pam = (gc * 1000) / 60 * v.rvs + PVC;
  const fe = (vs / v.vtd) * 100;
  const edp = (vol: number) => 0.6 * (Math.exp(0.024 * (vol - V0)) - 1);
  const pes = v.ees * (vts - V0);
  const pp = vs / 1.6;
  return { vs, vts, gc, pam, fe, edp, ptdvi: edp(v.vtd), pes, pas: pam + (2 * pp) / 3, pad: pam - pp / 3 };
}

const loop = (v: SimValues): [number, number][] => {
  const h = heart(v);
  const fill = sample(h.edp, h.vts, v.vtd, 14);
  const eject: [number, number][] = Array.from({ length: 13 }, (_, i) => {
    const k = i / 12;
    return [v.vtd - h.vs * k, h.pad + (h.pes - h.pad) * k + Math.sin(Math.PI * k) * (h.pas - h.pad) * 0.45];
  });
  return [...fill, ...eject, fill[0]];
};

const NORMAL = { fc: 70, vtd: 120, ees: 2, rvs: 1.1 };

function compute(v: SimValues): SimResult {
  const h = heart(v);
  const reading: string[] = [];
  reading.push(`Llenado de ${fmt(v.vtd)} mL y contractilidad de ${fmt(v.ees, 1)} mmHg/mL: el ventrículo expulsa ${fmt(h.vs)} mL por latido y deja ${fmt(h.vts)} mL.`);
  reading.push(`${fmt(h.vs)} mL × ${fmt(v.fc)} lpm = ${fmt(h.gc, 1)} L/min de gasto cardíaco.`);
  if (h.ptdvi > 18) reading.push(`La presión de llenado sube a ${fmt(h.ptdvi)} mmHg: se transmite a la aurícula izquierda y a las venas pulmonares, y el líquido pasa al alvéolo.`);
  else if (h.ptdvi < 4) reading.push('La presión de llenado es muy baja: hay poco retorno venoso que expulsar.');
  if (h.pam < 65) reading.push(`La PAM cae a ${fmt(h.pam)} mmHg, por debajo de lo que riñón y cerebro necesitan para mantener su flujo.`);
  if (h.fe <= 40) reading.push(`La fracción de eyección es ${fmt(h.fe)} %: disfunción sistólica.`);
  if (h.pam > 140) reading.push('Aviso del modelo: la resistencia está fija, así que la presión sube sin freno. En una persona, el barorreflejo bajaría la resistencia y la presión no llegaría tan alto.');
  const bad = h.fe <= 40 || h.pam < 65;
  return {
    outputs: [
      { id: 'gc', label: 'Gasto cardíaco', unit: 'L/min', value: h.gc, digits: 1, normal: [4, 8] },
      { id: 'fe', label: 'Fracción de eyección', unit: '%', value: h.fe, digits: 0, normal: [50, 70] },
      { id: 'pam', label: 'Presión arterial media', unit: 'mmHg', value: h.pam, digits: 0, normal: [70, 105] },
      { id: 'ptd', label: 'Presión telediastólica VI', unit: 'mmHg', value: h.ptdvi, digits: 0, normal: [4, 12] },
    ],
    chart: {
      title: 'Asa presión-volumen del ventrículo izquierdo',
      x: 'Volumen (mL)', y: 'Presión (mmHg)', xRange: [0, 220], yRange: [0, 180],
      series: [
        { label: 'Normal', points: loop(NORMAL), tone: 'ref', closed: true },
        { label: 'Actual', points: loop(v), tone: 'main', closed: true },
        { label: 'Contractilidad', points: [[V0, 0], [V0 + 180 / v.ees, 180]], tone: 'alt' },
      ],
    },
    reading,
    visual: {
      highlight: h.ptdvi > 18 ? ['Corazón (pared)', 'Venas pulmonares'] : ['Corazón (pared)'],
      tint: bad ? TINT.bad : h.gc < 4 || h.ptdvi > 14 ? TINT.warn : TINT.ok,
      pulse: { bpm: v.fc, amp: 0.02 + 0.1 * (h.fe / 100), kind: 'beat' },
    },
  };
}

export const corazon: OrganRoute = {
  id: 'corazon',
  name: 'Corazón',
  system: 'Cardiovascular',
  hook: 'Si el ventrículo pierde fuerza, ¿por qué el paciente se queja de los pulmones?',
  show: ['@Corazón', '@Corazón: arterias coronarias', '@Corazón: venas cardíacas', 'Aorta ascendente', 'Arco (cayado) de la aorta', 'Arterias pulmonares (tronco pulmonar)', 'Venas pulmonares', 'Vena cava superior'],
  frame: ['@Corazón', 'Aorta ascendente', 'Arco (cayado) de la aorta'],
  match: { systems: ['car'] },
  structures: [
    { names: ['Corazón (pared)'], label: 'Pared del corazón', fn: 'El miocardio genera la presión que abre las válvulas y expulsa la sangre.', path: 'Si se infarta o se dilata, baja la fracción de eyección y sube la presión de llenado.' },
    { names: ['Válvula mitral (bicúspide)'], label: 'Válvula mitral', fn: 'Deja pasar sangre de aurícula a ventrículo izquierdo e impide que vuelva en sístole.', path: 'Si no cierra, parte del volumen regresa a la aurícula y congestiona el pulmón.' },
    { names: ['Válvula tricúspide'], label: 'Válvula tricúspide', fn: 'Separa aurícula y ventrículo derechos.', path: 'Su insuficiencia eleva la presión venosa: ingurgitación yugular, hepatomegalia y edema.' },
    { names: ['Rama interventricular anterior (descendente anterior)'], label: 'Arteria descendente anterior', fn: 'Irriga la cara anterior y los dos tercios anteriores del tabique.', path: 'Su oclusión causa infarto anterior y puede dejar un ventrículo sin fuerza.' },
    { names: ['Arteria coronaria derecha'], label: 'Arteria coronaria derecha', fn: 'Irriga el ventrículo derecho y, en la mayoría, la cara inferior y el nodo AV.', path: 'Su oclusión produce infarto inferior, a veces con bradicardia o bloqueo.' },
    { names: ['Venas pulmonares'], label: 'Venas pulmonares', fn: 'Llevan sangre oxigenada a la aurícula izquierda.', path: 'Transmiten hacia el pulmón la presión alta del corazón izquierdo: edema pulmonar.' },
    { names: ['Aorta ascendente', 'Arco (cayado) de la aorta'], label: 'Aorta ascendente y cayado', fn: 'Recibe el volumen de cada latido y amortigua la presión.', path: 'Rígida o estrechada, aumenta la poscarga que debe vencer el ventrículo.' },
  ],
  sim: {
    title: 'Bomba cardíaca',
    question: '¿Qué determina cuánta sangre sale en cada latido?',
    params: [
      { id: 'vtd', label: 'Precarga', unit: 'mL', min: 50, max: 200, step: 5, help: 'Volumen telediastólico: cuánto se llena el ventrículo.' },
      { id: 'ees', label: 'Contractilidad', unit: 'mmHg/mL', min: 0.5, max: 4, step: 0.1, digits: 1, help: 'Fuerza propia del miocardio (elastancia telesistólica).' },
      { id: 'rvs', label: 'Poscarga', unit: 'mmHg·s/mL', min: 0.4, max: 2.2, step: 0.05, digits: 2, help: 'Resistencia vascular sistémica contra la que se expulsa.' },
      { id: 'fc', label: 'Frecuencia', unit: 'lpm', min: 40, max: 160, step: 1, help: 'Latidos por minuto. El modelo 3D late a este ritmo.' },
    ],
    scenarios: [
      { id: 'normal', label: 'Reposo sano', values: NORMAL, setup: 'Adulto sano en reposo.', mechanism: 'Contractilidad y carga arterial están acopladas: se expulsa algo más de la mitad del llenado, con baja presión diastólica.' },
      {
        id: 'ic', label: 'Falla sistólica', values: { fc: 95, vtd: 165, ees: 0.8, rvs: 1.35 },
        setup: 'El miocardio perdió fuerza tras un infarto anterior extenso. Los barorreceptores activan el simpático y el riñón retiene sodio.',
        predict: {
          q: 'Con el ventrículo dilatado y débil, ¿qué pasará con la presión telediastólica?',
          options: [
            { t: 'Subirá, y congestionará el pulmón', ok: true, why: 'Queda más sangre sin expulsar y el riñón retiene volumen: el ventrículo trabaja en la parte empinada de su curva de llenado.' },
            { t: 'Bajará, porque el ventrículo está dilatado', why: 'Dilatarse no quita presión: a mayor volumen, la pared se estira y la presión sube de forma exponencial.' },
            { t: 'No cambiará, porque el problema es sistólico', why: 'La sístole y la diástole están encadenadas: lo que no sale en sístole se suma al llenado siguiente.' },
          ],
        },
        mechanism: 'La taquicardia y la vasoconstricción sostienen la presión arterial a corto plazo, pero aumentan la poscarga de un músculo débil. El precio es una presión de llenado alta que se transmite al pulmón.',
      },
      {
        id: 'hipovolemia', label: 'Hemorragia', values: { fc: 120, vtd: 70, ees: 2.4, rvs: 1.4 },
        setup: 'Pérdida aguda de más de un litro de sangre. El músculo cardíaco está sano.',
        predict: {
          q: '¿Qué variable explica la caída del gasto cardíaco?',
          options: [
            { t: 'La precarga', ok: true, why: 'Hay menos retorno venoso: el ventrículo se llena poco y no tiene qué expulsar, aunque se contraiga con fuerza.' },
            { t: 'La contractilidad', why: 'El simpático la aumenta. La fracción de eyección se mantiene cerca de lo normal.' },
            { t: 'La frecuencia cardíaca', why: 'La taquicardia es la compensación, no la causa.' },
          ],
        },
        mechanism: 'La presión media puede verse casi normal mientras el gasto ya cayó. Por eso la taquicardia y la mala perfusión avisan antes que la hipotensión.',
      },
      {
        id: 'sepsis', label: 'Vasodilatación séptica', values: { fc: 115, vtd: 100, ees: 2, rvs: 0.5 },
        setup: 'Infección grave con vasodilatación periférica intensa.',
        predict: {
          q: '¿Cómo estará el gasto cardíaco respecto de lo normal?',
          options: [
            { t: 'Normal o alto, con presión baja', ok: true, why: 'Al caer la resistencia, el ventrículo expulsa con facilidad. El problema es la presión de perfusión, no el flujo total.' },
            { t: 'Muy bajo, con presión alta', why: 'Ese perfil corresponde a una bomba débil con vasoconstricción.' },
            { t: 'Muy bajo, con presión baja', why: 'Puede pasar en fases tardías con depresión miocárdica, pero no es el perfil inicial.' },
          ],
        },
        mechanism: 'Presión = flujo × resistencia. Si la resistencia se reduce a la mitad, la PAM cae aunque el gasto suba. Es la razón de usar un vasopresor.',
      },
    ],
    compute,
    model: 'Elastancia variable en el tiempo: VS = Ees · (VTD − V₀) / (Ees + RVS · FC/60). PAM = GC · RVS + PVC.',
    limits: 'Modelo estacionario para aprender relaciones. No incluye pericardio, ventrículo derecho ni reflejos automáticos.',
  },
  cases: [
    {
      id: 'cor-1', title: 'Disnea al acostarse en un varón de 62 años', level: 'Intermedio',
      vignette: 'Agricultor de Ferreñafe, 62 años, hipertenso y con un infarto anterior hace dos años. Dejó sus medicinas hace un mes. Desde hace una semana se ahoga al subir una cuadra, duerme con tres almohadas y anoche despertó con falta de aire.',
      vitals: [{ k: 'PA', v: '104/72' }, { k: 'FC', v: '98', alert: true }, { k: 'FR', v: '26', alert: true }, { k: 'SatO₂', v: '90 %', alert: true }, { k: 'T°', v: '36,6' }],
      steps: [
        { id: 'a', kind: 'Estructura', q: 'Toca en el modelo la arteria cuya oclusión explica su infarto anterior.', tap: { names: ['Rama interventricular anterior (descendente anterior)', 'Tronco de la arteria coronaria izquierda'], answer: 'Arteria descendente anterior', why: 'Desciende por el surco interventricular anterior e irriga la cara anterior y la mayor parte del tabique. Su infarto dejó una zona amplia que ya no se contrae.' }, focus: ['Rama interventricular anterior (descendente anterior)'] },
        { id: 'b', kind: 'Mecanismo', reveal: 'Examen: crepitantes en ambas bases, tercer ruido, ingurgitación yugular y edema con fóvea hasta rodillas.', q: '¿Cuál es la cadena que lleva de su ventrículo a los crepitantes?', options: [
          { t: 'Menor contractilidad → más volumen residual → sube la presión de llenado → sube la presión capilar pulmonar', ok: true, why: 'Es la falla retrógrada: la presión del ventrículo izquierdo se transmite a la aurícula, a las venas pulmonares y al capilar, que trasuda.' },
          { t: 'Menor contractilidad → baja la presión de llenado → colapso alveolar', why: 'La presión de llenado sube. Los alvéolos se llenan de líquido, no se colapsan por falta de presión.' },
          { t: 'Hipertensión → rotura de capilares pulmonares → sangrado', why: 'Tiene la presión arterial en el límite bajo y no hay hemoptisis. El líquido es un trasudado.' },
          { t: 'Infección alveolar → consumo de surfactante', why: 'No tiene fiebre y el cuadro es bilateral, posicional y con signos venosos sistémicos.' },
        ], focus: ['Corazón (pared)', 'Venas pulmonares'], sim: 'ic' },
        { id: 'c', kind: 'Diagnóstico', q: '¿Qué diagnóstico integra mejor la historia y el examen?', options: [
          { t: 'Insuficiencia cardíaca descompensada', ok: true, why: 'Ortopnea, disnea paroxística nocturna, tercer ruido e ingurgitación yugular, con un desencadenante claro: suspender el tratamiento.' },
          { t: 'Neumonía bilateral', why: 'Faltan fiebre, tos productiva y foco. No explica la ingurgitación ni el edema.' },
          { t: 'Exacerbación de EPOC', why: 'No hay sibilancias ni antecedente de tabaco o humo. El tercer ruido apunta al ventrículo.' },
          { t: 'Síndrome nefrótico', why: 'Causa edema, pero no tercer ruido ni ortopnea con ingurgitación yugular.' },
        ], focus: ['Corazón (pared)'] },
        { id: 'd', kind: 'Estudios', q: '¿Qué estudio confirma el mecanismo y define el tratamiento a largo plazo?', options: [
          { t: 'Ecocardiograma', ok: true, why: 'Mide la fracción de eyección, la motilidad y las válvulas. Una FEVI de 40 % o menos define la falla con fracción reducida.' },
          { t: 'Radiografía de tórax sola', why: 'Muestra congestión y cardiomegalia, útil al inicio, pero no mide la función.' },
          { t: 'Tomografía de tórax con contraste', why: 'Se reserva si hay sospecha de embolia o disección. Aquí retrasa el manejo.' },
          { t: 'Troponina aislada', why: 'Ayuda a buscar un nuevo infarto como desencadenante, pero no evalúa la bomba.' },
        ], focus: ['Corazón (pared)', 'Válvula mitral (bicúspide)'] },
        { id: 'e', kind: 'Manejo', reveal: 'Ecocardiograma: FEVI 28 %, aquinesia anterior, sin valvulopatía grave.', q: '¿Cuál es la conducta inicial más adecuada en emergencia?', options: [
          { t: 'Diurético de asa endovenoso, oxígeno por la hipoxemia y buscar el desencadenante', ok: true, why: 'Baja la presión de llenado y alivia el pulmón. Una vez estable se reinician los fármacos que mejoran la supervivencia: IECA/ARNI, betabloqueador, antagonista mineralocorticoide e iSGLT2.' },
          { t: 'Un litro de solución salina en bolo por la presión límite', why: 'El problema es exceso de volumen intravascular pulmonar: empeoraría el edema.' },
          { t: 'Iniciar betabloqueador a dosis plena de inmediato', why: 'Es parte del tratamiento crónico, pero se inicia a dosis baja y sin congestión activa.' },
          { t: 'Antibiótico empírico y observación', why: 'No hay datos de infección y se pierde tiempo en un paciente hipoxémico.' },
        ], focus: ['Venas pulmonares'] },
      ],
      script: { dx: 'Insuficiencia cardíaca con fracción de eyección reducida, descompensada', chain: ['Oclusión de la descendente anterior', 'Miocardio anterior sin contracción', 'Baja la contractilidad y sube el volumen residual', 'Sube la presión de llenado', 'Congestión pulmonar y sistémica'], pearl: 'Tercer ruido e ingurgitación yugular orientan a origen cardíaco cuando la disnea tiene varias causas posibles.' },
      source: 'Guía AHA/ACC/HFSA de insuficiencia cardíaca, 2022.',
    },
  ],
  review: [
    { id: 'cor-r1', axis: 'Función', q: 'Con la misma contractilidad, ¿qué efecto tiene aumentar la poscarga sobre el volumen sistólico?', options: [{ t: 'Lo disminuye', ok: true, why: 'El ventrículo gasta más presión en abrir la válvula y expulsa menos volumen.' }, { t: 'Lo aumenta', why: 'Eso ocurre al aumentar la precarga o la contractilidad.' }, { t: 'No lo cambia', why: 'El volumen sistólico depende del equilibrio entre contractilidad y carga arterial.' }], focus: ['Aorta ascendente', 'Arco (cayado) de la aorta'] },
    { id: 'cor-r2', axis: 'Clínica', q: 'En la insuficiencia ventricular izquierda, la ortopnea aparece porque al acostarse…', options: [{ t: 'aumenta el retorno venoso y la presión capilar pulmonar', ok: true, why: 'El líquido de las piernas vuelve a la circulación y un ventrículo débil no puede manejarlo.' }, { t: 'baja la presión de la aurícula izquierda', why: 'Al contrario, sube.' }, { t: 'el diafragma se paraliza', why: 'El diafragma asciende un poco, pero el mecanismo principal es la redistribución de volumen.' }], focus: ['Venas pulmonares'] },
    { id: 'cor-r3', axis: 'Función', q: 'La fracción de eyección se calcula como…', options: [{ t: 'volumen sistólico ÷ volumen telediastólico', ok: true, why: 'Es la proporción del llenado que se expulsa. Lo habitual es 50 a 70 %.' }, { t: 'gasto cardíaco ÷ frecuencia', why: 'Eso da el volumen sistólico.' }, { t: 'volumen telesistólico ÷ volumen telediastólico', why: 'Eso es la fracción que queda, no la que sale.' }], focus: ['Corazón (pared)'] },
    { id: 'cor-r4', axis: 'Clínica', q: 'Taquicardia, piel fría, yugulares planas y fracción de eyección normal tras un trauma sugieren…', options: [{ t: 'baja precarga por hemorragia', ok: true, why: 'El músculo funciona, pero no tiene volumen que expulsar.' }, { t: 'choque cardiogénico', why: 'Tendría yugulares ingurgitadas y función deprimida.' }, { t: 'choque séptico', why: 'Al inicio suele haber piel caliente y resistencia baja.' }] },
    { id: 'cor-r5', axis: 'Estructura', q: 'Un infarto inferior con bloqueo AV compromete con mayor frecuencia…', options: [{ t: 'la arteria coronaria derecha', ok: true, why: 'En la mayoría de personas da la rama del nodo AV y la interventricular posterior.' }, { t: 'la descendente anterior', why: 'Irriga la cara anterior y el tabique anterior.' }, { t: 'la circunfleja', why: 'Irriga la cara lateral. Solo da el nodo AV en una minoría con dominancia izquierda.' }], focus: ['Arteria coronaria derecha'] },
  ],
};
