/**
 * Metadatos del dataset de BodyParts3D usados por el módulo de Anatomía.
 *
 * Fuente: lifesciencedb.jp/bp3d y dbarchive.biosciencedbc.jp/en/bodyparts3d/
 */

export const BODY_PARTS_3D_SOURCE = {
  /**
   * Este módulo usa la base de datos anatómica BodyParts3D (Anatomography) del
   * Database Center for Life Science (DBCLS).
   */
  name: 'BodyParts3D (Anatomography)',
  url: 'https://lifesciencedb.jp/bp3d/',
  archiveUrl: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html',

  /**
   * Modelo 3D incluido en el módulo:
   * - Se partió de partof_BP3D_4.0_obj_99.zip (OBJ oficiales, reducción 99%).
   * - Cada concepto FMA se fusionó con todos sus elementos FJ de partof_element_parts.txt.
   * - Resultado: public/models/anatomy/bodyparts3d.glb, un nodo por concepto FMA.
   */
  modelSrc: '/models/anatomy/bodyparts3d.glb',
  modelNote:
    'GLB propio creado desde los OBJ oficiales de BodyParts3D 4.0 (PART-OF, reducción 99%). ' +
    'Cada nodo del GLB lleva el ID de concepto FMA y se puede activar u ocultar por ID.',

  anatomyAttribution:
    'BodyParts3D, © The Database Center for Life Science licensed under ' +
    'CC Attribution 4.0 International',

  licenseName: 'CC Attribution 4.0 International',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',

  /**
   * Tablas oficiales usadas para verificar los IDs y nombres:
   * - PART-OF element parts: FMA -> archivos FJ (corazón FMA7088 = 83 elementos FJ)
   */
  partsListEn: 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/partof_parts_list_e.txt',
  elementPartsPartOfEn: 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/partof_element_parts.txt',
  elementPartsIsAEn: 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/isa_element_parts.txt',
  partsZipPartOf: 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/partof_BP3D_4.0_obj_99.zip',

  referenceSites: [
    {
      label: 'anatomia.alexisparron.com',
      url: 'https://anatomia.alexisparron.com/',
      note: 'Referencia de estructura/textos anatómicos para el módulo.',
    },
    {
      label: 'BodyParts3D (DBCLS)',
      url: 'https://github.com/Kevin-Mattheus-Moerman/BodyParts3D',
      note: 'Referencia del proyecto anatómico y estructura de partes.',
    },
  ],

  /**
   * Estrategia del visor (opción A implementada): un solo GLB con un nodo por
   * concepto FMA; el visor activa u oculta nodos por ID desde la escena.
   * Detalle en decisions/viewer-strategy.md.
   */
  viewerStrategy: 'decisions/viewer-strategy.md',
} as const;
