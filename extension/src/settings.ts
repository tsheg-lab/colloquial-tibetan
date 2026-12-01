/**
 * User settings, kept in `chrome.storage.sync` (falls back to `chrome.storage.local`, then to the
 * defaults if storage is unavailable, e.g. after the extension was reloaded under an open page).
 * `sanitize` is pure and unit-tested.
 */
import { browserUiLanguage, isLangSetting, resolveLang, type Lang, type LangSetting } from "./i18n";

export type HoverModifier = "alt" | "shift" | "ctrl" | "none";

export const HOVER_MODIFIERS: readonly HoverModifier[] = ["alt", "shift", "ctrl", "none"];

export interface Settings {
  /** Master switch: the content script does nothing when false. */
  enabled: boolean;
  /** Show the popover when hovering Tibetan text (no selection needed). */
  hover: boolean;
  /**
   * Key that must be held while hovering. "alt" (Option on macOS) is the default; "shift" or "ctrl"
   * are alternatives (Alt can move focus to the menu bar on Windows); "none" needs no key.
   */
  hoverModifier: HoverModifier;
  /**
   * "Meaning language", also the interface language: "en", "zh", or "auto" (follow the browser's UI
   * language: zh* gives Chinese, anything else English).
   */
  meaningLang: LangSetting;
  /** Show the "Dharma Treasure" link (an external website; a plain link, never fetched) per word. */
  showDharmaLink: boolean;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  enabled: true,
  hover: true,
  hoverModifier: "alt",
  meaningLang: "auto",
  showDharmaLink: true,
};

/** The language (meanings and interface) the settings select, right now. */
export function activeLang(s: Pick<Settings, "meaningLang">, uiLanguage?: string): Lang {
  return resolveLang(s.meaningLang, uiLanguage ?? browserUiLanguage());
}

/** Turn whatever is in storage into valid settings; unknown or invalid fields get the default. */
export function sanitize(raw: unknown): Settings {
  const r = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    enabled: typeof r.enabled === "boolean" ? r.enabled : DEFAULT_SETTINGS.enabled,
    hover: typeof r.hover === "boolean" ? r.hover : DEFAULT_SETTINGS.hover,
    hoverModifier: HOVER_MODIFIERS.includes(r.hoverModifier as HoverModifier)
      ? (r.hoverModifier as HoverModifier)
      : DEFAULT_SETTINGS.hoverModifier,
    meaningLang: isLangSetting(r.meaningLang) ? r.meaningLang : DEFAULT_SETTINGS.meaningLang,
    showDharmaLink:
      typeof r.showDharmaLink === "boolean" ? r.showDharmaLink : DEFAULT_SETTINGS.showDharmaLink,
  };
}

type Area = "sync" | "local";

function area(name: Area): chrome.storage.StorageArea | undefined {
  try {
    return chrome.storage?.[name];
  } catch {
    return undefined;
  }
}

export async function loadSettings(): Promise<Settings> {
  for (const name of ["sync", "local"] as const) {
    try {
      const a = area(name);
      if (!a) continue;
      const got = await a.get(Object.keys(DEFAULT_SETTINGS));
      return sanitize(got);
    } catch {
      // try the next area
    }
  }
  return { ...DEFAULT_SETTINGS };
}

/** Save settings; returns false if no storage area accepted them. */
export async function saveSettings(settings: Settings): Promise<boolean> {
  const clean = sanitize(settings);
  for (const name of ["sync", "local"] as const) {
    try {
      const a = area(name);
      if (!a) continue;
      await a.set({ ...clean });
      return true;
    } catch {
      // try the next area
    }
  }
  return false;
}

/** Call `fn` with the new settings whenever they change (in any storage area). */
export function onSettingsChanged(fn: (s: Settings) => void): void {
  try {
    chrome.storage.onChanged.addListener(() => {
      void loadSettings().then(fn);
    });
  } catch {
    // storage unavailable: settings stay as loaded
  }
}
