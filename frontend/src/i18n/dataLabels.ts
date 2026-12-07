import { fold, titleCase } from "./text";
import type { Lang } from "./index";

/**
 * Display labels for dataset values. The API keeps receiving the ORIGINAL value; only what is shown changes.
 * Keys are normalised (NFC, trimmed, lowercase, quotes/brackets stripped, underscores to spaces).
 */
export type LabelKind = "employment_type" | "work_mode" | "category" | "location" | "skill" | "title";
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

/** Frequent Vietnamese skill names in the dataset. Unlisted skills (mostly tool names: python, autocad) show as written. */
const SKILL: Record<string, Pair> = {
  "tiếng anh": { en: "English", vi: "tiếng anh" },
  "tiếng trung": { en: "Chinese", vi: "tiếng trung" },
  "tiếng nhật": { en: "Japanese", vi: "tiếng nhật" },
  "tiếng hàn": { en: "Korean", vi: "tiếng hàn" },
  "tiếng pháp": { en: "French", vi: "tiếng pháp" },
  "tiếng đức": { en: "German", vi: "tiếng đức" },
  "tư duy logic": { en: "logical thinking", vi: "tư duy logic" },
  "tin học văn phòng": { en: "office software (Word, Excel)", vi: "tin học văn phòng" },
  "thành thạo tin học văn phòng": { en: "office software (Word, Excel)", vi: "thành thạo tin học văn phòng" },
  "vi tính văn phòng": { en: "office software (Word, Excel)", vi: "vi tính văn phòng" },
  "kỹ năng tin học văn phòng": { en: "office software (Word, Excel)", vi: "kỹ năng tin học văn phòng" },
  "tin học văn phòng (word, excel, powerpoint)": { en: "office software (Word, Excel, PowerPoint)", vi: "tin học văn phòng (word, excel, powerpoint)" },
  "phần mềm kế toán": { en: "accounting software", vi: "phần mềm kế toán" },
  "phần mềm kế toán misa": { en: "MISA accounting software", vi: "phần mềm kế toán misa" },
  "sử dụng phần mềm kế toán": { en: "accounting software", vi: "sử dụng phần mềm kế toán" },
  "kế toán tổng hợp": { en: "general accounting", vi: "kế toán tổng hợp" },
  "kỹ năng đàm phán": { en: "negotiation", vi: "kỹ năng đàm phán" },
  "đàm phán": { en: "negotiation", vi: "đàm phán" },
  "thương lượng": { en: "negotiation", vi: "thương lượng" },
  "kỹ năng thuyết phục": { en: "persuasion", vi: "kỹ năng thuyết phục" },
  "thuyết phục": { en: "persuasion", vi: "thuyết phục" },
  "thuyết phục khách hàng": { en: "persuading customers", vi: "thuyết phục khách hàng" },
  "kỹ năng thuyết trình": { en: "presentation skills", vi: "kỹ năng thuyết trình" },
  "thuyết trình": { en: "presentation skills", vi: "thuyết trình" },
  "kỹ năng trình bày": { en: "presentation skills", vi: "kỹ năng trình bày" },
  "kỹ năng lập kế hoạch": { en: "planning", vi: "kỹ năng lập kế hoạch" },
  "lập kế hoạch": { en: "planning", vi: "lập kế hoạch" },
  "quản lý thời gian": { en: "time management", vi: "quản lý thời gian" },
  "kỹ năng quản lý thời gian": { en: "time management", vi: "kỹ năng quản lý thời gian" },
  "quản lý thời gian hiệu quả": { en: "time management", vi: "quản lý thời gian hiệu quả" },
  "phân tích dữ liệu": { en: "data analysis", vi: "phân tích dữ liệu" },
  "kỹ năng phân tích số liệu": { en: "data analysis", vi: "kỹ năng phân tích số liệu" },
  "kỹ năng phân tích": { en: "analytical skills", vi: "kỹ năng phân tích" },
  "khả năng phân tích": { en: "analytical skills", vi: "khả năng phân tích" },
  "phân tích thị trường": { en: "market analysis", vi: "phân tích thị trường" },
  "kỹ năng bán hàng": { en: "sales skills", vi: "kỹ năng bán hàng" },
  "kỹ năng lãnh đạo": { en: "leadership", vi: "kỹ năng lãnh đạo" },
  "kỹ năng tổ chức": { en: "organisation skills", vi: "kỹ năng tổ chức" },
  "tổ chức công việc": { en: "organising work", vi: "tổ chức công việc" },
  "sắp xếp công việc": { en: "organising work", vi: "sắp xếp công việc" },
  "quản lý dự án": { en: "project management", vi: "quản lý dự án" },
  "quản lý đội nhóm": { en: "team management", vi: "quản lý đội nhóm" },
  "quản lý nhân sự": { en: "HR management", vi: "quản lý nhân sự" },
  "kỹ năng quản lý": { en: "management skills", vi: "kỹ năng quản lý" },
  "quản lý công việc": { en: "work management", vi: "quản lý công việc" },
  "tư duy chiến lược": { en: "strategic thinking", vi: "tư duy chiến lược" },
  "tư duy hệ thống": { en: "systems thinking", vi: "tư duy hệ thống" },
  "chăm sóc khách hàng": { en: "customer care", vi: "chăm sóc khách hàng" },
  "kỹ năng chăm sóc khách hàng": { en: "customer care", vi: "kỹ năng chăm sóc khách hàng" },
  "kỹ năng tư vấn": { en: "consulting skills", vi: "kỹ năng tư vấn" },
  "sáng tạo nội dung": { en: "content creation", vi: "sáng tạo nội dung" },
  "kiểm soát chất lượng": { en: "quality control", vi: "kiểm soát chất lượng" },
  "đọc hiểu bản vẽ kỹ thuật": { en: "reading technical drawings", vi: "đọc hiểu bản vẽ kỹ thuật" },
  "đọc và hiểu bản vẽ kỹ thuật": { en: "reading technical drawings", vi: "đọc và hiểu bản vẽ kỹ thuật" },
  "kỹ năng tổng hợp": { en: "synthesis skills", vi: "kỹ năng tổng hợp" },
  "thành thạo excel": { en: "Excel", vi: "thành thạo excel" },
  "sử dụng thành thạo excel": { en: "Excel", vi: "sử dụng thành thạo excel" },
  "sử dụng thành thạo tin học văn phòng": { en: "office software (Word, Excel)", vi: "sử dụng thành thạo tin học văn phòng" },
  "thành thạo vi tính văn phòng": { en: "office software (Word, Excel)", vi: "thành thạo vi tính văn phòng" },
};

const TABLES: Record<LabelKind, Record<string, Pair>> = {
  employment_type: EMPLOYMENT,
  work_mode: WORK_MODE,
  category: CATEGORY,
  location: LOCATION,
  skill: SKILL,
  title: {},
};

/**
 * English labels for Vietnamese job titles and skill names, machine-translated once offline
 * (scripts/build_display_labels.py) and sent by the API with each response that shows them (`labels_en`).
 * The curated SKILL table above always wins; these fill the long tail (~38k skills, ~16k titles).
 */
export type MachineLabels = { titles: Record<string, string>; skills: Record<string, string> };
const machine = { title: new Map<string, string>(), skill: new Map<string, string>() };
const machineKey = (kind: "title" | "skill", raw: string) => (kind === "skill" ? raw.trim().toLowerCase() : raw);

export function registerMachineLabels(labels: MachineLabels | null | undefined) {
  if (!labels) return;
  for (const [raw, en] of Object.entries(labels.titles ?? {})) machine.title.set(raw, en);
  for (const [raw, en] of Object.entries(labels.skills ?? {})) machine.skill.set(machineKey("skill", raw), en);
}

/** The machine English label, if one is known and no curated label exists. */
export function machineLabel(kind: "title" | "skill", raw: string): string | undefined {
  if (kind === "skill" && SKILL[normalise(raw)]) return undefined;
  return machine[kind].get(machineKey(kind, raw));
}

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
  if (kind === "title") return (lang === "en" && machineLabel("title", raw)) || raw.trim();
  const key = normalise(raw);
  const hit = TABLES[kind][key];
  if (hit) return hit[lang];
  // thousands of tool names (python, autocad) show as written; Vietnamese skill names get their machine English label
  if (kind === "skill") return (lang === "en" && machineLabel("skill", raw)) || raw.trim();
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
