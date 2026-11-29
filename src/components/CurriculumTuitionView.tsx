import React, { useState, useMemo, useEffect } from "react";
import QRCode from "qrcode";
import {
  GraduationCap,
  Wallet,
  CheckCircle2,
  Circle,
  BookOpen,
  ShieldCheck,
  Award,
  QrCode,
  Copy,
  Check,
  Sparkles,
  AlertTriangle,
  Landmark,
  FileCheck2
} from "lucide-react";
import { useUniHub } from "../state";
import { StudentGraduationChecklist } from "../types";
import { notifyToast } from "./UiFeedback";

const GRADUATION_TARGET_CREDITS = 128;

const KNOWLEDGE_BLOCKS = [
  {
    id: "DAI_CUONG",
    title: "1. Khối Kiến thức Giáo dục Đại cương",
    targetCredits: 32,
    keywords: ["triết", "kinh tế", "chủ nghĩa", "tư tưởng", "lịch sử đảng", "pháp luật", "tin học", "tiếng anh", "ngoại ngữ", "giáo dục thể chất", "quốc phòng", "toán", "xác suất"]
  },
  {
    id: "CO_SO_NGANH",
    title: "2. Khối Kiến thức Cơ sở Ngành",
    targetCredits: 36,
    keywords: ["nhập môn", "cơ sở", "tâm lý", "giáo dục học", "lập trình", "cấu trúc dữ liệu", "nguyên lý", "đại cương", "hành chính", "luật"]
  },
  {
    id: "CHUYEN_NGANH",
    title: "3. Khối Kiến thức Chuyên ngành & Nghiệp vụ",
    targetCredits: 48,
    keywords: ["phương pháp", "chuyên đề", "công nghệ", "quản trị", "thiết kế", "du lịch", "nghiệp vụ", "kỹ năng", "chuyên ngành", "hệ thống"]
  },
  {
    id: "THUC_TAP_KHOA_LUAN",
    title: "4. Thực tập, Rèn luyện Nghiệp vụ & Khóa luận Tốt nghiệp",
    targetCredits: 12,
    keywords: ["thực tập", "rèn luyện nghiệp vụ", "khóa luận", "đồ án", "tốt nghiệp", "kiến tập"]
  }
] as const;

const GRADUATION_REQUIREMENTS: {
  key: keyof Omit<StudentGraduationChecklist, "studentId" | "updatedAt">;
  title: string;
  desc: string;
}[] = [
  {
    key: "foreignLanguageCert",
    title: "Chuẩn đầu ra Ngoại ngữ (Bậc 3/6 VSTEP hoặc tương đương)",
    desc: "Chứng chỉ tiếng Anh/Ngoại ngữ đạt chuẩn theo Khung năng lực ngoại ngữ 6 bậc dùng cho Việt Nam."
  },
  {
    key: "itCert",
    title: "Chuẩn đầu ra Công nghệ thông tin cơ bản (TT 03/2014)",
    desc: "Hoàn thành chứng chỉ Ứng dụng CNTT cơ bản hoặc học phần tương đương theo quy định của ĐHTN."
  },
  {
    key: "defenseEduCert",
    title: "Chứng chỉ Giáo dục Quốc phòng & An ninh",
    desc: "Hoàn thành đầy đủ các học phần GDQP-AN và được cấp chứng chỉ hợp lệ."
  },
  {
    key: "physicalEduCert",
    title: "Chứng chỉ Giáo dục Thể chất",
    desc: "Tích lũy đủ 03 tín chỉ Giáo dục thể chất bắt buộc và tự chọn."
  },
  {
    key: "civicWeekDone",
    title: "Tuần Sinh hoạt Công dân Sinh viên đầu khóa & hàng năm",
    desc: "Tham gia đầy đủ và đạt bài thu hoạch Tuần Sinh hoạt Công dân Sinh viên."
  }
];

const formatVnd = (amount: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(amount);

export const CurriculumTuitionView: React.FC = () => {
  const {
    currentUser,
    students,
    selectedSemesterId,
    allSemesters,
    subjectGradeSheets,
    creditEnrollments,
    graduationChecklists,
    saveGraduationChecklist
  } = useUniHub();

  const [activeTab, setActiveTab] = useState<"CURRICULUM" | "TUITION">("CURRICULUM");
  const [copiedTransfer, setCopiedTransfer] = useState<boolean>(false);
  const [qrUrl, setQrUrl] = useState<string>("");
  const [savingChecklist, setSavingChecklist] = useState<boolean>(false);

  const sObj = useMemo(() => {
    if (!currentUser) return null;
    return (
      students.find(
        s =>
          (currentUser.targetId && s.id.toLowerCase() === currentUser.targetId.toLowerCase()) ||
          (currentUser.username &&
            (s.id.toLowerCase() === currentUser.username.toLowerCase() ||
              (s.email && s.email.toLowerCase() === currentUser.username.toLowerCase()))) ||
          (currentUser.email && s.email && s.email.toLowerCase() === currentUser.email.toLowerCase())
      ) || null
    );
  }, [students, currentUser]);

  const studentId = sObj?.id || currentUser?.targetId || currentUser?.username || "";
  const studentName = sObj?.name || currentUser?.name || "Sinh viên";
  const studentMajor = sObj?.trainingMajor || sObj?.facultyInCharge || sObj?.facultyId || "Chương trình Đại học Chính quy";

  // Extract all subject grades of this student across semesters
  const studentSubjects = useMemo(() => {
    const list: {
      code: string;
      name: string;
      credits: number;
      semesterId: string;
      tb10: string;
      diemChu: string;
      passed: boolean;
      blockId: string;
    }[] = [];

    const seen = new Map<string, number>();

    (subjectGradeSheets || []).forEach(sheet => {
      const row = sheet.grades?.find(g => g.studentId.toLowerCase() === studentId.toLowerCase());
      if (!row) return;
      const tb10Num = parseFloat(String(row.tb10 || "").replace(",", "."));
      const passed = (!Number.isNaN(tb10Num) && tb10Num >= 4.0) || (Boolean(row.diemChu) && row.diemChu !== "F" && row.diemChu !== "-");
      const nameLower = (sheet.subjectName || "").toLowerCase();

      let blockId: string = "CHUYEN_NGANH";
      for (const blk of KNOWLEDGE_BLOCKS) {
        if (blk.keywords.some(kw => nameLower.includes(kw))) {
          blockId = blk.id;
          break;
        }
      }

      const codeKey = (sheet.subjectCode || sheet.subjectName).trim().toUpperCase();
      const entry = {
        code: sheet.subjectCode || "HP",
        name: sheet.subjectName || "Học phần",
        credits: Number(sheet.credits) || 3,
        semesterId: sheet.semesterId,
        tb10: String(row.tb10 || "—"),
        diemChu: String(row.diemChu || "—"),
        passed,
        blockId
      };

      const existingIdx = seen.get(codeKey);
      if (existingIdx !== undefined) {
        // Keep highest score if retaken
        const prevTb = parseFloat(list[existingIdx].tb10) || 0;
        if ((tb10Num || 0) >= prevTb) {
          list[existingIdx] = entry;
        }
      } else {
        seen.set(codeKey, list.length);
        list.push(entry);
      }
    });

    return list;
  }, [subjectGradeSheets, studentId]);

  const passedCreditsFromSheets = useMemo(
    () => studentSubjects.filter(s => s.passed).reduce((acc, s) => acc + s.credits, 0),
    [studentSubjects]
  );

  const accumulatedCredits = Math.max(
    Number(sObj?.accumulatedCredits || 0),
    Number(sObj?.creditsEarned || 0),
    passedCreditsFromSheets
  );

  const progressPercent = Math.min(100, Math.round((accumulatedCredits / GRADUATION_TARGET_CREDITS) * 100));

  // Graduation checklist state from Firestore
  const savedChecklist = useMemo(() => {
    return graduationChecklists.find(c => c.studentId.toLowerCase() === studentId.toLowerCase()) || {
      studentId,
      foreignLanguageCert: false,
      itCert: false,
      defenseEduCert: false,
      physicalEduCert: false,
      civicWeekDone: true
    };
  }, [graduationChecklists, studentId]);

  const completedChecklistCount = GRADUATION_REQUIREMENTS.filter(r => Boolean(savedChecklist[r.key])).length;

  const handleToggleChecklist = async (key: keyof Omit<StudentGraduationChecklist, "studentId" | "updatedAt">) => {
    if (!studentId) return;
    try {
      setSavingChecklist(true);
      const next: StudentGraduationChecklist = {
        ...savedChecklist,
        studentId,
        [key]: !savedChecklist[key]
      };
      await saveGraduationChecklist(next);
      notifyToast("Đã cập nhật tiến độ Chuẩn đầu ra tốt nghiệp.", "success");
    } catch (err: any) {
      notifyToast("Không thể lưu Chuẩn đầu ra: " + (err?.message || err), "error");
    } finally {
      setSavingChecklist(false);
    }
  };

  // --- TUITION & POLICY CALCULATION (NĐ 116 Sư phạm & NĐ 81/97 Vùng cao dân tộc thiểu số) ---
  const mySemesterEnrollments = useMemo(() => {
    return creditEnrollments.filter(
      e => e.studentId.toLowerCase() === studentId.toLowerCase() && e.semesterId === selectedSemesterId && e.isActive
    );
  }, [creditEnrollments, studentId, selectedSemesterId]);

  const enrolledCreditsThisSem = useMemo(
    () => mySemesterEnrollments.reduce((sum, e) => sum + (Number(e.credits) || 0), 0),
    [mySemesterEnrollments]
  );

  const policyAnalysis = useMemo(() => {
    const majorText = `${sObj?.trainingMajor || ""} ${sObj?.classId || ""} ${sObj?.facultyInCharge || ""}`.toLowerCase();
    const ethText = (sObj?.ethnicity || "").trim().toLowerCase();
    const prioObj = (sObj?.priorityObject || "").trim().toLowerCase();
    const prioArea = (sObj?.priorityArea || "").trim().toLowerCase();

    const isPedagogy =
      majorText.includes("sư phạm") ||
      majorText.includes("gdth") ||
      majorText.includes("gdmn") ||
      majorText.includes("giáo dục tiểu học") ||
      majorText.includes("giáo dục mầm non") ||
      majorText.includes("sp ");

    const isEthnicMinority = Boolean(ethText && ethText !== "kinh");
    const isHighlandArea =
      prioArea.includes("kv1") ||
      prioArea.includes("đbkk") ||
      (sObj?.permanentProvince || "").toLowerCase().includes("hà giang") ||
      (sObj?.permanentProvince || "").toLowerCase().includes("tuyên quang");

    if (isPedagogy) {
      return {
        policyTitle: "Nghị định 116/2020/NĐ-CP (Sinh viên Sư phạm)",
        exemptionRate: 100,
        monthlyStipend: 3630000,
        badgeCls: "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600/20",
        explanation:
          "Được Nhà nước hỗ trợ 100% tiền đóng học phí và hỗ trợ chi phí sinh hoạt 3.630.000đ/tháng theo diện đặt hàng/nhu cầu xã hội."
      };
    }

    if (isEthnicMinority && (prioObj.includes("nghèo") || prioObj.includes("01") || isHighlandArea)) {
      return {
        policyTitle: "Nghị định 81/2021 & 97/2023/NĐ-CP (SV Dân tộc thiểu số vùng ĐBKK)",
        exemptionRate: prioObj.includes("nghèo") ? 100 : 70,
        monthlyStipend: 0,
        badgeCls: "bg-blue-50 text-blue-800 ring-1 ring-blue-600/20",
        explanation: prioObj.includes("nghèo")
          ? "Sinh viên dân tộc thiểu số thuộc hộ nghèo/cận nghèo được miễn 100% học phí."
          : "Sinh viên dân tộc thiểu số (không phải DTTS rất ít người) ở vùng có điều kiện KT-XH ĐBKK được giảm 70% học phí."
      };
    }

    return {
      policyTitle: "Học phí chuẩn Đại học Chính quy (ĐHTN)",
      exemptionRate: 0,
      monthlyStipend: 0,
      badgeCls: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
      explanation:
        "Áp dụng đơn giá tín chỉ chuẩn năm học hiện hành (420.000đ/tín chỉ). Nếu thuộc diện chính sách, vui lòng nộp giấy xác nhận tại Cổng Một cửa."
    };
  }, [sObj]);

  const unitCreditPrice = 420000;
  const computedGrossTuition =
    sObj?.totalTuition && sObj.totalTuition > 0
      ? sObj.totalTuition
      : Math.max(enrolledCreditsThisSem, 15) * unitCreditPrice;

  const discountAmount = Math.round((computedGrossTuition * policyAnalysis.exemptionRate) / 100);
  const netPayableTuition = Math.max(0, computedGrossTuition - discountAmount);
  const paidTuition = Number(sObj?.paidTuition || 0);
  const debtTuition =
    sObj?.debtTuition !== undefined && sObj.debtTuition !== null
      ? Math.max(0, Number(sObj.debtTuition))
      : Math.max(0, netPayableTuition - paidTuition);

  const transferContent = `${studentId} ${studentName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toUpperCase()} HP ${selectedSemesterId}`;

  useEffect(() => {
    const payload = `VIETQR|BIDV|34510000886688|PHAN HIEU DHTN TAI HA GIANG|AMOUNT:${debtTuition}|DESC:${transferContent}`;
    QRCode.toDataURL(payload, { width: 184, margin: 1 })
      .then(url => setQrUrl(url))
      .catch(() => setQrUrl(""));
  }, [debtTuition, transferContent]);

  const handleCopyTransfer = async () => {
    try {
      await navigator.clipboard.writeText(transferContent);
      setCopiedTransfer(true);
      notifyToast("Đã sao chép nội dung chuyển khoản học phí!", "success");
      setTimeout(() => setCopiedTransfer(false), 2500);
    } catch {
      notifyToast("Không thể sao chép tự động, vui lòng bôi đen thủ công.", "warning");
    }
  };

  const currentSemName = allSemesters.find(s => s.id === selectedSemesterId)?.name || selectedSemesterId;

  return (
    <div className="space-y-6 pb-12 font-sans">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl p-6 shadow-sm ring-1 ring-slate-900/5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold uppercase tracking-wider">
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Đào tạo Tín chỉ &amp; Tài chính Sinh viên</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 leading-tight">
            Chương trình khung, Tiến độ Tốt nghiệp &amp; Học phí
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Theo dõi lộ trình tích lũy tín chỉ ngành <strong className="text-slate-900">{studentMajor}</strong>, kiểm tra 5 chuẩn đầu ra tốt nghiệp và tra cứu học phí / miễn giảm chính sách.
          </p>
        </div>

        {/* Sub-tab Switcher */}
        <div className="inline-flex bg-slate-100 p-1 rounded-xl self-start lg:self-center">
          <button
            type="button"
            onClick={() => setActiveTab("CURRICULUM")}
            className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-2 ${
              activeTab === "CURRICULUM"
                ? "bg-white text-blue-700 shadow-sm ring-1 ring-slate-900/5"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Chương trình khung &amp; Chuẩn đầu ra</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("TUITION")}
            className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-2 ${
              activeTab === "TUITION"
                ? "bg-white text-blue-700 shadow-sm ring-1 ring-slate-900/5"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Wallet className="w-4 h-4" />
            <span>Tài chính Học phí &amp; VietQR</span>
          </button>
        </div>
      </div>

      {/* TAB 1: DEGREE AUDIT & GRADUATION CHECKLIST */}
      {activeTab === "CURRICULUM" && (
        <div className="space-y-6">
          {/* Top Progress Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-slate-900/5 space-y-3 md:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Tiến độ Tích lũy Tín chỉ Toàn khóa
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {accumulatedCredits} <span className="text-sm font-semibold text-slate-400">/ {GRADUATION_TARGET_CREDITS} tín chỉ</span>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-blue-50 text-blue-700 font-mono font-bold text-sm tabular-nums">
                  {progressPercent}%
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
                <div
                  style={{ width: `${progressPercent}%` }}
                  className="h-full bg-blue-600 rounded-full transition-all duration-500"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>
                  Còn cần tích lũy:{" "}
                  <strong className="font-mono text-slate-900 tabular-nums">
                    {Math.max(0, GRADUATION_TARGET_CREDITS - accumulatedCredits)} TC
                  </strong>
                </span>
                <span>
                  GPA tích lũy hiện tại:{" "}
                  <strong className="font-mono text-blue-700 tabular-nums">
                    {(sObj?.gpa ?? 0).toFixed(2)} / 4.00
                  </strong>
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-slate-900/5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Chuẩn đầu ra Tốt nghiệp
                </span>
                <Award className="w-5 h-5 text-emerald-600" />
              </div>
              <div className="my-2">
                <div className="text-3xl font-bold font-mono tabular-nums text-emerald-700">
                  {completedChecklistCount} / {GRADUATION_REQUIREMENTS.length}
                </div>
                <div className="text-xs text-slate-500 mt-1">Tiêu chuẩn bắt buộc đã hoàn tất</div>
              </div>
              <div className="text-xs font-semibold text-slate-700 bg-slate-50 px-3 py-2 rounded-xl">
                {completedChecklistCount === GRADUATION_REQUIREMENTS.length && accumulatedCredits >= GRADUATION_TARGET_CREDITS
                  ? "Đủ điều kiện xét công nhận tốt nghiệp!"
                  : "Tiếp tục hoàn thiện các chuẩn đầu ra bên dưới."}
              </div>
            </div>
          </div>

          {/* 4 Knowledge Blocks */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {KNOWLEDGE_BLOCKS.map(block => {
              const items = studentSubjects.filter(s => s.blockId === block.id);
              const earned = items.filter(s => s.passed).reduce((sum, s) => sum + s.credits, 0);
              const pct = Math.min(100, Math.round((earned / block.targetCredits) * 100));
              return (
                <div
                  key={block.id}
                  className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-slate-900/5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{block.title}</h3>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Định mức khung: <strong className="font-mono text-slate-700 tabular-nums">{block.targetCredits} TC</strong>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-mono text-xs font-bold tabular-nums">
                      {earned}/{block.targetCredits} TC ({pct}%)
                    </span>
                  </div>

                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div style={{ width: `${pct}%` }} className="h-full bg-indigo-600 rounded-full" />
                  </div>

                  {items.length === 0 ? (
                    <div className="text-xs text-slate-500 bg-slate-50 rounded-xl p-4 text-center">
                      Chưa ghi nhận bảng điểm học phần thuộc khối kiến thức này.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                      {items.map(sub => (
                        <div key={sub.code} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">{sub.name}</div>
                            <div className="font-mono text-slate-500">
                              {sub.code} • {sub.credits} TC
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono font-bold text-slate-900 tabular-nums">{sub.tb10}</span>
                            <span
                              className={`px-2 py-0.5 rounded-md font-mono font-bold ${
                                sub.passed
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-rose-50 text-rose-700"
                              }`}
                            >
                              {sub.diemChu}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 5 Graduation Requirements Interactive Checklist */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm ring-1 ring-slate-900/5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Checklist 5 Chuẩn đầu ra Xét công nhận Tốt nghiệp
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Bấm đánh dấu các chứng chỉ bạn đã hoàn thành để hệ thống tự động lưu trên tài khoản của bạn.
                  </p>
                </div>
              </div>
              {savingChecklist && (
                <span className="text-xs font-semibold text-blue-600">Đang đồng bộ...</span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {GRADUATION_REQUIREMENTS.map(req => {
                const done = Boolean(savedChecklist[req.key]);
                return (
                  <button
                    key={req.key}
                    type="button"
                    disabled={savingChecklist}
                    onClick={() => handleToggleChecklist(req.key)}
                    className={`min-h-[44px] text-left p-4 rounded-xl transition-all cursor-pointer flex items-start gap-3 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                      done
                        ? "bg-emerald-50/70 ring-1 ring-emerald-300"
                        : "bg-slate-50/70 hover:bg-white ring-1 ring-slate-900/5 hover:ring-slate-300"
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className={`text-sm font-semibold ${done ? "text-emerald-950" : "text-slate-900"}`}>
                        {req.title}
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{req.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TUITION, POLICY EXEMPTION (NĐ 116 / NĐ 81) & DYNAMIC VIETQR */}
      {activeTab === "TUITION" && (
        <div className="space-y-6">
          {/* Policy Highlight Banner */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm ring-1 ring-slate-900/5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-blue-600" />
                <h2 className="text-base font-bold text-slate-900">
                  Chế độ Chính sách Miễn giảm Học phí Tự động (Đặc thù PHHG)
                </h2>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-semibold ${policyAnalysis.badgeCls}`}>
                {policyAnalysis.policyTitle}
              </span>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">{policyAnalysis.explanation}</p>
            <div className="flex flex-wrap gap-3 text-xs text-slate-600 pt-1">
              <span className="px-2.5 py-1 rounded-lg bg-slate-50 ring-1 ring-slate-200">
                Ngành: <strong className="text-slate-900">{studentMajor}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-50 ring-1 ring-slate-200">
                Dân tộc: <strong className="text-slate-900">{sObj?.ethnicity || "Chưa cập nhật"}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-50 ring-1 ring-slate-200">
                Mức miễn giảm áp dụng:{" "}
                <strong className="font-mono text-emerald-700">{policyAnalysis.exemptionRate}%</strong>
              </span>
              {policyAnalysis.monthlyStipend > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 font-semibold">
                  Hỗ trợ sinh hoạt phí NĐ 116: {formatVnd(policyAnalysis.monthlyStipend)}/tháng
                </span>
              )}
            </div>
          </div>

          {/* Financial KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-slate-900/5">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Học phí gốc ({currentSemName})</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1.5 text-right">
                {formatVnd(computedGrossTuition)}
              </div>
            </div>
            <div className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-slate-900/5">
              <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Được miễn giảm chính sách</div>
              <div className="text-xl font-bold font-mono tabular-nums text-emerald-600 mt-1.5 text-right">
                - {formatVnd(discountAmount)}
              </div>
            </div>
            <div className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-slate-900/5">
              <div className="text-xs font-semibold uppercase tracking-wider text-blue-700">Đã nộp vào tài khoản trường</div>
              <div className="text-xl font-bold font-mono tabular-nums text-blue-700 mt-1.5 text-right">
                {formatVnd(paidTuition)}
              </div>
            </div>
            <div className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-slate-900/5">
              <div className="text-xs font-semibold uppercase tracking-wider text-rose-700">Số dư học phí còn phải nộp</div>
              <div className={`text-xl font-bold font-mono tabular-nums mt-1.5 text-right ${debtTuition > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                {formatVnd(debtTuition)}
              </div>
            </div>
          </div>

          {/* Payment QR + Enrolled Course Fee Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Course Fee Table */}
            <div className="lg:col-span-7 bg-white rounded-2xl p-5 sm:p-6 shadow-sm ring-1 ring-slate-900/5 space-y-4">
              <h3 className="text-base font-bold text-slate-900">
                Bảng kê Học phần tính Học phí ({currentSemName})
              </h3>

              {mySemesterEnrollments.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 rounded-xl text-xs text-slate-500 space-y-1.5">
                  <AlertTriangle className="w-6 h-6 text-amber-500 mx-auto" />
                  <div className="font-semibold text-slate-700">
                    Chưa có học phần đăng ký tín chỉ mới trong {currentSemName}
                  </div>
                  <p>Số tiền ước tính phía trên đang dựa trên dữ liệu tài chính đồng bộ từ Phòng Kế hoạch - Tài chính.</p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl ring-1 ring-slate-200/80">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase tracking-wider border-b border-slate-200/80">
                        <th className="py-3 px-4">Học phần</th>
                        <th className="py-3 px-3 text-right">Tín chỉ</th>
                        <th className="py-3 px-3">Loại</th>
                        <th className="py-3 px-4 text-right">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {mySemesterEnrollments.map(en => (
                        <tr key={en.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{en.subjectName}</div>
                            <div className="font-mono text-slate-500">{en.subjectCode}</div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-800">
                            {en.credits}
                          </td>
                          <td className="py-3 px-3">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                              {en.enrollmentType === "HOC_LAI"
                                ? "Học lại"
                                : en.enrollmentType === "CAI_THIEN"
                                ? "Cải thiện"
                                : "Học mới"}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {formatVnd(en.credits * unitCreditPrice)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Dynamic VietQR Payment Card */}
            <div className="lg:col-span-5 bg-white rounded-2xl p-5 sm:p-6 shadow-sm ring-1 ring-slate-900/5 space-y-4">
              <div className="flex items-center gap-2">
                <Landmark className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Thanh toán không dùng tiền mặt (VietQR)
                </h3>
              </div>

              {debtTuition === 0 ? (
                <div className="p-6 rounded-2xl bg-emerald-50/80 ring-1 ring-emerald-200 text-center space-y-2">
                  <ShieldCheck className="w-10 h-10 text-emerald-600 mx-auto" />
                  <div className="text-sm font-bold text-emerald-900">
                    Bạn đã hoàn thành nghĩa vụ học phí kỳ này!
                  </div>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    Số dư công nợ hiện tại là <strong>0 đ</strong> (hoặc được miễn 100% theo chính sách Nhà nước).
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-slate-50 ring-1 ring-slate-200/80">
                    {qrUrl ? (
                      <img src={qrUrl} alt="Mã VietQR thanh toán học phí" className="w-44 h-44 rounded-xl bg-white p-2 shadow-xs" />
                    ) : (
                      <div className="w-44 h-44 flex items-center justify-center text-slate-400">
                        <QrCode className="w-10 h-10" />
                      </div>
                    )}
                    <span className="mt-2 text-xs font-semibold text-slate-700">
                      Quét bằng ứng dụng Ngân hàng (BIDV / VietQR)
                    </span>
                  </div>

                  <div className="space-y-2 text-xs bg-slate-50 rounded-xl p-4 ring-1 ring-slate-900/5">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Ngân hàng thụ hưởng:</span>
                      <strong className="text-slate-900">BIDV Chi nhánh Hà Giang</strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Số tài khoản:</span>
                      <strong className="font-mono text-slate-900">34510000886688</strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Chủ tài khoản:</span>
                      <strong className="text-slate-900 text-right">Phân hiệu ĐHTN tại tỉnh Hà Giang</strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Số tiền cần chuyển:</span>
                      <strong className="font-mono font-bold text-rose-600 tabular-nums">{formatVnd(debtTuition)}</strong>
                    </div>
                    <div className="pt-2 border-t border-slate-200">
                      <span className="text-slate-500 block mb-1">Nội dung chuyển khoản bắt buộc:</span>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 px-2.5 py-2 rounded-lg bg-white ring-1 ring-slate-200 font-mono text-xs text-slate-900 break-all">
                          {transferContent}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopyTransfer}
                          className="min-h-[40px] px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          {copiedTransfer ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                          <span>{copiedTransfer ? "Đã chép" : "Chép"}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
