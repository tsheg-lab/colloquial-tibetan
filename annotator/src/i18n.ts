/**
 * Interface languages of the annotator: English, Simplified Chinese and Tibetan.
 *
 * `en` is the source of truth. `zh` and `bo` are typed as `Catalog`, so a missing or extra key is
 * a type error (`pnpm typecheck`), and test/i18n.test.ts also checks placeholders, markup, NFC and
 * that nothing is empty.
 *
 * TRANSLATIONS ARE AI-DRAFTED. The Chinese was written by a fluent writer (an AI) and the Tibetan
 * by an AI that is not a native speaker; neither has been reviewed by a native speaker yet. To
 * correct a text, edit the string below and send a pull request (see annotator/README.md,
 * "Translations"). Keep the keys, the {placeholders} and the <tags>.
 *
 * Machine-facing things are never translated: THL text, file formats and CSV headers, JSON keys,
 * and the status values (seed, auto, needs-native-review, native-verified), which are shown with a
 * translated label next to the raw value.
 *
 * Message syntax:
 * - `{name}` is replaced by a parameter (`{n}` is the count for plurals).
 * - A message can be `{ one, other }` for English plurals, chosen by the parameter `n`. Chinese and
 *   Tibetan have no plural forms and use a plain string.
 * - Inline markup in messages that are shown with `parseRich`: `<b>`, `<em>`, `<code>`, `<kbd>`
 *   and `<link>` (a button that looks like a link). Nothing else; it never becomes HTML.
 *
 * No DOM here, so everything can be tested with vitest in Node.
 */
export const LANGS = ["en", "zh", "bo"] as const;
export type Lang = (typeof LANGS)[number];

/** The `lang` attribute of <html> for each language. */
export const HTML_LANG: Record<Lang, string> = { en: "en", zh: "zh-Hans", bo: "bo" };

/** Names of the languages in themselves, as shown on the switcher (never translated). */
export const LANG_BUTTONS: Record<Lang, { label: string; title: string }> = {
  en: { label: "EN", title: "English" },
  zh: { label: "中文", title: "中文（简体）" },
  bo: { label: "བོད་", title: "བོད་ཡིག" },
};

/** Visually hidden label of the language switcher, in all three languages. */
export const LANGUAGE_LABEL = "Language / 语言 / སྐད་ཡིག";

export const LANG_STORAGE_KEY = "colloquial-tibetan-annotator-lang";

/** Typographic conventions that differ by language (not messages). */
export interface Typography {
  /** Between the parts of a list of facts inside one sentence. */
  sep: string;
  /** Ends a sentence that was built from parts. */
  stop: string;
  /** Between two sentences. */
  join: string;
}

export const TYPOGRAPHY: Record<Lang, Typography> = {
  en: { sep: ", ", stop: ".", join: " " },
  zh: { sep: "，", stop: "。", join: "" },
  bo: { sep: "། ", stop: "།", join: " " },
};

/**
 * The notice shown while the Tibetan interface is selected. Fixed text, in Tibetan and English
 * (the English part is always English, so that any reader can understand the caveat).
 */
export const BO_AI_NOTICE = {
  bo: "བོད་ཡིག་གི་ངོས་འདི་མིས་བཟོས་པ་མ་ཡིན། མི་བཟོས་རིག་ནུས་ཀྱིས་བྲིས་པ་ཞིག་ཡིན་ལ། བོད་སྐད་མ་སྐད་པས་ཞིབ་བཤེར་བྱས་མེད། ནོར་འཁྲུལ་ཡོད་ན་ཞུ་དག་གནང་རོགས།",
  en: "This Tibetan interface was drafted by AI and has not been reviewed by a native speaker. Corrections welcome.",
} as const;

/** A message: a string, or English plural forms chosen by the parameter `n`. */
export type Msg = string | { one: string; other: string };
export type Params = Record<string, string | number>;

// ---------------------------------------------------------------------------------------------
// English (source of truth)
// ---------------------------------------------------------------------------------------------

const en = {
  // App and navigation
  "app.title": "Lhasa pronunciation annotator",
  "app.draft": "draft",
  "app.description":
    "Local-first pronunciation annotator for Lhasa colloquial Tibetan. Works offline.",
  "app.skip": "Skip to content",
  "nav.label": "Sections",
  "nav.words": "Words",
  "nav.review": "Review",
  "nav.list": "List",
  "nav.export": "Export",
  "nav.settings": "Settings",
  "nav.about": "About",
  "progress.label": "Review progress",
  "progress.text": "{reviewed} of {total} reviewed",
  "progress.skipped": "({n} skipped)",
  "progress.wrong": ", {n} marked wrong",
  "storage.failed":
    "Autosave failed (browser storage may be full). Export your work before closing this page.",
  "storage.unavailable":
    "Autosave is not available in this browser (private window or blocked site data). Your work is kept only while this page stays open, so export it before closing.",

  // Counts
  "count.words": { one: "{n} word", other: "{n} words" },
  "count.verdicts": { one: "{n} verdict", other: "{n} verdicts" },
  "count.tones": { one: "{n} tone", other: "{n} tones" },
  "count.writtenSyllables": { one: "{n} written syllable", other: "{n} written syllables" },

  // Words
  "words.heading": "Choose the words to review",
  "words.listLabel": "Word list:",
  "words.start": "Start reviewing",
  "words.nativeHint":
    "Are you a native speaker of Tibetan? Say so and choose your accent in <link>Settings</link> first, so your review can count as native-verified.",
  "words.fontHint":
    "Tibetan text needs a Tibetan font. If you see empty boxes instead of letters, install one (for example Noto Serif Tibetan or Jomolhari). Text that glues Latin letters or digits to Tibetan is left out, because it cannot be told apart from a different word.",
  "words.builtinHeading": "Built-in list",
  "words.builtinLabel":
    "Words from the draft orthography table: the standard spellings in data/orthography/variants.tsv (machine-assisted, not native-verified), plus six test words. This is not a list of common words.",
  "words.addBuiltin": {
    one: "Add the built-in list ({n} word)",
    other: "Add the built-in list ({n} words)",
  },
  "words.pasteHeading": "Paste Tibetan text",
  "words.pasteIntro":
    "Any Tibetan text. It is cleaned up and normalized with the draft orthography table, cut into words with a small built-in dictionary, and duplicates are removed.",
  "words.pasteLabel": "Tibetan text",
  "words.includeUnknown": "Also add syllables that are not in the dictionary",
  "words.addPaste": "Add words from text",
  "words.uploadHeading": "Upload a file",
  "words.uploadIntro":
    "A <code>.txt</code> file with one word per line, or a <code>.csv</code> file (the first column is used). The file is read in your browser and never uploaded.",
  "words.fileLabel": "Word list file",
  "msg.builtinWhat": "Built-in list",
  "msg.textWhat": {
    one: "Text ({n} distinct word found)",
    other: "Text ({n} distinct words found)",
  },
  "msg.added": {
    one: "{what}: added {n} new word",
    other: "{what}: added {n} new words",
  },
  "msg.duplicates": { one: "{n} duplicate skipped", other: "{n} duplicates skipped" },
  "msg.mixed": {
    one: "{n} piece of text mixing Latin letters or digits with Tibetan left out",
    other: "{n} pieces of text mixing Latin letters or digits with Tibetan left out",
  },
  "msg.marked": {
    one: "{n} piece of text with the mark U+0F35, U+0F37 or U+0F39 left out (the lexicon does not accept these marks in words)",
    other:
      "{n} pieces of text with the mark U+0F35, U+0F37 or U+0F39 left out (the lexicon does not accept these marks in words)",
  },
  "msg.ignoredLines": {
    one: "{n} line without Tibetan ignored",
    other: "{n} lines without Tibetan ignored",
  },
  "msg.truncated": "file was cut at {n} lines",
  "msg.noWordsText": "No Tibetan words found in the text.",
  "msg.noWordsFile": "No Tibetan words found in {file}.",
  "msg.readFail": "Could not read {file}.",
  "msg.cleared": "Session cleared.",

  // Review
  "review.heading": "Review",
  "review.empty": "There are no words yet. Add some on the Words screen.",
  "review.chooseWords": "Choose words",
  "review.done": "Every word has a verdict ({reviewed} reviewed, {skipped} skipped).",
  "review.goExport": "Go to Export",
  "review.wordOf": "Word {i} of {total}",
  "review.normalizedFrom": "Normalized from your input",
  "review.proposalAria": "Proposed pronunciation",
  "review.proposalHeading": "Proposed pronunciation (machine-generated)",
  "review.syllablesAria": "Syllables and tones",
  "review.tonesLine": {
    one: "Tones: {tones} ({n} spoken syllable)",
    other: "Tones: {tones} ({n} spoken syllables)",
  },
  "review.method": "Method: {method} · confidence: {confidence}",
  "review.cannotAccept":
    "This proposal cannot be accepted as it is ({problem}). Choose Wrong and type a correction, or skip the word.",
  "review.cannotAcceptLive":
    "This proposal cannot be accepted as it is. Mark it wrong and type a correction.",
  "warn.prefix": "Warning: {text}",
  "verdict.right": "Right",
  "verdict.wrong": "Wrong",
  "verdict.skip": "Skipped",
  "verdict.group": "Verdict",
  "btn.right": "✓ Right",
  "btn.wrong": "✗ Wrong",
  "btn.skip": "Skip",
  "btn.back": "Back",
  "tone.high": "High register",
  "tone.low": "Low register",
  "tone.highWord": "high",
  "tone.lowWord": "low",
  "val.method.rules": "rules",
  "val.method.lexicon": "lexicon",
  "val.status.seed": "seed",
  "val.status.auto": "auto",
  "val.status.needs-native-review": "needs-native-review",
  "val.status.native-verified": "native-verified",
  "val.confidence.low": "low",
  "val.confidence.medium": "medium",
  "val.confidence.high": "high",
  "state.corrected": "Your correction: {thl} ({tones}).",
  "state.wrongNoCorrection": "Marked wrong, no correction given.",
  "state.note": "Note: {note}",
  "state.right": "You marked the proposal as right.",
  "state.skip": "You skipped this word.",
  "announce.right": "{word} marked right",
  "announce.skip": "{word} skipped",
  "announce.wrongNoCorrection": "{word} marked wrong without a correction",
  "announce.sameAsProposal":
    "{word}: the correction equals the proposal, so it was recorded as right",
  "announce.wrongCorrection": "{word} marked wrong with a correction",

  // Correction form
  "corr.aria": "Correction",
  "corr.heading": "Your correction",
  "corr.thlLabel": "Pronunciation in THL (one word, no spaces)",
  "corr.thlHint":
    "Lowercase letters a-z, ö and ü. Spaces are removed and capitals lowercased: “Kang yur” is saved as “kangyur”.",
  "corr.tonesLegend": "Tones, one per spoken syllable (H = high, L = low)",
  "corr.toneAria": "Tone {i}: {tone}. Press to switch.",
  "corr.noTones": "No tones yet. Add one below.",
  "corr.addTone": "+ Add tone",
  "corr.removeTone": "− Remove last tone",
  "corr.noteLabel": "Note (optional)",
  "corr.noteHint": "Notes are published with the lexicon. Do not include personal information.",
  "corr.save": "Save correction (Enter)",
  "corr.cancel": "Cancel (Esc)",
  "corr.wrongNoCorrection": "Wrong, but I cannot correct it",
  "corr.fixNote": "Please fix the note: {problem}.",
  "corr.fixCorrection": "Please fix the correction: {problem}.",
  "corr.discardConfirm": "Discard the correction and the note you typed?",

  // Keyboard legend
  "legend.summary": "Keyboard shortcuts",
  "legend.right": "<kbd>1</kbd> or <kbd>→</kbd> the proposal is right",
  "legend.wrong": "<kbd>2</kbd> the proposal is wrong (opens the correction form)",
  "legend.skip": "<kbd>s</kbd> skip this word",
  "legend.back": "<kbd>←</kbd> or <kbd>k</kbd> back to the previous word",
  "legend.save": "<kbd>Enter</kbd> save the correction, <kbd>Esc</kbd> cancel it",

  // List
  "list.heading": "All words",
  "list.show": "Show",
  "list.filterAll": "all words",
  "list.filterOpen": "not yet reviewed",
  "list.filterRight": "marked right",
  "list.filterWrong": "marked wrong",
  "list.filterSkip": "skipped",
  "list.none": "No words yet.",
  "list.noMatch": "No words match.",
  "list.notReviewed": "not reviewed",
  "list.itemAria": "Word {i}: {word}, {state}",

  // Export
  "export.heading": "Export",
  "export.sum.verdicts": {
    one: "{n} word with a verdict will be exported: {right} right, {wrong} wrong, {skip} skipped.",
    other:
      "{n} words with a verdict will be exported: {right} right, {wrong} wrong, {skip} skipped.",
  },
  "export.sum.handle": "Reviewer handle: {handle}.",
  "export.sum.noHandle": "No reviewer handle.",
  "export.sum.native": "Marked as a native speaker.",
  "export.sum.notNative": "Not marked as a native speaker.",
  "export.sum.variety": "Accent: {variety}.",
  "export.sum.noVariety": "No accent given.",
  "export.sum.fixHandle": "Fix the reviewer handle in Settings: {problem}.",
  "export.sum.nativeNoHandle":
    "Without a handle your review cannot be used to verify entries. Add one in Settings.",
  "export.consentHeading": "Consent",
  "export.consentIntro":
    "Your annotations become part of an open data set. Tick the box to enable the export buttons.",
  // The consent line itself is always shown in English, verbatim (see CONSENT_LINE). This is the
  // translation shown under it in the other languages; in English it is the line itself.
  "export.consentTranslation": "My annotations are released under CC BY-SA 4.0.",
  "export.json": "Export JSON",
  "export.csv": "Export CSV",
  "export.done": { one: "Exported {n} item to {file}.", other: "Exported {n} items to {file}." },
  "send.heading": "Send it to the project",
  "send.step1":
    "Open a new issue with the <b>Lexicon contribution</b> form in the project's GitHub repository and attach or paste the exported file, or",
  "send.step2": "open a pull request that adds the file to <code>data/contributions/</code>.",
  "send.maintainers":
    "Maintainers merge files with <code>pnpm lexicon:import</code>. Only reviews by a native speaker with a reviewer handle and a Lhasa or Lhasa-based accent can make an entry <em>native-verified</em>; everything else stays <em>needs-native-review</em>.",
  "send.link": "Open the contribution form on GitHub",
  "send.linkNote": "(opens a new tab; this page itself never connects to the internet).",

  // Settings
  "settings.heading": "Reviewer settings (optional)",
  "settings.handleLabel": "Reviewer handle",
  "settings.handlePlaceholder": "e.g. a GitHub username",
  "settings.handleHint":
    "Optional. A nickname or GitHub username is enough; your real name and your email address are not needed, so please leave them out. If you are a native speaker, use the GitHub username you will send the file with (letters, digits and single hyphens): maintainers check that the handle matches the author of your pull request or issue. Handles may use plain ASCII characters only, written without a leading @ (what you type, apart from spaces at the ends, is exactly what is exported and published). The handle goes into the exported file, and into the lexicon if you are a native speaker.",
  "settings.handleAnonymous": "No handle: your review will be anonymous.",
  "settings.handleExportedAs": "Will be exported as: {handle}",
  "settings.native": "I am a native speaker of Tibetan",
  "settings.nativeHint":
    "The accent you choose below decides whether your answers count as verified for the Lhasa lexicon: only a native speaker with a handle and a Lhasa or Lhasa-based accent can mark an entry <em>native-verified</em>. Reviews from other people, or with another accent, are still useful and are kept as <em>needs-native-review</em>. No other personal data is collected.",
  "settings.varietyLabel": "My accent / variety",
  "settings.varietyNone": "Not given",
  "settings.varietyHint":
    "Your accent is published with your annotations and your handle. We never ask for your address or where you live now.",
  "settings.varietyRule":
    "Only answers from Lhasa and Lhasa-based (diaspora) speakers count as verified for now; other accents are saved for future dialect support.",
  "settings.verifyYes": "With a valid handle, your answers can count as native-verified.",
  "accent.missing":
    "You ticked native speaker but chose no accent. Your answers will be saved as needs-native-review until you choose an accent in Settings.",
  "settings.verifyOther":
    "Your answers will be kept as needs-native-review, with your accent recorded for future dialect support.",
  "settings.savedHeading": "Saved session",
  "settings.savedText":
    "Your word list, verdicts and these settings are saved automatically in this browser only (local storage). Nothing is sent anywhere.",
  "settings.clear": "Clear session",
  "settings.clearConfirm":
    "Clear the whole session ({words}, {verdicts} and your settings)? This cannot be undone. Export first if you want to keep your work.",
  "variety.lhasa": "Lhasa",
  "variety.lhasa-diaspora": "Lhasa-based standard (diaspora)",
  "variety.tsang": "Tsang / Shigatse",
  "variety.other-u-tsang": "Other Ü-Tsang",
  "variety.kham": "Kham",
  "variety.amdo": "Amdo",
  "variety.other": "Other",

  // About
  "about.heading": "About",
  "about.draft":
    "This is a <b>draft tool</b> for building an open pronunciation lexicon of Lhasa colloquial Tibetan.",
  "about.machine":
    "The pronunciations it proposes are <b>machine-generated</b> by simple rules. They are often wrong, and that is why your review matters.",
  "about.notNative":
    "The maintainers are <b>not native speakers</b> and claim no linguistic authority. Only native speakers can verify an entry.",
  "about.thl":
    "Pronunciation is written in THL Simplified Phonetic Transcription, with one tone per spoken syllable: <b>H</b> (high register) or <b>L</b> (low register).",
  "about.license": "The data is licensed <b>CC BY-SA 4.0</b>. The code is <b>MIT</b>.",
  "about.offline":
    "This page works offline, makes no network requests and has no analytics. Version {version}.",
  "about.translationsZh":
    "The Chinese text of this page was drafted by AI. Corrections are welcome.",
  "about.translations":
    "The Tibetan text of this page was drafted by AI and has not been reviewed by a native speaker. Corrections are welcome: edit <code>annotator/src/i18n.ts</code> and send a pull request, or open an issue on GitHub.",

  // Problems and warnings from the core checks (see problems.ts)
  "p.whatNote": "the note",
  "p.thlEmpty": "THL must not be empty",
  "p.thlInvalid":
    'THL "{thl}" must use only lowercase Latin letters a-z, ö and ü (as one word, no spaces, digits or other scripts); an apostrophe is allowed between letters',
  "p.noTones": "no tones",
  "p.tooManyTones": "at most {n} tones",
  "p.tonesHL": "tones must be H or L",
  "p.noteControl": "{what} contains control characters",
  "p.noteSurrogate":
    "{what} contains a lone UTF-16 surrogate ({code}), which is not valid text; remove it",
  "p.noteEmail": "{what} contains an email address; notes are published, so remove it",
  "p.notePhone": "{what} contains a phone-number-like number; notes are published, so remove it",
  "p.handleChar":
    'handle contains a character that is not allowed ({char}); use only ASCII letters, digits, "-", "_" and "."',
  "p.handleAt":
    'handle {handle} must not start with "@"; write it without the "@" (the handle is published exactly as it is given)',
  "p.handleLong": "handle {handle} must be at most 64 characters (it has {n})",
  "p.handleGithub":
    "a native speaker's handle must be a GitHub user name ({handle}): 1 to 39 letters, digits or single hyphens, not starting or ending with a hyphen",
  "p.handleSpaces":
    "handle {handle} must not contain spaces, quotes, commas, semicolons or angle brackets",
  "w.toneCount": "{tones} for {syllables}; spoken syllables can differ, please check",
  "w.lexiconTones":
    "lexicon has {n} tone(s) for {m} written syllable(s): per-syllable tones are approximate",
  "w.multiWord":
    "input contains {n} words (separated by spaces or punctuation): pronounced separately",
  "w.noSyllables": "no Tibetan syllables in input",
  "w.sanskritSigns": "Sanskrit letters or signs: pronunciation approximated",
  "w.sanskritSyllable": "Sanskrit syllable: pronunciation approximated",
  "w.nonstandard": "nonstandard spelling: analysed leniently",
  "w.ambiguous": "ambiguous parse: another valid reading exists",
  "w.particle": "affixed particle {particle} approximated",
  "w.cannotAnalyse": "cannot analyse syllable {syl}",
  "w.nasalAspirated": "nasalization before an aspirated initial is uncertain",
  "w.unknownRoot": "unknown root letter {letter}",
} as const satisfies Record<string, Msg>;

export type MessageKey = keyof typeof en;
/** A complete catalog: every key of `en`, no more, no fewer (checked by the compiler). */
export type Catalog = Record<MessageKey, Msg>;

// ---------------------------------------------------------------------------------------------
// Simplified Chinese (AI-drafted, please report errors)
// ---------------------------------------------------------------------------------------------

const zh: Catalog = {
  "app.title": "拉萨藏语发音标注工具",
  "app.draft": "草稿",
  "app.description": "拉萨藏语口语发音标注工具。数据只保存在你自己的设备上，可离线使用。",
  "app.skip": "跳到正文",
  "nav.label": "栏目",
  "nav.words": "词表",
  "nav.review": "审阅",
  "nav.list": "列表",
  "nav.export": "导出",
  "nav.settings": "设置",
  "nav.about": "关于",
  "progress.label": "审阅进度",
  "progress.text": "已审阅 {reviewed} / {total}",
  "progress.skipped": "（跳过 {n}）",
  "progress.wrong": "，标为错误 {n}",
  "storage.failed": "自动保存失败（浏览器存储空间可能已满）。关闭页面前，请先导出你的成果。",
  "storage.unavailable":
    "此浏览器无法自动保存（可能是无痕窗口，或网站数据被屏蔽）。你的成果只在本页面保持打开时保留，关闭前请先导出。",

  "count.words": "{n} 个词",
  "count.verdicts": "{n} 个结论",
  "count.tones": "{n} 个声调",
  "count.writtenSyllables": "{n} 个书写音节",

  "words.heading": "选择要审阅的词",
  "words.listLabel": "词表：",
  "words.start": "开始审阅",
  "words.nativeHint":
    "你的母语是藏语吗？请先在<link>设置</link>里说明并选择你的口音，这样你的审阅才能记为“母语者已验证”（native-verified）。",
  "words.fontHint":
    "藏文需要藏文字体。如果看到的是空框而不是文字，请安装一款字体（例如 Noto Serif Tibetan 或 Jomolhari）。藏文与拉丁字母或数字连在一起的文本会被略去，因为它无法与另一个词区分。",
  "words.builtinHeading": "内置词表",
  "words.builtinLabel":
    "来自草稿正字法表的词：data/orthography/variants.tsv 中的标准拼写（机器辅助生成，未经母语者验证），外加六个测试词。这不是常用词表。",
  "words.addBuiltin": "添加内置词表（{n} 个词）",
  "words.pasteHeading": "粘贴藏文文本",
  "words.pasteIntro":
    "任何藏文文本都可以。程序会按草稿正字法表整理并规范化，用内置的小词典切分成词，并去掉重复。",
  "words.pasteLabel": "藏文文本",
  "words.includeUnknown": "同时添加词典里没有的音节",
  "words.addPaste": "从文本添加词",
  "words.uploadHeading": "上传文件",
  "words.uploadIntro":
    "<code>.txt</code> 文件（每行一个词）或 <code>.csv</code> 文件（取第一列）。文件只在你的浏览器里读取，不会上传。",
  "words.fileLabel": "词表文件",
  "msg.builtinWhat": "内置词表",
  "msg.textWhat": "文本（找到 {n} 个不重复的词）",
  "msg.added": "{what}：新增 {n} 个词",
  "msg.duplicates": "跳过 {n} 个重复词",
  "msg.mixed": "略去 {n} 段藏文与拉丁字母或数字混写的文本",
  "msg.marked": "略去 {n} 段含有标记 U+0F35、U+0F37 或 U+0F39 的藏文（词典的词里不接受这些标记）",
  "msg.ignoredLines": "忽略 {n} 行不含藏文的内容",
  "msg.truncated": "文件在第 {n} 行处被截断",
  "msg.noWordsText": "文本中没有找到藏文词。",
  "msg.noWordsFile": "在 {file} 中没有找到藏文词。",
  "msg.readFail": "无法读取 {file}。",
  "msg.cleared": "已清除本次会话。",

  "review.heading": "审阅",
  "review.empty": "还没有词。请到“词表”页添加。",
  "review.chooseWords": "选择词",
  "review.done": "每个词都有结论了（已审阅 {reviewed} 个，跳过 {skipped} 个）。",
  "review.goExport": "前往导出",
  "review.wordOf": "第 {i} 个，共 {total} 个",
  "review.normalizedFrom": "由你输入的以下内容规范化而来：",
  "review.proposalAria": "建议的发音",
  "review.proposalHeading": "建议的发音（机器生成）",
  "review.syllablesAria": "音节与声调",
  "review.tonesLine": "声调：{tones}（{n} 个实际音节）",
  "review.method": "方法：{method} · 置信度：{confidence}",
  "review.cannotAccept": "这个建议不能原样采用（{problem}）。请选“错误”并输入更正，或跳过这个词。",
  "review.cannotAcceptLive": "这个建议不能原样采用。请标为错误并输入更正。",
  "warn.prefix": "注意：{text}",
  "verdict.right": "正确",
  "verdict.wrong": "错误",
  "verdict.skip": "已跳过",
  "verdict.group": "结论",
  "btn.right": "✓ 正确",
  "btn.wrong": "✗ 错误",
  "btn.skip": "跳过",
  "btn.back": "返回",
  "tone.high": "高调",
  "tone.low": "低调",
  "tone.highWord": "高调",
  "tone.lowWord": "低调",
  "val.method.rules": "规则",
  "val.method.lexicon": "词典",
  "val.status.seed": "初始条目",
  "val.status.auto": "自动生成",
  "val.status.needs-native-review": "待母语者审核",
  "val.status.native-verified": "母语者已验证",
  "val.confidence.low": "低",
  "val.confidence.medium": "中",
  "val.confidence.high": "高",
  "state.corrected": "你的更正：{thl}（{tones}）。",
  "state.wrongNoCorrection": "已标为错误，没有给出更正。",
  "state.note": "备注：{note}",
  "state.right": "你已把这个建议标为正确。",
  "state.skip": "你跳过了这个词。",
  "announce.right": "{word} 已标为正确",
  "announce.skip": "{word} 已跳过",
  "announce.wrongNoCorrection": "{word} 已标为错误，没有更正",
  "announce.sameAsProposal": "{word}：你的更正与建议相同，已记为正确",
  "announce.wrongCorrection": "{word} 已标为错误，并附有更正",

  "corr.aria": "更正",
  "corr.heading": "你的更正",
  "corr.thlLabel": "用 THL 写出发音（一个词，不加空格）",
  "corr.thlHint":
    "请用小写字母 a-z、ö 和 ü。空格会被去掉，大写会变成小写：“Kang yur” 会保存为 “kangyur”。",
  "corr.tonesLegend": "声调，每个实际音节一个（H = 高，L = 低）",
  "corr.toneAria": "第 {i} 个声调：{tone}。按下可切换。",
  "corr.noTones": "还没有声调，请在下面添加。",
  "corr.addTone": "+ 添加声调",
  "corr.removeTone": "− 删除最后一个声调",
  "corr.noteLabel": "备注（可选）",
  "corr.noteHint": "备注会随词典一起公开，请不要写个人信息。",
  "corr.save": "保存更正（Enter）",
  "corr.cancel": "取消（Esc）",
  "corr.wrongNoCorrection": "错误，但我无法给出更正",
  "corr.fixNote": "请修改备注：{problem}。",
  "corr.fixCorrection": "请修改更正：{problem}。",
  "corr.discardConfirm": "要放弃这次更正和你输入的备注吗？",

  "legend.summary": "键盘快捷键",
  "legend.right": "<kbd>1</kbd> 或 <kbd>→</kbd> 建议正确",
  "legend.wrong": "<kbd>2</kbd> 建议错误（打开更正表单）",
  "legend.skip": "<kbd>s</kbd> 跳过这个词",
  "legend.back": "<kbd>←</kbd> 或 <kbd>k</kbd> 回到上一个词",
  "legend.save": "<kbd>Enter</kbd> 保存更正，<kbd>Esc</kbd> 取消",

  "list.heading": "全部词",
  "list.show": "显示",
  "list.filterAll": "全部词",
  "list.filterOpen": "尚未审阅",
  "list.filterRight": "已标为正确",
  "list.filterWrong": "已标为错误",
  "list.filterSkip": "已跳过",
  "list.none": "还没有词。",
  "list.noMatch": "没有符合的词。",
  "list.notReviewed": "未审阅",
  "list.itemAria": "第 {i} 个词：{word}，{state}",

  "export.heading": "导出",
  "export.sum.verdicts": "将导出 {n} 个有结论的词：正确 {right}，错误 {wrong}，跳过 {skip}。",
  "export.sum.handle": "审阅者昵称：{handle}。",
  "export.sum.noHandle": "没有审阅者昵称。",
  "export.sum.native": "已标明是母语者。",
  "export.sum.notNative": "未标明是母语者。",
  "export.sum.variety": "口音：{variety}。",
  "export.sum.noVariety": "未填写口音。",
  "export.sum.fixHandle": "请在“设置”里修改审阅者昵称：{problem}。",
  "export.sum.nativeNoHandle": "没有昵称的话，你的审阅无法用来验证条目。请在“设置”里填写。",
  "export.consentHeading": "同意声明",
  "export.consentIntro": "你的标注会成为开放数据集的一部分。勾选下面的方框后，导出按钮才能使用。",
  "export.consentTranslation": "我的标注以 CC BY-SA 4.0 许可协议发布。",
  "export.json": "导出 JSON",
  "export.csv": "导出 CSV",
  "export.done": "已导出 {n} 条到 {file}。",
  "send.heading": "发给项目",
  "send.step1":
    "在项目的 GitHub 仓库里，用 <b>Lexicon contribution</b> 表单新建一个 issue，附上或粘贴导出的文件；或者",
  "send.step2": "提交一个 pull request，把文件加到 <code>data/contributions/</code>。",
  "send.maintainers":
    "维护者用 <code>pnpm lexicon:import</code> 合并文件。只有母语者、留有昵称、且口音为拉萨话或以拉萨话为基础的审阅，才能让条目成为 <em>native-verified</em>（母语者已验证）；其余都保持 <em>needs-native-review</em>（待母语者审核）。",
  "send.link": "在 GitHub 上打开提交表单",
  "send.linkNote": "（会在新标签页打开；本页面本身从不联网）。",

  "settings.heading": "审阅者设置（可选）",
  "settings.handleLabel": "审阅者昵称",
  "settings.handlePlaceholder": "例如 GitHub 用户名",
  "settings.handleHint":
    "可选。昵称或 GitHub 用户名就够了，不需要真实姓名和邮箱，请不要填。如果你是母语者，请用你提交文件时的 GitHub 用户名（字母、数字和单个连字符）：维护者会核对昵称是否与你的 pull request 或 issue 的作者一致。昵称只能用普通的 ASCII 字符，开头不要加“@”（你填的内容，除去两端的空格，会原样导出并公开）。昵称会写进导出文件；如果你是母语者，也会写进词典。",
  "settings.handleAnonymous": "没有昵称：你的审阅将是匿名的。",
  "settings.handleExportedAs": "导出时将写成：{handle}",
  "settings.native": "我的母语是藏语",
  "settings.nativeHint":
    "你选择的口音决定你的回答能否算作拉萨话词典的“已验证”：只有母语者、留有昵称、且口音为拉萨话或以拉萨话为基础的审阅，才能把条目标为 <em>native-verified</em>（母语者已验证）。其他人或其他口音的审阅同样有用，会保存为 <em>needs-native-review</em>（待母语者审核）。我们不收集其他个人信息。",
  "settings.varietyLabel": "我的口音 / 方言",
  "settings.varietyNone": "不填写",
  "settings.varietyHint": "你的口音会和标注、昵称一起公开。我们从不询问你的住址或现居地。",
  "settings.varietyRule":
    "目前只有拉萨话及以拉萨话为基础的标准藏语（海外）说话人的回答才算“已验证”；其他口音会保存下来，供以后支持其他方言时使用。",
  "settings.verifyYes": "只要昵称有效，你的回答就可以算作 native-verified（母语者已验证）。",
  "accent.missing":
    "你已勾选母语者，但还没有选择口音。选择口音之前，你的回答会保存为 needs-native-review（待母语者审核）。请在“设置”里选择。",
  "settings.verifyOther":
    "你的回答会保存为 needs-native-review（待母语者审核），并记下你的口音，供以后支持其他方言时使用。",
  "settings.savedHeading": "已保存的会话",
  "settings.savedText":
    "你的词表、结论和这些设置只会自动保存在这个浏览器里（本地存储），不会发送到任何地方。",
  "settings.clear": "清除会话",
  "settings.clearConfirm":
    "要清除整个会话吗（{words}、{verdicts}和你的设置）？此操作无法撤销。如果想保留成果，请先导出。",
  "variety.lhasa": "拉萨话",
  "variety.lhasa-diaspora": "以拉萨话为基础的标准藏语（海外）",
  "variety.tsang": "后藏 / 日喀则",
  "variety.other-u-tsang": "其他卫藏",
  "variety.kham": "康方言",
  "variety.amdo": "安多方言",
  "variety.other": "其他",

  "about.heading": "关于",
  "about.draft": "这是一个<b>草稿工具</b>，用来建立拉萨藏语口语的开放发音词典。",
  "about.machine": "它给出的发音是用简单规则<b>机器生成</b>的，常常出错，所以你的审阅很重要。",
  "about.notNative": "维护者<b>不是母语者</b>，不具备语言学上的权威。只有母语者才能验证条目。",
  "about.thl":
    "发音用 THL 简化语音转写来写，每个实际音节一个声调：<b>H</b>（高调）或 <b>L</b>（低调）。",
  "about.license": "数据以 <b>CC BY-SA 4.0</b> 许可发布，代码以 <b>MIT</b> 许可发布。",
  "about.offline": "本页面可离线使用，不发出任何网络请求，也没有统计分析。版本 {version}。",
  "about.translationsZh": "中文界面由 AI 起草，欢迎指正。",
  "about.translations":
    "本页面的藏文文字由 AI 起草，尚未经母语者审阅。欢迎指正：请修改 <code>annotator/src/i18n.ts</code> 并提交 pull request，或在 GitHub 上新建 issue。",

  "p.whatNote": "备注",
  "p.thlEmpty": "THL 不能为空",
  "p.thlInvalid":
    "THL “{thl}” 只能使用小写拉丁字母 a-z、ö 和 ü（写成一个词，不含空格、数字或其他文字）；字母之间可以有撇号",
  "p.noTones": "没有声调",
  "p.tooManyTones": "最多 {n} 个声调",
  "p.tonesHL": "声调只能是 H 或 L",
  "p.noteControl": "{what}含有控制字符",
  "p.noteSurrogate": "{what}含有孤立的 UTF-16 代理码位（{code}），这不是有效的文本；请删掉",
  "p.noteEmail": "{what}含有电子邮箱地址；备注会公开，请删掉",
  "p.notePhone": "{what}含有类似电话号码的数字；备注会公开，请删掉",
  "p.handleChar": "昵称含有不允许的字符（{char}）；只能用 ASCII 字母、数字、“-”、“_” 和 “.”",
  "p.handleAt": "昵称 {handle} 不能以“@”开头；请去掉“@”（昵称会按你写的原样公开）",
  "p.handleLong": "昵称 {handle} 最多 64 个字符（现有 {n} 个）",
  "p.handleGithub":
    "母语者的昵称必须是 GitHub 用户名（{handle}）：1 到 39 个字母、数字或单个连字符，不能以连字符开头或结尾",
  "p.handleSpaces": "昵称 {handle} 不能含有空格、引号、逗号、分号或尖括号",
  "w.toneCount": "{tones}，对应 {syllables}；实际音节可能不同，请核对",
  "w.lexiconTones": "词典里是 {n} 个声调，书写音节有 {m} 个：各音节的声调只是近似",
  "w.multiWord": "输入含有 {n} 个词（由空格或标点隔开）：已分别标注发音",
  "w.noSyllables": "输入中没有藏文音节",
  "w.sanskritSigns": "含梵文字母或符号：发音为近似",
  "w.sanskritSyllable": "梵文音节：发音为近似",
  "w.nonstandard": "拼写不规范：已宽松分析",
  "w.ambiguous": "分析有歧义：还有另一种合理读法",
  "w.particle": "后加虚词 {particle}：发音为近似",
  "w.cannotAnalyse": "无法分析音节 {syl}",
  "w.nasalAspirated": "送气声母前的鼻化不确定",
  "w.unknownRoot": "未知的基字 {letter}",
};

// ---------------------------------------------------------------------------------------------
// Tibetan (AI-DRAFTED, NOT reviewed by a native speaker: please correct)
// ---------------------------------------------------------------------------------------------

const bo: Catalog = {
  "app.title": "ལྷ་སའི་ཁ་སྐད་ཀྱི་སྒྲ་མཆན་འགྲེལ་ཡོ་བྱད",
  "app.draft": "ཟིན་བྲིས",
  "app.description":
    "ལྷ་སའི་ཁ་སྐད་ཀྱི་སྒྲ་ལ་མཆན་འགྲེལ་བྱེད་པའི་ཡོ་བྱད། ཁྱེད་རང་གི་འཕྲུལ་ཆས་ནང་ཁོ་ན་ལ་ཉར་ཚགས་བྱེད། དྲ་རྒྱ་མེད་པར་བེད་སྤྱོད་བྱེད་ཆོག",
  "app.skip": "ནང་དོན་ལ་མཆོང་།",
  "nav.label": "དབྱེ་ཚན",
  "nav.words": "ཚིག",
  "nav.review": "ཞིབ་བཤེར",
  "nav.list": "ཐོ་གཞུང",
  "nav.export": "ཕྱིར་འདྲེན",
  "nav.settings": "སྒྲིག་འགོད",
  "nav.about": "ངོ་སྤྲོད",
  "progress.label": "ཞིབ་བཤེར་གྱི་ཡར་རྒྱས།",
  "progress.text": "{total} ནས་ {reviewed} ཞིབ་བཤེར་བྱས།",
  "progress.skipped": "(མཆོང་བ་ {n})",
  "progress.wrong": "། ནོར་བ་ {n}",
  "storage.failed":
    "རང་འགུལ་གྱིས་ཉར་ཚགས་བྱེད་མ་ཐུབ། (དྲ་བཤེར་ཆས་ཀྱི་གསོག་མཛོད་གང་ཡོད་སྲིད།) ཤོག་ངོས་འདི་མ་སྒོ་བའི་སྔོན་དུ་ཁྱེད་ཀྱི་ལས་འགན་ཕྱིར་འདྲེན་གནང་རོགས།",
  "storage.unavailable":
    "དྲ་བཤེར་ཆས་འདིའི་ནང་རང་འགུལ་གྱིས་ཉར་ཚགས་བྱེད་མི་ཐུབ། (སྒེར་དོན་སྒེའུ་ཁུང་ངམ་དྲ་ཚིགས་ཀྱི་ཡིག་ཆ་བཀག་ཡོད་སྲིད།) ཤོག་ངོས་འདི་ཁ་ཕྱེ་ནས་ཡོད་པའི་སྐབས་ཁོ་ནར་ཁྱེད་ཀྱི་ལས་འགན་ཉར་གནས་བྱེད་པས། མ་སྒོ་བའི་སྔོན་དུ་ཕྱིར་འདྲེན་གནང་རོགས།",

  "count.words": "ཚིག་ {n}",
  "count.verdicts": "ཐག་གཅོད་ {n}",
  "count.tones": "གདངས་ {n}",
  "count.writtenSyllables": "བྲིས་པའི་སྒྲ་ཚན་ {n}",

  "words.heading": "ཞིབ་བཤེར་བྱ་རྒྱུའི་ཚིག་འདེམས།",
  "words.listLabel": "ཚིག་ཐོ།",
  "words.start": "ཞིབ་བཤེར་འགོ་ཚུགས།",
  "words.nativeHint":
    "ཁྱེད་ནི་བོད་སྐད་མ་སྐད་པ་ཡིན་ནམ། ཡིན་ན། ཁྱེད་ཀྱི་ཞིབ་བཤེར་དེ་ native-verified དུ་འགྲོ་བའི་ཆེད་དུ། སྔོན་ལ་<link>སྒྲིག་འགོད</link>ནང་བརྗོད་ཅིང་ཁྱེད་ཀྱི་ཁ་སྐད་འདེམས་རོགས།",
  "words.fontHint":
    "བོད་ཡིག་མཐོང་བར་བོད་ཡིག་གི་ཡིག་གཟུགས་དགོས། ཡི་གེའི་ཚབ་ཏུ་སྒྲོམ་སྟོང་པ་མཐོང་ན། ཡིག་གཟུགས་ཤིག་བཅུག་རོགས། (དཔེར་ན། Noto Serif Tibetan འམ་ Jomolhari)། ལ་ཏིན་ཡིག་འབྲུའམ་ཨང་ཡིག་དང་བོད་ཡིག་སྦྲེལ་བའི་ཚིག་ནི་ཚིག་གཞན་དང་ཁྱད་པར་ཕྱེ་མི་ཐུབ་པས་བཏང་སྟེ་མི་འཛིན།",
  "words.builtinHeading": "ནང་འཇུག་ཚིག་ཐོ།",
  "words.builtinLabel":
    "ཡིག་གཟུགས་ཟིན་བྲིས་ཀྱི་ཐོའི་ནང་གི་ཚིག། དེ་ནི། data/orthography/variants.tsv ནང་གི་ཚད་ལྡན་ཡིག་གཟུགས་དང་། ཚོད་ལྟའི་ཚིག་དྲུག་ཡིན། (འཕྲུལ་ཆས་ཀྱི་རོགས་རམ་གྱིས་བཟོས་པ་ཡིན་ལ། མ་སྐད་པས་བདེན་དཔྱད་མ་བྱས།) འདི་ནི་ཉེར་སྤྱོད་ཚིག་ཐོ་མ་ཡིན།",
  "words.addBuiltin": "ནང་འཇུག་ཚིག་ཐོ་སྣོན། (ཚིག་ {n})",
  "words.pasteHeading": "བོད་ཡིག་ཚིག་གྲུབ་སྦྱར།",
  "words.pasteIntro":
    "བོད་ཡིག་གི་ཚིག་གྲུབ་གང་ཡིན་ཡང་ཆོག དེ་ལ་ཡིག་གཟུགས་ཟིན་བྲིས་ཀྱི་ཐོ་ལྟར་སྒྲིག་ཅིང་ཚད་ལྡན་དུ་བསྒྱུར། ནང་འཇུག་ཚིག་མཛོད་ཆུང་ཆུང་གིས་ཚིག་ཏུ་བགོས། ཚིག་བསྐྱར་ཟློས་རྣམས་སེལ།",
  "words.pasteLabel": "བོད་ཡིག་ཚིག་གྲུབ།",
  "words.includeUnknown": "ཚིག་མཛོད་ནང་མེད་པའི་སྒྲ་ཚན་ཡང་སྣོན།",
  "words.addPaste": "ཚིག་གྲུབ་ནས་ཚིག་སྣོན།",
  "words.uploadHeading": "ཡིག་ཆ་སྤར།",
  "words.uploadIntro":
    "<code>.txt</code> ཡིག་ཆ་ (ཐིག་རེར་ཚིག་རེ) འམ། <code>.csv</code> ཡིག་ཆ་ (སྒྲིག་ཐིག་དང་པོ་བེད་སྤྱོད་བྱེད) ཡིན། ཡིག་ཆ་དེ་ཁྱེད་ཀྱི་དྲ་བཤེར་ཆས་ནང་ཁོ་ན་ལ་ཀློག་པ་ཡིན་ལ། དྲ་རྒྱར་སྤར་མི་བྱེད།",
  "words.fileLabel": "ཚིག་ཐོའི་ཡིག་ཆ།",
  "msg.builtinWhat": "ནང་འཇུག་ཚིག་ཐོ",
  "msg.textWhat": "ཚིག་གྲུབ་ (ཚིག་མི་འདྲ་བ་ {n} རྙེད།)",
  "msg.added": "{what}། ཚིག་གསར་པ་ {n} བསྣན",
  "msg.duplicates": "བསྐྱར་ཟློས་ {n} བཏང་",
  "msg.mixed": "ལ་ཏིན་ཡིག་འབྲུའམ་ཨང་ཡིག་དང་བོད་ཡིག་འདྲེས་པའི་ཚིག་གྲུབ་ {n} བཏང་",
  "msg.marked":
    "རྟགས་ U+0F35 དང་ U+0F37 དང་ U+0F39 གང་རུང་ཡོད་པའི་ཚིག་གྲུབ་ {n} བཏང་ (ཚིག་མཛོད་ཀྱི་ཚིག་ནང་རྟགས་འདི་དག་མི་འཛིན།)",
  "msg.ignoredLines": "བོད་ཡིག་མེད་པའི་ཐིག་ {n} བཏང་",
  "msg.truncated": "ཡིག་ཆ་དེ་ཐིག་ {n} ལ་བཅད",
  "msg.noWordsText": "ཚིག་གྲུབ་ནང་བོད་ཡིག་གི་ཚིག་མ་རྙེད།",
  "msg.noWordsFile": "{file} ནང་བོད་ཡིག་གི་ཚིག་མ་རྙེད།",
  "msg.readFail": "{file} ཀློག་མ་ཐུབ།",
  "msg.cleared": "ལས་འགན་དེ་བསལ་ཟིན།",

  "review.heading": "ཞིབ་བཤེར།",
  "review.empty": "ད་ལྟ་ཚིག་མེད། “ཚིག” ཤོག་ངོས་སུ་སྣོན་རོགས།",
  "review.chooseWords": "ཚིག་འདེམས།",
  "review.done": "ཚིག་རེ་རེར་ཐག་གཅོད་བྱས་ཟིན། (ཞིབ་བཤེར་ {reviewed}། མཆོང་བ་ {skipped})",
  "review.goExport": "ཕྱིར་འདྲེན་ལ་འགྲོ།",
  "review.wordOf": "ཚིག་ {total} ནས་ {i} པ།",
  "review.normalizedFrom": "ཁྱེད་ཀྱིས་བྲིས་པ་འདི་ནས་ཚད་ལྡན་དུ་བསྒྱུར་བ།",
  "review.proposalAria": "གྲོས་འཆར་གྱི་སྒྲ།",
  "review.proposalHeading": "གྲོས་འཆར་གྱི་སྒྲ། (རང་འགུལ་གྱིས་བཟོས་པ།)",
  "review.syllablesAria": "སྒྲ་ཚན་དང་གདངས།",
  "review.tonesLine": "གདངས། {tones} (བཤད་པའི་སྒྲ་ཚན་ {n})",
  "review.method": "ཐབས་ལམ། {method} · ཡིད་ཆེས་ཚད། {confidence}",
  "review.cannotAccept":
    "གྲོས་འཆར་འདི་ཇི་ལྟར་ཡིན་པ་བཞིན་དུ་ངོས་ལེན་བྱེད་མི་ཐུབ། ({problem}) “ནོར་བ” འདེམས་ནས་ཞུ་དག་འབྲི། ཡང་ན་ཚིག་འདི་མཆོང་།",
  "review.cannotAcceptLive":
    "གྲོས་འཆར་འདི་ཇི་ལྟར་ཡིན་པ་བཞིན་དུ་ངོས་ལེན་བྱེད་མི་ཐུབ། ནོར་བར་བཀོད་ནས་ཞུ་དག་འབྲི།",
  "warn.prefix": "ཐུགས་ཆེར་གནང་རོགས། {text}",
  "verdict.right": "འགྲིག་པ",
  "verdict.wrong": "ནོར་བ",
  "verdict.skip": "མཆོང་ཟིན",
  "verdict.group": "ཐག་གཅོད།",
  "btn.right": "✓ འགྲིག་པ",
  "btn.wrong": "✗ ནོར་བ",
  "btn.skip": "མཆོང་།",
  "btn.back": "ཕྱིར་ལོག",
  "tone.high": "མཐོ་གདངས།",
  "tone.low": "དམའ་གདངས།",
  "tone.highWord": "མཐོ་གདངས",
  "tone.lowWord": "དམའ་གདངས",
  "val.method.rules": "སྒྲིག་ལུགས",
  "val.method.lexicon": "ཚིག་མཛོད",
  "val.status.seed": "འགོ་བརྩམས་ཆ",
  "val.status.auto": "རང་འགུལ",
  "val.status.needs-native-review": "མ་སྐད་པས་ཞིབ་བཤེར་དགོས",
  "val.status.native-verified": "མ་སྐད་པས་བདེན་དཔྱད་བྱས",
  "val.confidence.low": "དམའ་བ",
  "val.confidence.medium": "འབྲིང་",
  "val.confidence.high": "མཐོ་བ",
  "state.corrected": "ཁྱེད་ཀྱི་ཞུ་དག། {thl} ({tones})",
  "state.wrongNoCorrection": "ནོར་བར་བཀོད་ཟིན། ཞུ་དག་མ་བྱས།",
  "state.note": "མཆན། {note}",
  "state.right": "ཁྱེད་ཀྱིས་གྲོས་འཆར་འདི་འགྲིག་པར་བཀོད་ཡོད།",
  "state.skip": "ཁྱེད་ཀྱིས་ཚིག་འདི་མཆོངས་ཡོད།",
  "announce.right": "{word} འགྲིག་པར་བཀོད།",
  "announce.skip": "{word} མཆོངས།",
  "announce.wrongNoCorrection": "{word} ནོར་བར་བཀོད། ཞུ་དག་མེད།",
  "announce.sameAsProposal": "{word}། ཞུ་དག་དང་གྲོས་འཆར་གཅིག་མཚུངས་པས། འགྲིག་པར་ཐོ་བཀོད།",
  "announce.wrongCorrection": "{word} ནོར་བར་བཀོད། ཞུ་དག་ཡོད།",

  "corr.aria": "ཞུ་དག",
  "corr.heading": "ཁྱེད་ཀྱི་ཞུ་དག",
  "corr.thlLabel": "THL ནང་གི་སྒྲ། (ཚིག་གཅིག མཚམས་སྟོང་མེད།)",
  "corr.thlHint":
    "ཡིག་འབྲུ་ཆུང་ངུ་ a-z, ö དང་ ü བེད་སྤྱོད་གནང་། མཚམས་སྟོང་རྣམས་སུབ་ཅིང་ཡིག་འབྲུ་ཆེན་པོ་ཆུང་དུ་བསྒྱུར། “Kang yur” ནི་ “kangyur” དུ་ཉར།",
  "corr.tonesLegend": "གདངས། བཤད་པའི་སྒྲ་ཚན་རེར་གཅིག (H = མཐོ་བ། L = དམའ་བ།)",
  "corr.toneAria": "གདངས་ {i} པ། {tone}། བསྒྱུར་ན་མནན།",
  "corr.noTones": "ད་ལྟ་གདངས་མེད། འོག་ནས་སྣོན།",
  "corr.addTone": "+ གདངས་སྣོན།",
  "corr.removeTone": "− མཐའ་མའི་གདངས་སུབ།",
  "corr.noteLabel": "མཆན། (རང་འདོད་)",
  "corr.noteHint": "མཆན་དེ་ཚིག་མཛོད་དང་མཉམ་དུ་ཁྱབ་སྤེལ་བྱེད། སྒེར་གྱི་གནས་ཚུལ་མ་བྲིས།",
  "corr.save": "ཞུ་དག་ཉར། (Enter)",
  "corr.cancel": "ཕྱིར་འཐེན། (Esc)",
  "corr.wrongNoCorrection": "ནོར་བ་ཡིན་ཀྱང་ཞུ་དག་མི་ཤེས།",
  "corr.fixNote": "མཆན་བཟོ་བཅོས་གནང་རོགས། {problem}།",
  "corr.fixCorrection": "ཞུ་དག་བཟོ་བཅོས་གནང་རོགས། {problem}།",
  "corr.discardConfirm": "ཞུ་དག་དང་ཁྱེད་ཀྱིས་བྲིས་པའི་མཆན་དོར་རམ།",

  "legend.summary": "མཐེབ་གནོན་མྱུར་ལམ།",
  "legend.right": "<kbd>1</kbd> ཡང་ན། <kbd>→</kbd> གྲོས་འཆར་འགྲིག་པ།",
  "legend.wrong": "<kbd>2</kbd> གྲོས་འཆར་ནོར་བ། (ཞུ་དག་ཁ་ཕྱེ།)",
  "legend.skip": "<kbd>s</kbd> ཚིག་འདི་མཆོང་།",
  "legend.back": "<kbd>←</kbd> ཡང་ན། <kbd>k</kbd> ཚིག་སྔ་མ་ལ་ལོག",
  "legend.save": "<kbd>Enter</kbd> ཞུ་དག་ཉར། <kbd>Esc</kbd> ཕྱིར་འཐེན།",

  "list.heading": "ཚིག་ཚང་མ།",
  "list.show": "སྟོན།",
  "list.filterAll": "ཚིག་ཚང་མ།",
  "list.filterOpen": "ད་དུང་མ་བཤེར་བ།",
  "list.filterRight": "འགྲིག་པར་བཀོད་པ།",
  "list.filterWrong": "ནོར་བར་བཀོད་པ།",
  "list.filterSkip": "མཆོང་ཟིན་པ།",
  "list.none": "ད་ལྟ་ཚིག་མེད།",
  "list.noMatch": "མཐུན་པའི་ཚིག་མེད།",
  "list.notReviewed": "མ་བཤེར།",
  "list.itemAria": "ཚིག་ {i} པ། {word}། {state}",

  "export.heading": "ཕྱིར་འདྲེན།",
  "export.sum.verdicts":
    "ཐག་གཅོད་ཡོད་པའི་ཚིག་ {n} ཕྱིར་འདྲེན་བྱེད། འགྲིག་པ་ {right}། ནོར་བ་ {wrong}། མཆོང་བ་ {skip}།",
  "export.sum.handle": "ཞིབ་བཤེར་བའི་མིང་། {handle}།",
  "export.sum.noHandle": "ཞིབ་བཤེར་བའི་མིང་མེད།",
  "export.sum.native": "མ་སྐད་པ་ཡིན་པར་བཀོད་ཡོད།",
  "export.sum.notNative": "མ་སྐད་པ་ཡིན་པར་མ་བཀོད།",
  "export.sum.variety": "ཁ་སྐད། {variety}།",
  "export.sum.noVariety": "ཁ་སྐད་མ་བཀོད།",
  "export.sum.fixHandle": "“སྒྲིག་འགོད” ནང་ཞིབ་བཤེར་བའི་མིང་བཟོ་བཅོས་གནང་། {problem}།",
  "export.sum.nativeNoHandle":
    "མིང་མེད་ན་ཁྱེད་ཀྱི་ཞིབ་བཤེར་གྱིས་ཚིག་ཐོ་བདེན་དཔྱད་བྱེད་མི་ཐུབ། “སྒྲིག་འགོད” ནང་མིང་ཞིག་སྣོན།",
  "export.consentHeading": "ཆོག་མཆན།",
  "export.consentIntro":
    "ཁྱེད་ཀྱི་མཆན་འགྲེལ་རྣམས་ཁ་ཕྱེ་བའི་གཞི་གྲངས་ཀྱི་ཆ་ཤས་ཤིག་ཏུ་འགྱུར། ཕྱིར་འདྲེན་མཐེབ་གནོན་སྤྱོད་པར་སྒྲོམ་གྱི་ནང་ལ་རྟགས་རྒྱག",
  "export.consentTranslation":
    "ངས་བཀོད་པའི་མཆན་འགྲེལ་ཚང་མ་ CC BY-SA 4.0 ཆོག་མཆན་འོག་ལ་ཁྱབ་སྤེལ་བྱེད་རྒྱུ་ཡིན།",
  "export.json": "JSON ཕྱིར་འདྲེན།",
  "export.csv": "CSV ཕྱིར་འདྲེན།",
  "export.done": "{file} ལ་ཆ་ {n} ཕྱིར་འདྲེན་བྱས།",
  "send.heading": "ལས་གཞིར་བསྐུར།",
  "send.step1":
    "ལས་གཞིའི་ GitHub ཡིག་མཛོད་ནང་ <b>Lexicon contribution</b> འདྲི་ཤོག་གིས་གནད་དོན་གསར་པ་ཞིག་ཁ་ཕྱེ་ནས་ཕྱིར་འདྲེན་བྱས་པའི་ཡིག་ཆ་འདི་སྦྱར་ཡང་ན་སྦྲེལ། ཡང་ན།",
  "send.step2": "pull request ཞིག་གིས་ཡིག་ཆ་དེ་ <code>data/contributions/</code> ནང་སྣོན།",
  "send.maintainers":
    "སྲུང་སྐྱོང་པས་ <code>pnpm lexicon:import</code> ཀྱིས་ཡིག་ཆ་སྡེབ། མ་སྐད་པ་དང་མིང་ཡོད་པ་ལྷ་སའམ་ལྷ་སའི་ཁ་སྐད་ལ་གཞིགས་པའི་ཁ་སྐད་པའི་ཞིབ་བཤེར་ཁོ་ནས་ཚིག་ཐོ་ <em>native-verified</em> དུ་འགྱུར་ཐུབ། གཞན་ཐམས་ཅད་ <em>needs-native-review</em> ཡིན།",
  "send.link": "GitHub ཐོག་ཕུལ་ཤོག་ཁ་ཕྱེ།",
  "send.linkNote": "(ཤོག་ལེབ་གསར་པར་ཁ་འབྱེད། ཤོག་ངོས་འདི་རང་གིས་དྲ་རྒྱ་ལ་ནམ་ཡང་མི་སྦྲེལ།)",

  "settings.heading": "ཞིབ་བཤེར་བའི་སྒྲིག་འགོད། (རང་འདོད་)",
  "settings.handleLabel": "ཞིབ་བཤེར་བའི་མིང་།",
  "settings.handlePlaceholder": "དཔེར་ན། GitHub གི་མིང་།",
  "settings.handleHint":
    "རང་འདོད་ཡིན། མཚན་བྱང་ངམ་ GitHub གི་མིང་ཡིན་ན་ཆོག ཁྱེད་ཀྱི་མིང་དངོས་དང་གློག་ཕྲིན་ཁ་བྱང་མི་དགོས་པས་མ་བྲིས། ཁྱེད་ཀྱི་མ་སྐད་བོད་སྐད་ཡིན་ན། ཡིག་ཆ་བསྐུར་སའི་ GitHub གི་མིང་བེད་སྤྱོད་གནང་། (ཡིག་འབྲུ་དང་ཨང་ཡིག ཐིག་ཆུང་རེ་ཁོ་ན།) སྲུང་སྐྱོང་པས་མིང་དེ་ pull request འམ་ issue འབྲི་མཁན་དང་མཐུན་མིན་ཚད་ལེན་བྱེད། མིང་ནི་ ASCII ཡིག་འབྲུ་རྒྱུན་ལྡན་ཁོ་ན་བེད་སྤྱོད་བྱེད་ཆོག “@” ནས་མི་འགོ་འཛུགས། ཁྱེད་ཀྱིས་བྲིས་པ་(མཐའ་གཉིས་ཀྱི་མཚམས་སྟོང་མ་གཏོགས་)དེ་ཉིད་ཕྱིར་འདྲེན་དང་ཁྱབ་སྤེལ་བྱེད། མིང་དེ་ཕྱིར་འདྲེན་ཡིག་ཆའི་ནང་འཇུག་ཅིང་། ཁྱེད་མ་སྐད་པ་ཡིན་ན་ཚིག་མཛོད་ནང་ཡང་འཇུག།",
  "settings.handleAnonymous": "མིང་མེད། ཁྱེད་ཀྱི་ཞིབ་བཤེར་ནི་མིང་མེད་ཡིན།",
  "settings.handleExportedAs": "འདི་ལྟར་ཕྱིར་འདྲེན་བྱེད། {handle}",
  "settings.native": "ངའི་མ་སྐད་ནི་བོད་སྐད་ཡིན།",
  "settings.nativeHint":
    "འོག་ཏུ་ཁྱེད་ཀྱིས་འདེམས་པའི་ཁ་སྐད་ཀྱིས་ཁྱེད་ཀྱི་ལན་ལྷ་སའི་ཚིག་མཛོད་ཀྱི་སྐབས་སུ་བདེན་དཔྱད་བྱས་པར་འགྲོ་མིན་གཏན་འཁེལ་བྱེད། མ་སྐད་པ་དང་མིང་ཡོད་པ་ལྷ་སའམ་ལྷ་སའི་ཁ་སྐད་ལ་གཞིགས་པའི་ཁ་སྐད་པའི་ཞིབ་བཤེར་ཁོ་ནས་ཚིག་ཐོ་ <em>native-verified</em> དུ་བཀོད་ཐུབ། མི་གཞན་ནམ་ཁ་སྐད་གཞན་པའི་ཞིབ་བཤེར་ཡང་ཕན་ཐོགས་ཡོད་པས། <em>needs-native-review</em> ཏུ་ཉར། སྒེར་གྱི་གནས་ཚུལ་གཞན་མི་བསྡུ།",
  "settings.varietyLabel": "ངའི་ཁ་སྐད། / ཁ་སྐད་རིགས།",
  "settings.varietyNone": "མ་བཀོད།",
  "settings.varietyHint":
    "ཁྱེད་ཀྱི་ཁ་སྐད་དེ་མཆན་དང་མིང་དང་མཉམ་དུ་ཁྱབ་བསྒྲགས་བྱེད། ང་ཚོས་ཁྱེད་ཀྱི་སྡོད་གནས་ནམ་ཡང་མི་འདྲི།",
  "settings.varietyRule":
    "ད་ལྟ་ལྷ་སའི་ཁ་སྐད་པའི་ལན་ཁོ་ན་བདེན་དཔྱད་བྱས་པར་འགྲོ། ཁ་སྐད་གཞན་རྣམས་ཕྱིས་སུ་ཁ་སྐད་གཞན་ལ་རྒྱབ་སྐྱོར་བྱེད་པའི་ཆེད་དུ་ཉར་ཚགས་བྱེད།",
  "settings.verifyYes": "མིང་འགྲིག་ན། ཁྱེད་ཀྱི་ལན་ native-verified དུ་འགྲོ་ཐུབ།",
  "accent.missing":
    "ཁྱེད་ཀྱིས་མ་སྐད་པར་རྟགས་བརྒྱབ་ཀྱང་ཁ་སྐད་མ་བདམས། ཁ་སྐད་མ་འདེམས་བར་དུ་ཁྱེད་ཀྱི་ལན་ needs-native-review ཏུ་ཉར། “སྒྲིག་འགོད” ནང་ཁ་སྐད་འདེམས་རོགས།",
  "settings.verifyOther":
    "ཁྱེད་ཀྱི་ལན་ needs-native-review ཏུ་ཉར་ཞིང་། ཁྱེད་ཀྱི་ཁ་སྐད་ཀྱང་ཕྱིས་སུ་ཁ་སྐད་གཞན་ལ་རྒྱབ་སྐྱོར་བྱེད་པའི་ཆེད་དུ་ཐོ་འཇུག་བྱེད།",
  "settings.savedHeading": "ཉར་ཚགས་བྱས་པའི་ལས་འགན།",
  "settings.savedText":
    "ཁྱེད་ཀྱི་ཚིག་ཐོ། ཐག་གཅོད། སྒྲིག་འགོད་འདི་དག་དྲ་བཤེར་ཆས་འདི་རང་ནང་ཁོ་ན་ལ་རང་འགུལ་གྱིས་ཉར། (ས་གནས་ཀྱི་གསོག་མཛོད།) གང་དུའང་མི་བསྐུར།",
  "settings.clear": "ལས་འགན་བསལ།",
  "settings.clearConfirm":
    "ལས་འགན་ཡོངས་རྫོགས་བསལ་ནམ། ({words}། {verdicts}། ཁྱེད་ཀྱི་སྒྲིག་འགོད།) ཕྱིར་ལོག་བྱེད་མི་ཐུབ། ལས་འགན་ཉར་འདོད་ན་སྔོན་ལ་ཕྱིར་འདྲེན་གནང་རོགས།",
  "variety.lhasa": "ལྷ་སའི་ཁ་སྐད",
  "variety.lhasa-diaspora": "ལྷ་སའི་ཁ་སྐད་ལ་གཞིགས་པའི་ཚད་ལྡན་ཁ་སྐད། (རྒྱལ་ཁབ་ཕྱི་རོལ།)",
  "variety.tsang": "གཙང་སྐད། / གཞིས་ཀ་རྩེ།",
  "variety.other-u-tsang": "དབུས་གཙང་གི་ཁ་སྐད་གཞན།",
  "variety.kham": "ཁམས་སྐད།",
  "variety.amdo": "ཨ་མདོའི་སྐད།",
  "variety.other": "གཞན།",

  "about.heading": "ངོ་སྤྲོད།",
  "about.draft":
    "འདི་ནི་ལྷ་སའི་ཁ་སྐད་ཀྱི་སྒྲ་ཚིག་མཛོད་ཁ་ཕྱེ་བ་ཞིག་བཟོ་བའི་<b>ཟིན་བྲིས་ཡོ་བྱད</b>ཅིག་ཡིན།",
  "about.machine":
    "ཡོ་བྱད་འདིས་གྲོས་འཆར་འབུལ་བའི་སྒྲ་ནི་སྒྲིག་ལུགས་སྟབས་བདེའི་ཐོག་ནས་<b>རང་འགུལ་གྱིས་བཟོས་པ</b>ཡིན། ནོར་བ་མང་པོ་ཡོད་པས་ཁྱེད་ཀྱི་ཞིབ་བཤེར་གལ་ཆེན་ཡིན།",
  "about.notNative":
    "སྲུང་སྐྱོང་པ་རྣམས་<b>མ་སྐད་པ་མ་ཡིན</b>པས། སྐད་ཡིག་རིག་པའི་དབང་ཆ་མེད། མ་སྐད་པས་ཁོ་ནས་ཚིག་ཐོ་བདེན་དཔྱད་བྱེད་ཐུབ།",
  "about.thl":
    "སྒྲ་ནི་ THL ཕྱོགས་བསྡུས་སྒྲ་འབྲི་ཐབས་ཀྱིས་འབྲི། བཤད་པའི་སྒྲ་ཚན་རེར་གདངས་གཅིག་ཡོད། <b>H</b> (མཐོ་གདངས།) ཡང་ན། <b>L</b> (དམའ་གདངས།)",
  "about.license": "གཞི་གྲངས་ནི་ <b>CC BY-SA 4.0</b> ཆོག་མཆན་འོག་ཡིན། གློག་རིམ་ནི་ <b>MIT</b> ཡིན།",
  "about.offline":
    "ཤོག་ངོས་འདི་དྲ་རྒྱ་མེད་པར་བེད་སྤྱོད་བྱེད་ཆོག དྲ་རྒྱའི་རེ་ཞུ་གང་ཡང་མི་བྱེད་ལ། དབྱེ་ཞིབ་ཀྱང་མེད། པར་གཞི་ {version}།",
  "about.translationsZh":
    "ཤོག་ངོས་འདིའི་རྒྱ་ཡིག་ནི་མི་བཟོས་རིག་ནུས་ཀྱིས་བྲིས་པ་ཞིག་ཡིན། ནོར་འཁྲུལ་ཡོད་ན་ཞུ་དག་གནང་རོགས།",
  "about.translations":
    "ཤོག་ངོས་འདིའི་བོད་ཡིག་ནི་མི་བཟོས་རིག་ནུས་ཀྱིས་བྲིས་པ་ཞིག་ཡིན་ལ། མ་སྐད་པས་ཞིབ་བཤེར་བྱས་མེད། ནོར་འཁྲུལ་ཡོད་ན་ཞུ་དག་གནང་རོགས། <code>annotator/src/i18n.ts</code> ལ་བཟོ་བཅོས་བྱས་ནས་ pull request བསྐུར། ཡང་ན་ GitHub ཐོག་ issue ཁ་ཕྱེ།",

  "p.whatNote": "མཆན",
  "p.thlEmpty": "THL སྟོང་པ་མི་རུང་",
  "p.thlInvalid":
    "THL “{thl}” ལ་ལ་ཏིན་ཡིག་འབྲུ་ཆུང་ངུ་ a-z, ö དང་ ü ཁོ་ན་བེད་སྤྱོད་བྱེད། (ཚིག་གཅིག་ཏུ་བྲིས་ཏེ། མཚམས་སྟོང་། ཨང་ཡིག ཡིག་གཟུགས་གཞན་མེད།) ཡིག་འབྲུ་གཉིས་ཀྱི་བར་ལ་ཡིག་རྟགས་ཡོད་ཆོག",
  "p.noTones": "གདངས་མེད",
  "p.tooManyTones": "གདངས་ {n} ལས་མ་བརྒལ",
  "p.tonesHL": "གདངས་ནི་ H འམ་ L ཡིན་དགོས",
  "p.noteControl": "{what} ནང་ཚོད་འཛིན་ཡིག་རྟགས་ཡོད",
  "p.noteSurrogate":
    "{what} ནང་ UTF-16 ཡིག་རྟགས་ཕྱེད་ཀ་གཅིག་པུ་ ({code}) ཡོད། འདི་ནི་ཡིག་རྐྱང་ཆོག་པ་མིན་པས་བསུབས་རོགས",
  "p.noteEmail": "{what} ནང་གློག་ཕྲིན་ཁ་བྱང་ཡོད། མཆན་དེ་ཁྱབ་སྤེལ་བྱེད་པས་བསུབས་རོགས",
  "p.notePhone": "{what} ནང་ཁ་པར་ཨང་ལྟ་བུའི་ཨང་གྲངས་ཡོད། མཆན་དེ་ཁྱབ་སྤེལ་བྱེད་པས་བསུབས་རོགས",
  "p.handleChar":
    "མིང་ནང་ཆོག་མེད་པའི་ཡིག་འབྲུ་ ({char}) ཡོད། ASCII ཡིག་འབྲུ། ཨང་ཡིག “-” “_” “.” ཁོ་ན་བེད་སྤྱོད་གནང་",
  "p.handleAt":
    "མིང་ {handle} ནི་ “@” ནས་མི་འགོ་འཛུགས། “@” མེད་པར་བྲིས་རོགས། (མིང་དེ་ཇི་བྲིས་བཞིན་ཁྱབ་སྤེལ་བྱེད།)",
  "p.handleLong": "མིང་ {handle} ལ་ཡིག་འབྲུ་ 64 ལས་མི་མང་དགོས། (ད་ལྟ་ {n} ཡོད།)",
  "p.handleGithub":
    "མ་སྐད་པའི་མིང་ནི་ GitHub གི་མིང་ ({handle}) ཡིན་དགོས། ཡིག་འབྲུ་དང་ཨང་ཡིག ཐིག་ཆུང་རེ་ཁོ་ན་ 1 ནས་ 39 བར། ཐིག་ཆུང་གིས་མ་འགོ་མ་མཇུག",
  "p.handleSpaces": "མིང་ {handle} ནང་མཚམས་སྟོང་དང་། ཡིག་རྟགས་ , ; \" ' དང་ཟུར་རྟགས་མི་རུང་།",
  "w.toneCount": "{tones}། {syllables} དང་མཐུན་མེད། བཤད་པའི་སྒྲ་ཚན་མི་འདྲ་བ་སྲིད་པས་ཚད་ལེན་གནང་།",
  "w.lexiconTones":
    "ཚིག་མཛོད་ནང་གདངས་ {n} ཡོད། བྲིས་པའི་སྒྲ་ཚན་ {m} ཡོད། སྒྲ་ཚན་རེ་རེའི་གདངས་ནི་ཁ་ཕྱོགས་ཙམ་ཡིན།",
  "w.multiWord": "ནང་འཇུག་ལ་ཚིག་ {n} ཡོད། (མཚམས་སྟོང་ངམ་ཚེག་ཤད་ཀྱིས་བར་བཅད།) རེ་རེ་བཞིན་སྒྲ་བཤད།",
  "w.noSyllables": "ནང་འཇུག་ལ་བོད་ཡིག་གི་སྒྲ་ཚན་མེད།",
  "w.sanskritSigns": "ལེགས་སྦྱར་ཡིག་འབྲུའམ་རྟགས་ཡོད། སྒྲ་ནི་ཁ་ཕྱོགས་ཙམ་ཡིན།",
  "w.sanskritSyllable": "ལེགས་སྦྱར་སྒྲ་ཚན། སྒྲ་ནི་ཁ་ཕྱོགས་ཙམ་ཡིན།",
  "w.nonstandard": "ཚད་ལྡན་མིན་པའི་ཡིག་གཟུགས། ཞིབ་འཇུག་ཁ་ཆེ་བར་བྱས།",
  "w.ambiguous": "དཔྱད་ཚུལ་ཐེ་ཚོམ་ཅན། ཀློག་ཚུལ་འགྲིག་པ་གཞན་ཡང་ཡོད།",
  "w.particle": "རྗེས་འཇུག་ཕྲད {particle} ནི་ཁ་ཕྱོགས་ཙམ་ཡིན།",
  "w.cannotAnalyse": "སྒྲ་ཚན་ {syl} ཞིབ་འཇུག་བྱེད་མ་ཐུབ།",
  "w.nasalAspirated": "ཡིག་འབྲུ་འགོ་ཤུགས་ཆེན་པོའི་སྔོན་དུ་སྣ་སྒྲ་ཡིན་མིན་ངེས་མེད།",
  "w.unknownRoot": "མ་ཤེས་པའི་མིང་གཞི {letter}",
};

/** All catalogs, by language. */
export const CATALOGS: Record<Lang, Catalog> = { en, zh, bo };

/** Every message key (the keys of the English catalog). */
export const MESSAGE_KEYS = Object.keys(en) as MessageKey[];

// ---------------------------------------------------------------------------------------------
// Translating
// ---------------------------------------------------------------------------------------------

const pluralRules = new Map<Lang, Intl.PluralRules>();

function pluralCategory(lang: Lang, n: number): "one" | "other" {
  let rules = pluralRules.get(lang);
  if (!rules) {
    try {
      rules = new Intl.PluralRules(lang);
    } catch {
      rules = new Intl.PluralRules("en");
    }
    pluralRules.set(lang, rules);
  }
  return rules.select(n) === "one" ? "one" : "other";
}

/** The text of a message for `lang` before placeholders are filled in. */
export function rawMessage(lang: Lang, key: MessageKey, n?: number): string {
  const msg = CATALOGS[lang][key];
  if (typeof msg === "string") return msg;
  return msg[pluralCategory(lang, n ?? 0)];
}

/** Replace `{name}` by the parameters; an unknown name stays visible, so it is easy to spot. */
export function fill(template: string, params: Params = {}): string {
  return template.replace(/\{(\w+)\}/g, (m, name: string) =>
    name in params ? String(params[name]) : m,
  );
}

/** Translate a message, choosing the plural form by `params.n` and filling the placeholders. */
export function translate(lang: Lang, key: MessageKey, params: Params = {}): string {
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

// ---------------------------------------------------------------------------------------------
// Inline markup
// ---------------------------------------------------------------------------------------------

export type RichTag = "b" | "em" | "code" | "kbd" | "link";
export interface RichPart {
  /** null for plain text. */
  tag: RichTag | null;
  text: string;
}

/** Split `<b>x</b>`-style markup into parts. Unknown tags are left as plain text. */
export function parseRich(text: string): RichPart[] {
  const parts: RichPart[] = [];
  let last = 0;
  for (const m of text.matchAll(/<(b|em|code|kbd|link)>([\s\S]*?)<\/\1>/g)) {
    const at = m.index ?? 0;
    if (at > last) parts.push({ tag: null, text: text.slice(last, at) });
    parts.push({ tag: m[1] as RichTag, text: m[2] as string });
    last = at + m[0].length;
  }
  if (last < text.length) parts.push({ tag: null, text: text.slice(last) });
  return parts;
}

/** The tags of a message (all plural forms), in order; used to check that translations keep them. */
export function richTags(msg: Msg): RichTag[] {
  const forms = typeof msg === "string" ? [msg] : [msg.one, msg.other];
  return forms.flatMap((f) => parseRich(f).flatMap((p) => (p.tag ? [p.tag] : [])));
}

// ---------------------------------------------------------------------------------------------
// Choosing the language
// ---------------------------------------------------------------------------------------------

export function isLang(v: unknown): v is Lang {
  return typeof v === "string" && (LANGS as readonly string[]).includes(v);
}

/**
 * The language of a BCP 47 tag, or null if the interface has none: zh* is zh, bo* is bo.
 * Only Simplified Chinese is provided, so zh-TW, zh-HK and zh-Hant also get it (better than
 * English for a reader of Chinese; there is no Traditional translation yet).
 */
export function langOfTag(tag: string): Lang | null {
  const t = tag.trim().toLowerCase();
  if (/^zh(?:-|_|$)/.test(t)) return "zh";
  if (/^bo(?:-|_|$)/.test(t)) return "bo";
  if (/^en(?:-|_|$)/.test(t)) return "en";
  return null;
}

/**
 * The language to start in: the saved choice, else the first of the browser's preferred languages
 * that the interface has, else English.
 */
export function detectLanguage(saved: unknown, preferred: readonly string[] = []): Lang {
  if (isLang(saved)) return saved;
  for (const tag of preferred) {
    const lang = langOfTag(tag);
    if (lang) return lang;
  }
  return "en";
}

/** The subset of Storage used here. */
export interface LangStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The saved language; null if nothing valid is saved or storage is unavailable. */
export function loadLanguage(storage: LangStorage | null): Lang | null {
  try {
    const v = storage?.getItem(LANG_STORAGE_KEY);
    return isLang(v) ? v : null;
  } catch {
    return null;
  }
}

export function saveLanguage(storage: LangStorage | null, lang: Lang): void {
  try {
    storage?.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // The choice just is not remembered.
  }
}
