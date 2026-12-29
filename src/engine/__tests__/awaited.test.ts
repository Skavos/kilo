import { expect, it } from 'vitest';

/**
 * `fc.assert` is a promise here. Forgotten `return` or `await`: with `asyncProperty` a failure is
 * lost without a trace, otherwise it only shows up as an „unhandled error“ below a green test.
 */
const files = import.meta.glob<string>('/src/**/*.test.ts', { query: '?raw', import: 'default', eager: true });
const forgotten = (code: string) =>
  [...code.matchAll(/fc\.assert\(/g)].filter((m) => !/(\breturn|\bawait|=>)\s*$/.test(code.slice(0, m.index))).length;

it('every random test is waited for', () => {
  const own = '/src/engine/__tests__/awaited.test.ts';
  const found = Object.entries(files).filter(([name, code]) => name !== own && forgotten(code) > 0);
  expect(found.map(([name]) => name)).toEqual([]);
  expect(Object.values(files).filter((code) => code.includes('fc.assert(')).length).toBeGreaterThan(5);
});

it('and notices a forgotten one', () => {
  expect(forgotten('it("x", () => {\n  fc.assert(p);\n});')).toBe(1);
  expect(forgotten('it("x", () =>\n  fc.assert(p));')).toBe(0);
  expect(forgotten('it("x", () => {\n  return fc.assert(p);\n});')).toBe(0);
  expect(forgotten('it("x", async () => {\n  await fc.assert(p);\n});')).toBe(0);
});
