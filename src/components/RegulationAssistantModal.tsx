import React, { useState, useMemo } from "react";
import { BookOpen, Search, Sparkles, X, Send, ShieldCheck, ExternalLink } from "lucide-react";
import { useUniHub } from "../state";

interface RegulationEntry {
  id: string;
  category: string;
  clause: string;
  title: string;
  keywords: string[];
  answer: string;
}

const OFFICIAL_REGULATIONS: RegulationEntry[] = [
  {
    id: "DRL_TT16",
    category: "Điểm rèn luyện",
    clause: "Thông tư 16/2015/TT-BGDĐT (Điều 4 – Điều 11)",
    title: "Khung 5 tiêu chí đánh giá Điểm rèn luyện & Xếp loại",
    keywords: ["điểm rèn luyện", "đrl", "tiêu chí", "xếp loại", "xuất sắc", "tốt", "khá", "trung bình", "yếu", "kém", "tự chấm", "tt16"],
    answer:
      "Thang điểm rèn luyện là 100 điểm gồm 5 nhóm tiêu chí: TC1 Ý thức học tập (tối đa 20đ), TC2 Chấp hành nội quy quy chế (tối đa 25đ), TC3 Hoạt động chính trị - xã hội - văn hóa - CLB (tối đa 30đ), TC4 Ý thức công dân cộng đồng (tối đa 15đ), TC5 Cán bộ lớp - Đoàn - Hội & thành tích (tối đa 10đ). Xếp loại: 90–100 Xuất sắc, 80–89 Tốt, 65–79 Khá, 50–64 Trung bình, 35–49 Yếu, dưới 35 Kém. Quy trình đánh giá gồm 5 cấp: Sinh viên tự chấm → Tổ trưởng → Ban Cán sự lớp → Cố vấn học tập → Khoa & Hội đồng Phân hiệu."
  },
  {
    id: "CAM_THI_CC",
    category: "Đào tạo Tín chỉ",
    clause: "Thông tư 08/2021/TT-BGDĐT & Quy chế Đào tạo ĐHTN",
    title: "Quy định Điểm chuyên cần (CC) & Ngưỡng cấm thi 20%",
    keywords: ["cấm thi", "vắng", "nghỉ học", "chuyên cần", "cc", "20%", "điều kiện dự thi", "điểm danh"],
    answer:
      "Sinh viên vắng mặt quá 20% tổng số tiết quy định của một học phần (tính cả có phép và không phép) sẽ không đủ điều kiện dự thi kết thúc học phần và nhận điểm 0 (F) môn học đó. Giảng viên bộ môn thực hiện điểm danh trực tiếp trên UniHubHG và đồng bộ tự động điểm CC sang sổ điểm học phần."
  },
  {
    id: "THANG_DIEM_4",
    category: "Đào tạo Tín chỉ",
    clause: "Quy chế Đào tạo trình độ Đại học (Hệ thống tín chỉ ĐHTN)",
    title: "Công thức tính điểm học phần & Quy đổi thang 4 / Điểm chữ",
    keywords: ["thang 4", "điểm chữ", "gpa", "tính điểm", "trọng số", "a", "b+", "f", "học lại", "cải thiện"],
    answer:
      "Điểm học phần chuẩn tính theo trọng số: 10% Chuyên cần (CC) + 30% Quá trình (TX1, TX2, ĐK1, ĐK2) + 60% Thi kết thúc học phần. Quy đổi: ≥8.5 = A (4.0), 8.0–8.4 = B+ (3.5), 7.0–7.9 = B (3.0), 6.5–6.9 = C+ (2.5), 5.5–6.4 = C (2.0), 5.0–5.4 = D+ (1.5), 4.0–4.9 = D (1.0), dưới 4.0 = F (0.0 — phải đăng ký học lại). Sinh viên có điểm D, D+ được đăng ký học cải thiện."
  },
  {
    id: "CANH_BAO_HOC_VU",
    category: "Cảnh báo học vụ",
    clause: "Thông tư 08/2021/TT-BGDĐT (Điều 11)",
    title: "Điều kiện Cảnh báo học vụ & Buộc thôi học",
    keywords: ["cảnh báo học vụ", "buộc thôi học", "gpa thấp", "nợ tín chỉ", "đình chỉ", "rủi ro"],
    answer:
      "Sinh viên bị cảnh báo kết quả học tập nếu: (1) Tổng số tín chỉ không đạt trong học kỳ vượt quá 50% khối lượng đã đăng ký; hoặc (2) Điểm trung bình học kỳ dưới 0.80 đối với học kỳ đầu của khóa học, dưới 1.00 đối với các học kỳ tiếp theo; hoặc (3) Điểm trung bình tích lũy dưới 1.20 (năm nhất), 1.40 (năm hai), 1.60 (năm ba), 1.80 (các năm tiếp theo). Bị cảnh báo học vụ quá 2 lần liên tiếp sẽ bị xem xét buộc thôi học."
  },
  {
    id: "ND_116_SU_PHAM",
    category: "Học phí & Chính sách",
    clause: "Nghị định 116/2020/NĐ-CP",
    title: "Chính sách hỗ trợ tiền đóng học phí & sinh hoạt phí Sinh viên Sư phạm",
    keywords: ["nghị định 116", "nđ 116", "sư phạm", "3.63", "sinh hoạt phí", "miễn học phí", "gdth", "gdmn"],
    answer:
      "Sinh viên theo học các ngành đào tạo giáo viên (Giáo dục Tiểu học, Giáo dục Mầm non, Sư phạm...) đăng ký theo Nghị định 116/2020/NĐ-CP được Nhà nước hỗ trợ 100% tiền đóng học phí và hỗ trợ chi phí sinh hoạt 3.630.000 đồng/tháng (10 tháng/năm học). Sinh viên cần nộp Đơn cam kết công tác trong ngành giáo dục theo quy định."
  },
  {
    id: "ND_81_MIEN_GIAM",
    category: "Học phí & Chính sách",
    clause: "Nghị định 81/2021/NĐ-CP & Nghị định 97/2023/NĐ-CP",
    title: "Miễn, giảm học phí cho sinh viên Dân tộc thiểu số & vùng ĐBKK Hà Giang",
    keywords: ["nghị định 81", "nđ 81", "miễn giảm", "học phí", "dân tộc thiểu số", "hộ nghèo", "vùng cao", "70%", "100%"],
    answer:
      "Miễn 100% học phí đối với sinh viên dân tộc thiểu số thuộc hộ nghèo/cận nghèo, hoặc dân tộc thiểu số rất ít người tại vùng khó khăn/ĐBKK. Giảm 70% học phí đối với sinh viên là người dân tộc thiểu số (ngoài diện rất ít người) có cha hoặc mẹ thường trú tại thôn/bản/xã khu vực III vùng ĐBKK. Hồ sơ xác nhận nộp trực tuyến qua Cổng Một cửa Hành chính SV trên UniHubHG."
  },
  {
    id: "HOC_BONG_KKHT",
    category: "Học bổng",
    clause: "Nghị định 84/2020/NĐ-CP",
    title: "Điều kiện xét Học bổng Khuyến khích Học tập (KKHT)",
    keywords: ["học bổng", "kkht", "khuyến khích học tập", "xét học bổng", "tín chỉ tối thiểu"],
    answer:
      "Để được xét Học bổng Khuyến khích Học tập, sinh viên cần: (1) Đăng ký đủ số tín chỉ tối thiểu trong học kỳ (thường ≥ 15 TC), không có học phần điểm dưới C (hoặc thi lại/học lại trong kỳ); (2) Điểm học tập (GPA) và Điểm rèn luyện đều đạt từ loại Khá trở lên (Xuất sắc: GPA ≥ 3.6 & ĐRL ≥ 90; Giỏi: GPA ≥ 3.2 & ĐRL ≥ 80; Khá: GPA ≥ 2.5 & ĐRL ≥ 65)."
  },
  {
    id: "CHUAN_DAU_RA",
    category: "Tốt nghiệp",
    clause: "Quy chế Xét công nhận Tốt nghiệp ĐHTN",
    title: "Điều kiện Xét công nhận Tốt nghiệp Đại học chính quy",
    keywords: ["tốt nghiệp", "chuẩn đầu ra", "vstep", "ngoại ngữ", "tin học", "quốc phòng", "thể chất", "128"],
    answer:
      "Sinh viên được công nhận tốt nghiệp khi: (1) Tích lũy đủ khối lượng tín chỉ của Chương trình đào tạo (chuẩn 128–132 TC tùy ngành); (2) GPA tích lũy toàn khóa đạt từ 2.00/4.00 trở lên; (3) Hoàn thành đủ 5 Chuẩn đầu ra: Chứng chỉ Ngoại ngữ bậc 3/6 VSTEP, Chứng chỉ CNTT cơ bản, GDQP-AN, Giáo dục thể chất và Tuần Sinh hoạt Công dân; (4) Không đang trong thời gian bị truy cứu trách nhiệm hoặc kỷ luật đình chỉ."
  },
  {
    id: "NOI_NGOAI_TRU",
    category: "Nội - Ngoại trú",
    clause: "Thông tư 27/2011/TT-BGDĐT",
    title: "Nghĩa vụ khai báo Ký túc xá & Tạm trú Ngoại trú",
    keywords: ["ký túc xá", "ktx", "ngoại trú", "tạm trú", "thuê trọ", "tt27"],
    answer:
      "Trong vòng 30 ngày kể từ đầu mỗi học kỳ hoặc khi thay đổi chỗ ở, sinh viên bắt buộc khai báo nơi cư trú (Nội trú KTX, Ngoại trú thuê trọ kèm SĐT chủ trọ, hoặc ở cùng gia đình) tại mục 'KTX & Ngoại trú' trên UniHubHG. Việc không khai báo đúng hạn ảnh hưởng trực tiếp tới điểm đánh giá tiêu chí TC2 của Điểm rèn luyện."
  }
];

const QUICK_QUESTIONS = [
  "Nghỉ học quá bao nhiêu % thì bị cấm thi?",
  "Chính sách Nghị định 116 cho sinh viên Sư phạm thế nào?",
  "Điều kiện nhận Học bổng Khuyến khích học tập?",
  "Thang điểm rèn luyện 5 tiêu chí tính như thế nào?",
  "Điều kiện xét tốt nghiệp & 5 chuẩn đầu ra?",
  "Miễn giảm học phí dân tộc thiểu số NĐ 81?"
];

interface RegulationAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const RegulationAssistantModal: React.FC<RegulationAssistantModalProps> = ({
  isOpen,
  onClose
}) => {
  const { criteria } = useUniHub();
  const [query, setQuery] = useState<string>("");
  const [messages, setMessages] = useState<
    { role: "assistant" | "user"; text: string; citations?: { title: string; clause: string }[] }[]
  >([
    {
      role: "assistant",
      text: "Xin chào! Tôi là Trợ lý Tra cứu Sổ tay Quy chế UniHubHG-TNU. Bạn có thể hỏi về Điểm rèn luyện (TT16/2015), Quy chế đào tạo tín chỉ, Cấm thi 20%, Miễn giảm học phí NĐ 116 / NĐ 81, Học bổng KKHT hoặc Thủ tục Một cửa."
    }
  ]);

  const combinedCorpus = useMemo(() => {
    const dynamicCriteriaDocs: RegulationEntry[] = (criteria || []).map(c => ({
      id: `CRIT_${c.id}`,
      category: "Tiêu chí ĐRL hiện hành",
      clause: `Khung tiêu chí ${c.id} (Tối đa ${c.maxScore} điểm)`,
      title: c.category,
      keywords: [c.id.toLowerCase(), c.category.toLowerCase(), "tiêu chí", "điểm rèn luyện", "cộng điểm", "trừ điểm"],
      answer: `${c.category} (Tối đa ${c.maxScore} điểm): ${c.description}. Các mức điểm quy định hiện hành: ${(c.rules || [])
        .map(r => `${r.name} (${r.points > 0 ? `+${r.points}` : r.points}đ)`)
        .join("; ")}.`
    }));
    return [...OFFICIAL_REGULATIONS, ...dynamicCriteriaDocs];
  }, [criteria]);

  if (!isOpen) return null;

  const answerQuestion = (questionText: string) => {
    const cleaned = questionText.trim();
    if (!cleaned) return;
    const qLower = cleaned.toLowerCase();
    const tokens = qLower
      .split(/[\s,?.!;:()/-]+/)
      .filter(t => t.length >= 2);

    const scored = combinedCorpus
      .map(doc => {
        let score = 0;
        const haystack = `${doc.title} ${doc.category} ${doc.clause} ${doc.answer}`.toLowerCase();
        doc.keywords.forEach(kw => {
          if (qLower.includes(kw)) score += 6;
        });
        tokens.forEach(tk => {
          if (haystack.includes(tk)) score += 1.5;
        });
        return { doc, score };
      })
      .filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2);

    let replyText = "";
    let citations: { title: string; clause: string }[] = [];

    if (scored.length === 0) {
      replyText =
        "Hiện tôi chưa tìm thấy điều khoản khớp trực tiếp với câu hỏi này. Bạn hãy thử dùng các từ khóa như: 'cấm thi', 'điểm rèn luyện', 'nghị định 116', 'miễn giảm học phí', 'học bổng', 'chuẩn đầu ra' hoặc 'ngoại trú'.";
    } else {
      replyText = scored
        .map(s => `• ${s.doc.title}: ${s.doc.answer}`)
        .join("\n\n");
      citations = scored.map(s => ({ title: s.doc.title, clause: s.doc.clause }));
    }

    setMessages(prev => [
      ...prev,
      { role: "user", text: cleaned },
      { role: "assistant", text: replyText, citations }
    ]);
    setQuery("");
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl ring-1 ring-slate-900/10 flex flex-col max-h-[88vh] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 leading-tight">
                Trợ lý Sổ tay Quy chế &amp; Pháp chế Sinh viên
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tra cứu nhanh quy định chính thức Phân hiệu ĐHTN tại tỉnh Hà Giang
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Chips */}
        <div className="px-6 py-3 border-b border-slate-100 bg-white flex flex-wrap gap-1.5">
          {QUICK_QUESTIONS.map(q => (
            <button
              key={q}
              type="button"
              onClick={() => answerQuestion(q)}
              className="px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Chat History */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50/40">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                  msg.role === "user"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "bg-white text-slate-800 ring-1 ring-slate-900/5 shadow-xs space-y-2.5"
                }`}
              >
                <div>{msg.text}</div>
                {msg.citations && msg.citations.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                    {msg.citations.map((c, ci) => (
                      <span
                        key={ci}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 text-xs font-semibold ring-1 ring-emerald-600/15"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Căn cứ: {c.clause}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Input */}
        <form
          onSubmit={e => {
            e.preventDefault();
            answerQuestion(query);
          }}
          className="p-4 border-t border-slate-100 bg-white flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Nhập câu hỏi về quy chế đào tạo, ĐRL, học phí, chuẩn đầu ra..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:bg-white"
            />
          </div>
          <button
            type="submit"
            disabled={!query.trim()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Send className="w-4 h-4" />
            <span>Tra cứu</span>
          </button>
        </form>
      </div>
    </div>
  );
};
