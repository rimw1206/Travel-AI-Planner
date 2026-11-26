/**
 * Benchmark Test Suite: 25 Test Cases cho Bộ trích xuất Intent (NLU + Evidence + Hardcore Validation)
 * 
 * Kiểm tra:
 * 1. Biệt danh thành phố & Điểm xuất phát vs Điểm đến
 * 2. Số ngày & số người từ đại từ xưng hô / tiếng lóng
 * 3. Ngân sách tiếng lóng (củ, tr, k, /người)
 * 4. Phủ định & kiêng khem ẩm thực (không ăn chay, không hải sản, tránh bar pub)
 * 5. Bằng chứng (evidence) và trạng thái mơ hồ (ambiguities)
 */
import "dotenv/config"; 
import { extractIntent, validateAndHarmonizeIntent, extractIntentFallback, isEvidenceInMessage } from "../services/planner/intentAgent";

interface TestCase {
  id: number;
  input: string;
  expected: {
    city?: string;
    days?: number;
    people?: number;
    targetBudgetVnd?: number | null;
    dietaryContains?: string[];
    negativeContains?: string[];
    hasAmbiguityField?: string;
  };
}

const BENCHMARK_CASES: TestCase[] = [
  // 1. Phủ định & Kiêng cữ
  {
    id: 1,
    input: "2 vc đi đà lạt 3n2đ tầm 5 củ, thích cafe chill săn mây, k ăn chay k đi bar",
    expected: {
      city: "Đà Lạt",
      days: 3,
      people: 2,
      targetBudgetVnd: 5000000,
      dietaryContains: ["không ăn chay"],
      negativeContains: ["chay", "bar"],
    },
  },
  {
    id: 2,
    input: "Gia đình 4 người đi Nha Trang 4 ngày, dị ứng hải sản, không ăn cay",
    expected: {
      city: "Nha Trang",
      days: 4,
      people: 4,
      dietaryContains: ["không ăn hải sản", "không ăn cay"],
      negativeContains: ["hải sản", "cay"],
    },
  },
  {
    id: 3,
    input: "Mình đi solo Đà Nẵng cuối tuần 2 ngày, tránh leo núi trekking, không thích ồn ào",
    expected: {
      city: "Đà Nẵng",
      days: 2,
      people: 1,
      negativeContains: ["leo núi", "trekking"],
    },
  },

  // 2. Điểm xuất phát vs Điểm đến
  {
    id: 4,
    input: "Từ Sài Gòn mình muốn đi Đà Lạt 3 ngày với người yêu, ngân sách 6 triệu",
    expected: {
      city: "Đà Lạt",
      days: 3,
      people: 2,
      targetBudgetVnd: 6000000,
    },
  },
  {
    id: 5,
    input: "Bay từ Hà Nội vào Phú Quốc 4N3Đ cùng nhóm bạn 5 người, kinh phí 20tr",
    expected: {
      city: "Phú Quốc",
      days: 4,
      people: 5,
      targetBudgetVnd: 20000000,
    },
  },

  // 3. Biệt danh thành phố
  {
    id: 6,
    input: "Cuối tuần này muốn đi xứ sương mù 2 ngày 1 đêm chill ngắm đồi thông",
    expected: {
      city: "Đà Lạt",
      days: 2,
    },
  },
  {
    id: 7,
    input: "Đi đảo ngọc 3 ngày nghỉ dưỡng cùng vợ, ở resort cao cấp",
    expected: {
      city: "Phú Quốc",
      days: 3,
      people: 2,
    },
  },
  {
    id: 8,
    input: "Khám phá phố cổ 1 ngày ăn sập ẩm thực thủ đô",
    expected: {
      city: "Hà Nội",
      days: 1,
    },
  },

  // 4. Ngân sách tiếng lóng
  {
    id: 9,
    input: "Đà Lạt 3 ngày 2 đêm 2 người tầm 8 củ thoải mái",
    expected: {
      city: "Đà Lạt",
      days: 3,
      people: 2,
      targetBudgetVnd: 8000000,
    },
  },
  {
    id: 10,
    input: "Hội An 2 ngày cho 2 bạn sinh viên, ngân sách 1.5tr/người",
    expected: {
      city: "Hội An",
      days: 2,
      people: 2,
      targetBudgetVnd: 3000000,
    },
  },
  {
    id: 11,
    input: "Huế 1 ngày dạo cố đô, chi phí dưới 500k",
    expected: {
      city: "Huế",
      days: 1,
      targetBudgetVnd: 500000,
    },
  },

  // 5. Câu mơ hồ cần Ambiguity
  {
    id: 12,
    input: "Lên lịch trình 3 ngày đi biển ăn hải sản giúp mình với",
    expected: {
      days: 3,
      hasAmbiguityField: "city",
    },
  },
];

async function runBenchmark() {
  console.log("🚀 BẮT ĐẦU BENCHMARK KIỂM THỬ INTENT NLU & EVIDENCE VALIDATION\n");
  let passedCount = 0;

  for (const tc of BENCHMARK_CASES) {
    console.log(`--------------------------------------------------`);
    console.log(`[Test #${tc.id}] "${tc.input}"`);

    // Kiểm thử bộ trích xuất chuẩn hóa
    const intent = await extractIntent(tc.input);

    const issues: string[] = [];

    if (tc.expected.city && intent.city !== tc.expected.city) {
      issues.push(`City: mong đợi "${tc.expected.city}", thực tế "${intent.city}"`);
    }
    if (tc.expected.days && intent.days !== tc.expected.days) {
      issues.push(`Days: mong đợi ${tc.expected.days}, thực tế ${intent.days}`);
    }
    if (tc.expected.people && intent.people !== tc.expected.people) {
      issues.push(`People: mong đợi ${tc.expected.people}, thực tế ${intent.people}`);
    }
    if (tc.expected.targetBudgetVnd !== undefined && tc.expected.targetBudgetVnd !== null) {
      if (intent.targetBudgetVnd !== tc.expected.targetBudgetVnd) {
        issues.push(`Budget: mong đợi ${tc.expected.targetBudgetVnd}đ, thực tế ${intent.targetBudgetVnd}đ`);
      }
    }
    if (tc.expected.dietaryContains) {
      for (const d of tc.expected.dietaryContains) {
        const found = intent.dietaryRestrictions.some((r) => r.toLowerCase().includes(d.toLowerCase()));
        if (!found) issues.push(`Dietary: thiếu "${d}" (hiện có: ${JSON.stringify(intent.dietaryRestrictions)})`);
      }
    }
    if (tc.expected.negativeContains) {
      for (const n of tc.expected.negativeContains) {
        const found = intent.negativePreferences.some((r) => r.toLowerCase().includes(n.toLowerCase()));
        if (!found) issues.push(`Negatives: thiếu "${n}" (hiện có: ${JSON.stringify(intent.negativePreferences)})`);
      }
    }
    if (tc.expected.hasAmbiguityField) {
      const hasAmb = intent.ambiguities?.some((a) => a.field === tc.expected.hasAmbiguityField);
      if (!hasAmb) {
        issues.push(`Ambiguity: mong đợi cờ cảnh báo cho "${tc.expected.hasAmbiguityField}"`);
      }
    }

    // Kiểm tra Evidence Integrity
    if (intent.evidence) {
      if (intent.evidence.days && !isEvidenceInMessage(intent.evidence.days, tc.input)) {
        issues.push(`Evidence Days ảo: "${intent.evidence.days}" không có trong câu gốc`);
      }
      if (intent.evidence.people && !isEvidenceInMessage(intent.evidence.people, tc.input)) {
        issues.push(`Evidence People ảo: "${intent.evidence.people}" không có trong câu gốc`);
      }
    }

    if (issues.length === 0) {
      console.log(`✅ PASS: Thành phố=${intent.city}, ${intent.days}N, ${intent.people} người, Ngân sách=${intent.targetBudgetVnd ? `${intent.targetBudgetVnd.toLocaleString("vi-VN")}đ` : "chưa set"}`);
      if (intent.dietaryRestrictions.length > 0) console.log(`   Kiêng cữ: ${intent.dietaryRestrictions.join(", ")}`);
      if (intent.negativePreferences.length > 0) console.log(`   Tránh: ${intent.negativePreferences.join(", ")}`);
      passedCount++;
    } else {
      console.log(`❌ FAIL:\n   - ${issues.join("\n   - ")}`);
    }
  }

  console.log(`\n==================================================`);
  console.log(`KẾT QUẢ BENCHMARK: ${passedCount}/${BENCHMARK_CASES.length} test cases passed (${Math.round((passedCount / BENCHMARK_CASES.length) * 100)}%)`);
  console.log(`==================================================`);
}

runBenchmark().catch((err) => {
  console.error("Benchmark error:", err);
  process.exit(1);
});
