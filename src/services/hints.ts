/** Hints the user closed stay closed for a while, also after leaving the app. */
const KEY = 'kilo.hints';

function read(): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function isHintClosed(id: string, now = Date.now()): boolean {
  return (read()[id] ?? 0) > now;
}

export function closeHint(id: string, days: number, now = Date.now()): void {
  const open = Object.entries(read()).filter(([, until]) => until > now);
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...Object.fromEntries(open), [id]: now + days * 86_400_000 }));
  } catch {
    /* storage full or blocked: the hint simply returns */
  }
}
