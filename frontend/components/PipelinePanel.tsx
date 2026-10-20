import {
  IconSparkles,
  IconPin,
  IconCalendar,
  IconShield,
} from "./Icons";

/**
 * Mục "Cách hoạt động" — Rút gọn còn 3 ý và nói rõ giới hạn theo yêu cầu.
 */
const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Hiểu điểm đến, thời gian và sở thích",
    desc: "Bóc tách mong muốn của bạn về địa điểm, số ngày, số lượng người đồng hành và những hoạt động yêu thích.",
    Icon: IconSparkles,
  },
  {
    step: "02",
    title: "Chọn địa điểm phù hợp từ dữ liệu hiện có",
    desc: "Tìm kiếm và đối chiếu các điểm tham quan, ẩm thực và lưu trú đáng tin cậy từ cơ sở dữ liệu thực tế.",
    Icon: IconPin,
  },
  {
    step: "03",
    title: "Sắp xếp lịch trình & cho phép tùy chỉnh",
    desc: "Phân bổ thời gian, tối ưu cung đường di chuyển hợp lý và cho phép bạn tự do xem lại, chỉnh sửa sau khi tạo.",
    Icon: IconCalendar,
  },
];

export default function PipelinePanel() {
  return (
    <section aria-labelledby="how-it-works-heading" className="border-t border-slate-100 bg-white py-14 sm:py-20">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow text-brand-600">Cách hoạt động</p>
          <h2
            id="how-it-works-heading"
            className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
          >
            Quy trình tạo lịch trình đơn giản &amp; minh bạch
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-slate-600">
            Hệ thống hỗ trợ bạn lên kế hoạch nhanh chóng, logic và bám sát thực tế chuyến đi.
          </p>
        </div>

        {/* 3 bước quy trình */}
        <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-3">
          {HOW_IT_WORKS_STEPS.map((s) => (
            <div
              key={s.step}
              className="card relative flex flex-col p-6 transition-shadow hover:shadow-lift"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 border border-brand-100">
                  <s.Icon size={20} />
                </span>
                <span className="font-mono text-xs font-bold text-slate-400">
                  {s.step}
                </span>
              </div>

              <h3 className="mt-4 text-base font-semibold text-slate-900">
                {s.title}
              </h3>

              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {s.desc}
              </p>
            </div>
          ))}
        </div>

        {/* Nói rõ giới hạn */}
        <div className="mt-10 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-600 shadow-2xs">
              <IconShield size={18} />
            </span>
            <div className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              <strong className="font-semibold text-slate-900">Lưu ý về dữ liệu: </strong>
              Hệ thống ưu tiên địa điểm có trong dữ liệu. Giá và thời gian di chuyển có thể là ước tính; hãy kiểm tra trước khi khởi hành.
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
