export const KEYS = { articles: 'ask-the-docs:articles', turns: 'ask-the-docs:turns' };

export function load(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

/** False when the browser is out of space or storage is switched off. */
export function save(key: string, value: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}
