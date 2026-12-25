/** Text that goes into HTML, so that a name with a < or a " in it stays text. */
export const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
