const KEY = 'cpr_theme';

/** Applies light / dark / system and remembers it for the next page load. */
export function applyTheme(theme: string) {
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  localStorage.setItem(KEY, theme);
}

export function restoreTheme() {
  applyTheme(localStorage.getItem(KEY) ?? 'light');
}
