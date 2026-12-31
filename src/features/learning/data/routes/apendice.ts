import type { OrganRoute, SimResult, SimValues } from '../../types.ts';
import { clamp, fmt, sample, TINT } from '../../engine/math.ts';

/** Modelo clásico simplificado: obstrucción → presión → isquemia. Ver nota de limitaciones. */
export const presionLuz = (h: number, obstr: number) => clamp(8 + (obstr / 100) * 46 * (1 - Math.exp(-h / 11)), 5, 60);

export function appendix(v: SimValues) {
  const p = presionLuz(v.horas, v.obstr);
  const perf = clamp(100 - Math.max(0, (p - 28) * 3.4), 0, 100);
  const alvarado = (v.migra ? 1 : 0) + (v.anorexia ? 1 : 0) + (v.nausea ? 1 : 0)
    + (p > 14 ? 2 : 0) + (p > 26 ? 1 : 0) + (v.temp >= 37.3 ? 1 : 0)
    + (v.leuco >= 10 ? 2 : 0) + (v.desvio ? 1 : 0);
  return { p, perf, alvarado: clamp(alvarado, 0, 10), rotura: p >= 40 && v.horas > 36 };
}

const NORMAL = { horas: 0, obstr: 0, temp: 36.6, leuco: 7, migra: 0, anorexia: 0, nausea: 0, desvio: 0 };

function compute(v: SimValues): SimResult {
  const r = appendix(v);
  const reading = [`A las ${fmt(v.horas)} horas con ${fmt(v.obstr)} % de obstrucción, la presión en la luz llega a ${fmt(r.p)} mmHg.`];
  if (r.p > 20) reading.push('La presión supera la de las vénulas de la pared: aparece congestión y edema.');
  if (r.p > 30) reading.push(`El flujo capilar baja al ${fmt(r.perf)} %: isquemia de la mucosa, invasión bacteriana y necrosis.`);
  if (v.horas > 12 && v.migra) reading.push('El dolor migró: el peritoneo parietal, con inervación somática precisa, ya está inflamado en la fosa ilíaca derecha.');
  reading.push(`Puntaje de Alvarado estimado: ${fmt(r.alvarado)}/10.`);
  return {
    outputs: [
      { id: 'p', label: 'Presión en la luz', unit: 'mmHg', value: r.p, digits: 0, normal: [5, 15] },
      { id: 'perf', label: 'Perfusión de la pared', unit: '%', value: r.perf, digits: 0, normal: [80, 100] },
      { id: 'alv', label: 'Alvarado', unit: '/10', value: r.alvarado, digits: 0, normal: [0, 3] },
    ],
    chart: {
      title: 'Presión dentro del apéndice con el paso de las horas',
      x: 'Horas desde el inicio', y: 'Presión (mmHg)', xRange: [0, 72], yRange: [0, 60],
      series: [
        { label: 'Obstrucción parcial (40 %)', points: sample((h) => presionLuz(h, 40), 0, 72, 36), tone: 'ref' },
        { label: 'Tu escenario', points: sample((h) => presionLuz(h, v.obstr), 0, 72, 36), tone: 'main' },
      ],
      bands: [{ from: 20, to: 30, label: 'Congestión venosa', tone: 'warn' }, { from: 30, to: 60, label: 'Isquemia', tone: 'bad' }],
      marker: { x: v.horas, y: r.p, label: `${fmt(r.p)} mmHg` },
    },
    reading,
    visual: {
      highlight: ['Apéndice vermiforme'],
      tint: r.p > 30 ? TINT.bad : r.p > 20 ? TINT.warn : TINT.ok,
      pulse: { bpm: 10, amp: 0.02, kind: 'breath', targets: ['Apéndice vermiforme'] },
    },
  };
}

export const apendice: OrganRoute = {
  id: 'apendice',
  name: 'Apéndice',
  system: 'Digestivo',
  hook: 'El dolor empieza en el ombligo y termina en la fosa ilíaca derecha. ¿Quién lo mueve?',
  show: ['Apéndice vermiforme', 'Colon', 'Íleon', 'Tenia libre del colon', 'Yeyuno', 'Recto'],
  ghost: ['Yeyuno', 'Recto'],
  frame: ['Apéndice vermiforme', 'Íleon'],
  match: { names: ['Apéndice vermiforme', 'Colon', 'Íleon', 'Tenia libre del colon'] },
  structures: [
    { names: ['Apéndice vermiforme'], label: 'Apéndice vermiforme', fn: 'Divertículo del ciego con tejido linfoide. Su posición más frecuente es retrocecal.', path: 'Al obstruirse se distiende, se isquemia y se perfora.' },
    { names: ['Colon'], label: 'Ciego y colon', fn: 'Absorbe agua y electrolitos. El ciego aloja la base del apéndice.', path: 'La inflamación vecina produce íleo y dolor a la descompresión.' },
    { names: ['Tenia libre del colon'], label: 'Tenias del colon', fn: 'Las tres tenias convergen en la base del apéndice.', path: 'Seguirlas es la referencia quirúrgica para encontrarlo.' },
    { names: ['Íleon'], label: 'Íleon terminal', fn: 'Desemboca en el ciego por la válvula ileocecal.', path: 'Su inflamación (ileítis o enfermedad de Crohn) simula una apendicitis.' },
  ],
  sim: {
    title: 'Obstrucción y presión',
    question: '¿Por qué el dolor cambia de lugar y por qué el tiempo importa?',
    params: [
      { id: 'horas', label: 'Horas desde el inicio', unit: 'h', min: 0, max: 72, step: 1, help: 'Tiempo de evolución de los síntomas.' },
      { id: 'obstr', label: 'Grado de obstrucción', unit: '%', min: 0, max: 100, step: 5, help: 'Fecalito, hiperplasia linfoide o parásito.' },
      { id: 'temp', label: 'Temperatura', unit: '°C', min: 36, max: 40, step: 0.1, digits: 1, help: 'Suma 1 punto de Alvarado desde 37,3 °C.' },
      { id: 'leuco', label: 'Leucocitos', unit: 'mil/mm³', min: 4, max: 25, step: 0.5, digits: 1, help: 'Suma 2 puntos desde 10 000.' },
      { id: 'migra', label: 'Dolor migratorio', unit: 'sí=1', min: 0, max: 1, step: 1, help: 'Del epigastrio u ombligo a la fosa ilíaca derecha.' },
      { id: 'anorexia', label: 'Anorexia', unit: 'sí=1', min: 0, max: 1, step: 1, help: 'Pérdida de apetito.' },
      { id: 'nausea', label: 'Náusea o vómito', unit: 'sí=1', min: 0, max: 1, step: 1, help: 'Aparece después del dolor.' },
      { id: 'desvio', label: 'Desviación izquierda', unit: 'sí=1', min: 0, max: 1, step: 1, help: 'Neutrofilia en el hemograma.' },
    ],
    scenarios: [
      { id: 'normal', label: 'Sin obstrucción', values: NORMAL, setup: 'Apéndice permeable.', mechanism: 'El moco drena al ciego y la presión se mantiene baja.' },
      {
        id: 'visceral', label: 'Primeras horas', values: { horas: 5, obstr: 70, temp: 36.9, leuco: 9, migra: 0, anorexia: 1, nausea: 1, desvio: 0 },
        setup: 'La luz se obstruyó. El apéndice se distiende, pero la inflamación aún no toca el peritoneo parietal.',
        predict: {
          q: '¿Dónde siente el dolor y por qué ahí?',
          options: [
            { t: 'Alrededor del ombligo, mal localizado, porque es dolor visceral', ok: true, why: 'Las fibras del apéndice entran por el décimo segmento torácico. El cerebro lo refiere a esa franja de la pared, no al órgano.' },
            { t: 'En la fosa ilíaca derecha desde el inicio', why: 'Eso ocurre después, cuando se inflama el peritoneo parietal.' },
            { t: 'En el hombro derecho', why: 'Ese patrón corresponde a irritación diafragmática.' },
          ],
        },
        mechanism: 'En esta fase el abdomen suele estar blando. El cuadro es inespecífico y por eso se confunde con una gastroenteritis.',
      },
      {
        id: 'parietal', label: 'Doce horas después', values: { horas: 16, obstr: 85, temp: 37.8, leuco: 14, migra: 1, anorexia: 1, nausea: 1, desvio: 1 },
        setup: 'La inflamación atravesó la pared y alcanzó el peritoneo que recubre la fosa ilíaca derecha.',
        predict: {
          q: '¿Por qué ahora el dolor se localiza con precisión?',
          options: [
            { t: 'El peritoneo parietal tiene inervación somática, que localiza bien', ok: true, why: 'Esa es la migración clásica: de visceral difuso a somático preciso en el punto de McBurney.' },
            { t: 'El apéndice se movió de lugar', why: 'No se desplaza: cambia el tipo de inervación que transmite el dolor.' },
            { t: 'Porque el paciente ya identifica mejor el dolor', why: 'Es un cambio anatómico y fisiológico, no de percepción subjetiva.' },
          ],
        },
        mechanism: 'Aparecen el dolor a la descompresión y la defensa. El puntaje de Alvarado sube.',
      },
      {
        id: 'perforacion', label: 'Evolución prolongada', values: { horas: 52, obstr: 100, temp: 38.6, leuco: 19, migra: 1, anorexia: 1, nausea: 1, desvio: 1 },
        setup: 'Pasaron más de dos días sin consultar.',
        predict: {
          q: '¿Qué ocurre con la pared del apéndice?',
          options: [
            { t: 'La presión supera la perfusión, se necrosa y se perfora', ok: true, why: 'El riesgo de perforación es bajo en las primeras 36 horas desde el inicio de los síntomas y luego aumenta de forma progresiva.' },
            { t: 'Se desinflama sola', why: 'Puede ocurrir en casos no obstruidos, pero no con obstrucción completa.' },
            { t: 'Se transforma en tumor', why: 'Los tumores apendiculares son un hallazgo distinto y poco frecuente.' },
          ],
        },
        mechanism: 'Ojo con dos relojes distintos: el tiempo desde el inicio de los síntomas sí aumenta el riesgo, mientras que una espera corta y controlada ya dentro del hospital no se asoció a más complicaciones.',
      },
    ],
    compute,
    model: 'Modelo clásico simplificado de obstrucción → presión → isquemia, con el puntaje de Alvarado calculado a partir de los parámetros.',
    limits: 'La secuencia clásica está discutida: en mediciones intraoperatorias, la mayoría de apéndices flemonosos no mostraba obstrucción. Úsalo como esquema didáctico, no como hecho establecido.',
  },
  cases: [
    {
      id: 'ape-1', title: 'Dolor que cambia de sitio en un joven de 21 años', level: 'Básico',
      vignette: 'Estudiante de 21 años. Ayer al mediodía le empezó un dolor alrededor del ombligo, difuso, con pérdida de apetito y una náusea. Esta mañana el dolor se corrió a la parte baja derecha del abdomen y le duele al caminar y en los saltos del mototaxi.',
      vitals: [{ k: 'PA', v: '118/74' }, { k: 'FC', v: '96' }, { k: 'FR', v: '18' }, { k: 'SatO₂', v: '99 %' }, { k: 'T°', v: '37,8', alert: true }],
      steps: [
        { id: 'a', kind: 'Estructura', q: 'Toca el órgano responsable.', tap: { names: ['Apéndice vermiforme'], answer: 'Apéndice vermiforme', why: 'Sale del ciego, donde convergen las tres tenias del colon. Su punta puede estar retrocecal, pélvica o retroileal, y eso cambia los signos.' }, focus: ['Apéndice vermiforme', 'Tenia libre del colon'] },
        { id: 'b', kind: 'Mecanismo', q: '¿Por qué el dolor empezó en el ombligo y después se corrió?', options: [
          { t: 'Primero fue visceral, referido al dermatoma T10; luego se inflamó el peritoneo parietal', ok: true, why: 'El dolor visceral es difuso y se refiere a la línea media. El parietal, somático, se localiza justo sobre el órgano inflamado.' },
          { t: 'El apéndice se desplazó hacia la derecha', why: 'Su posición no cambia.' },
          { t: 'El contenido intestinal avanzó', why: 'El tránsito no explica el cambio de carácter del dolor.' },
          { t: 'Es casualidad: son dos dolores distintos', why: 'Es una secuencia con explicación fisiológica clara.' },
        ], focus: ['Apéndice vermiforme'], sim: 'parietal' },
        { id: 'c', kind: 'Diagnóstico', reveal: 'Examen: dolor en el punto de McBurney, dolor a la descompresión y defensa leve. Leucocitos 14 200/mm³ con desviación izquierda.', q: 'Suma el Alvarado: migración, anorexia, náusea, dolor en fosa ilíaca derecha (2), descompresión dolorosa, temperatura ≥ 37,3, leucocitosis (2) y desviación izquierda.', options: [
          { t: '9 puntos: apendicitis muy probable', ok: true, why: 'Con 7 o más, la probabilidad es alta. El puntaje apoya la decisión, pero no reemplaza el juicio clínico ni la imagen cuando hay dudas.' },
          { t: '4 puntos: poco probable', why: 'Revisa: la leucocitosis y el dolor en fosa ilíaca derecha valen 2 puntos cada uno.' },
          { t: '10 puntos', why: 'El máximo exige todos los criterios; revisa cuáles cumple.' },
          { t: 'No aplica en varones jóvenes', why: 'Se aplica a ambos sexos; en mujeres en edad fértil hay más diagnósticos diferenciales.' },
        ] },
        { id: 'd', kind: 'Estudios', q: 'En un varón joven con Alvarado alto y examen típico, ¿qué imagen corresponde?', options: [
          { t: 'Ecografía primero; tomografía si no es concluyente', ok: true, why: 'La ecografía evita radiación y suele bastar en pacientes delgados. La tomografía tiene mayor precisión cuando la ecografía no define.' },
          { t: 'Tomografía de entrada siempre', why: 'Útil, pero irradia y no es imprescindible cuando la clínica es clara y la ecografía concluye.' },
          { t: 'Resonancia magnética', why: 'Se reserva sobre todo para embarazadas.' },
          { t: 'Radiografía simple de abdomen', why: 'Rara vez aporta al diagnóstico.' },
        ] },
        { id: 'e', kind: 'Manejo', reveal: 'Ecografía: apéndice de 11 mm, no compresible, con líquido local y sin absceso.', q: '¿Cuál es el tratamiento?', options: [
          { t: 'Apendicectomía, con antibiótico preoperatorio', ok: true, why: 'Sigue siendo el estándar. El tratamiento solo con antibióticos es una alternativa en casos no complicados y bien seleccionados, con mayor tasa de recurrencia.' },
          { t: 'Solo analgésicos y control en 24 horas', why: 'Retrasa el tratamiento de un cuadro ya confirmado.' },
          { t: 'Antibióticos para siempre, sin cirugía', why: 'No es un tratamiento indefinido y una parte de los pacientes recae.' },
          { t: 'Colonoscopia urgente', why: 'Está contraindicada ante sospecha de perforación.' },
        ], focus: ['Apéndice vermiforme'], sim: 'perforacion' },
      ],
      script: { dx: 'Apendicitis aguda no complicada', chain: ['Obstrucción de la luz apendicular', 'Distensión: dolor visceral referido a T10', 'Inflamación transmural', 'Contacto con el peritoneo parietal', 'Dolor somático en fosa ilíaca derecha'], pearl: 'La migración del dolor es uno de los datos más útiles de la anamnesis, más que el valor aislado de los leucocitos.' },
      source: 'Guías WSES de apendicitis aguda (Jerusalén). Puntaje de Alvarado: Ann Emerg Med 1986.',
    },
  ],
  review: [
    { id: 'ape-r1', axis: 'Función', q: 'El dolor periumbilical inicial de la apendicitis se explica porque…', options: [{ t: 'el dolor visceral se refiere al dermatoma T10', ok: true, why: 'Las aferencias viscerales entran por ese nivel medular.' }, { t: 'el apéndice está cerca del ombligo', why: 'Está en la fosa ilíaca derecha.' }, { t: 'el intestino delgado se inflama primero', why: 'La inflamación es apendicular.' }], focus: ['Apéndice vermiforme'] },
    { id: 'ape-r2', axis: 'Estructura', q: 'Para localizar la base del apéndice en cirugía se siguen…', options: [{ t: 'las tenias del colon hasta su convergencia', ok: true, why: 'Las tres convergen exactamente en la base.' }, { t: 'los vasos mesentéricos', why: 'No marcan la base.' }, { t: 'la válvula ileocecal', why: 'Es una referencia cercana, pero menos directa.' }], focus: ['Tenia libre del colon'] },
    { id: 'ape-r3', axis: 'Clínica', q: 'Un apéndice retrocecal puede dar examen abdominal poco llamativo porque…', options: [{ t: 'el ciego protege el peritoneo parietal anterior', ok: true, why: 'Puede dar en cambio dolor lumbar y signo del psoas positivo.' }, { t: 'no se inflama igual', why: 'La inflamación es la misma.' }, { t: 'duele solo al orinar', why: 'Eso orienta a una posición pélvica.' }] },
    { id: 'ape-r4', axis: 'Clínica', q: 'Sobre el riesgo de perforación es correcto que…', options: [{ t: 'aumenta con las horas desde el inicio de los síntomas', ok: true, why: 'Es bajo en las primeras 36 horas y luego crece de forma progresiva.' }, { t: 'una espera corta en el hospital lo aumenta mucho', why: 'Una demora intrahospitalaria breve y controlada no se asoció a más complicaciones.' }, { t: 'no depende del tiempo', why: 'Sí depende del tiempo desde el inicio.' }] },
    { id: 'ape-r5', axis: 'Función', q: 'La secuencia obstrucción → presión → isquemia debe presentarse como…', options: [{ t: 'un modelo clásico útil, pero discutido', ok: true, why: 'Muchos apéndices inflamados no muestran obstrucción al medirlos durante la cirugía.' }, { t: 'un hecho demostrado en todos los casos', why: 'La evidencia no lo respalda de forma universal.' }, { t: 'una teoría descartada', why: 'Sigue siendo el marco didáctico más usado.' }] },
  ],
};
