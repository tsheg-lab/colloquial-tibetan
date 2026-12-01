/**
 * Interface texts of the extension: English and Simplified Chinese.
 *
 * ONE LANGUAGE SETTING. The "Meaning language" setting (see settings.ts) decides both the language
 * of the meanings (glosses) and the language of the interface (popover and toolbar popup): a
 * reader who wants Chinese meanings wants a Chinese interface, and one setting is simpler than two.
 * The default follows the browser's UI language (zh* gives Chinese, anything else English).
 *
 * `en` is the source of truth. `zh` is typed as `Catalog`, so a missing or extra key is a type
 * error, and test/i18n.test.ts also checks placeholders, markup, NFC and that nothing is empty.
 *
 * THE CHINESE IS AI-DRAFTED. It was written by an AI, not by a native speaker, and has not been
 * reviewed. The About section of the popup says so. To correct a text, edit the string below and
 * send a pull request. Keep the keys, the {placeholders} and the <b> tags.
 *
 * Never translated: THL text, Tibetan text, the status ids stored in the data (they are shown with
 * a translated label), file formats.
 *
 * Message syntax: `{name}` is replaced by a parameter; a message can be `{ one, other }` (English
 * plural forms chosen by the parameter `n`; Chinese has no plural and uses a plain string).
 * `<b>…</b>` is the only inline markup; it never becomes HTML (see `parseRich`).
 *
 * No DOM here, so everything is tested with vitest in Node.
 */
export const LANGS = ["en", "zh"] as const;
export type Lang = (typeof LANGS)[number];

/** What the user picks: a language, or "auto" to follow the browser's UI language. */
export const LANG_SETTINGS = ["auto", "en", "zh"] as const;
export type LangSetting = (typeof LANG_SETTINGS)[number];

/** The `lang` attribute for each language. */
export const HTML_LANG: Record<Lang, string> = { en: "en", zh: "zh-Hans" };

/** A message: a string, or English plural forms chosen by the parameter `n`. */
export type Msg = string | { one: string; other: string };
export type Params = Record<string, string | number>;

const en = {
  // Popover frame
  "app.title": "Colloquial Tibetan",
  "popover.label": "Colloquial Tibetan: spelling, pronunciation and meaning",
  "popover.close": "Close",
  "popover.scrollable": "Results (scrollable)",
  footer: "Data CC BY-SA 4.0 · colloquial-tibetan",
  "result.none": "No Tibetan text found in the selection.",

  // Spelling
  "sec.spelling": "Normalized spelling",
  "spelling.unchanged": "unchanged",
  "spelling.cleanup": "Unicode clean-up only (no variant spellings found).",
  "change.title": "Variant table row {id} ({kind})",
  "change.titleNote": "Variant table row {id} ({kind}): {note}",

  // Words
  "sec.words": "Pronunciation (Lhasa) and meaning",
  "words.truncated": "Showing first {shown} words (the selection has more than {max} syllables).",
  "tones.label": "tones: {list}",
  "tone.high": "high",
  "tone.low": "low",
  "tone.highTitle": "High register tone",
  "tone.lowTitle": "Low register tone",
  confidence: "confidence: {level}",
  "confidence.high": "high",
  "confidence.medium": "medium",
  "confidence.low": "low",
  "method.lexicon": "lexicon entry ({status})",
  "method.rules": "rules (no lexicon entry)",
  "review.unreviewed": "machine-generated, not reviewed",
  "review.verified": "native-verified",

  // Status ids as shown to the reader
  "status.seed": "seed",
  "status.auto": "auto",
  "status.needs-native-review": "needs native review",
  "status.native-verified": "native-verified",

  // Meanings
  "gloss.draft": "draft gloss (unreviewed)",
  "gloss.verified": "gloss (native-verified)",
  "gloss.none": "No open dictionary entry yet",
  "gloss.onlyEn": "English only",
  "gloss.onlyZh": "Chinese only",
  "gloss.source": "status {status} · source {source} ({license}) · {origin}",
  "gloss.origin.table": "orthography table",
  "gloss.origin.lexicon": "lexicon",

  // Dharma Treasure (external website; a link only)
  "dt.link": "Dharma Treasure ↗",
  "dt.linkTitle": "Opens Dharma Treasure (an external website) in a new tab",
  "dt.external": "external site",
  "dt.noteSearch":
    "Dharma Treasure is an external website. This project does not copy or show its content and is not affiliated with it. The link sends the word to that website only when you click it. Clicking also copies the word to your clipboard.",
  "dt.noteHome":
    "Dharma Treasure is an external website. This project does not copy or show its content and is not affiliated with it. The link only opens that website. Clicking copies the word to your clipboard; it is sent to the website only if you paste it there and search.",
  "dt.toastCopied": "Word copied to the clipboard",
  "dt.toastPaste": "Word copied — paste it into the search box",

  // Screen reader summary
  "summary.none": "Colloquial Tibetan: no Tibetan text found.",
  "summary.words": {
    one: "Colloquial Tibetan: {n} word: {list}{more}. {verdict}",
    other: "Colloquial Tibetan: {n} words: {list}{more}. {verdict}",
  },
  "summary.unknown": "unknown",
  "summary.more": ", and more",
  "summary.verified": "Native-verified.",
  "summary.unreviewed": "Machine-generated, not reviewed.",

  // Toolbar popup
  "popup.sub": "Lhasa colloquial Tibetan · works offline",
  "settings.heading": "Settings",
  "settings.enabled": "Enabled on web pages",
  "settings.hover": "Show pronunciation when hovering Tibetan text",
  "settings.hoverNeeds": "Hover needs",
  "settings.mod.alt": "hold Alt / Option",
  "settings.mod.shift": "hold Shift",
  "settings.mod.ctrl": "hold Ctrl",
  "settings.mod.none": "no key (hover only)",
  "settings.language": "Meaning language (also the interface language)",
  "settings.lang.auto": "Automatic (browser language)",
  "settings.lang.en": "English",
  "settings.lang.zh": "中文",
  "settings.dharma": "Show Dharma Treasure link",
  "settings.saveFailed": "Could not save settings; they apply to this popup only.",
  "try.heading": "Try it",
  "try.label": "Paste or type Tibetan text:",
  "try.example": "Insert an example",
  "about.summary": "About, data and licenses",
  "about.draft":
    "This is an early, <b>draft</b> tool. The spelling table and the pronunciations are machine-assisted and <b>not yet verified by native speakers</b>. The maintainers are not native speakers and claim no linguistic authority. Pronunciation is the Lhasa dialect in THL simplified phonetic transcription with high/low register tones.",
  "about.meanings":
    "Meanings are shown only where the bundled open data has one, in English or Chinese. Today all of them, English and Chinese, were drafted by AI and are unreviewed; a word outside the bundled data has none, and the extension then says so. If a word has a meaning only in the other language, that one is shown with a label.",
  "about.dharma":
    "The Dharma Treasure link is the only connection to that website. It is a plain link: the extension does not fetch, store or show anything from it, and it is not affiliated with Dharma Treasure. You can switch the link off above.",
  "about.offline":
    "Everything runs on your device from data bundled in the extension. It sends nothing anywhere and collects nothing; the only things stored are your settings above.",
  "about.zh":
    "The Chinese interface text and the Chinese meanings were drafted by AI and have not been reviewed by a native speaker. Corrections are welcome.",
  "about.license":
    "Code: MIT. Data (spelling table, lexicon): CC BY-SA 4.0. Source and issue tracker:",
} as const satisfies Record<string, Msg>;

export type MessageKey = keyof typeof en;
/** A complete catalog: every key of `en`, no more, no fewer (checked by the compiler). */
export type Catalog = Record<MessageKey, Msg>;

// ---------------------------------------------------------------------------------------------
// Simplified Chinese (AI-drafted, please report errors)
// ---------------------------------------------------------------------------------------------

const zh: Catalog = {
  "app.title": "拉萨口语藏语",
  "popover.label": "拉萨口语藏语：拼写、读音与释义",
  "popover.close": "关闭",
  "popover.scrollable": "结果（可滚动）",
  footer: "数据：CC BY-SA 4.0 · colloquial-tibetan",
  "result.none": "所选内容中没有藏文。",

  "sec.spelling": "规范拼写",
  "spelling.unchanged": "无变化",
  "spelling.cleanup": "仅做了 Unicode 清理（未发现异体拼写）。",
  "change.title": "异体拼写表第 {id} 行（{kind}）",
  "change.titleNote": "异体拼写表第 {id} 行（{kind}）：{note}",

  "sec.words": "读音（拉萨话）与释义",
  "words.truncated": "只显示前 {shown} 个词（所选内容超过 {max} 个音节）。",
  "tones.label": "声调：{list}",
  "tone.high": "高调",
  "tone.low": "低调",
  "tone.highTitle": "高调（高音域）",
  "tone.lowTitle": "低调（低音域）",
  confidence: "可信度：{level}",
  "confidence.high": "高",
  "confidence.medium": "中",
  "confidence.low": "低",
  "method.lexicon": "词典条目（{status}）",
  "method.rules": "规则推测（词典中无此词）",
  "review.unreviewed": "机器生成，未经审核",
  "review.verified": "母语者已验证",

  "status.seed": "初始条目",
  "status.auto": "自动生成",
  "status.needs-native-review": "待母语者审核",
  "status.native-verified": "母语者已验证",

  "gloss.draft": "草稿释义（未审核）",
  "gloss.verified": "释义（母语者已验证）",
  "gloss.none": "暂无开放词典条目",
  "gloss.onlyEn": "仅有英文",
  "gloss.onlyZh": "仅有中文",
  "gloss.source": "状态：{status} · 来源：{source}（{license}）· {origin}",
  "gloss.origin.table": "拼写表",
  "gloss.origin.lexicon": "词典",

  "dt.link": "在 Dharma Treasure 词典查看 ↗",
  "dt.linkTitle": "在新标签页打开 Dharma Treasure 词典（外部网站）",
  "dt.external": "外部网站",
  "dt.noteSearch":
    "Dharma Treasure 词典是一个外部网站。本项目不复制、不显示其内容，也与其没有任何关联。只有在你点击链接时，才会把该词发送到该网站。点击时还会把该词复制到剪贴板。",
  "dt.noteHome":
    "Dharma Treasure 词典是一个外部网站。本项目不复制、不显示其内容，也与其没有任何关联。链接只会打开该网站。点击时会把该词复制到剪贴板；只有你把它粘贴到网站里并搜索，该词才会发送给网站。",
  "dt.toastCopied": "已复制该词到剪贴板",
  "dt.toastPaste": "已复制该词，请粘贴到搜索框",

  "summary.none": "拉萨口语藏语：未找到藏文。",
  "summary.words": "拉萨口语藏语：共 {n} 个词：{list}{more}。{verdict}",
  "summary.unknown": "未知",
  "summary.more": "等",
  "summary.verified": "均已由母语者验证。",
  "summary.unreviewed": "机器生成，未经审核。",

  "popup.sub": "拉萨口语藏语 · 可离线使用",
  "settings.heading": "设置",
  "settings.enabled": "在网页上启用",
  "settings.hover": "鼠标悬停在藏文上时显示读音",
  "settings.hoverNeeds": "悬停时需要",
  "settings.mod.alt": "按住 Alt / Option",
  "settings.mod.shift": "按住 Shift",
  "settings.mod.ctrl": "按住 Ctrl",
  "settings.mod.none": "不需要按键（仅悬停）",
  "settings.language": "释义语言（同时也是界面语言）",
  "settings.lang.auto": "自动（跟随浏览器语言）",
  "settings.lang.en": "English",
  "settings.lang.zh": "中文",
  "settings.dharma": "显示 Dharma Treasure 链接",
  "settings.saveFailed": "无法保存设置，仅对当前弹窗有效。",
  "try.heading": "试一试",
  "try.label": "粘贴或输入藏文：",
  "try.example": "插入示例",
  "about.summary": "关于、数据与许可",
  "about.draft":
    "这是一个早期的<b>草稿</b>工具。拼写表和读音由机器辅助生成，<b>尚未经母语者验证</b>。维护者不是母语者，也不具备语言学上的权威。读音为拉萨话，采用 THL 简化音标，并标注高/低调。",
  "about.meanings":
    "只有内置的开放数据中有释义时才会显示，可以是英文或中文。目前所有释义（英文和中文）都由 AI 起草，尚未审核；内置数据之外的词没有释义，此时扩展会如实说明。如果某个词只有另一种语言的释义，会显示该释义并加上标注。",
  "about.dharma":
    "Dharma Treasure 链接是与该网站唯一的联系。它只是一个普通链接：扩展不会从该网站获取、保存或显示任何内容，也与 Dharma Treasure 没有关联。你可以在上面关闭这个链接。",
  "about.offline":
    "一切都在你的设备上运行，使用的是扩展内置的数据。它不会向任何地方发送数据，也不收集任何信息；唯一保存的是上面的设置。",
  "about.zh": "中文界面文字和中文释义均由 AI 草拟，尚未经母语者审校，欢迎指正。",
  "about.license": "代码：MIT。数据（拼写表、词典）：CC BY-SA 4.0。源代码与问题反馈：",
};

/** All catalogs, by language. */
export const CATALOGS: Record<Lang, Catalog> = { en, zh };

/** Every message key (the keys of the English catalog). */
export const MESSAGE_KEYS = Object.keys(en) as MessageKey[];

// ---------------------------------------------------------------------------------------------
// Translating
// ---------------------------------------------------------------------------------------------

/** The text of a message for `lang` before placeholders are filled in. */
export function rawMessage(lang: Lang, key: MessageKey, n?: number): string {
  const msg = CATALOGS[lang][key];
  if (typeof msg === "string") return msg;
  return n === 1 ? msg.one : msg.other;
}

/** Replace `{name}` by the parameters; an unknown name stays visible, so it is easy to spot. */
export function fill(template: string, params: Params = {}): string {
  return template.replace(/\{(\w+)\}/g, (m, name: string) =>
    name in params ? String(params[name]) : m,
  );
}

/** Translate a message, choosing the plural form by `params.n` and filling the placeholders. */
export function t(lang: Lang, key: MessageKey, params: Params = {}): string {
  const n = typeof params.n === "number" ? params.n : Number(params.n ?? 0);
  return fill(rawMessage(lang, key, n), params);
}

/** The `{placeholders}` of a message (all plural forms), sorted and without duplicates. */
export function placeholders(msg: Msg): string[] {
  const forms = typeof msg === "string" ? [msg] : [msg.one, msg.other];
  const found = new Set<string>();
  for (const f of forms) for (const m of f.matchAll(/\{(\w+)\}/g)) found.add(m[1] as string);
  return [...found].sort();
}

export interface RichPart {
  /** "b" for bold, null for plain text. */
  tag: "b" | null;
  text: string;
}

/** Split `<b>x</b>` markup into parts. Nothing else is markup. */
export function parseRich(text: string): RichPart[] {
  const parts: RichPart[] = [];
  let last = 0;
  for (const m of text.matchAll(/<b>([\s\S]*?)<\/b>/g)) {
    const at = m.index ?? 0;
    if (at > last) parts.push({ tag: null, text: text.slice(last, at) });
    parts.push({ tag: "b", text: m[1] as string });
    last = at + m[0].length;
  }
  if (last < text.length) parts.push({ tag: null, text: text.slice(last) });
  return parts;
}

/** The number of `<b>` pieces of a message (all plural forms); translations must keep it. */
export function boldCount(msg: Msg): number {
  const forms = typeof msg === "string" ? [msg] : [msg.one, msg.other];
  return forms.reduce((n, f) => n + parseRich(f).filter((p) => p.tag === "b").length, 0);
}

// ---------------------------------------------------------------------------------------------
// Choosing the language
// ---------------------------------------------------------------------------------------------

export function isLang(v: unknown): v is Lang {
  return typeof v === "string" && (LANGS as readonly string[]).includes(v);
}

export function isLangSetting(v: unknown): v is LangSetting {
  return typeof v === "string" && (LANG_SETTINGS as readonly string[]).includes(v);
}

/**
 * The language of a BCP 47 tag: zh* (also zh-TW, zh-Hant: only Simplified is written, which a
 * reader of Chinese prefers to English) is "zh"; everything else, including an empty tag, is "en".
 */
export function langOfTag(tag: string | undefined | null): Lang {
  return /^zh(?:[-_]|$)/i.test((tag ?? "").trim()) ? "zh" : "en";
}

/** The language to use for a setting; "auto" follows `uiLanguage` (the browser's UI language). */
export function resolveLang(setting: LangSetting, uiLanguage: string | undefined | null): Lang {
  return setting === "auto" ? langOfTag(uiLanguage) : setting;
}

/**
 * The browser's UI language tag (`chrome.i18n.getUILanguage()`, which a content script can call
 * without any permission), or the page-independent `navigator.language` if that is missing.
 */
export function browserUiLanguage(): string {
  try {
    const ui = chrome.i18n?.getUILanguage?.();
    if (ui) return ui;
  } catch {
    // extension context gone (reloaded under an open page): fall through
  }
  return typeof navigator !== "undefined" ? navigator.language : "en";
}
