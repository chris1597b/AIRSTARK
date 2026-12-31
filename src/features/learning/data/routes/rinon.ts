import type { OrganRoute, SimResult, SimValues } from '../../types.ts';
import { clamp, fmt, sample, TINT } from '../../engine/math.ts';

/** Autorregulación renal: el flujo se mantiene estable entre ~80 y 180 mmHg de PAM. */
export const autoreg = (pam: number, afe: number, efe: number) => {
  const plateau = clamp((pam - 40) / 40, 0, 1) * clamp((200 - pam) / 20, 0, 1);
  const base = 0.25 + 0.75 * plateau;
  return clamp(base * (pam / 100) ** (1 - plateau * 0.85), 0, 2) * afe * efe;
};

export function kidney(v: SimValues) {
  const afe = 2 - v.afer / 100; // vasoconstricción aferente reduce el flujo
  const efe = 0.6 + v.efer / 125; // la eferente sostiene la presión del glomérulo
  const flujo = autoreg(v.pam, afe, efe);
  const pgc = clamp(45 + (v.pam - 100) * 0.08 * (2 - afe) + (v.efer - 100) * 0.18, 10, 75);
  const neta = Math.max(0, pgc - v.ponc - 15);
  const tfg = clamp(neta * 7.5 * (v.nefronas / 100) * clamp(flujo, 0, 2), 0, 200);
  const creat = clamp(1400 / Math.max(6, tfg) / 14, 0.5, 14);
  return { tfg, pgc, neta, creat, flujo };
}

const NORMAL = { pam: 95, afer: 100, efer: 100, ponc: 28, nefronas: 100 };

function compute(v: SimValues): SimResult {
  const r = kidney(v);
  const reading = [`Presión en el capilar glomerular ${fmt(r.pgc)} mmHg − oncótica ${fmt(v.ponc)} − presión en la cápsula 15 = ${fmt(r.neta)} mmHg de presión de filtración.`,
    `Con ${fmt(v.nefronas)} % de nefronas, la filtración es de ${fmt(r.tfg)} mL/min.`];
  if (v.pam >= 80 && v.pam <= 180 && v.afer > 85 && v.afer < 115) reading.push('Dentro del rango de autorregulación, el flujo renal se mantiene casi constante aunque cambie la presión.');
  if (v.afer < 80) reading.push('La arteriola aferente contraída reduce el flujo que llega al glomérulo: menos filtración.');
  if (v.efer < 80) reading.push('Sin tono en la arteriola eferente, la presión dentro del glomérulo cae y la filtración se desploma aunque llegue sangre.');
  if (v.pam > 180) reading.push('Por encima del rango de autorregulación, la presión se transmite al glomérulo: es el daño de la emergencia hipertensiva.');
  if (r.tfg < 60) reading.push(`La creatinina sube a ${fmt(r.creat, 1)} mg/dL. Recuerda que sube tarde: ya se perdió buena parte de la función.`);
  return {
    outputs: [
      { id: 'tfg', label: 'Filtración glomerular', unit: 'mL/min', value: r.tfg, digits: 0, normal: [90, 130] },
      { id: 'pgc', label: 'Presión en el glomérulo', unit: 'mmHg', value: r.pgc, digits: 0, normal: [40, 55] },
      { id: 'neta', label: 'Presión de filtración', unit: 'mmHg', value: r.neta, digits: 0, normal: [8, 18] },
      { id: 'creat', label: 'Creatinina estimada', unit: 'mg/dL', value: r.creat, digits: 1, normal: [0.6, 1.2] },
    ],
    chart: {
      title: 'Autorregulación: filtración frente a presión arterial media',
      x: 'PAM (mmHg)', y: 'TFG (mL/min)', xRange: [40, 200], yRange: [0, 160],
      series: [
        { label: 'Riñón sano', points: sample((p) => kidney({ ...NORMAL, pam: p }).tfg, 40, 200, 40), tone: 'ref' },
        { label: 'Tu riñón', points: sample((p) => kidney({ ...v, pam: p }).tfg, 40, 200, 40), tone: 'main' },
      ],
      bands: [{ from: 80, to: 180, label: 'Rango de autorregulación', tone: 'ok' }],
      marker: { x: v.pam, y: r.tfg, label: `${fmt(r.tfg)} mL/min` },
    },
    reading,
    visual: {
      highlight: ['Riñón'],
      tint: r.tfg < 30 ? TINT.bad : r.tfg < 60 ? TINT.warn : TINT.ok,
      pulse: { bpm: 70, amp: 0.012, kind: 'beat' },
    },
  };
}

export const rinon: OrganRoute = {
  id: 'rinon',
  name: 'Riñón',
  system: 'Urinario',
  hook: 'Tres medicinas comunes, cada una inofensiva por su cuenta. Juntas, paran el riñón.',
  show: ['Riñón', 'Uréter', 'Vejiga urinaria', 'Uretra', 'Arteria renal', 'Vena renal', 'Aorta descendente', 'Vena cava inferior', 'Glándula suprarrenal'],
  ghost: ['Aorta descendente', 'Vena cava inferior'],
  frame: ['Riñón', 'Arteria renal'],
  match: { systems: ['uri'], names: ['Arteria renal', 'Vena renal', 'Glándula suprarrenal'] },
  structures: [
    { names: ['Riñón'], label: 'Riñón', fn: 'Filtra unos 180 L al día y devuelve casi todo: regula volumen, electrolitos y ácido-base.', path: 'Si cae la filtración se acumulan urea, creatinina, potasio y ácidos.' },
    { names: ['Arteria renal'], label: 'Arteria renal', fn: 'Lleva cerca de la quinta parte del gasto cardíaco a los riñones.', path: 'Su estenosis activa el eje renina-angiotensina: hipertensión renovascular.' },
    { names: ['Uréter'], label: 'Uréter', fn: 'Conduce la orina con ondas peristálticas. Se estrecha en tres puntos.', path: 'Un cálculo impactado causa cólico renal e hidronefrosis.' },
    { names: ['Vejiga urinaria'], label: 'Vejiga', fn: 'Almacena la orina y la expulsa de forma coordinada.', path: 'Su obstrucción distal produce retención y, si persiste, daño renal.' },
    { names: ['Glándula suprarrenal'], label: 'Glándula suprarrenal', fn: 'Produce aldosterona, que retiene sodio y elimina potasio.', path: 'Su exceso da hipertensión con potasio bajo.' },
  ],
  sim: {
    title: 'Filtración glomerular',
    question: '¿Qué sostiene la filtración cuando baja la presión?',
    params: [
      { id: 'pam', label: 'Presión arterial media', unit: 'mmHg', min: 40, max: 200, step: 1, help: 'Presión con la que llega la sangre.' },
      { id: 'afer', label: 'Calibre arteriola aferente', unit: '%', min: 40, max: 160, step: 1, help: 'La entrada al glomérulo. Las prostaglandinas la mantienen abierta.' },
      { id: 'efer', label: 'Tono arteriola eferente', unit: '%', min: 40, max: 160, step: 1, help: 'La salida. La angiotensina II la contrae y retiene presión dentro.' },
      { id: 'ponc', label: 'Presión oncótica', unit: 'mmHg', min: 10, max: 40, step: 1, help: 'Las proteínas del plasma retienen agua.' },
      { id: 'nefronas', label: 'Nefronas funcionantes', unit: '%', min: 10, max: 100, step: 5, help: 'Masa renal útil.' },
    ],
    scenarios: [
      { id: 'normal', label: 'Riñón sano', values: NORMAL, setup: 'Adulto sano, bien hidratado.', mechanism: 'Entre 80 y 180 mmHg, las arteriolas ajustan su calibre y la filtración apenas cambia.' },
      {
        id: 'triple', label: 'Triple golpe', values: { pam: 72, afer: 62, efer: 64, ponc: 28, nefronas: 100 },
        setup: 'Paciente deshidratado que toma IECA, diurético y antiinflamatorio. El AINE bloquea las prostaglandinas que dilatan la aferente; el IECA quita la angiotensina II que contrae la eferente; el diurético baja el volumen.',
        predict: {
          q: '¿Por qué el daño es mayor que con cualquiera de los tres por separado?',
          options: [
            { t: 'Se bloquean a la vez los dos mecanismos que sostienen la presión de filtración', ok: true, why: 'El riñón compensa la baja presión dilatando la entrada y cerrando la salida. Cada fármaco quita uno de los dos y el volumen bajo elimina el margen.' },
            { t: 'Los tres fármacos son tóxicos para el túbulo', why: 'El AINE puede dar nefritis intersticial, pero aquí el mecanismo es hemodinámico y reversible.' },
            { t: 'Obstruyen el uréter', why: 'No hay obstrucción: el problema está dentro del glomérulo.' },
          ],
        },
        mechanism: 'Es daño funcional: suele revertir al suspender los fármacos y reponer volumen. Mueve el tono eferente de vuelta a 100 y mira cuánto recupera la filtración.',
      },
      {
        id: 'hipotension', label: 'Hipotensión sin fármacos', values: { pam: 60, afer: 115, efer: 118, ponc: 28, nefronas: 100 },
        setup: 'Caída de presión por pérdida de volumen, con el riñón libre de fármacos.',
        predict: {
          q: 'Con PAM de 60 mmHg, ¿cómo responde el riñón por sí solo?',
          options: [
            { t: 'Dilata la aferente y contrae la eferente para sostener la filtración', ok: true, why: 'Es la autorregulación, pero por debajo de 70-80 mmHg ya no alcanza y la filtración empieza a caer.' },
            { t: 'Contrae la aferente para proteger el glomérulo', why: 'Eso reduciría aún más la filtración.' },
            { t: 'No cambia nada: la filtración depende solo de la presión', why: 'Si así fuera, cada cambio postural modificaría la diuresis.' },
          ],
        },
        mechanism: 'Por eso un paciente puede tener creatinina normal hasta que la presión baja del rango de autorregulación.',
      },
      {
        id: 'erc', label: 'Enfermedad renal crónica', values: { pam: 105, afer: 100, efer: 100, ponc: 28, nefronas: 35 },
        setup: 'Diabetes e hipertensión de años dejaron un tercio de las nefronas.',
        predict: {
          q: '¿Por qué la creatinina se mantuvo normal durante años?',
          options: [
            { t: 'Las nefronas restantes hiperfiltran y compensan', ok: true, why: 'La relación entre creatinina y filtración no es lineal: la creatinina sube de forma visible cuando ya se perdió cerca de la mitad de la función.' },
            { t: 'El riñón produce menos creatinina', why: 'La creatinina viene del músculo, no del riñón.' },
            { t: 'El hígado la elimina', why: 'Se elimina por filtración renal.' },
          ],
        },
        mechanism: 'La hiperfiltración acelera el daño. Por eso los IECA, ARA II e iSGLT2 protegen: bajan la presión dentro del glomérulo aunque la creatinina suba un poco al inicio.',
      },
    ],
    compute,
    model: 'Filtración = coeficiente × (presión capilar − oncótica − presión en la cápsula), modulada por autorregulación y masa de nefronas.',
    limits: 'Didáctico. La creatinina se estima con una relación inversa simplificada y no reemplaza una fórmula de TFG.',
  },
  cases: [
    {
      id: 'rin-1', title: 'Menos orina tras una gastroenteritis, varón de 71 años', level: 'Intermedio',
      vignette: 'Jubilado de Chiclayo, 71 años, hipertenso con enalapril e hidroclorotiazida. Tres días de diarrea. Por el dolor de rodillas viene tomando ibuprofeno cada 8 horas desde hace una semana. Orina muy poco desde ayer.',
      vitals: [{ k: 'PA', v: '96/58', alert: true }, { k: 'FC', v: '104', alert: true }, { k: 'FR', v: '18' }, { k: 'SatO₂', v: '97 %' }, { k: 'T°', v: '36,4' }],
      steps: [
        { id: 'a', kind: 'Estructura', q: 'Toca el órgano donde se produce el daño.', tap: { names: ['Riñón'], answer: 'Riñón', why: 'El daño está dentro del glomérulo, no en la vía urinaria: no hay globo vesical ni dolor cólico.' }, focus: ['Riñón'] },
        { id: 'b', kind: 'Mecanismo', reveal: 'Creatinina 3,1 mg/dL (basal 1,0). Urea 96 mg/dL. Potasio 5,8 mEq/L. Sodio urinario 12 mEq/L. Ecografía: riñones de tamaño normal, sin dilatación.', q: '¿Qué explica la caída de la filtración?', options: [
          { t: 'Hipoperfusión con bloqueo de las dos arteriolas que la compensan', ok: true, why: 'El AINE impide dilatar la aferente, el IECA impide contraer la eferente y la diarrea con diurético bajó el volumen. Es el triple golpe.' },
          { t: 'Obstrucción de la vía urinaria', why: 'La ecografía no muestra dilatación.' },
          { t: 'Necrosis tubular aguda establecida', why: 'Sería posible si se prolonga, pero un sodio urinario de 12 mEq/L indica que el túbulo todavía reabsorbe bien: el patrón es prerrenal.' },
          { t: 'Glomerulonefritis aguda', why: 'Faltan hematuria, cilindros hemáticos e hipertensión de novo.' },
        ], focus: ['Riñón', 'Arteria renal'], sim: 'triple' },
        { id: 'c', kind: 'Diagnóstico', q: 'Según KDIGO, ¿qué estadio de lesión renal aguda tiene?', options: [
          { t: 'Estadio 3: creatinina más de 3 veces la basal', ok: true, why: 'De 1,0 a 3,1 mg/dL es más del triple. KDIGO define lesión aguda por un aumento de 0,3 mg/dL en 48 h, por 1,5 veces la basal en 7 días o por diuresis baja.' },
          { t: 'Estadio 1', why: 'Corresponde a 1,5 a 1,9 veces la basal o un aumento de 0,3 mg/dL.' },
          { t: 'Estadio 2', why: 'Corresponde a 2,0 a 2,9 veces la basal.' },
          { t: 'No cumple criterios', why: 'Los cumple con holgura.' },
        ] },
        { id: 'd', kind: 'Estudios', q: 'El potasio es 5,8 mEq/L. ¿Qué pides de inmediato?', options: [
          { t: 'Electrocardiograma', ok: true, why: 'Busca ondas T picudas, PR largo y QRS ancho. El riesgo de arritmia depende más del trazado y de la velocidad del ascenso que del número.' },
          { t: 'Repetir el potasio en 12 horas', why: 'Demasiado tarde si ya hay cambios eléctricos.' },
          { t: 'Tomografía abdominal con contraste', why: 'El contraste puede agravar el daño y la ecografía ya descartó obstrucción.' },
          { t: 'Biopsia renal', why: 'No está indicada: la causa es clara y reversible.' },
        ] },
        { id: 'e', kind: 'Manejo', q: '¿Cuál es la conducta inicial?', options: [
          { t: 'Suspender AINE, IECA y diurético, reponer volumen y tratar el potasio según el electrocardiograma', ok: true, why: 'Quitar las tres causas y restaurar la perfusión suele revertir el cuadro en días. Se reintroduce el IECA cuando la función se recupere.' },
          { t: 'Mantener el enalapril porque protege el riñón', why: 'Protege a largo plazo en enfermedad crónica, no durante una lesión aguda por hipoperfusión.' },
          { t: 'Iniciar diálisis de urgencia', why: 'Se reserva para potasio refractario, acidosis grave, sobrecarga o uremia sintomática.' },
          { t: 'Furosemida en dosis altas para forzar la orina', why: 'No mejora la supervivencia ni la recuperación renal y agrava la hipovolemia.' },
        ], focus: ['Riñón'] },
      ],
      script: { dx: 'Lesión renal aguda prerrenal, KDIGO 3, por triple golpe farmacológico', chain: ['Diarrea y diurético: baja el volumen', 'AINE: no se dilata la aferente', 'IECA: no se contrae la eferente', 'Cae la presión de filtración', 'Oliguria, uremia e hiperpotasemia'], pearl: 'Ante toda lesión renal aguda, revisa primero la lista de medicamentos.' },
      source: 'KDIGO 2012 para lesión renal aguda. Riesgo del triple golpe: Lapi y col., BMJ 2013.',
    },
  ],
  review: [
    { id: 'rin-r1', axis: 'Función', q: 'Un AINE reduce la filtración porque…', options: [{ t: 'impide que las prostaglandinas dilaten la arteriola aferente', ok: true, why: 'Pesa sobre todo cuando el riñón ya depende de ellas: hipovolemia, insuficiencia cardíaca o cirrosis.' }, { t: 'bloquea la angiotensina II', why: 'Eso hacen el IECA y el ARA II, sobre la eferente.' }, { t: 'daña directamente el glomérulo', why: 'Puede dar nefritis intersticial, pero no es el mecanismo agudo habitual.' }], focus: ['Riñón'] },
    { id: 'rin-r2', axis: 'Clínica', q: 'Sodio urinario bajo con creatinina alta y orina concentrada sugiere…', options: [{ t: 'lesión prerrenal', ok: true, why: 'El túbulo sigue sano y ahorra sodio y agua.' }, { t: 'necrosis tubular aguda', why: 'El túbulo dañado pierde sodio: suele ser mayor de 40 mEq/L.' }, { t: 'obstrucción', why: 'Se ve dilatación en la ecografía.' }] },
    { id: 'rin-r3', axis: 'Función', q: 'La angiotensina II sostiene la filtración porque contrae…', options: [{ t: 'la arteriola eferente', ok: true, why: 'Al cerrar la salida, retiene presión dentro del glomérulo.' }, { t: 'la arteriola aferente', why: 'Eso reduciría el flujo de entrada.' }, { t: 'el uréter', why: 'No participa en la filtración.' }] },
    { id: 'rin-r4', axis: 'Clínica', q: 'La creatinina sube de forma tardía porque…', options: [{ t: 'las nefronas restantes hiperfiltran', ok: true, why: 'La relación entre creatinina y filtración es curva: hace falta perder cerca de la mitad para que suba de forma clara.' }, { t: 'se elimina también por el hígado', why: 'Su eliminación es renal.' }, { t: 'el laboratorio la mide con retraso', why: 'El retraso es fisiológico, no analítico.' }] },
    { id: 'rin-r5', axis: 'Estructura', q: 'Un cálculo se impacta con mayor frecuencia en…', options: [{ t: 'la unión ureterovesical', ok: true, why: 'Es el punto más estrecho del uréter, junto con la unión pieloureteral y el cruce de los vasos ilíacos.' }, { t: 'la pelvis renal', why: 'Es más amplia.' }, { t: 'la uretra prostática', why: 'El cálculo que llega a la vejiga suele expulsarse.' }], focus: ['Uréter'] },
  ],
};
