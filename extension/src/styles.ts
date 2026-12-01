/**
 * Styles as strings, so they work in a closed shadow root on any page without extra requests.
 * `RESULT_CSS` is shared by the page popover and the toolbar popup; `POPOVER_CSS` is only the
 * popover frame. Light and dark follow `prefers-color-scheme`.
 */
export const TIBETAN_FONTS =
  '"Noto Serif Tibetan", "Jomolhari", "Microsoft Himalaya", "Kailasa", serif';

export const THEME_CSS = `
.ct-root {
  --ct-bg: #ffffff;
  --ct-fg: #1b1f24;
  --ct-muted: #566070;
  --ct-border: #cdd4de;
  --ct-accent: #1d4e89;
  --ct-soft: #eef3fa;
  --ct-verified-bg: #0f6b35; --ct-verified-fg: #ffffff;
  --ct-warn-bg: #fff0c2; --ct-warn-fg: #6b4400;
  --ct-review-bg: #ffe1d6; --ct-review-fg: #7a2a0c;
  --ct-auto-bg: #dbe8fb; --ct-auto-fg: #123a6e;
  --ct-neutral-bg: #e8ebf0; --ct-neutral-fg: #333b47;
  --ct-high: #b3261e; --ct-low: #1d4e89;
}
@media (prefers-color-scheme: dark) {
  .ct-root {
    --ct-bg: #1c2128;
    --ct-fg: #e6e9ee;
    --ct-muted: #a3adbb;
    --ct-border: #3a4350;
    --ct-accent: #8fb6ec;
    --ct-soft: #242b35;
    --ct-verified-bg: #2e9d5b; --ct-verified-fg: #04210f;
    --ct-warn-bg: #4d3b0c; --ct-warn-fg: #ffe9a8;
    --ct-review-bg: #5a2a18; --ct-review-fg: #ffd9cb;
    --ct-auto-bg: #1f3a63; --ct-auto-fg: #cfe1fb;
    --ct-neutral-bg: #2f3742; --ct-neutral-fg: #d3d9e2;
    --ct-high: #ff8a80; --ct-low: #8fb6ec;
  }
}
`;

export const RESULT_CSS = `
.ct-root { font: 14px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: var(--ct-fg); }
.ct-root *, .ct-root *::before, .ct-root *::after { box-sizing: border-box; }
.ct-tib { font-family: ${TIBETAN_FONTS}; font-size: 1.25em; line-height: 1.7; }
.ct-h { margin: 0 0 4px; font-size: 12px; font-weight: 600; letter-spacing: .02em; text-transform: uppercase; color: var(--ct-muted); }
.ct-sec { margin: 0 0 12px; }
.ct-muted { margin: 0; color: var(--ct-muted); }
.ct-note { margin: 0 0 6px; padding: 4px 8px; background: var(--ct-warn-bg); color: var(--ct-warn-fg); border-radius: 6px; font-size: 13px; }
.ct-warn { margin: 4px 0 0; color: var(--ct-warn-fg); background: var(--ct-warn-bg); padding: 2px 6px; border-radius: 4px; font-size: 12px; }
.ct-norm { margin: 0 0 4px; }
.ct-changes, .ct-words { list-style: none; margin: 0; padding: 0; }
.ct-change { margin: 2px 0; }
.ct-arrow { color: var(--ct-muted); }
.ct-word { padding: 8px 0; border-top: 1px solid var(--ct-border); }
.ct-word:first-child { border-top: 0; padding-top: 0; }
.ct-wtop { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; }
.ct-wtib { font-size: 1.45em; }
.ct-thl { font-weight: 600; font-size: 1.1em; color: var(--ct-accent); }
.ct-tones { display: inline-flex; gap: 3px; }
.ct-chip { display: inline-block; min-width: 20px; padding: 0 5px; text-align: center; border-radius: 4px; border: 1px solid currentColor; font-size: 12px; font-weight: 700; line-height: 18px; }
.ct-chip-H { color: var(--ct-high); }
.ct-chip-L { color: var(--ct-low); }
.ct-meta { display: flex; flex-wrap: wrap; gap: 4px; margin: 2px 0 4px; }
.ct-b { display: inline-block; padding: 0 7px; border-radius: 999px; font-size: 12px; line-height: 18px; background: var(--ct-neutral-bg); color: var(--ct-neutral-fg); }
.ct-b-verified { background: var(--ct-verified-bg); color: var(--ct-verified-fg); font-weight: 700; }
.ct-b-verified::before { content: "\\2713\\00a0"; }
.ct-b-warn { background: var(--ct-warn-bg); color: var(--ct-warn-fg); }
.ct-b-review { background: var(--ct-review-bg); color: var(--ct-review-fg); }
.ct-b-auto { background: var(--ct-auto-bg); color: var(--ct-auto-fg); }
.ct-b-neutral { background: var(--ct-neutral-bg); color: var(--ct-neutral-fg); }
.ct-gloss { margin-top: 2px; }
.ct-gloss-label { color: var(--ct-muted); font-style: italic; }
.ct-gloss-src { color: var(--ct-muted); font-size: 12px; }
.ct-none { color: var(--ct-muted); font-style: italic; }
.ct-gloss-lang { margin-left: 2px; }
.ct-dt { margin-top: 3px; font-size: 12px; color: var(--ct-muted); }
.ct-dt-link { color: var(--ct-accent); text-decoration: underline; cursor: pointer; font-weight: 600; }
.ct-dt-link:focus-visible { outline: 2px solid var(--ct-accent); outline-offset: 1px; border-radius: 2px; }
.ct-toast { color: var(--ct-fg); background: var(--ct-soft); border: 1px solid var(--ct-border); border-radius: 4px; padding: 0 6px; }
.ct-toast:empty { display: none; }
.ct-dt-note { margin: 6px 0 0; color: var(--ct-muted); font-size: 11px; }
.ct-foot { margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--ct-border); color: var(--ct-muted); font-size: 11px; }
`;

export const POPOVER_CSS = `
:host { all: initial; }
.ct-root.ct-pop {
  position: fixed; z-index: 2147483647; inset: auto; margin: 0; box-sizing: border-box;
  width: 360px; height: auto; max-width: calc(100vw - 16px);
  user-select: none; -webkit-user-select: none;
  max-height: min(70vh, 520px); display: flex; flex-direction: column; overflow: hidden;
  background: var(--ct-bg); color: var(--ct-fg); border: 1px solid var(--ct-border);
  border-radius: 10px; padding: 10px 12px; box-shadow: 0 6px 24px rgba(0,0,0,.28);
  text-align: left; letter-spacing: normal; text-transform: none;
}
.ct-sr { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.ct-root.ct-pop:focus { outline: 2px solid var(--ct-accent); outline-offset: 1px; }
.ct-body:focus-visible { outline: 2px solid var(--ct-accent); outline-offset: 1px; }
.ct-body { flex: 1 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain; }
.ct-pop .ct-foot { flex: none; }
.ct-head { flex: none; display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.ct-title { font-weight: 700; font-size: 13px; color: var(--ct-accent); }
.ct-close { appearance: none; border: 0; background: transparent; color: var(--ct-muted); font: inherit; font-size: 18px; line-height: 1; cursor: pointer; padding: 2px 6px; border-radius: 4px; }
.ct-close:hover, .ct-close:focus-visible { background: var(--ct-soft); color: var(--ct-fg); outline: 2px solid var(--ct-accent); }
`;
