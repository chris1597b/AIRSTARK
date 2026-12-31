/** Opciones de los formularios de registro y perfil del estudiante. */

/**
 * Versión vigente de la Política de Privacidad. Al cambiarla, la app vuelve a
 * pedir el consentimiento a todos los usuarios en su próximo ingreso.
 */
export const PRIVACY_VERSION = '2026-12';

export const PASSWORD_MIN = 8;

/** Los valores deben coincidir con el CHECK de student_profiles.study_cycle. */
export const STUDY_CYCLES: { value: string; label: string }[] = [
  ...Array.from({ length: 12 }, (_, i) => ({
    value: String(i + 1),
    label: `Ciclo ${i + 1} (${Math.floor(i / 2) + 1}.º año)`,
  })),
  { value: 'internado', label: 'Internado' },
  { value: 'egresado', label: 'Egresado / Residente' },
  { value: 'docente', label: 'Docente' },
];

export const CAREERS = [
  'Medicina Humana',
  'Enfermería',
  'Obstetricia',
  'Odontología',
  'Tecnología Médica',
  'Fisioterapia y Rehabilitación',
  'Nutrición',
  'Farmacia y Bioquímica',
  'Psicología',
  'Medicina Veterinaria',
];

export const UNIVERSITIES = [
  'Universidad Andina del Cusco',
  'Universidad Católica de Santa María',
  'Universidad Católica Santo Toribio de Mogrovejo',
  'Universidad Científica del Sur',
  'Universidad Continental',
  'Universidad César Vallejo',
  'Universidad de Piura',
  'Universidad de San Martín de Porres',
  'Universidad Nacional de Cajamarca',
  'Universidad Nacional de la Amazonía Peruana',
  'Universidad Nacional de Piura',
  'Universidad Nacional de San Agustín de Arequipa',
  'Universidad Nacional de San Antonio Abad del Cusco',
  'Universidad Nacional de San Cristóbal de Huamanga',
  'Universidad Nacional de Trujillo',
  'Universidad Nacional de Ucayali',
  'Universidad Nacional del Altiplano',
  'Universidad Nacional del Centro del Perú',
  'Universidad Nacional Federico Villarreal',
  'Universidad Nacional Hermilio Valdizán',
  'Universidad Nacional Jorge Basadre Grohmann',
  'Universidad Nacional Mayor de San Marcos',
  'Universidad Nacional Pedro Ruiz Gallo',
  'Universidad Nacional San Luis Gonzaga',
  'Universidad Norbert Wiener',
  'Universidad Peruana Cayetano Heredia',
  'Universidad Peruana de Ciencias Aplicadas',
  'Universidad Peruana Los Andes',
  'Universidad Peruana Unión',
  'Universidad Privada Antenor Orrego',
  'Universidad Privada de Tacna',
  'Universidad Privada San Juan Bautista',
  'Universidad Ricardo Palma',
  'Universidad San Ignacio de Loyola',
  'Universidad Señor de Sipán',
];
