import React, { useState, useMemo, useEffect } from "react";
import QRCode from "qrcode";
import {
  FileText,
  Send,
  Clock,
  CheckCircle2,
  XCircle,
  Printer,
  Search,
  Filter,
  ShieldCheck,
  QrCode,
  FileSignature,
  AlertCircle,
  Trash2,
  X,
  Building2,
  GraduationCap,
  Landmark,
  CreditCard,
  CalendarOff,
  FileBadge,
  ClipboardList
} from "lucide-react";
import { useUniHub, normalizeClassId } from "../state";
import {
  ServiceRequestStatus,
  ServiceRequestType,
  StudentServiceRequest,
  UserRole
} from "../types";
import { notifyToast, requestConfirm } from "./UiFeedback";
import { formatFacultyName } from "../utils/studentCard";

interface ServiceCatalogItem {
  type: ServiceRequestType;
  title: string;
  shortDesc: string;
  slaDays: number;
  department: string;
  icon: React.ReactNode;
  formCode: string;
  placeholderReason: string;
  extraFieldLabel?: string;
  extraFieldPlaceholder?: string;
}

const SERVICE_CATALOG: ServiceCatalogItem[] = [
  {
    type: "XAC_NHAN_SINH_VIEN",
    title: "Giấy xác nhận đang là Sinh viên",
    shortDesc: "Xác nhận sinh viên đang theo học chính quy (tạm hoãn NVQS, giảm trừ gia cảnh, thẻ ngân hàng...).",
    slaDays: 2,
    department: "Phòng Đào tạo & CTHSSV",
    icon: <GraduationCap className="w-5 h-5" />,
    formCode: "BM-01/CTHSSV",
    placeholderReason: "VD: Bổ sung hồ sơ tạm hoãn nghĩa vụ quân sự tại địa phương / giảm trừ gia cảnh...",
    extraFieldLabel: "Nơi nhận giấy xác nhận",
    extraFieldPlaceholder: "VD: Ban Chỉ huy Quân sự xã/phường hoặc UBND..."
  },
  {
    type: "VAY_VON_NHCSXH",
    title: "Giấy xác nhận vay vốn NHCSXH",
    shortDesc: "Mẫu 01/TDSV xác nhận sinh viên thuộc đối tượng vay vốn ưu đãi tại Ngân hàng Chính sách Xã hội.",
    slaDays: 2,
    department: "Phòng Đào tạo & CTHSSV",
    icon: <Landmark className="w-5 h-5" />,
    formCode: "Mẫu 01/TDSV",
    placeholderReason: "VD: Vay vốn học tập kỳ I năm học 2026-2027 tại NHCSXH huyện/thành phố...",
    extraFieldLabel: "Chi nhánh NHCSXH địa phương",
    extraFieldPlaceholder: "VD: Phòng Giao dịch NHCSXH huyện Vị Xuyên, tỉnh Hà Giang"
  },
  {
    type: "UU_DAI_GIAO_DUC",
    title: "Giấy xác nhận ưu đãi giáo dục / Miễn giảm học phí",
    shortDesc: "Xác nhận hưởng chính sách theo Nghị định 81/2021/NĐ-CP, Nghị định 97/2023 và Nghị định 116 Sư phạm.",
    slaDays: 3,
    department: "Phòng Đào tạo & Tài vụ",
    icon: <ShieldCheck className="w-5 h-5" />,
    formCode: "BM-03/NĐ81",
    placeholderReason: "VD: Đề nghị xác nhận sinh viên dân tộc thiểu số vùng ĐBKK / sinh viên Sư phạm theo NĐ 116...",
    extraFieldLabel: "Đối tượng chính sách cụ thể",
    extraFieldPlaceholder: "VD: Dân tộc thiểu số hộ nghèo/cận nghèo, xã khu vực III..."
  },
  {
    type: "NGHI_HOC_CO_PHEP",
    title: "Đơn xin nghỉ học có phép",
    shortDesc: "Xin phép nghỉ học có lý do chính đáng (ốm đau, việc gia đình) gửi CVHT & Giảng viên học phần.",
    slaDays: 1,
    department: "Cố vấn học tập & Khoa",
    icon: <CalendarOff className="w-5 h-5" />,
    formCode: "BM-04/ĐT",
    placeholderReason: "VD: Nghỉ điều trị y tế tại bệnh viện đa khoa tỉnh (có giấy xác nhận khám bệnh)...",
    extraFieldLabel: "Thời gian xin nghỉ (Từ ngày - Đến ngày)",
    extraFieldPlaceholder: "VD: Từ 12/10/2026 đến 15/10/2026"
  },
  {
    type: "HOAN_THI_BO_SUNG",
    title: "Đơn xin hoãn thi / Thi bổ sung",
    shortDesc: "Đề nghị hoãn thi kết thúc học phần và bố trí lịch thi bổ sung theo Quy chế đào tạo tín chỉ.",
    slaDays: 2,
    department: "Phòng Đào tạo & Khảo thí",
    icon: <Clock className="w-5 h-5" />,
    formCode: "BM-05/KT",
    placeholderReason: "VD: Trùng lịch thi hoặc ốm đột xuất vào ngày thi học phần...",
    extraFieldLabel: "Mã & Tên học phần xin hoãn thi",
    extraFieldPlaceholder: "VD: INT204 - Cơ sở dữ liệu (ngày thi 20/12/2026)"
  },
  {
    type: "BAO_LUU_KET_QUA",
    title: "Đơn xin nghỉ học tạm thời / Bảo lưu kết quả",
    shortDesc: "Đề nghị tạm dừng tiến độ học tập và bảo lưu các tín chỉ đã tích lũy theo quy định.",
    slaDays: 5,
    department: "Phòng Đào tạo & Ban Giám đốc",
    icon: <FileSignature className="w-5 h-5" />,
    formCode: "BM-06/ĐT",
    placeholderReason: "VD: Lý do sức khỏe hoặc hoàn cảnh gia đình cần nghỉ học tạm thời 01 học kỳ...",
    extraFieldLabel: "Thời gian dự kiến bảo lưu",
    extraFieldPlaceholder: "VD: 01 học kỳ (HK I năm học 2026-2027)"
  },
  {
    type: "CAP_LAI_THE_SV",
    title: "Đơn xin cấp lại Thẻ Sinh viên",
    shortDesc: "Cấp lại thẻ sinh viên do bị mất, hỏng chip hoặc cập nhật thông tin cá nhân.",
    slaDays: 5,
    department: "Phòng CTHSSV",
    icon: <CreditCard className="w-5 h-5" />,
    formCode: "BM-07/CTHSSV",
    placeholderReason: "VD: Mất thẻ sinh viên trong quá trình di chuyển, cam kết bảo quản thẻ mới...",
    extraFieldLabel: "Trạng thái thẻ cũ",
    extraFieldPlaceholder: "VD: Bị mất / Bị gãy hỏng"
  },
  {
    type: "CAP_BANG_DIEM",
    title: "Đơn đề nghị cấp Bảng điểm học tập chính thức",
    shortDesc: "Cấp bản sao bảng điểm học kỳ hoặc toàn khóa có dấu xác nhận của Phân hiệu (tiếng Việt / song ngữ).",
    slaDays: 3,
    department: "Phòng Đào tạo",
    icon: <FileBadge className="w-5 h-5" />,
    formCode: "BM-08/ĐT",
    placeholderReason: "VD: Nộp hồ sơ xin học bổng / thực tập sư phạm / tuyển dụng...",
    extraFieldLabel: "Số bản & Loại bảng điểm",
    extraFieldPlaceholder: "VD: 02 bản tiếng Việt (HK I 2025-2026 đến nay)"
  }
];

const STATUS_META: Record<
  ServiceRequestStatus,
  { label: string; badgeCls: string; stepIndex: number }
> = {
  SUBMITTED: {
    label: "Đã tiếp nhận",
    badgeCls: "bg-sky-50 text-sky-700 ring-1 ring-sky-600/20",
    stepIndex: 0
  },
  PROCESSING: {
    label: "Đang xử lý",
    badgeCls: "bg-amber-50 text-amber-800 ring-1 ring-amber-600/20",
    stepIndex: 1
  },
  APPROVED: {
    label: "Đã phê duyệt",
    badgeCls: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-600/20",
    stepIndex: 2
  },
  COMPLETED: {
    label: "Đã trả kết quả",
    badgeCls: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20",
    stepIndex: 3
  },
  REJECTED: {
    label: "Từ chối / Yêu cầu bổ sung",
    badgeCls: "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20",
    stepIndex: -1
  }
};

const STEP_LABELS = ["1. Tiếp nhận", "2. Thẩm định", "3. Ký duyệt", "4. Trả kết quả"];

export const OneStopServicesView: React.FC = () => {
  const {
    currentUser,
    students,
    selectedSemesterId,
    serviceRequests,
    submitServiceRequest,
    updateServiceRequestStatus,
    cancelServiceRequest
  } = useUniHub();

  const isStaff = Boolean(
    currentUser &&
      [UserRole.ADMIN, UserRole.TRAINING_DEPT, UserRole.FACULTY, UserRole.ADVISER].includes(
        currentUser.role
      )
  );

  // Student info auto-fill
  const currentStudent = useMemo(() => {
    if (!currentUser || isStaff) return null;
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
  }, [students, currentUser, isStaff]);

  const studentId = currentStudent?.id || currentUser?.targetId || currentUser?.username || "";
  const studentName = currentStudent?.name || currentUser?.name || "Sinh viên";
  const studentClassId = currentStudent?.classId || "Chưa phân lớp";
  const studentFacultyId = currentStudent?.facultyId || "";

  // Student tab state
  const [selectedServiceType, setSelectedServiceType] = useState<ServiceRequestType>("XAC_NHAN_SINH_VIEN");
  const [reason, setReason] = useState<string>("");
  const [extraInfo, setExtraInfo] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Staff filter state
  const [statusFilter, setStatusFilter] = useState<"ALL" | ServiceRequestStatus>("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | ServiceRequestType>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [noteByRequestId, setNoteByRequestId] = useState<Record<string, string>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Printable Administrative Form Modal (NĐ 30/2020 + QR Code)
  const [previewReq, setPreviewReq] = useState<StudentServiceRequest | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  useEffect(() => {
    if (!previewReq) {
      setQrDataUrl("");
      return;
    }
    const verifyPayload = `UNIHUBHG-TNU|${previewReq.ticketCode}|${previewReq.verificationCode}|${previewReq.studentId}|${previewReq.type}|${previewReq.status}`;
    QRCode.toDataURL(verifyPayload, { width: 140, margin: 1 })
      .then(url => setQrDataUrl(url))
      .catch(() => setQrDataUrl(""));
  }, [previewReq]);

  const selectedCatalog = useMemo(
    () => SERVICE_CATALOG.find(item => item.type === selectedServiceType) || SERVICE_CATALOG[0],
    [selectedServiceType]
  );

  // Scoped requests by role
  const scopedRequests = useMemo(() => {
    if (!currentUser) return [];
    if (!isStaff) {
      return serviceRequests.filter(r => r.studentId.toLowerCase() === studentId.toLowerCase());
    }
    if (currentUser.role === UserRole.ADVISER && currentUser.targetId) {
      const targetNorm = normalizeClassId(currentUser.targetId);
      return serviceRequests.filter(r => normalizeClassId(r.classId) === targetNorm);
    }
    if (currentUser.role === UserRole.FACULTY && currentUser.targetId) {
      const targetFac = currentUser.targetId.toLowerCase();
      return serviceRequests.filter(
        r => (r.facultyId || "").toLowerCase() === targetFac || !r.facultyId
      );
    }
    return serviceRequests;
  }, [serviceRequests, currentUser, isStaff, studentId]);

  const filteredRequests = useMemo(() => {
    return scopedRequests.filter(r => {
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (typeFilter !== "ALL" && r.type !== typeFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const match =
          r.ticketCode.toLowerCase().includes(q) ||
          r.studentId.toLowerCase().includes(q) ||
          r.studentName.toLowerCase().includes(q) ||
          r.classId.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [scopedRequests, statusFilter, typeFilter, searchQuery]);

  const stats = useMemo(() => {
    return {
      total: scopedRequests.length,
      pending: scopedRequests.filter(r => r.status === "SUBMITTED" || r.status === "PROCESSING").length,
      completed: scopedRequests.filter(r => r.status === "APPROVED" || r.status === "COMPLETED").length,
      rejected: scopedRequests.filter(r => r.status === "REJECTED").length
    };
  }, [scopedRequests]);

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId) {
      notifyToast("Không xác định được mã sinh viên hiện tại.", "error");
      return;
    }
    if (!reason.trim()) {
      notifyToast("Vui lòng nhập mục đích / lý do đề nghị cấp giấy tờ.", "warning");
      return;
    }
    try {
      setSubmitting(true);
      const dueDateObj = new Date(Date.now() + selectedCatalog.slaDays * 86400000);
      const dueDate = dueDateObj.toISOString().split("T")[0];
      const created = await submitServiceRequest({
        type: selectedCatalog.type,
        title: selectedCatalog.title,
        studentId,
        studentName,
        classId: studentClassId,
        facultyId: studentFacultyId,
        semesterId: selectedSemesterId,
        reason: reason.trim(),
        extraDetails: extraInfo.trim()
          ? { [selectedCatalog.extraFieldLabel || "Thông tin bổ sung"]: extraInfo.trim() }
          : undefined,
        slaDays: selectedCatalog.slaDays,
        dueDate
      });
      setReason("");
      setExtraInfo("");
      notifyToast(
        `Đã nộp hồ sơ ${created.ticketCode} thành công! Hạn trả kết quả SLA: ${dueDate}.`,
        "success"
      );
    } catch (err: any) {
      notifyToast("Lỗi khi gửi hồ sơ hành chính: " + (err?.message || err), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStaffTransition = async (req: StudentServiceRequest, nextStatus: ServiceRequestStatus) => {
    const note = noteByRequestId[req.id]?.trim() || req.handlerNote || "";
    if (nextStatus === "REJECTED" && !note) {
      notifyToast("Vui lòng nhập lý do từ chối hoặc yêu cầu bổ sung hồ sơ vào ô phản hồi.", "warning");
      return;
    }
    try {
      setProcessingId(req.id);
      await updateServiceRequestStatus(req.id, nextStatus, note || undefined);
      notifyToast(
        `Đã cập nhật hồ sơ ${req.ticketCode} sang trạng thái "${STATUS_META[nextStatus].label}".`,
        "success"
      );
    } catch (err: any) {
      notifyToast("Lỗi cập nhật trạng thái hồ sơ: " + (err?.message || err), "error");
    } finally {
      setProcessingId(null);
    }
  };

  const handleCancelMyRequest = async (req: StudentServiceRequest) => {
    const ok = await requestConfirm(`Xác nhận hủy hồ sơ "${req.title}" (${req.ticketCode})?`);
    if (!ok) return;
    try {
      setProcessingId(req.id);
      await cancelServiceRequest(req.id);
      notifyToast(`Đã hủy hồ sơ ${req.ticketCode}.`, "info");
    } catch (err: any) {
      notifyToast("Lỗi hủy hồ sơ: " + (err?.message || err), "error");
    } finally {
      setProcessingId(null);
    }
  };

  const previewStudentObj = useMemo(() => {
    if (!previewReq) return null;
    return students.find(s => s.id.toLowerCase() === previewReq.studentId.toLowerCase()) || null;
  }, [previewReq, students]);

  return (
    <div className="space-y-6 pb-12 font-sans">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl p-6 shadow-sm ring-1 ring-slate-900/5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold uppercase tracking-wider">
            <Building2 className="w-3.5 h-3.5" />
            <span>Dịch vụ Công Trực tuyến • Chuẩn NĐ 30/2020/NĐ-CP</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 leading-tight">
            {isStaff
              ? "Bộ phận Một cửa Hành chính Sinh viên (Xử lý Hồ sơ)"
              : "Cổng Một cửa Hành chính Sinh viên Trực tuyến"}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
            {isStaff
              ? "Tiếp nhận, thẩm định, ký duyệt và trả kết quả trực tuyến các loại giấy xác nhận, đơn từ học vụ theo đúng cam kết thời hạn SLA."
              : "Đăng ký trực tuyến 8 loại giấy tờ hành chính sinh viên với dữ liệu tự động điền từ hồ sơ gốc, theo dõi 4 bước xử lý và in biểu mẫu kèm mã QR xác thực."}
          </p>
        </div>

        {/* KPI Pills */}
        <div className="grid grid-cols-3 gap-3 shrink-0">
          <div className="bg-slate-50 rounded-xl px-4 py-3 ring-1 ring-slate-900/5 text-right">
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Tổng hồ sơ</div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">{stats.total}</div>
          </div>
          <div className="bg-amber-50/70 rounded-xl px-4 py-3 ring-1 ring-amber-600/15 text-right">
            <div className="text-xs font-semibold text-amber-800 uppercase tracking-wider">Đang xử lý</div>
            <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-0.5">{stats.pending}</div>
          </div>
          <div className="bg-emerald-50/70 rounded-xl px-4 py-3 ring-1 ring-emerald-600/15 text-right">
            <div className="text-xs font-semibold text-emerald-800 uppercase tracking-wider">Hoàn tất</div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">{stats.completed}</div>
          </div>
        </div>
      </div>

      {/* STUDENT MODE: 8 E-Forms Picker + Auto-filled Request Submission */}
      {!isStaff && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left: 8 Service Cards */}
          <div className="xl:col-span-7 bg-white rounded-2xl p-5 sm:p-6 shadow-sm ring-1 ring-slate-900/5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 leading-tight">
                  1. Chọn loại thủ tục / biểu mẫu hành chính
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tất cả biểu mẫu đều có mã QR chống giả mạo và mốc cam kết trả kết quả (SLA).
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold font-mono tabular-nums">
                8 thủ tục
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SERVICE_CATALOG.map(item => {
                const active = item.type === selectedServiceType;
                return (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => setSelectedServiceType(item.type)}
                    className={`min-h-[44px] text-left p-4 rounded-xl transition-all cursor-pointer flex items-start gap-3 focus:outline-none focus:ring-2 focus:ring-blue-500 active:scale-[0.99] ${
                      active
                        ? "bg-blue-50/80 ring-2 ring-blue-600 shadow-sm"
                        : "bg-slate-50/70 hover:bg-white ring-1 ring-slate-900/5 hover:ring-slate-300"
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        active ? "bg-blue-600 text-white" : "bg-white text-blue-600 ring-1 ring-slate-200"
                      }`}
                    >
                      {item.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900 leading-snug">{item.title}</div>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                        {item.shortDesc}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        <span className="px-2 py-0.5 rounded bg-white text-slate-700 ring-1 ring-slate-200 text-xs font-mono font-semibold">
                          {item.formCode}
                        </span>
                        <span className="text-xs font-semibold text-blue-700">
                          SLA: {item.slaDays} ngày làm việc
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Auto-filled Submission Form */}
          <form
            onSubmit={handleCreateRequest}
            className="xl:col-span-5 bg-white rounded-2xl p-5 sm:p-6 shadow-sm ring-1 ring-slate-900/5 space-y-4 flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                  2. Biểu mẫu điện tử tự động điền
                </span>
                <h2 className="text-base font-bold text-slate-900 mt-0.5 leading-tight">
                  {selectedCatalog.title}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Đơn vị tiếp nhận: <strong className="text-slate-700">{selectedCatalog.department}</strong> • Thời hạn trả:{" "}
                  <strong className="font-mono text-blue-700">{selectedCatalog.slaDays} ngày</strong>
                </p>
              </div>

              {/* Auto-filled Student Read-only Summary */}
              <div className="bg-slate-50 rounded-xl p-4 ring-1 ring-slate-900/5 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">Họ và tên</span>
                  <strong className="text-slate-900 font-semibold">{studentName}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Mã sinh viên</span>
                  <strong className="font-mono text-slate-900 font-semibold">{studentId}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Lớp hành chính</span>
                  <strong className="text-slate-900 font-semibold">{studentClassId}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Ngày sinh / CCCD</span>
                  <strong className="font-mono text-slate-900 font-semibold">
                    {currentStudent?.dob || "—"} {currentStudent?.idCard ? `• ${currentStudent.idCard}` : ""}
                  </strong>
                </div>
              </div>

              {selectedCatalog.extraFieldLabel && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    {selectedCatalog.extraFieldLabel}
                  </label>
                  <input
                    type="text"
                    value={extraInfo}
                    onChange={e => setExtraInfo(e.target.value)}
                    placeholder={selectedCatalog.extraFieldPlaceholder}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Mục đích / Lý do đề nghị (*)
                </label>
                <textarea
                  required
                  rows={3}
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  placeholder={selectedCatalog.placeholderReason}
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 leading-relaxed"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-500">
                Mã xác thực QR sẽ được sinh tự động khi nộp.
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm shadow-blue-600/20 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 active:scale-[0.98] disabled:opacity-50 transition-all inline-flex items-center gap-2 cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? "Đang nộp hồ sơ..." : "Nộp hồ sơ trực tuyến"}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REQUESTS LIST & WORKFLOW TRACKING (BOTH STUDENT & STAFF) */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm ring-1 ring-slate-900/5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 leading-tight">
                {isStaff ? "Hàng đợi Hồ sơ Một cửa cần xử lý" : "Lịch sử Hồ sơ đã nộp & Tiến độ trả kết quả"}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Hiển thị {filteredRequests.length} / {scopedRequests.length} hồ sơ trực tuyến.
              </p>
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Tìm mã phiếu, MSSV, họ tên..."
                className="min-h-[44px] pl-9 pr-3 py-2 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 w-52"
              />
            </div>

            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as any)}
              className="min-h-[44px] px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="SUBMITTED">Đã tiếp nhận</option>
              <option value="PROCESSING">Đang xử lý</option>
              <option value="APPROVED">Đã phê duyệt</option>
              <option value="COMPLETED">Đã trả kết quả</option>
              <option value="REJECTED">Từ chối / Bổ sung</option>
            </select>

            <select
              value={typeFilter}
              onChange={e => setTypeFilter(e.target.value as any)}
              className="min-h-[44px] px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            >
              <option value="ALL">Tất cả thủ tục</option>
              {SERVICE_CATALOG.map(c => (
                <option key={c.type} value={c.type}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredRequests.length === 0 ? (
          <div className="py-12 px-4 text-center rounded-2xl bg-slate-50/70 ring-1 ring-slate-900/5 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-white ring-1 ring-slate-200 flex items-center justify-center mx-auto text-slate-400">
              <FileText className="w-6 h-6" />
            </div>
            <div className="text-sm font-semibold text-slate-800">
              {isStaff ? "Chưa có hồ sơ hành chính nào khớp bộ lọc" : "Bạn chưa nộp hồ sơ hành chính nào"}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              {isStaff
                ? "Khi sinh viên gửi yêu cầu cấp giấy xác nhận, vay vốn hoặc đơn từ học vụ, hồ sơ sẽ hiển thị trực tiếp tại đây."
                : "Hãy chọn một trong 8 thủ tục ở danh mục phía trên để tạo biểu mẫu điện tử tự động điền và nhận lịch hẹn trả kết quả."}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredRequests.map(req => {
              const meta = STATUS_META[req.status];
              const isOverdue =
                (req.status === "SUBMITTED" || req.status === "PROCESSING") &&
                new Date(req.dueDate).getTime() < Date.now();
              return (
                <div
                  key={req.id}
                  className="p-4 sm:p-5 rounded-2xl bg-slate-50/60 ring-1 ring-slate-900/5 space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-lg bg-slate-900 text-white">
                          {req.ticketCode}
                        </span>
                        <h3 className="text-sm font-bold text-slate-900">{req.title}</h3>
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${meta.badgeCls}`}>
                          {meta.label}
                        </span>
                        {isOverdue && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700 inline-flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5" /> Quá hạn SLA
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                        <span>
                          Sinh viên: <strong className="text-slate-900">{req.studentName}</strong> ({req.studentId} • {req.classId})
                        </span>
                        <span>
                          Nộp lúc:{" "}
                          <strong className="font-mono text-slate-800">
                            {new Date(req.submittedAt).toLocaleString("vi-VN", { hour12: false })}
                          </strong>
                        </span>
                        <span>
                          Hẹn trả SLA: <strong className="font-mono text-blue-700">{req.dueDate}</strong>
                        </span>
                      </div>

                      <p className="text-xs text-slate-700 bg-white rounded-xl p-3 ring-1 ring-slate-900/5 leading-relaxed">
                        <strong className="text-slate-900">Nội dung đề nghị:</strong> {req.reason}
                        {req.extraDetails &&
                          Object.entries(req.extraDetails).map(([k, v]) => (
                            <span key={k} className="block mt-1 text-slate-600">
                              • {k}: <strong className="text-slate-800">{v}</strong>
                            </span>
                          ))}
                      </p>

                      {req.handlerNote && (
                        <div className="text-xs bg-blue-50/70 text-blue-900 rounded-xl p-3 ring-1 ring-blue-600/15">
                          <strong className="text-blue-800">Phản hồi từ cán bộ ({req.handledBy || "Bộ phận Một cửa"}):</strong>{" "}
                          {req.handlerNote}
                        </div>
                      )}
                    </div>

                    {/* Action buttons */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewReq(req)}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-white ring-1 ring-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 active:scale-[0.98] transition-all inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-4 h-4 text-blue-600" />
                        <span>Xem &amp; In biểu mẫu QR</span>
                      </button>

                      {!isStaff && req.status === "SUBMITTED" && (
                        <button
                          type="button"
                          disabled={processingId === req.id}
                          onClick={() => handleCancelMyRequest(req)}
                          className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-white ring-1 ring-rose-200 hover:bg-rose-50 transition-all inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>Hủy phiếu</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 4-Step Progress Tracker */}
                  {req.status !== "REJECTED" && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {STEP_LABELS.map((label, idx) => {
                        const completed = meta.stepIndex >= idx;
                        return (
                          <div
                            key={label}
                            className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
                              completed
                                ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                                : "bg-white text-slate-400 ring-1 ring-slate-200/80"
                            }`}
                          >
                            <CheckCircle2
                              className={`w-4 h-4 shrink-0 ${completed ? "text-emerald-600" : "text-slate-300"}`}
                            />
                            <span className="truncate">{label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Staff Processing Controls */}
                  {isStaff && req.status !== "COMPLETED" && (
                    <div className="pt-3 border-t border-slate-200/80 flex flex-col md:flex-row md:items-center gap-2.5">
                      <input
                        type="text"
                        value={noteByRequestId[req.id] ?? req.handlerNote ?? ""}
                        onChange={e =>
                          setNoteByRequestId(prev => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder="Nhập ghi chú xử lý / hẹn giờ lấy bản dấu đỏ / lý do bổ sung..."
                        className="flex-1 min-h-[44px] px-3.5 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        {req.status === "SUBMITTED" && (
                          <button
                            type="button"
                            disabled={processingId === req.id}
                            onClick={() => handleStaffTransition(req, "PROCESSING")}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-all cursor-pointer active:scale-[0.98]"
                          >
                            Tiếp nhận xử lý
                          </button>
                        )}
                        {(req.status === "SUBMITTED" || req.status === "PROCESSING") && (
                          <button
                            type="button"
                            disabled={processingId === req.id}
                            onClick={() => handleStaffTransition(req, "APPROVED")}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-all cursor-pointer active:scale-[0.98]"
                          >
                            Ký phê duyệt
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={processingId === req.id}
                          onClick={() => handleStaffTransition(req, "COMPLETED")}
                          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-all cursor-pointer active:scale-[0.98]"
                        >
                          Hoàn tất &amp; Trả kết quả
                        </button>
                        {req.status !== "REJECTED" && (
                          <button
                            type="button"
                            disabled={processingId === req.id}
                            onClick={() => handleStaffTransition(req, "REJECTED")}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white ring-1 ring-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-semibold transition-all cursor-pointer active:scale-[0.98]"
                          >
                            Từ chối / Bổ sung
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* PRINTABLE ADMINISTRATIVE FORM MODAL (NĐ 30/2020 + VERIFICATION QR) */}
      {previewReq && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl ring-1 ring-slate-900/10 overflow-hidden my-auto">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between print:hidden">
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 text-blue-600" />
                <span className="text-sm font-bold text-slate-900">
                  Biểu mẫu Hành chính Chuẩn NĐ 30 — {previewReq.ticketCode}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>In / Lưu PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewReq(null)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Official A4 Document Preview */}
            <div className="p-8 sm:p-10 space-y-6 text-slate-900 text-sm leading-relaxed">
              <div className="grid grid-cols-2 gap-4 text-center text-xs">
                <div>
                  <div className="font-semibold uppercase">ĐẠI HỌC THÁI NGUYÊN</div>
                  <div className="font-bold uppercase">PHÂN HIỆU ĐHTN TẠI TỈNH HÀ GIANG</div>
                  <div className="w-24 h-0.5 bg-slate-800 mx-auto mt-1" />
                  <div className="mt-2 font-mono text-slate-600">Số phiếu: {previewReq.ticketCode}</div>
                </div>
                <div>
                  <div className="font-bold uppercase">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                  <div className="font-semibold">Độc lập - Tự do - Hạnh phúc</div>
                  <div className="w-28 h-0.5 bg-slate-800 mx-auto mt-1" />
                  <div className="mt-2 italic text-slate-600">
                    Hà Giang, ngày {new Date(previewReq.submittedAt).toLocaleDateString("vi-VN")}
                  </div>
                </div>
              </div>

              <div className="text-center space-y-1 pt-2">
                <h2 className="text-lg font-bold uppercase tracking-wide">{previewReq.title}</h2>
                <div className="text-xs text-slate-500">
                  Trạng thái hồ sơ: <strong className="text-slate-900">{STATUS_META[previewReq.status].label}</strong>
                </div>
              </div>

              <div className="space-y-2.5 text-sm">
                <p>
                  <strong>Kính gửi:</strong> Ban Giám đốc &amp; Phòng Đào tạo – CTHSSV Phân hiệu Đại học Thái Nguyên tại tỉnh Hà Giang.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-50 p-4 rounded-xl ring-1 ring-slate-200/80 text-xs">
                  <div>Họ và tên sinh viên: <strong className="uppercase">{previewReq.studentName}</strong></div>
                  <div>Mã sinh viên: <strong className="font-mono">{previewReq.studentId}</strong></div>
                  <div>Ngày sinh: <strong>{previewStudentObj?.dob || "—"}</strong></div>
                  <div>Số CCCD: <strong className="font-mono">{previewStudentObj?.idCard || "—"}</strong></div>
                  <div>Lớp hành chính: <strong>{previewReq.classId}</strong></div>
                  <div>Khoa / Ngành: <strong>{previewStudentObj?.trainingMajor || formatFacultyName(previewReq.facultyId)}</strong></div>
                </div>
                <p>
                  <strong>Nội dung đề nghị:</strong> {previewReq.reason}
                </p>
                {previewReq.extraDetails &&
                  Object.entries(previewReq.extraDetails).map(([k, v]) => (
                    <p key={k}>
                      <strong>{k}:</strong> {v}
                    </p>
                  ))}
                {previewReq.handlerNote && (
                  <p className="p-3 rounded-xl bg-emerald-50 text-emerald-900 text-xs ring-1 ring-emerald-200">
                    <strong>Ý kiến xác nhận của nhà trường:</strong> {previewReq.handlerNote}
                  </p>
                )}
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-end justify-between gap-4">
                <div className="flex items-center gap-3">
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt="Mã QR xác thực hồ sơ"
                      className="w-24 h-24 rounded-lg ring-1 ring-slate-200 p-1 bg-white"
                    />
                  )}
                  <div className="text-xs text-slate-600 space-y-0.5">
                    <div className="font-semibold text-slate-900">Mã QR xác thực điện tử</div>
                    <div className="font-mono text-slate-800">{previewReq.verificationCode}</div>
                    <div>Tra cứu xác thực tại UniHubHG-TNU</div>
                  </div>
                </div>

                <div className="text-center text-xs space-y-12 pr-4">
                  <div>
                    <div className="font-bold uppercase">XÁC NHẬN CỦA PHÂN HIỆU</div>
                    <div className="italic text-slate-500">(Ký, ghi rõ họ tên &amp; đóng dấu)</div>
                  </div>
                  <div className="font-semibold text-slate-800">
                    {previewReq.handledBy || "Phòng Đào tạo & CTHSSV"}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
