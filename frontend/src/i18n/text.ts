/** Accent-insensitive folding: NFD, strip combining marks, map đ to d. "Hà Nội" -> "ha noi". */
export function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();
}

export function matchesFolded(haystack: string, query: string): boolean {
  const q = fold(query);
  return q === "" || fold(haystack).includes(q);
}

// letters that exist only in Vietnamese (base letters ă â đ ê ô ơ ư, and tone-stacked forms)
const VIETNAMESE_ONLY =
  /[ăâđêôơưĂÂĐÊÔƠƯạảãấầẩẫậắằẳẵặẹẻẽếềểễệịỉĩọỏõốồổỗộớờởỡợụủũứừửữựỳỵỷỹẠẢÃẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỊỈĨỌỎÕỐỒỔỖỘỚỜỞỠỢỤỦŨỨỪỬỮỰỲỴỶỸ]/;

/** Vietnamese diacritics present means "vi", otherwise "en". Used to set the lang attribute of ad text. */
export function detectLang(text: string | null | undefined): "vi" | "en" {
  return text && VIETNAMESE_ONLY.test(text.normalize("NFC")) ? "vi" : "en";
}

export function titleCase(value: string): string {
  return value.replace(/(^|[\s(/-])(\p{L})/gu, (_, sep: string, letter: string) => sep + letter.toLocaleUpperCase("vi"));
}
