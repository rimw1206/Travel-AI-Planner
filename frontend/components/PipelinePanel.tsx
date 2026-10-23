import {
  IconSparkles,
  IconPin,
  IconRoute,
  IconShield,
  IconCheck,
} from "./Icons";

/**
 * Mục "Kiến trúc & Cách hoạt động" — Thiết kế trực quan, làm nổi bật giá trị đồ án
 */
const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    badge: "Gemini AI Agent",
    title: "Hiểu yêu cầu tự nhiên",
    desc: "Bóc tách thực thể mong muốn: điểm đến, số ngày, ngân sách, số người đồng hành và các sở thích riêng biệt từ ngôn ngữ tự do của bạn.",
    Icon: IconSparkles,
    gradient: "from-blue-500 to-indigo-600",
  },
  {
    step: "02",
    badge: "Closed-World DB",
    title: "Truy vấn & Kiểm định ràng buộc",
    desc: "Truy xuất danh sách địa điểm, ẩm thực, lưu trú từ cơ sở dữ liệu thực tế đã kiểm chứng; áp dụng quy tắc chống ảo giác và cân đối chi phí.",
    Icon: IconPin,
    gradient: "from-indigo-600 to-purple-600",
  },
  {
    step: "03",
    badge: "Haversine Engine",
    title: "Tối ưu hóa cung đường & Đồng bộ",
    desc: "Sắp xếp thứ tự các điểm dừng theo tọa độ địa lý nhằm tối ưu thời gian di chuyển; hỗ trợ chỉnh sửa trực tiếp 2 chiều trên giao diện và chat AI.",
    Icon: IconRoute,
    gradient: "from-purple-600 to-pink-600",
  },
];

const HIGHLIGHTS = [
  "Dữ liệu thực tế kiểm chứng, không phát sinh ảo giác (Zero Hallucination)",
  "Thuật toán tối ưu hóa cung đường di chuyển Haversine tất định",
  "Đồng bộ hai chiều linh hoạt: thao tác trực tiếp trên UI & tinh chỉnh qua hội thoại AI",
  "Kiểm soát ngân sách thông minh và phân bổ chi phí minh bạch",
];

export default function PipelinePanel() {
  return (
    <section
      aria-labelledby="how-it-works-heading"
      className="border-t border-slate-200/80 bg-gradient-to-b from-white via-slate-50/50 to-white py-16 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1 text-xs font-semibold text-brand-700 shadow-2xs">
            <IconSparkles size={14} className="text-brand-600" />
            Kiến trúc hệ thống Multi-Agent
          </span>
          <h2
            id="how-it-works-heading"
            className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
          >
            Quy trình tạo lịch trình thông minh &amp; tin cậy
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-slate-600">
            Sự kết hợp giữa mô hình ngôn ngữ lớn (LLM) và thuật toán quy hoạch đường đi,
            giúp lịch trình vừa thấu hiểu mong muốn người dùng, vừa bám sát thực tế.
          </p>
        </div>

        {/* 3 bước quy trình */}
        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
          {HOW_IT_WORKS_STEPS.map((s) => (
            <div
              key={s.step}
              className="card group relative flex flex-col p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-lift border-slate-200/80"
            >
              <div className="flex items-center justify-between">
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr ${s.gradient} text-white shadow-md ring-4 ring-slate-50 transition-transform group-hover:scale-105`}
                >
                  <s.Icon size={22} />
                </span>
                <span className="font-mono text-sm font-bold text-slate-300 group-hover:text-brand-500 transition-colors">
                  {s.step}
                </span>
              </div>

              <div className="mt-4">
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                  {s.badge}
                </span>
                <h3 className="mt-2 text-base font-bold text-slate-900">
                  {s.title}
                </h3>
              </div>

              <p className="mt-2 text-sm leading-relaxed text-slate-600 flex-1">
                {s.desc}
              </p>
            </div>
          ))}
        </div>

        {/* Điểm nổi bật & Cam kết tin cậy */}
        <div className="mt-12 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <div className="flex items-center gap-2 text-brand-600">
                <IconShield size={20} />
                <span className="eyebrow text-brand-700">Độ tin cậy đồ án</span>
              </div>
              <h3 className="mt-2 text-lg font-bold text-slate-900 sm:text-xl">
                Khắc phục nhược điểm "ảo giác" của AI truyền thống
              </h3>
              <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
                Hệ thống áp dụng kỹ thuật Closed-World Candidate Pool và bộ lọc Hard Validator.
                Toàn bộ địa điểm gợi ý đều có tọa độ, bảng giá và dữ liệu định danh trong hệ thống.
              </p>
            </div>

            <div className="lg:col-span-7">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {HIGHLIGHTS.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs sm:text-[13px] text-slate-700"
                  >
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                      <IconCheck size={11} />
                    </span>
                    <span className="font-medium leading-snug">{item}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
