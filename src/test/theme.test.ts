import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyColorTheme,
  applyTheme,
  COLOR_THEMES,
  getAppearanceMode,
  getColorTheme,
  restoreTheme,
} from "@/lib/theme";

function mockMatchMedia(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe("theme management", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
    document.documentElement.removeAttribute("data-color-theme");
    mockMatchMedia(false);
  });

  it("defaults to Navy Blue and light mode", () => {
    restoreTheme();
    expect(getColorTheme()).toBe("navy");
    expect(getAppearanceMode()).toBe("light");
    expect(document.documentElement.hasAttribute("data-color-theme")).toBe(false);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("includes Navy Blue default plus all 9 requested colour themes", () => {
    const ids = COLOR_THEMES.map((t) => t.id);
    expect(ids).toEqual([
      "navy",
      "slate",
      "ocean",
      "warm",
      "emerald",
      "indigo",
      "violet",
      "rose",
      "amber",
      "high-contrast",
    ]);
  });

  it("applies and persists colour themes and resets attribute on navy", () => {
    applyColorTheme("emerald");
    expect(document.documentElement.getAttribute("data-color-theme")).toBe("emerald");
    expect(getColorTheme()).toBe("emerald");

    applyColorTheme("high-contrast");
    expect(document.documentElement.getAttribute("data-color-theme")).toBe("high-contrast");

    applyColorTheme("navy");
    expect(document.documentElement.hasAttribute("data-color-theme")).toBe(false);
    expect(getColorTheme()).toBe("navy");
  });

  it("applies light, dark, and system appearance modes", () => {
    applyTheme("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(getAppearanceMode()).toBe("dark");

    mockMatchMedia(true);
    applyTheme("system");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(getAppearanceMode()).toBe("system");

    mockMatchMedia(false);
    applyTheme("system");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});
