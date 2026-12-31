import type { AtlasPart, OrganRoute } from '../types.ts';
import { corazon } from './routes/corazon.ts';
import { pulmon } from './routes/pulmon.ts';
import { higado } from './routes/higado.ts';
import { rinon } from './routes/rinon.ts';
import { estomago } from './routes/estomago.ts';
import { pancreasRoute } from './routes/pancreas.ts';
import { encefalo } from './routes/encefalo.ts';
import { apendice } from './routes/apendice.ts';
import { hombro } from './routes/hombro.ts';

export const ROUTES: OrganRoute[] = [corazon, pulmon, higado, rinon, estomago, pancreasRoute, encefalo, apendice, hombro];

export const routeById = (id: string) => ROUTES.find((r) => r.id === id) ?? null;

/** Decide qué ruta abre una estructura elegida en el atlas. */
export function routeForPart(part: AtlasPart): OrganRoute | null {
  for (const r of ROUTES) {
    if (r.match.names?.includes(part.name)) return r;
    if (r.match.groups?.includes(part.group)) return r;
  }
  for (const r of ROUTES) if (r.match.systems?.includes(part.sys)) return r;
  return null;
}

/** Ficha de la estructura dentro de su ruta, si la tiene descrita. */
export const structureFor = (route: OrganRoute, name: string) =>
  route.structures.find((s) => s.names.includes(name)) ?? null;
