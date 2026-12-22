import type { Look } from './levelFile';

const asked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('palette');

/** Which art the isometric world is drawn with: what the level asks for, or `?palette=`. Set when a level opens. */
export const look = { palette: asked };
export const useLook = (level?: Look) => { look.palette = level && level !== 'valley' ? level : asked; };
/** The Painterly Twilight of Phase 5I: drawn by painterly/, with none of the older art. */
export const isPainterly = () => look.palette === 'painterly';
export const isTwilight = () => look.palette === 'twilight';

/** The texture for the ground or the shores in the art in use. */
export const sheet = (name: 'iso-ground' | 'banks') => (look.palette === 'summer' ? `summer-${name}` : look.palette === 'twilight' && name === 'iso-ground' ? 'twilight-ground' : name);
