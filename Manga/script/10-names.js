/* ---------- tags from folder names ----------
       ( ) = category · [ ] = language when it is one (otherwise "other": artist, circle, digital…) · { } = normal tags · the rest of the name = a "character" tag.
       "(manhwa, manga)" = two tags. No ( ) at all = General. Text with no letters (years, numbers) never becomes a tag. */
const LANGS = {};
for (const [canon, aliases] of Object.entries({
    english: 'en eng',
    japanese: 'ja jp jpn jap',
    chinese: 'zh cn chi chs cht zho mandarin cantonese',
    korean: 'ko kr kor',
    spanish: 'es esp espanol castellano',
    french: 'fr fra francais',
    german: 'de ger deutsch',
    russian: 'ru rus',
    italian: 'it ita italiano',
    portuguese: 'pt por portugues brazilian pt-br ptbr',
    thai: 'th',
    vietnamese: 'vi vn viet',
    indonesian: 'id indo',
    malay: 'ms',
    arabic: 'ar',
    turkish: 'tr',
    polish: 'pl',
    dutch: 'nl',
    filipino: 'tl tagalog fil',
    hindi: 'hi',
    hebrew: 'he',
    greek: 'el',
    ukrainian: 'uk ukr',
    czech: 'cs',
    swedish: 'sv',
    hungarian: 'hu',
    romanian: 'ro',
    persian: 'fa farsi',
    bengali: 'bn',
    multilingual: 'multi multi-language',
})) {
    LANGS[canon] = canon;
    aliases.split(' ').forEach((a) => (LANGS[a] = canon));
}
const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '');
const splitList = (t) =>
    t
        .split(/\s*[,;/|]\s*/)
        .map((x) => x.trim())
        .filter(Boolean);
const CH_TAIL = /[\s._#-]+(?:chapter|chap|ch|episode|ep|volume|vol|v|c)\.?[\s._#-]*\d+(?:\.\d+)?(?:\s*[-~]\s*\d+(?:\.\d+)?)?\s*$/i;
const NUM_TAIL = /[\s._#-]*\d+(?:\.\d+)?(?:\s*[-~]\s*\d+(?:\.\d+)?)?\s*$/;
const CODE_T = /^(?:(?:nhentai|nh)[\s#:_-]*)?#?\d+$/i; // "[177013]", "[nhentai 177013]": a number to find the book by - never a tag
const CODE_RE = /\s*\[\s*(?:(?:nhentai|nh)[\s#:_-]*|#)?\d+\s*\]\s*/gi,
    codeless = (n) => n.replace(CODE_RE, ' ').trim() || n; // ... and never part of the sort order
const natCmp = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;
