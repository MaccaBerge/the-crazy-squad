import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';

const root = resolve(import.meta.dirname, '..');
const cards = readdirSync(resolve(root, 'map'), { recursive: true }).map(String).filter((f) => f.endsWith('.md') && !/^_/.test(f));

/** Whether the code declares this name: a function, class, type or constant, or a method or field of a class. */
export const declares = (code, name) => new RegExp([
  String.raw`\b(?:function\*?|class|type|interface|enum|const|let|get|set)\s+${name}\b`,
  String.raw`\b(?:const|let)\s[^;\n]*[,{[]\s*${name}\b[^;\n]*=`, // one of several: const A = 1, B = 2, or { a, b } = c
  String.raw`^\s+(?:(?:private|protected|public|readonly|static|async|declare)\s+)*\*?${name}\s*(?:[:=?!]|[(<](?:.*\{|\s*$))`,
].join('|'), 'm').test(code);

test('the system map points at code that is there, by name', () => {
  const wrong = [], code = {};
  for (const card of cards) {
    const text = readFileSync(resolve(root, 'map', card), 'utf8');
    for (const [, line] of text.matchAll(/`([^`\s]*\.(?:ts|mjs|cjs|js):\d+)`/g)) wrong.push(`map/${card}: ${line} is a line number; write path#name`);
    for (const [, path, name] of text.matchAll(/`([^`\s#]+\.(?:ts|mjs|cjs|js))#([\w$]+)`/g)) {
      const file = resolve(root, path);
      if (!existsSync(file)) wrong.push(`map/${card}: ${path} is gone`);
      else if (!declares((code[path] ??= readFileSync(file, 'utf8')), name)) wrong.push(`map/${card}: ${path} has no ${name}`);
    }
  }
  expect(wrong).toEqual([]);
});
test('a name counts where it is declared, not where it is used', () => {
  const code = "const A = 1, B = 2;\nexport class C {\n  private go(x: number) {\n    this.run();\n    hit(x);\n  }\n  sight?: Grid;\n}\n";
  for (const n of ['A', 'B', 'C', 'go', 'sight']) expect(declares(code, n), n).toBe(true);
  for (const n of ['run', 'hit', 'x', 'Grid', 'D']) expect(declares(code, n), n).toBe(false);
});
