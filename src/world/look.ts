/** Which art the isometric world is drawn with: `?palette=summer`, or what the level file asks for (PreloadScene sets it). */
export const look = { palette: typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('palette') };
