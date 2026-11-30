const MAP: Record<string, string> = {
  a: "à", b: "ƀ", c: "ç", d: "ð", e: "é", f: "ƒ", g: "ğ", h: "ĥ", i: "ï", j: "ĵ", k: "ķ", l: "ļ", m: "ɱ",
  n: "ñ", o: "ö", p: "þ", q: "ɋ", r: "ŕ", s: "š", t: "ţ", u: "û", v: "ṽ", w: "ŵ", x: "ẋ", y: "ÿ", z: "ž",
};
const VOWELS = new Set("aeiouAEIOU");

/**
 * Development aid (?lang=pseudo): every translated string becomes accented, about 30% longer and wrapped in
 * brackets, so any text on screen that is NOT in brackets is still hardcoded. Markup such as <em>…</em> is kept.
 */
export function pseudo(text: string): string {
  const parts = text.split(/(<[^>]+>)/);
  const letters = parts.filter((p) => !p.startsWith("<")).join("").replace(/[^A-Za-z]/g, "").length;
  let extra = Math.ceil(letters * 0.3);
  const body = parts
    .map((part) => {
      if (part.startsWith("<")) return part;
      let out = "";
      for (const ch of part) {
        const mapped = MAP[ch.toLowerCase()];
        if (!mapped) {
          out += ch;
          continue;
        }
        const glyph = ch === ch.toLowerCase() ? mapped : mapped.toUpperCase();
        out += glyph;
        if (extra > 0 && VOWELS.has(ch)) {
          out += glyph;
          extra -= 1;
        }
      }
      return out;
    })
    .join("");
  return `[${body}]`;
}
