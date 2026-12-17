/**
 * Datos de texto de BodyParts3D (DBCLS / lifesciencedb.jp/bp3d).
 *
 * Fuentes oficiales de metadatos:
 * - PART-OF parts list: https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/partof_parts_list_e.txt
 * - PART-OF element parts (FMA -> archivos FJ): https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/partof_element_parts.txt
 * - README: https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/README_e.html
 *
 * Modelo 3D: public/models/anatomy/bodyparts3d.glb
 * Se construyó con los OBJ oficiales de partof_BP3D_4.0_obj_99.zip (reducción 99%).
 * Cada concepto FMA se fusionó con todos sus elementos FJ de la tabla PART-OF 4.0.
 * En el GLB, cada nodo lleva el ID de concepto FMA (fácil de activar/ocultar).
 *
 * Licencia del conjunto (actualizada 2025/02/27 en el README):
 * Creative Commons Attribution 4.0 International.
 * Atribución requerida: "BodyParts3D, © The Database Center for Life Science licensed under
 * CC Attribution 4.0 International" — https://creativecommons.org/licenses/by/4.0/
 */

export interface BodyParts3dPartMetadata {
  /** ID de concepto FMA. Es el nombre del nodo dentro del GLB. */
  conceptId: string;
  /** Cantidad de elementos FJ de la tabla PART-OF que forman este concepto. */
  elementCount: number;
  /** Primer elemento FJ del concepto (referencia de la tabla PART-OF). */
  representativeElementId: string;
  /** Nombre anatómico en inglés tal como aparece en la tabla oficial. */
  nameEn: string;
  /** Nombre anatómico en español (traducción local para la ficha). */
  nameEs: string;
  /** Descripción breve para la ficha anatómica. */
  description: string;
  system: string;
  /** Si la parte se muestra por defecto al abrir el módulo. */
  defaultVisible: boolean;
}

/**
 * Partes del módulo Anatomía y del GLB.
 *
 * Es un subconjunto de BodyParts3D 4.0. No es el conjunto completo de ~2,234 elementos.
 */
export const BODY_PARTS_3D_SAMPLE: BodyParts3dPartMetadata[] = [
  {
    conceptId: 'FMA7163',
    elementCount: 1,
    representativeElementId: 'FJ2810',
    nameEn: 'skin',
    nameEs: 'Piel',
    description:
      'Superficie externa del cuerpo. En BodyParts3D, la piel es el elemento FJ2810 y sirve como referencia de la forma externa. Se oculta por defecto para dejar ver las estructuras internas.',
    system: 'Tegumento',
    defaultVisible: false,
  },
  {
    conceptId: 'FMA7088',
    elementCount: 83,
    representativeElementId: 'FJ2417',
    nameEn: 'heart',
    nameEs: 'Corazón',
    description:
      'Órgano muscular que bombea sangre a todo el cuerpo. En BodyParts3D, el concepto «heart» (FMA7088) reúne 83 elementos FJ de la tabla PART-OF; el visor los muestra como una sola pieza.',
    system: 'Sistema cardiovascular',
    defaultVisible: true,
  },
  {
    conceptId: 'FMA3734',
    elementCount: 5,
    representativeElementId: 'FJ1931',
    nameEn: 'aorta',
    nameEs: 'Aorta',
    description:
      'Arteria principal que transporta sangre oxigenada desde el ventrículo izquierdo a la circulación sistémica. En BodyParts3D reúne 5 elementos FJ de la tabla PART-OF.',
    system: 'Sistema cardiovascular',
    defaultVisible: true,
  },
  {
    conceptId: 'FMA8612',
    elementCount: 1,
    representativeElementId: 'FJ2966',
    nameEn: 'pulmonary trunk',
    nameEs: 'Tronco pulmonar',
    description:
      'Vaso grande que sale del ventrículo derecho y se bifurca en las arterias pulmonares. En BodyParts3D corresponde al elemento FJ2966.',
    system: 'Sistema cardiovascular',
    defaultVisible: true,
  },
  {
    conceptId: 'FMA7309',
    elementCount: 156,
    representativeElementId: 'FJ2041',
    nameEn: 'right lung',
    nameEs: 'Pulmón derecho',
    description:
      'Órgano respiratorio derecho que intercambia oxígeno y dióxido de carbono. En BodyParts3D reúne 156 elementos FJ de la tabla PART-OF.',
    system: 'Sistema respiratorio',
    defaultVisible: true,
  },
  {
    conceptId: 'FMA7310',
    elementCount: 124,
    representativeElementId: 'FJ2441',
    nameEn: 'left lung',
    nameEs: 'Pulmón izquierdo',
    description:
      'Órgano respiratorio izquierdo que intercambia oxígeno y dióxido de carbono. En BodyParts3D reúne 124 elementos FJ de la tabla PART-OF.',
    system: 'Sistema respiratorio',
    defaultVisible: true,
  },
  {
    conceptId: 'FMA23881',
    elementCount: 138,
    representativeElementId: 'FJ1282',
    nameEn: 'skeletal system',
    nameEs: 'Sistema esquelético',
    description:
      'Conjunto de huesos y estructuras de soporte del cuerpo. En BodyParts3D reúne 138 elementos FJ de la tabla PART-OF.',
    system: 'Sistema musculoesquelético',
    defaultVisible: true,
  },
  {
    conceptId: 'FMA7148',
    elementCount: 1,
    representativeElementId: 'FJ2564',
    nameEn: 'stomach',
    nameEs: 'Estómago',
    description:
      'Órgano digestivo que almacena y mezcla los alimentos. En BodyParts3D corresponde a un único elemento FJ de la tabla PART-OF.',
    system: 'Sistema digestivo',
    defaultVisible: true,
  },
  {
    conceptId: 'FMA7394',
    elementCount: 1,
    representativeElementId: 'FJ2541',
    nameEn: 'trachea',
    nameEs: 'Tráquea',
    description:
      'Conducto que lleva el aire desde la laringe hasta los bronquios. En BodyParts3D corresponde a un único elemento FJ de la tabla PART-OF.',
    system: 'Sistema respiratorio',
    defaultVisible: true,
  },
  {
    conceptId: 'FMA7200',
    elementCount: 56,
    representativeElementId: 'FJ2573',
    nameEn: 'small intestine',
    nameEs: 'Intestino delgado',
    description:
      'Porción del tubo digestivo donde se absorben los nutrientes. En BodyParts3D reúne 56 elementos FJ de la tabla PART-OF.',
    system: 'Sistema digestivo',
    defaultVisible: true,
  },
];
