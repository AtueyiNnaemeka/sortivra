import { fold, titleCase } from "./text";
import type { Lang } from "./index";

/**
 * Display labels for dataset values. The API keeps receiving the ORIGINAL value; only what is shown changes.
 * Keys are normalised (NFC, trimmed, lowercase, quotes/brackets stripped, underscores to spaces).
 */
export type LabelKind = "employment_type" | "work_mode" | "category" | "location";
type Pair = { en: string; vi: string };

export function normalise(raw: string): string {
  return raw
    .normalize("NFC")
    .replace(/[_]/g, " ")
    .replace(/['"‘’“”\[\]()]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const same = (text: string): Pair => ({ en: text, vi: text });

const EMPLOYMENT: Record<string, Pair> = {
  "toàn thời gian": { en: "Full-time", vi: "Toàn thời gian" },
  "bán thời gian": { en: "Part-time", vi: "Bán thời gian" },
  "thực tập": { en: "Internship", vi: "Thực tập" },
  "cộng tác viên": { en: "Freelance / collaborator", vi: "Cộng tác viên" },
  "thời vụ": { en: "Seasonal", vi: "Thời vụ" },
  "khác": { en: "Other", vi: "Khác" },
};

const WORK_MODE: Record<string, Pair> = {
  onsite: { en: "On-site", vi: "Tại văn phòng" },
  hybrid: { en: "Hybrid", vi: "Kết hợp" },
  remote: { en: "Remote", vi: "Làm việc từ xa" },
};

const CATEGORY: Record<string, Pair> = {
  "marketing truyền thông quảng cáo nội dung": { en: "Marketing, media, advertising and content", vi: "Marketing, truyền thông, quảng cáo, nội dung" },
  "kinh doanh bán hàng chăm sóc khách hàng": { en: "Business, sales and customer care", vi: "Kinh doanh, bán hàng, chăm sóc khách hàng" },
  "sản xuất lao động phổ thông cơ khí": { en: "Manufacturing, general labour and mechanics", vi: "Sản xuất, lao động phổ thông, cơ khí" },
  "tài chính kế toán ngân hàng bảo hiểm": { en: "Finance, accounting, banking and insurance", vi: "Tài chính, kế toán, ngân hàng, bảo hiểm" },
  "công nghệ thông tin kỹ thuật số": { en: "Information technology and digital", vi: "Công nghệ thông tin, kỹ thuật số" },
  "du lịch nhà hàng khách sạn dịch vụ": { en: "Travel, restaurants, hotels and services", vi: "Du lịch, nhà hàng, khách sạn, dịch vụ" },
  "xây dựng kiến trúc bất động sản": { en: "Construction, architecture and real estate", vi: "Xây dựng, kiến trúc, bất động sản" },
  "nhân sự hành chính pháp chế tư vấn": { en: "HR, administration, legal and consulting", vi: "Nhân sự, hành chính, pháp chế, tư vấn" },
  "thiết kế nghệ thuật giải trí truyền hình báo chí": { en: "Design, arts, entertainment, television and press", vi: "Thiết kế, nghệ thuật, giải trí, truyền hình, báo chí" },
  "logistics vận tải chuỗi cung ứng": { en: "Logistics, transport and supply chain", vi: "Logistics, vận tải, chuỗi cung ứng" },
  "giáo dục đào tạo nghiên cứu": { en: "Education, training and research", vi: "Giáo dục, đào tạo, nghiên cứu" },
  "kỹ thuật điện điện tử viễn thông": { en: "Electrical, electronics and telecoms engineering", vi: "Kỹ thuật điện, điện tử, viễn thông" },
  "y tế dược chăm sóc sức khỏe công nghệ sinh học": { en: "Healthcare, pharma and biotechnology", vi: "Y tế, dược, chăm sóc sức khỏe, công nghệ sinh học" },
  "nhóm nghề khác": { en: "Other occupations", vi: "Nhóm nghề khác" },
  "ngôn ngữ dịch thuật": { en: "Languages and translation", vi: "Ngôn ngữ, dịch thuật" },
  "nông nghiệp năng lượng môi trường": { en: "Agriculture, energy and environment", vi: "Nông nghiệp, năng lượng, môi trường" },
};

// Places whose English form differs from the plain diacritic-stripped spelling, plus countries and umbrella values.
const LOCATION: Record<string, Pair> = {
  "hà nội": { en: "Hanoi", vi: "Hà Nội" },
  "hồ chí minh": { en: "Ho Chi Minh City", vi: "Hồ Chí Minh" },
  "thành phố hồ chí minh": { en: "Ho Chi Minh City", vi: "Hồ Chí Minh" },
  "ho chi minh city": { en: "Ho Chi Minh City", vi: "Hồ Chí Minh" },
  "tp hcm": { en: "Ho Chi Minh City", vi: "Hồ Chí Minh" },
  "tp. hcm": { en: "Ho Chi Minh City", vi: "Hồ Chí Minh" },
  "tp hồ chí minh": { en: "Ho Chi Minh City", vi: "Hồ Chí Minh" },
  "hải phòng": { en: "Hai Phong", vi: "Hải Phòng" },
  "đà nẵng": { en: "Da Nang", vi: "Đà Nẵng" },
  "cần thơ": { en: "Can Tho", vi: "Cần Thơ" },
  "thừa thiên huế": { en: "Thua Thien Hue", vi: "Thừa Thiên Huế" },
  "thủ đức": { en: "Thu Duc", vi: "Thủ Đức" },
  "việt nam": { en: "Vietnam", vi: "Việt Nam" },
  "mỹ": { en: "United States", vi: "Mỹ" },
  "nhật bản": { en: "Japan", vi: "Nhật Bản" },
  "đức": { en: "Germany", vi: "Đức" },
  "nước ngoài": { en: "Overseas", vi: "Nước ngoài" },
  "toàn quốc": { en: "Nationwide", vi: "Toàn quốc" },
  "singapore": same("Singapore"),
  "new york": same("New York"),
  "san francisco": same("San Francisco"),
  "seattle": same("Seattle"),
  "mountain view": same("Mountain View"),
  "berlin": same("Berlin"),
};

const TABLES: Record<LabelKind, Record<string, Pair>> = {
  employment_type: EMPLOYMENT,
  work_mode: WORK_MODE,
  category: CATEGORY,
  location: LOCATION,
};

const warned = new Set<string>();
function warnOnce(kind: LabelKind, value: string) {
  if (!import.meta.env.DEV) return;
  const key = `${kind}:${value}`;
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`[i18n] no label mapping for ${kind} "${value}"; showing it as written`);
}

const strip = (text: string) => titleCase(fold(text));

function labelOne(kind: LabelKind, raw: string, lang: Lang): string {
  const key = normalise(raw);
  const hit = TABLES[kind][key];
  if (hit) return hit[lang];
  if (kind === "location") {
    const district = /^quận (\d+)$/.exec(key);
    if (district) return lang === "en" ? `District ${district[1]}` : `Quận ${district[1]}`;
    const city = /^(?:tp\.?|thành phố|tx\.?|thị xã) (.+)$/.exec(key);
    if (city) {
      const inner = labelOne("location", city[1], lang);
      return lang === "en" ? `${inner} City` : `TP. ${inner}`;
    }
    // Vietnamese place names: English readers know them without diacritics ("Bac Ninh"); Vietnamese readers see them cased.
    if (/\p{L}/u.test(key)) {
      if (!/\d/.test(key) && /[̀-ͯ]|[ăâđêôơư]/i.test(key.normalize("NFD"))) warnOnce(kind, key);
      return lang === "en" ? strip(key) : titleCase(key);
    }
    return titleCase(key);
  }
  warnOnce(kind, key);
  return raw.trim() ? raw.trim().charAt(0).toLocaleUpperCase("vi") + raw.trim().slice(1) : raw;
}

/** Translated display label for a dataset value, or the original text if there is no mapping. Never blank, never throws. */
export function labelFor(kind: LabelKind, rawValue: string | null | undefined, lang: Lang): string {
  if (rawValue == null) return "";
  try {
    if (kind === "employment_type" || kind === "location") {
      const parts = rawValue
        .split(kind === "location" ? /[,;:]|\s-\s/ : /,/)
        .map((p) => p.trim())
        .filter((p) => normalise(p) !== "");
      if (parts.length > 1) return parts.map((p) => labelOne(kind, p, lang)).join(", ");
    }
    const out = labelOne(kind, rawValue, lang);
    return out || rawValue;
  } catch {
    return rawValue;
  }
}

/** Values the dictionary has no explicit entry or rule for (they still display, via the fallback). */
export function isMapped(kind: LabelKind, rawValue: string): boolean {
  const key = normalise(rawValue);
  if (TABLES[kind][key]) return true;
  if (kind === "location") {
    if (/^quận \d+$/.test(key)) return true;
    const city = /^(?:tp\.?|thành phố|tx\.?|thị xã) (.+)$/.exec(key);
    if (city) return isMapped("location", city[1]);
  }
  return false;
}
