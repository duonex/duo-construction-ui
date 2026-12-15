const MODE_KEY = 'cpr_theme';
const COLOR_KEY = 'cpr_color_theme';

export type AppearanceMode = 'system' | 'light' | 'dark';

export type ColorThemeId =
  | 'navy'
  | 'slate'
  | 'ocean'
  | 'warm'
  | 'emerald'
  | 'indigo'
  | 'violet'
  | 'rose'
  | 'amber'
  | 'high-contrast';

export interface ColorThemeOption {
  id: ColorThemeId;
  label: string;
  isDefault?: boolean;
  /** Preview swatch hex colors: [primary, secondary/accent, highlight] */
  swatches: [string, string, string];
}

export const COLOR_THEMES: ColorThemeOption[] = [
  { id: 'navy', label: 'Navy Blue', isDefault: true, swatches: ['#123D70', '#087ECA', '#13C4E8'] },
  { id: 'slate', label: 'Slate', swatches: ['#334155', '#475569', '#94A3B8'] },
  { id: 'ocean', label: 'Ocean', swatches: ['#0B5D7A', '#0891B2', '#2DD4BF'] },
  { id: 'warm', label: 'Warm', swatches: ['#9A4820', '#D97706', '#F59E0B'] },
  { id: 'emerald', label: 'Emerald', swatches: ['#156E4B', '#10B981', '#34D399'] },
  { id: 'indigo', label: 'Indigo', swatches: ['#312E81', '#4F46E5', '#818CF8'] },
  { id: 'violet', label: 'Violet', swatches: ['#5B21B6', '#7C3AED', '#A78BFA'] },
  { id: 'rose', label: 'Rose', swatches: ['#9F1239', '#E11D48', '#FB7185'] },
  { id: 'amber', label: 'Amber', swatches: ['#92400E', '#D97706', '#FBBF24'] },
  { id: 'high-contrast', label: 'High Contrast', swatches: ['#00287A', '#005ACC', '#000000'] },
];

const VALID_MODES = new Set<string>(['system', 'light', 'dark']);
const VALID_COLORS = new Set<string>(COLOR_THEMES.map((t) => t.id));

let mediaListenerBound = false;

function syncMetaThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const primary = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
  if (primary) {
    meta.setAttribute('content', `hsl(${primary})`);
  }
}

function resolveDark(mode: AppearanceMode): boolean {
  return mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
}

export function getAppearanceMode(): AppearanceMode {
  const stored = localStorage.getItem(MODE_KEY);
  return stored && VALID_MODES.has(stored) ? (stored as AppearanceMode) : 'light';
}

export function getColorTheme(): ColorThemeId {
  const stored = localStorage.getItem(COLOR_KEY);
  return stored && VALID_COLORS.has(stored) ? (stored as ColorThemeId) : 'navy';
}

/** Applies light / dark / system and remembers it for the next page load. */
export function applyTheme(theme: string) {
  const mode: AppearanceMode = VALID_MODES.has(theme) ? (theme as AppearanceMode) : 'light';
  document.documentElement.classList.toggle('dark', resolveDark(mode));
  localStorage.setItem(MODE_KEY, mode);
  syncMetaThemeColor();
}

/** Applies one of the supported colour themes and persists it locally. */
export function applyColorTheme(colorTheme: string) {
  const id: ColorThemeId = VALID_COLORS.has(colorTheme) ? (colorTheme as ColorThemeId) : 'navy';
  if (id === 'navy') {
    document.documentElement.removeAttribute('data-color-theme');
  } else {
    document.documentElement.setAttribute('data-color-theme', id);
  }
  localStorage.setItem(COLOR_KEY, id);
  syncMetaThemeColor();
}

export function restoreTheme() {
  applyColorTheme(getColorTheme());
  applyTheme(getAppearanceMode());

  if (!mediaListenerBound && typeof window !== 'undefined' && window.matchMedia) {
    mediaListenerBound = true;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', () => {
      if (getAppearanceMode() === 'system') {
        document.documentElement.classList.toggle('dark', mq.matches);
        syncMetaThemeColor();
      }
    });
  }
}
