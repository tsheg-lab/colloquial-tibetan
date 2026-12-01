/**
 * The link to Dharma Treasure (https://dict.dharma-treasure.org/), the one place its address and
 * URL format live.
 *
 * Dharma Treasure's content is NOT openly licensed. This project never fetches, bundles, scrapes
 * or shows it, and is not affiliated with the site. The extension only renders a plain
 * `<a href target="_blank">`: the browser opens the site when the reader clicks, and the extension
 * itself makes no request and needs no host permission. The word is sent to the site only by that
 * click.
 *
 * Pure (no DOM, no chrome.*), so it is unit-tested.
 */
import type { Lang } from "./i18n";

export const DHARMA_TREASURE_ORIGIN = "https://dict.dharma-treasure.org/";

/**
 * URL template of the site's result page for a word, one per meaning language. `{word}` is
 * replaced (every occurrence) by `encodeURIComponent` of the word in NFC (syllables joined by a
 * tsheg, no trailing tsheg or shad).
 *
 * UNVERIFIED: the format comes from one example URL the project owner sent,
 *   https://dict.dharma-treasure.org/entry/23/འདུག/འདུག
 * and we do not know what "23" means (a dictionary id? an entry id?). If it turns out to be an id
 * that differs by dictionary or by language, put the right template under `zh` and `en` here, or
 * set a value to `null` to fall back to the site's home page (the link then opens
 * DHARMA_TREASURE_ORIGIN and the word is copied to the clipboard for pasting into the search box).
 * A template must start with DHARMA_TREASURE_ORIGIN and contain `{word}`; anything else is ignored.
 */
export const DHARMA_TREASURE_SEARCH: Readonly<Record<Lang, string | null>> = {
  zh: `${DHARMA_TREASURE_ORIGIN}entry/23/{word}/{word}`,
  en: `${DHARMA_TREASURE_ORIGIN}entry/23/{word}/{word}`,
};

export interface DharmaLink {
  href: string;
  /** True when the link opens a search/result page for the word; false for the home page. */
  direct: boolean;
}

/** A usable template: on the site's own origin and with a word placeholder. */
export function validTemplate(template: string | null | undefined): template is string {
  return (
    typeof template === "string" &&
    template.startsWith(DHARMA_TREASURE_ORIGIN) &&
    template.includes("{word}")
  );
}

/**
 * The URL for `word` (a Tibetan word in standard spelling) for meaning language `lang`: the
 * template with the URL-encoded NFC word, or the site's home page if no template is set.
 */
export function dharmaTreasureLink(
  word: string,
  lang: Lang,
  templates: Readonly<Record<Lang, string | null>> = DHARMA_TREASURE_SEARCH,
): DharmaLink {
  const template = templates[lang];
  if (!validTemplate(template)) return { href: DHARMA_TREASURE_ORIGIN, direct: false };
  const encoded = encodeURIComponent(word.normalize("NFC"));
  return { href: template.split("{word}").join(encoded), direct: true };
}
