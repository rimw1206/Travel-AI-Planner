import {
  IconSparkles,
  IconLayers,
  IconShield,
  IconWallet,
  IconTag,
} from "./Icons";

/**
 * 5 bước của pipeline cố định (docs/architecture.md mục 3).
 * Render tĩnh — dùng để giải thích cách hệ thống hoạt động, KHÔNG phải stepper chạy thật.
 */
const STAGES = [
  {
    step: "01",
    title: "Hiểu yêu cầu",
    engine: "LLM #1",
    desc: "Rút trích ý định từ ngôn ngữ tự nhiên: thành phố, ngày, số người, ngân sách, sở thích.",
    tone: "brand" as const,
    Icon: IconSparkles,
  },
  {
    step: "02",
    title: "Xếp hạng địa điểm",
    engine: "Không dùng LLM",
    desc: "Recommendation Engine chấm điểm weighted scoring trên dữ liệu PostgreSQL, chọn Top-K.",
    tone: "slate" as const,
    Icon: IconTag,
  },
  {
    step: "03",
    title: "Xếp lịch & kiểm tra",
    engine: "Không dùng LLM",
    desc: "Planning Engine gom cụm theo địa lý, xếp khung giờ từng ngày, chấm Critic phát hiện lỗi.",
    tone: "slate" as const,
    Icon: IconShield,
  },
  {
    step: "04",
    title: "Xác minh & ngân sách",
    engine: "Gemini + Search grounding",
    desc: "Chỉ verify giá cho candidate đã lọt vào lịch trình, rồi mới áp budget và trim theo value-for-money.",
    tone: "accent" as const,
    Icon: IconWallet,
  },
  {
    step: "05",
    title: "Diễn giải kết quả",
    engine: "LLM #2",
    desc: "Chỉ diễn giải kết quả bằng ngôn ngữ tự nhiên — không tự tính toán, không bịa số liệu.",
    tone: "brand" as const,
    Icon: IconLayers,
  },
];

const TONE_CLASS: Record<string, string> = {
  brand: "bg-brand-50 text-brand-700 border-brand-100",
  accent: "bg-accent-50 text-accent-700 border-accent-100",
  slate: "bg-slate-100 text-slate-600 border-slate-200",
};

export default function PipelinePanel() {
  return (
    <section aria-labelledby="pipeline-heading" className="py-14 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow text-brand-600">Kiến trúc đã chốt</p>
          <h2
            id="pipeline-heading"
            className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
          >
            Pipeline cố định, không phải agent tự chọn tool
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-slate-600">
            LLM chỉ đảm nhiệm phần hiểu và diễn giải ngôn ngữ. Xếp hạng, xếp lịch
            và kiểm tra ngân sách do code thuần đảm nhiệm — dễ kiểm soát, dễ đo
            lường từng bước.
          </p>
        </div>

        <ol className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {STAGES.map((s) => (
            <li
              key={s.step}
              className="card group relative flex flex-col p-5 transition-shadow hover:shadow-lift"
            >
              <div className="flex items-start justify-between gap-3">
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl border ${TONE_CLASS[s.tone]}`}
                >
                  <s.Icon size={19} />
                </span>
                <span className="font-mono text-xs font-bold text-slate-300">
                  {s.step}
                </span>
              </div>

              <h3 className="mt-4 text-[15px] font-semibold text-slate-900">
                {s.title}
              </h3>

              <p
                className={`eyebrow mt-1.5 ${
                  s.tone === "accent"
                    ? "text-accent-600"
                    : s.tone === "brand"
                      ? "text-brand-600"
                      : "text-slate-400"
                }`}
              >
                {s.engine}
              </p>

              <p className="mt-3 text-[13px] leading-relaxed text-slate-600">
                {s.desc}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
