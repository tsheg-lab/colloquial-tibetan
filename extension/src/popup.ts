/** Toolbar popup: settings and a text box that shows the same result as the page popover. */
import { getEngine } from "./lookup";
import { renderFooter, renderResult } from "./render";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, sanitize, type Settings } from "./settings";
import { RESULT_CSS, THEME_CSS } from "./styles";

const EXAMPLE = "ཁོང་ཡོ་རེ། དེ་རིང་གནམ་གཤིས་ཡག་པོ་འདུག";
const POPUP_CSS = `
body { margin: 0; width: 380px; background: var(--ct-bg, #fff); }
.ct-root { background: var(--ct-bg); padding: 12px 14px; min-height: 100%; }
.p-head h1 { margin: 0; font-size: 16px; color: var(--ct-accent); }
.p-sub { margin: 0 0 10px; color: var(--ct-muted); font-size: 12px; }
.p-sec { margin: 0 0 12px; }
.p-row { display: flex; align-items: center; gap: 8px; margin: 4px 0; }
.p-indent { margin-left: 24px; }
textarea { width: 100%; margin: 4px 0; padding: 6px; font: inherit; font-family: "Noto Serif Tibetan", "Jomolhari", "Microsoft Himalaya", "Kailasa", serif; font-size: 18px; line-height: 1.7; color: var(--ct-fg); background: var(--ct-soft); border: 1px solid var(--ct-border); border-radius: 6px; resize: vertical; }
select, .p-btn { font: inherit; color: var(--ct-fg); background: var(--ct-soft); border: 1px solid var(--ct-border); border-radius: 6px; padding: 3px 8px; }
.p-btn { cursor: pointer; margin-bottom: 8px; }
summary { cursor: pointer; font-weight: 600; }
details p { margin: 6px 0; font-size: 13px; }
a { color: var(--ct-accent); }
#out { max-height: 320px; overflow: auto; }
`;

function addStyles(): void {
  const style = document.createElement("style");
  style.textContent = THEME_CSS + RESULT_CSS + POPUP_CSS;
  document.head.append(style);
}

function el<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function renderTry(): void {
  const text = el<HTMLTextAreaElement>("try").value;
  const out = el<HTMLDivElement>("out");
  out.replaceChildren();
  if (text.trim() === "") return;
  out.append(renderResult(document, getEngine().lookup(text)));
}

async function main(): Promise<void> {
  addStyles();
  el("foot").append(renderFooter(document));

  let settings: Settings = { ...DEFAULT_SETTINGS };
  const enabled = el<HTMLInputElement>("enabled");
  const hover = el<HTMLInputElement>("hover");
  const modifier = el<HTMLSelectElement>("modifier");
  const note = el<HTMLParagraphElement>("save-note");

  const show = (): void => {
    enabled.checked = settings.enabled;
    hover.checked = settings.hover;
    modifier.value = settings.hoverModifier;
    hover.disabled = !settings.enabled;
    modifier.disabled = !settings.enabled || !settings.hover;
  };
  const persist = async (): Promise<void> => {
    settings = sanitize({
      enabled: enabled.checked,
      hover: hover.checked,
      hoverModifier: modifier.value,
    });
    show();
    const ok = await saveSettings(settings);
    note.textContent = ok ? "" : "Could not save settings; they apply to this popup only.";
  };

  settings = await loadSettings();
  show();
  for (const control of [enabled, hover, modifier]) {
    control.addEventListener("change", () => void persist());
  }

  const input = el<HTMLTextAreaElement>("try");
  let timer: number | undefined;
  input.addEventListener("input", () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(renderTry, 150);
  });
  el("example").addEventListener("click", () => {
    input.value = EXAMPLE;
    renderTry();
  });
}

void main();
