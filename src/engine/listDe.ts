/** „Satz 2 und 3“, „Latzug, Rudern und Beinpresse“ */
export const listDe = (items: readonly (string | number)[]) =>
  items.length > 1 ? `${items.slice(0, -1).join(', ')} und ${items.at(-1)}` : String(items[0] ?? '');
