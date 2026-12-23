// The line that says what to do now. Parts are split by "|". A key that begins a part is drawn as one, and the last parts give way
// first when there is no room (fitBars in chrome.ts).

const KEY = /^((?:[⇧⌘⌥]|Shift|Alt|Ctrl|Esc|Enter|Return)(?: ?\+?)(?: (?:drag|click))?|\S{1,3}(?=:)) ?:? (.+)$/;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** Splits off the key: "⇧ drag copies" is ⇧ drag, and copies. */
export function parts(text: string): { key?: string; text: string }[] {
  return text.split('|').map((t) => { const m = KEY.exec(t); return m ? { key: m[1].trim(), text: m[2] } : { text: t }; });
}
export const hintHtml = (text: string) => parts(text).map((p, i) => `<span${i ? ' class="extra"' : ''}>${p.key ? `<kbd>${esc(p.key)}</kbd>` : ''}${esc(p.text)}</span>`).join('');
