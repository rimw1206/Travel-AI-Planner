/**
 * Pre-Planner Intent Resolution Layer
 *
 * Phát hiện tính mơ hồ (Ambiguity), xung đột (Conflict) hoặc đa lựa chọn
 * trong yêu cầu của người dùng trước khi chuyển sang AI Pipeline / Closed-World RAG.
 *
 * Tuyệt đối không để hệ thống tự tiện bốc ngẫu nhiên một lựa chọn mặc định
 * và tuyên bố "100% Constraints Satisfied" khi người dùng đưa ra nhiều phương án mâu thuẫn.
 */

import { CITY_ALIASES, KNOWN_OTHER_DESTINATIONS } from "./intentAgent";
import { callLLM } from "../llmService";

export interface ResolutionResult {
  status: "VALID" | "AMBIGUOUS";
  code?:
    | "AMBIGUOUS_DESTINATIONS"
    | "AMBIGUOUS_DAYS"
    | "AMBIGUOUS_PEOPLE"
    | "AMBIGUOUS_INPUT";
  error?: string;
  ask_user?: string;
  missing_fields?: Array<"city" | "days" | "people">;
  suggestions?: {
    cities?: string[];
    days?: string[];
    people?: string[];
  };
  detected_entities?: {
    cities: string[];
    days: number[];
    people: string[];
  };
  resolved?: {
    city?: string;
    days?: number;
    people?: number;
  };
}

function normalize(text: string): string {
  return (text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .trim();
}

/**
 * Trích xuất toàn bộ các điểm đến xuất hiện trong câu nói.
 */
export function extractAllCities(message: string): string[] {
  const norm = normalize(message);
  const found = new Map<string, number>(); // canonical -> first match index

  const allDestinations = [...CITY_ALIASES, ...KNOWN_OTHER_DESTINATIONS];

  for (const item of allDestinations) {
    for (const alias of item.aliases) {
      const aliasNorm = normalize(alias);
      // Tìm vị trí xuất hiện độc lập (không bị dính chữ cái khác)
      const escaped = aliasNorm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i");
      const match = norm.match(regex);
      if (match && match.index !== undefined) {
        // Kiểm tra loại trừ nếu là tên món ăn (ví dụ "bún bò huế", "mì quảng")
        // TRỪ KHI trong câu có dấu phẩy hoặc danh sách địa danh phân cách (như "Đà Lạt, Huế...")
        const isDishOrigin =
          /(?:bun bo|mi|com hen|banh canh|nem lui)\s+hue/.test(norm) &&
          item.canonical === "Huế" &&
          !/(?:,\s*hue|\bhue\s*,|hue\s+va|hue\s+hoac)/.test(norm);

        if (!isDishOrigin) {
          if (!found.has(item.canonical) || match.index < found.get(item.canonical)!) {
            found.set(item.canonical, match.index);
          }
        }
      }
    }
  }

  // Nếu câu có mẫu "từ [Origin] đi/vào/đến [Destination]", loại Origin ra khỏi danh sách điểm đến
  const routeMatch = norm.match(/(?:tu|từ)\s+([a-z0-9\s]+?)\s+(?:vao|vào|den|đến|ra|di|đi|toi|tới)\s+([a-z0-9\s]+)/i);
  if (routeMatch) {
    const originStr = routeMatch[1];
    const destStr = routeMatch[2];
    for (const item of allDestinations) {
      if (item.aliases.some((a) => originStr.includes(normalize(a)))) {
        const hasDestCity = allDestinations.some((d) => d.aliases.some((a) => destStr.includes(normalize(a))));
        if (hasDestCity) {
          found.delete(item.canonical);
        }
      }
    }
  }

  // Sắp xếp các thành phố theo thứ tự xuất hiện trong message
  return Array.from(found.entries())
    .sort((a, b) => a[1] - b[1])
    .map((e) => e[0]);
}

/**
 * Trích xuất toàn bộ số ngày xuất hiện trong câu nói.
 */
export function extractAllDays(message: string): number[] {
  const norm = normalize(message);
  const daysSet = new Set<number>();

  // 1. Dạng "X ngày Y đêm" hoặc "X ngày"
  const regex = /(?:^|[^\d])(\d{1,2})\s*(?:ngay|n\b)/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(norm)) !== null) {
    const d = parseInt(match[1], 10);
    if (d >= 1 && d <= 30) {
      daysSet.add(d);
    }
  }

  return Array.from(daysSet).sort((a, b) => a - b);
}

/**
 * Trích xuất toàn bộ các đề cập về số lượng người / nhóm đi.
 */
export function extractAllPeople(message: string): string[] {
  const norm = normalize(message);

  // 1. Dạng số lượng cụ thể: "1 người", "2 người", "4 người", "2 đứa"
  const regex = /(\d+)\s*(?:nguoi|dua|ban|pax|khach)/gi;
  const match = regex.exec(norm);
  if (match) {
    const num = parseInt(match[1], 10);
    if (num >= 1 && num <= 50) {
      // Nếu có số người cụ thể (kể cả đi kèm "gia đình 4 người", "cặp đôi 2 người"), con số cụ thể là duy nhất và rõ ràng
      return [`${num} người`];
    }
  }

  const peopleSet = new Set<string>();
  // 2. Nhóm đối tượng (khi không nói số người cụ thể)
  if (/gia dinh/.test(norm)) peopleSet.add("Gia đình");
  if (/cap doi|2 vc|vo chong/.test(norm)) peopleSet.add("Cặp đôi");
  if (/mot minh|solo/.test(norm)) peopleSet.add("1 người");

  return Array.from(peopleSet);
}

/**
 * Phân tích và giải quyết ý định đầu vào (Intent Resolution).
 * Phát hiện các trường hợp:
 * - Rõ ràng (Clear): 1 điểm đến, 1 thời lượng, 1 nhóm người
 * - Đa lựa chọn / Mâu thuẫn (Ambiguous / Conflicting): nhiều thành phố, nhiều khoảng ngày, nhiều nhóm người
 */
export function resolveInputIntent(
  message: string,
  explicit?: {
    city?: string | null;
    days?: number | null;
    people?: number | null;
  }
): ResolutionResult {
  const cities = extractAllCities(message);
  const days = extractAllDays(message);
  const people = extractAllPeople(message);

  const isAmbiguousCity = !explicit?.city && cities.length > 1;
  const isAmbiguousDays = !explicit?.days && days.length > 1;
  const isAmbiguousPeople = !explicit?.people && people.length > 1;

  const detected_entities = { cities, days, people };

  // Trường hợp 1: Mâu thuẫn cả điểm đến VÀ số ngày (hoặc người)
  if (isAmbiguousCity && isAmbiguousDays) {
    return {
      status: "AMBIGUOUS",
      code: "AMBIGUOUS_INPUT",
      error: "Yêu cầu chứa nhiều lựa chọn điểm đến và thời gian mâu thuẫn.",
      ask_user: `Hệ thống nhận thấy bạn đang chọn cùng lúc nhiều điểm đến (${cities.join(", ")}) và nhiều khoảng thời gian (${days.map((d) => `${d} ngày`).join(", ")}). Bạn vui lòng chọn 1 điểm đến và số ngày cụ thể nhé!`,
      missing_fields: ["city", "days"],
      suggestions: {
        cities,
        days: days.map((d) => (d === 1 ? "1 ngày" : `${d} ngày ${d - 1} đêm`)),
        people: people.length ? people : undefined,
      },
      detected_entities,
    };
  }

  // Trường hợp 2: Mâu thuẫn nhiều điểm đến
  if (isAmbiguousCity) {
    return {
      status: "AMBIGUOUS",
      code: "AMBIGUOUS_DESTINATIONS",
      error: "Phát hiện nhiều điểm đến mâu thuẫn trong yêu cầu.",
      ask_user: `Hệ thống nhận thấy bạn đang nhắc đến ${cities.length} điểm đến (${cities.join(", ")}). Bạn muốn ưu tiên lên lịch trình cho thành phố nào nhất?`,
      missing_fields: ["city"],
      suggestions: {
        cities,
        days: days.length ? days.map((d) => `${d} ngày`) : ["1 ngày", "2 ngày 1 đêm", "3 ngày 2 đêm"],
        people: people.length ? people : undefined,
      },
      detected_entities,
    };
  }

  // Trường hợp 3: Mâu thuẫn nhiều khoảng thời gian
  if (isAmbiguousDays) {
    return {
      status: "AMBIGUOUS",
      code: "AMBIGUOUS_DAYS",
      error: "Phát hiện nhiều thời lượng chuyến đi mâu thuẫn.",
      ask_user: `Bạn đang chọn nhiều khoảng thời gian khác nhau (${days.map((d) => `${d} ngày`).join(", ")}). Chuyến đi cụ thể của bạn kéo dài trong mấy ngày?`,
      missing_fields: ["days"],
      suggestions: {
        days: days.map((d) => (d === 1 ? "1 ngày" : `${d} ngày ${d - 1} đêm`)),
      },
      detected_entities,
    };
  }

  // Trường hợp 4: Mâu thuẫn nhiều nhóm người
  if (isAmbiguousPeople) {
    return {
      status: "AMBIGUOUS",
      code: "AMBIGUOUS_PEOPLE",
      error: "Phát hiện nhiều lựa chọn số lượng người mâu thuẫn.",
      ask_user: `Bạn đang đề cập nhiều nhóm người khác nhau (${people.join(", ")}). Đoàn của bạn đi chính xác gồm bao nhiêu người?`,
      missing_fields: ["people"],
      suggestions: {
        people,
      },
      detected_entities,
    };
  }

  return {
    status: "VALID",
    resolved: {
      city: explicit?.city || cities[0],
      days: explicit?.days || days[0],
      people: explicit?.people || (people[0] ? parseInt(people[0], 10) : undefined),
    },
    detected_entities,
  };
}

/**
 * Sử dụng LLM như một Chuyên gia tư vấn du lịch (Travel Advisor)
 * để giải thích lý do thực tế & đưa ra lời khuyên định hướng khi khách nhập mâu thuẫn.
 */
export async function generateConsultativeAdvice(
  message: string,
  detected: { cities: string[]; days: number[]; people: string[] }
): Promise<string> {
  try {
    const prompt = `Bạn là Chuyên gia tư vấn du lịch am hiểu sâu sắc về địa lý và trải nghiệm du lịch.
Du khách đang gửi một yêu cầu chứa nhiều phương án mâu thuẫn:
"${message}"
Các thông tin đã phát hiện:
- Điểm đến: ${detected.cities.join(", ") || "(chưa rõ)"}
- Số ngày: ${detected.days.map((d) => `${d} ngày`).join(", ") || "(chưa rõ)"}
- Số người: ${detected.people.join(", ") || "(chưa rõ)"}

Hãy viết một lời tư vấn ngắn gọn, ấm áp và chuyên nghiệp (khoảng 2-3 câu, tối đa 65 từ):
- Phân tích thực tế địa lý/thời gian (vì sao không nên dồn ép quá nhiều thành phố cách xa nhau hoặc mốc ngày mâu thuẫn trong 1 chuyến).
- Khuyên du khách nên chọn 1 điểm đến và số ngày cốt lõi để chuyến đi có chiều sâu và thảnh thơi nhất.
CHỈ trả về lời tư vấn dạng văn bản thuần, không dùng Markdown tiêu đề, không xưng hô rườm rà.`;

    const advice = await callLLM(prompt, { maxTokens: 350, temperature: 0.3 });
    if (advice && advice.trim().length >= 25) {
      return advice.trim().replace(/^["']|["']$/g, "");
    }
  } catch {
    // LLM offline -> fallback static
  }
  return "";
}
