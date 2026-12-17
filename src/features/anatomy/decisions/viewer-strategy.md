# Decisión: estrategia del visor para el módulo Anatomía

## Contexto

- La fuente anatómica oficial es BodyParts3D / Anatomography
  (https://lifesciencedb.jp/bp3d/).
- El conjunto descargable oficial distribuye OBJ individuales por elemento
  (`partof_BP3D_4.0_obj_99.zip`: 1,258 archivos FJ, reducción 99%).
- Un concepto anatómico (FMA) se compone de varios elementos FJ. Por ejemplo,
  «heart» (FMA7088) tiene 83 elementos FJ; «skin» (FMA7163) tiene 1 (FJ2810).

## Decisión: opción A — visor ensamblador por ID

Se implementó la opción A:

- Se construyó `public/models/anatomy/bodyparts3d.glb` a partir de los OBJ
  oficiales de BodyParts3D 4.0 (PART-OF, reducción 99%).
- Cada concepto FMA se fusionó con todos sus elementos FJ de la tabla
  `partof_element_parts.txt` en un solo mesh.
- El GLB tiene un nodo por concepto, con el ID FMA como nombre del nodo
  (FMA7088, FMA3734, FMA7309, ...) y un color por sistema.
- El visor (`src/features/anatomy/components/AnatomyViewer.tsx`) usa
  `<model-viewer>` (ya cargado en `index.html`) y cambia `visible` de cada nodo
  en la escena para activar u ocultar partes por ID.
- La lista del módulo tiene un botón de ojo por parte y la ficha permite
  ocultar/mostrar la parte seleccionada.

## Partes incluidas en el GLB

| Concepto | Nombre (oficial) | Elementos FJ | Sistema |
|---|---|---|---|
| FMA7163 | skin | 1 | Tegumento (oculta por defecto) |
| FMA7088 | heart | 83 | Cardiovascular |
| FMA3734 | aorta | 5 | Cardiovascular |
| FMA8612 | pulmonary trunk | 1 | Cardiovascular |
| FMA7309 | right lung | 156 | Respiratorio |
| FMA7310 | left lung | 124 | Respiratorio |
| FMA23881 | skeletal system | 138 | Musculoesquelético |
| FMA7148 | stomach | 1 | Digestivo |
| FMA7394 | trachea | 1 | Respiratorio |
| FMA7200 | small intestine | 56 | Digestivo |

## Licencia

- BodyParts3D, © The Database Center for Life Science, CC Attribution 4.0
  International (https://creativecommons.org/licenses/by/4.0/).
- El GLB es una obra derivada del conjunto oficial 4.0.

## Pendiente / siguientes pasos

1. Ampliar el subconjunto a más conceptos de BodyParts3D 4.0 si se necesita
   (el GLB actual pesa ~28 MB).
2. Optimizar el GLB (compresión Draco/meshopt) si el peso afecta la carga.
3. Resaltar la parte seleccionada en el modelo (cambio de color/emissive), si
   se requiere.
