import React, { useState, useMemo, useRef } from "react";
import { useUniHub, normalizeClassId } from "../state";
import { 
  RegistrationPeriod, 
  CourseOffering, 
  CreditEnrollment, 
  SemesterItem, 
  UserRole 
} from "../types";
import { 
  downloadCourseOfferingsTemplate, 
  parseCourseOfferingsExcel, 
  exportCreditEnrollmentsReport 
} from "../utils/creditRegistrationExcel";
import { 
  BookOpen, 
  Plus, 
  FileSpreadsheet, 
  Download, 
  UploadCloud, 
  Search, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  Lock, 
  Unlock, 
  Trash2, 
  Edit3, 
  Users, 
  Layers, 
  Check, 
  X, 
  AlertTriangle,
  RefreshCw,
  Eye,
  Sliders,
  Settings
} from "lucide-react";
import { requestConfirm } from "./UiFeedback";

export const CreditRegistrationTrainingView: React.FC = () => {
  const {
    currentUser,
    students,
    selectedSemesterId,
    setSelectedSemesterId,
    registrationPeriods,
    courseOfferings,
    creditEnrollments,
    allSemesters,
    addCustomSemester,
    deleteCustomSemester,
    saveRegistrationPeriod,
    deleteRegistrationPeriod,
    toggleRegistrationPeriodStatus,
    saveCourseOffering,
    deleteCourseOffering,
    importCourseOfferingsExcel,
    cancelCreditEnrollment
  } = useUniHub();

  // Tab con trong màn hình Đào tạo
  const [activeSubTab, setActiveSubTab] = useState<"PERIODS" | "OFFERINGS" | "TRACKING">("TRACKING");

  // Filters
  const [classFilter, setClassFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "REGISTERED" | "NOT_REGISTERED" | "BELOW_MIN">("ALL");

  // Modal Thêm/Sửa Đợt
  const [showPeriodModal, setShowPeriodModal] = useState<boolean>(false);
  const [editingPeriod, setEditingPeriod] = useState<Partial<RegistrationPeriod> | null>(null);
  const [isCustomPeriodSemester, setIsCustomPeriodSemester] = useState<boolean>(false);
  const [customPeriodSemesterName, setCustomPeriodSemesterName] = useState<string>("");

  // Modal Quản lý Học kỳ tùy chỉnh
  const [showSemesterManagerModal, setShowSemesterManagerModal] = useState<boolean>(false);
  const [newSemesterInput, setNewSemesterInput] = useState<string>("");

  // Modal Thêm/Sửa Môn
  const [showOfferingModal, setShowOfferingModal] = useState<boolean>(false);
  const [editingOffering, setEditingOffering] = useState<Partial<CourseOffering> | null>(null);
  const [targetClassesRaw, setTargetClassesRaw] = useState<string>("");
  const [prerequisitesRaw, setPrerequisitesRaw] = useState<string>("");

  // Modal Chi tiết Đăng ký SV
  const [selectedStudentDetail, setSelectedStudentDetail] = useState<string | null>(null);

  // Loading / Feedback
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [feedbackMessage, setFeedbackMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const showFeedback = (text: string, type: "success" | "error" = "success") => {
    setFeedbackMessage({ text, type });
    setTimeout(() => setFeedbackMessage(null), 4000);
  };

  // Đợt đăng ký áp dụng cho học kỳ đang chọn
  const currentPeriod = useMemo(() => {
    return registrationPeriods.find(p => p.semesterId === selectedSemesterId) || null;
  }, [registrationPeriods, selectedSemesterId]);

  // Danh mục môn học của học kỳ đang chọn
  const semesterOfferings = useMemo(() => {
    return courseOfferings.filter(o => o.semesterId === selectedSemesterId);
  }, [courseOfferings, selectedSemesterId]);

  // Đăng ký của học kỳ đang chọn
  const semesterEnrollments = useMemo(() => {
    return creditEnrollments.filter(e => e.semesterId === selectedSemesterId && e.isActive);
  }, [creditEnrollments, selectedSemesterId]);

  // Danh sách các lớp học sinh hoạt
  const classList = useMemo(() => {
    const set = new Set<string>();
    students.forEach(s => {
      if (s.classId) set.add(normalizeClassId(s.classId));
    });
    return Array.from(set).sort();
  }, [students]);

  // Map số tín chỉ của từng SV
  const studentCreditStats = useMemo(() => {
    const map = new Map<string, { totalCredits: number; list: CreditEnrollment[] }>();
    semesterEnrollments.forEach(en => {
      const cur = map.get(en.studentId) || { totalCredits: 0, list: [] };
      cur.totalCredits += Number(en.credits) || 0;
      cur.list.push(en);
      map.set(en.studentId, cur);
    });
    return map;
  }, [semesterEnrollments]);

  // Danh sách sinh viên sau khi filter
  const filteredStudents = useMemo(() => {
    const minTC = currentPeriod?.minCreditsPerStudent || 12;
    return students.filter(s => {
      if (classFilter !== "ALL" && normalizeClassId(s.classId) !== classFilter) return false;

      const stats = studentCreditStats.get(s.id);
      const tc = stats?.totalCredits || 0;

      if (statusFilter === "REGISTERED" && tc === 0) return false;
      if (statusFilter === "NOT_REGISTERED" && tc > 0) return false;
      if (statusFilter === "BELOW_MIN" && (tc === 0 || tc >= minTC)) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = s.name.toLowerCase().includes(q);
        const matchId = s.id.toLowerCase().includes(q);
        const matchClass = s.classId.toLowerCase().includes(q);
        if (!matchName && !matchId && !matchClass) return false;
      }

      return true;
    });
  }, [students, classFilter, statusFilter, searchQuery, studentCreditStats, currentPeriod]);

  // Thống kê tổng hợp
  const totalStudentsInScope = useMemo(() => {
    if (classFilter === "ALL") return students.length;
    return students.filter(s => normalizeClassId(s.classId) === classFilter).length;
  }, [students, classFilter]);

  const registeredStudentsCount = useMemo(() => {
    return filteredStudents.filter(s => (studentCreditStats.get(s.id)?.totalCredits || 0) > 0).length;
  }, [filteredStudents, studentCreditStats]);

  const totalCreditsAccumulated = useMemo(() => {
    return filteredStudents.reduce((sum, s) => sum + (studentCreditStats.get(s.id)?.totalCredits || 0), 0);
  }, [filteredStudents, studentCreditStats]);

  // Xử lý tạo / sửa Đợt
  const handleSavePeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPeriod?.name) return;
    try {
      setActionLoading(true);
      let targetSemesterId = editingPeriod.semesterId || selectedSemesterId;
      let targetSemesterName = allSemesters.find(s => s.id === targetSemesterId)?.name;

      if (isCustomPeriodSemester && customPeriodSemesterName.trim()) {
        const created = await addCustomSemester(customPeriodSemesterName.trim());
        targetSemesterId = created.id;
        targetSemesterName = created.name;
        setSelectedSemesterId(created.id);
      }

      const payload: RegistrationPeriod = {
        id: editingPeriod.id || `REGPERIOD_${targetSemesterId}`,
        semesterId: targetSemesterId,
        semesterName: targetSemesterName,
        name: editingPeriod.name.trim(),
        startDate: editingPeriod.startDate || new Date().toISOString().split("T")[0],
        endDate: editingPeriod.endDate || new Date(Date.now() + 15 * 86400000).toISOString().split("T")[0],
        status: editingPeriod.status || "OPEN",
        maxCreditsPerStudent: Math.max(1, Number(editingPeriod.maxCreditsPerStudent) || 24),
        minCreditsPerStudent: Math.max(1, Number(editingPeriod.minCreditsPerStudent) || 12),
        instructions: editingPeriod.instructions || "Sinh viên đăng ký các học phần theo kế hoạch đào tạo của Phân hiệu.",
        createdBy: currentUser?.name || "Phòng Đào tạo",
        createdAt: editingPeriod.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      await saveRegistrationPeriod(payload);
      setShowPeriodModal(false);
      setEditingPeriod(null);
      setIsCustomPeriodSemester(false);
      setCustomPeriodSemesterName("");
      showFeedback("Đã lưu đợt đăng ký tín chỉ thành công và đồng bộ đám mây!");
    } catch (err: any) {
      showFeedback("Lỗi khi lưu đợt đăng ký: " + err.message, "error");
    } finally {
      setActionLoading(false);
    }
  };

  // Xử lý tạo / sửa Môn học
  const handleSaveOffering = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOffering?.subjectCode || !editingOffering?.subjectName) return;
    try {
      setActionLoading(true);
      const code = editingOffering.subjectCode.trim().toUpperCase();
      const payload: CourseOffering = {
        id: editingOffering.id || `OFFERING_${selectedSemesterId}_${code}`,
        periodId: currentPeriod?.id || `REGPERIOD_${selectedSemesterId}`,
        semesterId: selectedSemesterId,
        subjectCode: code,
        subjectName: editingOffering.subjectName.trim(),
        credits: Math.max(1, Number(editingOffering.credits) || 3),
        teacherName: editingOffering.teacherName?.trim() || "Chưa phân công",
        targetClasses: targetClassesRaw.trim() ? targetClassesRaw.split(",").map(c => c.trim()).filter(Boolean) : undefined,
        maxCapacity: editingOffering.maxCapacity && Number(editingOffering.maxCapacity) > 0 ? Number(editingOffering.maxCapacity) : undefined,
        prerequisites: prerequisitesRaw.trim()
          ? prerequisitesRaw.split(",").map(c => c.trim().toUpperCase()).filter(Boolean)
          : undefined,
        scheduleDayOfWeek: editingOffering.scheduleDayOfWeek ? Number(editingOffering.scheduleDayOfWeek) : undefined,
        scheduleStartPeriod: editingOffering.scheduleStartPeriod ? Number(editingOffering.scheduleStartPeriod) : undefined,
        scheduleEndPeriod: editingOffering.scheduleEndPeriod ? Number(editingOffering.scheduleEndPeriod) : undefined,
        room: editingOffering.room?.trim() || undefined,
        isActive: editingOffering.isActive !== undefined ? editingOffering.isActive : true,
        notes: editingOffering.notes?.trim() || undefined,
        createdBy: currentUser?.name || "Phòng Đào tạo",
        createdAt: editingOffering.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      await saveCourseOffering(payload);
      setShowOfferingModal(false);
      setEditingOffering(null);
      showFeedback("Đã cập nhật học phần tín chỉ thành công!");
    } catch (err: any) {
      showFeedback("Lỗi khi lưu học phần: " + err.message, "error");
    } finally {
      setActionLoading(false);
    }
  };

  // Xử lý import Excel môn học
  const handleExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setActionLoading(true);
      const parsed = await parseCourseOfferingsExcel(
        file,
        currentPeriod?.id || `REGPERIOD_${selectedSemesterId}`,
        selectedSemesterId,
        currentUser?.name || "Phòng Đào tạo"
      );
      await importCourseOfferingsExcel(parsed);
      showFeedback(`Đã nạp thành công ${parsed.length} học phần vào CSDL đám mây!`);
    } catch (err: any) {
      showFeedback("Lỗi nạp tệp Excel: " + err.message, "error");
    } finally {
      setActionLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // Xuất file báo cáo Excel
  const handleExportReport = async () => {
    const semName = allSemesters.find(s => s.id === selectedSemesterId)?.name || selectedSemesterId;
    try {
      setActionLoading(true);
      await exportCreditEnrollmentsReport({
        semesterName: semName,
        classFilter,
        students,
        enrollments: semesterEnrollments,
        minCredits: currentPeriod?.minCreditsPerStudent || 12
      });
      showFeedback("Đã xuất file Excel báo cáo chuẩn Times New Roman thành công!");
    } catch (err: any) {
      showFeedback("Lỗi khi xuất file Excel: " + err.message, "error");
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {feedbackMessage && (
        <div className={`p-4 rounded-xl flex items-center gap-3 shadow-md animate-in fade-in slide-in-from-top-3 duration-200 border ${
          feedbackMessage.type === "success" 
            ? "bg-emerald-50 text-emerald-900 border-emerald-200" 
            : "bg-rose-50 text-rose-900 border-rose-200"
        }`}>
          {feedbackMessage.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          )}
          <span className="text-sm font-medium">{feedbackMessage.text}</span>
        </div>
      )}

      {/* Header & Bộ lọc học kỳ */}
      <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold uppercase tracking-wider mb-2">
            <BookOpen className="w-3.5 h-3.5" />
            Hệ Thống Quản Trị Tín Chỉ
          </div>
          <h2 className="text-xl font-bold text-slate-900">Quản Lý Đăng Ký Học Phần Tín Chỉ</h2>
          <p className="text-slate-500 text-sm mt-0.5">
            Quản trị đợt mở đăng ký, danh mục học phần và giám sát tổng số tín chỉ sinh viên toàn Phân hiệu.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <label className="text-xs font-semibold text-slate-600 whitespace-nowrap">Học kỳ làm việc:</label>
          <select
            value={selectedSemesterId}
            onChange={(e) => setSelectedSemesterId(e.target.value)}
            className="text-sm font-semibold bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 shadow-2xs"
          >
            {allSemesters.map(sem => (
              <option key={sem.id} value={sem.id}>
                {sem.name} {sem.isCustom ? " (Tùy chỉnh)" : ""}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowSemesterManagerModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
            title="Quản lý và thêm học kỳ tùy chỉnh"
          >
            <Settings className="w-3.5 h-3.5 text-slate-500" />
            <span>Quản lý Học kỳ</span>
          </button>
        </div>
      </div>

      {/* Thanh trạng thái đợt đăng ký hiện tại (Live Status Banner) */}
      <div className={`rounded-2xl p-5 border shadow-xs transition-all ${
        currentPeriod?.status === "OPEN"
          ? "bg-gradient-to-r from-emerald-500/10 via-teal-500/5 to-transparent border-emerald-200"
          : currentPeriod?.status === "UPCOMING"
          ? "bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-transparent border-amber-200"
          : "bg-slate-50 border-slate-200"
      }`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className={`p-3 rounded-xl shrink-0 ${
              currentPeriod?.status === "OPEN"
                ? "bg-emerald-600 text-white shadow-sm shadow-emerald-600/20"
                : currentPeriod?.status === "UPCOMING"
                ? "bg-amber-500 text-white shadow-sm shadow-amber-500/20"
                : "bg-slate-400 text-white"
            }`}>
              {currentPeriod?.status === "OPEN" ? <Unlock className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-base">
                  {currentPeriod?.name || "Chưa khởi tạo đợt đăng ký tín chỉ cho học kỳ này"}
                </span>
                {currentPeriod && (
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    currentPeriod.status === "OPEN"
                      ? "bg-emerald-100 text-emerald-800"
                      : currentPeriod.status === "UPCOMING"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-slate-200 text-slate-700"
                  }`}>
                    {currentPeriod.status === "OPEN" ? "ĐANG MỞ ĐĂNG KÝ" : currentPeriod.status === "UPCOMING" ? "SẮP MỞ" : "ĐÃ ĐÓNG CỔNG"}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-1">
                {currentPeriod ? (
                  <>
                    Thời hạn: <strong className="font-medium text-slate-800">{currentPeriod.startDate}</strong> đến <strong className="font-medium text-slate-800">{currentPeriod.endDate}</strong> • Giới hạn: <strong className="text-indigo-600 font-semibold">{currentPeriod.minCreditsPerStudent} - {currentPeriod.maxCreditsPerStudent} TC</strong> / sinh viên
                  </>
                ) : (
                  "Bấm nút \"Khởi Tạo Đợt Đăng Ký\" bên dưới để mở cổng cho sinh viên đăng ký học phần."
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {currentPeriod ? (
              <>
                {currentPeriod.status === "OPEN" ? (
                  <button
                    onClick={() => toggleRegistrationPeriodStatus(currentPeriod.id, "CLOSED")}
                    disabled={actionLoading}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer active:scale-95"
                  >
                    <Lock className="w-4 h-4" />
                    Đóng Cổng Đăng Ký
                  </button>
                ) : (
                  <button
                    onClick={() => toggleRegistrationPeriodStatus(currentPeriod.id, "OPEN")}
                    disabled={actionLoading}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer active:scale-95"
                  >
                    <Unlock className="w-4 h-4" />
                    Kích Hoạt Mở Cổng
                  </button>
                )}
                <button
                  onClick={() => {
                    setEditingPeriod(currentPeriod);
                    setIsCustomPeriodSemester(false);
                    setCustomPeriodSemesterName("");
                    setShowPeriodModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Cấu hình
                </button>
              </>
            ) : (
              <button
                onClick={() => {
                  setEditingPeriod({
                    semesterId: selectedSemesterId,
                    name: `Đăng ký tín chỉ ${allSemesters.find(s => s.id === selectedSemesterId)?.name || ""}`,
                    startDate: new Date().toISOString().split("T")[0],
                    endDate: new Date(Date.now() + 15 * 86400000).toISOString().split("T")[0],
                    status: "OPEN",
                    minCreditsPerStudent: 12,
                    maxCreditsPerStudent: 24,
                    instructions: "Sinh viên lựa chọn các học phần mở trong học kỳ để tích lũy đủ số tín chỉ quy định."
                  });
                  setIsCustomPeriodSemester(false);
                  setCustomPeriodSemesterName("");
                  setShowPeriodModal(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer active:scale-95"
              >
                <Plus className="w-4 h-4" />
                Khởi Tạo Đợt Đăng Ký
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Navigation Sub-tabs */}
      <div className="flex border-b border-slate-200 gap-6">
        <button
          onClick={() => setActiveSubTab("TRACKING")}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeSubTab === "TRACKING"
              ? "border-indigo-600 text-indigo-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Users className="w-4 h-4" />
          Giám Sát & Theo Dõi Sinh Viên ({filteredStudents.length})
        </button>

        <button
          onClick={() => setActiveSubTab("OFFERINGS")}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeSubTab === "OFFERINGS"
              ? "border-indigo-600 text-indigo-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Layers className="w-4 h-4" />
          Danh Mục Học Phần Mở ({semesterOfferings.length})
        </button>

        <button
          onClick={() => setActiveSubTab("PERIODS")}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeSubTab === "PERIODS"
              ? "border-indigo-600 text-indigo-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Clock className="w-4 h-4" />
          Lịch Sử Đợt Đăng Ký ({registrationPeriods.length})
        </button>
      </div>

      {/* ─── TAB 1: GIÁM SÁT & THEO DÕI SINH VIÊN ────────────────────── */}
      {activeSubTab === "TRACKING" && (
        <div className="space-y-6">
          {/* 4 Cards KPI */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Tổng Sinh Viên</span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-slate-900 tabular-nums">{totalStudentsInScope}</span>
                <span className="text-xs text-slate-400 font-medium">{classFilter === "ALL" ? "Toàn trường" : classFilter}</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs">
              <span className="text-xs font-semibold text-emerald-600 uppercase tracking-wider">Đã Đăng Ký Tín Chỉ</span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-emerald-600 tabular-nums">{registeredStudentsCount}</span>
                <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                  {totalStudentsInScope > 0 ? Math.round((registeredStudentsCount / totalStudentsInScope) * 100) : 0}%
                </span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs">
              <span className="text-xs font-semibold text-indigo-600 uppercase tracking-wider">Tổng Tín Chỉ Tích Lũy</span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-indigo-600 tabular-nums">{totalCreditsAccumulated}</span>
                <span className="text-xs text-slate-400 font-medium">TC học kỳ</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Trung Bình / SV</span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-slate-900 tabular-nums">
                  {registeredStudentsCount > 0 ? (totalCreditsAccumulated / registeredStudentsCount).toFixed(1) : "0.0"}
                </span>
                <span className="text-xs text-slate-400 font-medium">TC / sinh viên</span>
              </div>
            </div>
          </div>

          {/* Controls: Search, Filter, Export Excel */}
          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              {/* Lọc Lớp */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-500">Lớp:</span>
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="ALL">Tất cả các lớp</option>
                  {classList.map(cls => (
                    <option key={cls} value={cls}>{cls}</option>
                  ))}
                </select>
              </div>

              {/* Lọc Trạng Thái TC */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-500">Trạng thái:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="REGISTERED">Đã đăng ký ({">"} 0 TC)</option>
                  <option value="BELOW_MIN">Cảnh báo thiếu tín chỉ</option>
                  <option value="NOT_REGISTERED">Chưa đăng ký (0 TC)</option>
                </select>
              </div>

              {/* Ô tìm kiếm */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Tìm MSSV, họ tên..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 w-52"
                />
              </div>
            </div>

            {/* Nút Xuất Excel Chuẩn Times New Roman */}
            <button
              onClick={handleExportReport}
              disabled={actionLoading}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer active:scale-95 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Xuất Báo Cáo Excel (Times New Roman)
            </button>
          </div>

          {/* Bảng Dữ Liệu Sinh Viên */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/75 border-b border-slate-100 text-slate-600 font-semibold uppercase tracking-wider">
                    <th className="py-3.5 px-4 text-center w-12">STT</th>
                    <th className="py-3.5 px-4 w-32">Mã SV</th>
                    <th className="py-3.5 px-4">Họ và Tên</th>
                    <th className="py-3.5 px-4 w-32">Lớp</th>
                    <th className="py-3.5 px-4 text-center w-28">Số Tín Chỉ</th>
                    <th className="py-3.5 px-4">Chi Tiết Môn Đăng Ký</th>
                    <th className="py-3.5 px-4 text-center w-36">Trạng Thái</th>
                    <th className="py-3.5 px-4 text-right w-24">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 font-normal">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <AlertCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        Không tìm thấy sinh viên nào phù hợp với điều kiện lọc.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((s, idx) => {
                      const stats = studentCreditStats.get(s.id);
                      const totalTC = stats?.totalCredits || 0;
                      const ens = stats?.list || [];
                      const minTC = currentPeriod?.minCreditsPerStudent || 12;
                      const isQualified = totalTC >= minTC;

                      return (
                        <tr key={s.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-3 px-4 text-center text-slate-400 font-mono">{idx + 1}</td>
                          <td className="py-3 px-4 font-mono font-semibold text-slate-900">{s.id}</td>
                          <td className="py-3 px-4 font-medium text-slate-800">{s.name}</td>
                          <td className="py-3 px-4 text-slate-600">{s.classId}</td>
                          <td className="py-3 px-4 text-center">
                            <span className={`inline-block px-2.5 py-1 rounded-full font-bold font-mono text-xs ${
                              totalTC === 0
                                ? "bg-slate-100 text-slate-500"
                                : isQualified
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-rose-100 text-rose-800"
                            }`}>
                              {totalTC} TC
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            {ens.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 max-w-md">
                                {ens.map(en => (
                                  <span key={en.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-medium border border-indigo-100">
                                    <strong>{en.subjectCode}</strong>: {en.subjectName} ({en.credits}TC)
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-slate-400 italic text-xs">Chưa đăng ký môn nào</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {totalTC === 0 ? (
                              <span className="text-xs font-medium text-slate-400">Chưa nộp</span>
                            ) : isQualified ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                                Đạt chuẩn ({totalTC} TC)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600">
                                <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                                Thiếu ({totalTC}/{minTC} TC)
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {ens.length > 0 && (
                              <button
                                onClick={() => setSelectedStudentDetail(s.id)}
                                className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 font-medium text-xs cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Chi tiết
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 2: DANH MỤC HỌC PHẦN MỞ ────────────────────────────── */}
      {activeSubTab === "OFFERINGS" && (
        <div className="space-y-6">
          {/* Thanh công cụ quản lý môn học */}
          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-slate-800">
                Tổng cộng: <strong className="text-indigo-600 font-bold">{semesterOfferings.length}</strong> môn mở
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Tải tệp mẫu Excel */}
              <button
                onClick={() => {
                  const semName = allSemesters.find(s => s.id === selectedSemesterId)?.name || selectedSemesterId;
                  downloadCourseOfferingsTemplate(semName, semesterOfferings);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-indigo-600" />
                Tải Tệp Excel Mẫu
              </button>

              {/* Nạp từ Excel */}
              <input
                type="file"
                ref={fileInputRef}
                accept=".xlsx, .xls"
                onChange={handleExcelImport}
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={actionLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
              >
                <UploadCloud className="w-3.5 h-3.5 text-indigo-600" />
                Nạp Danh Sách Môn (Excel)
              </button>

              {/* Thêm môn thủ công */}
              <button
                onClick={() => {
                  setEditingOffering({
                    semesterId: selectedSemesterId,
                    credits: 3,
                    maxCapacity: 60,
                    isActive: true
                  });
                  setTargetClassesRaw("");
                  setPrerequisitesRaw("");
                  setShowOfferingModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer active:scale-95"
              >
                <Plus className="w-4 h-4" />
                Thêm Môn Mới
              </button>
            </div>
          </div>

          {/* Bảng danh sách môn học */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/75 border-b border-slate-100 text-slate-600 font-semibold uppercase tracking-wider">
                    <th className="py-3.5 px-4 text-center w-12">STT</th>
                    <th className="py-3.5 px-4 w-28">Mã HP</th>
                    <th className="py-3.5 px-4">Tên Học Phần</th>
                    <th className="py-3.5 px-4 text-center w-20">Số TC</th>
                    <th className="py-3.5 px-4">Giảng Viên</th>
                    <th className="py-3.5 px-4">Lớp Áp Dụng</th>
                    <th className="py-3.5 px-4 text-center w-24">Trạng Thái</th>
                    <th className="py-3.5 px-4 text-right w-24">Hành động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 font-normal">
                  {semesterOfferings.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        Chưa có môn học phần nào được mở cho học kỳ này. Hãy nạp file Excel hoặc thêm mới môn học.
                      </td>
                    </tr>
                  ) : (
                    semesterOfferings.map((off, idx) => (
                      <tr key={off.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-4 text-center text-slate-400 font-mono">{idx + 1}</td>
                        <td className="py-3 px-4 font-mono font-bold text-indigo-700">{off.subjectCode}</td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{off.subjectName}</div>
                          <div className="flex flex-wrap gap-1.5 mt-1">
                            {off.maxCapacity ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-mono text-xs font-semibold tabular-nums">
                                Sĩ số: {semesterEnrollments.filter(e => e.offeringId === off.id).length}/{off.maxCapacity}
                              </span>
                            ) : null}
                            {off.scheduleDayOfWeek && off.scheduleStartPeriod && off.scheduleEndPeriod ? (
                              <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 text-xs font-medium">
                                Thứ {off.scheduleDayOfWeek} (T{off.scheduleStartPeriod}–{off.scheduleEndPeriod}){off.room ? ` • ${off.room}` : ""}
                              </span>
                            ) : null}
                            {off.prerequisites && off.prerequisites.length > 0 ? (
                              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-xs font-medium">
                                Tiên quyết: {off.prerequisites.join(", ")}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center font-bold font-mono text-slate-800">{off.credits}</td>
                        <td className="py-3 px-4 text-slate-600">{off.teacherName}</td>
                        <td className="py-3 px-4 text-slate-500">
                          {off.targetClasses && off.targetClasses.length > 0 ? (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                              {off.targetClasses.join(", ")}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">Toàn trường</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${
                            off.isActive ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
                          }`}>
                            {off.isActive ? "Đang mở" : "Tạm khóa"}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                setEditingOffering(off);
                                setTargetClassesRaw(off.targetClasses?.join(", ") || "");
                                setPrerequisitesRaw(off.prerequisites?.join(", ") || "");
                                setShowOfferingModal(true);
                              }}
                              className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                              title="Sửa môn học"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={async () => {
                                if ((await requestConfirm(`Xác nhận xóa môn học "${off.subjectName}" (${off.subjectCode})?`))) {
                                  deleteCourseOffering(off.id);
                                  showFeedback(`Đã xóa môn học ${off.subjectCode}`);
                                }
                              }}
                              className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Xóa môn học"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 3: LỊCH SỬ ĐỢT ĐĂNG KÝ ─────────────────────────────── */}
      {activeSubTab === "PERIODS" && (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Danh Sách Các Đợt Đăng Ký Tín Chỉ</h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSemesterManagerModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-slate-500" />
                Quản lý Học kỳ
              </button>
              <button
                onClick={() => {
                  setEditingPeriod({
                    semesterId: selectedSemesterId,
                    name: `Đăng ký tín chỉ ${allSemesters.find(s => s.id === selectedSemesterId)?.name || ""}`,
                    startDate: new Date().toISOString().split("T")[0],
                    endDate: new Date(Date.now() + 15 * 86400000).toISOString().split("T")[0],
                    status: "OPEN",
                    minCreditsPerStudent: 12,
                    maxCreditsPerStudent: 24
                  });
                  setIsCustomPeriodSemester(false);
                  setCustomPeriodSemesterName("");
                  setShowPeriodModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tạo Đợt Mới
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {registrationPeriods.map(p => (
              <div key={p.id} className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">{p.name}</h4>
                    <span className="text-xs text-slate-500">
                      Học kỳ: {p.semesterName || allSemesters.find(s => s.id === p.semesterId)?.name || p.semesterId}
                    </span>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    p.status === "OPEN"
                      ? "bg-emerald-100 text-emerald-800"
                      : p.status === "UPCOMING"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-slate-200 text-slate-700"
                  }`}>
                    {p.status === "OPEN" ? "ĐANG MỞ" : p.status === "UPCOMING" ? "SẮP MỞ" : "ĐÃ ĐÓNG"}
                  </span>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl text-xs text-slate-600 space-y-1">
                  <div>⏱ Thời gian: <strong>{p.startDate}</strong> đến <strong>{p.endDate}</strong></div>
                  <div>📌 Giới hạn: <strong>{p.minCreditsPerStudent}</strong> đến <strong>{p.maxCreditsPerStudent}</strong> tín chỉ/sinh viên</div>
                  {p.instructions && <div className="italic text-slate-500 pt-1">"{p.instructions}"</div>}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    onClick={() => {
                      setEditingPeriod(p);
                      setIsCustomPeriodSemester(false);
                      setCustomPeriodSemesterName("");
                      setShowPeriodModal(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
                  >
                    Chỉnh sửa
                  </button>
                  <button
                    onClick={async () => {
                      if ((await requestConfirm(`Xác nhận xóa đợt đăng ký "${p.name}"?`))) {
                        deleteRegistrationPeriod(p.id);
                        showFeedback(`Đã xóa đợt đăng ký ${p.name}`);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-medium cursor-pointer"
                  >
                    Xóa
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── MODAL TẠO / SỬA ĐỢT ĐĂNG KÝ ─────────────────────────────── */}
      {showPeriodModal && editingPeriod && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-xl border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="font-bold text-slate-900 text-base">
                {editingPeriod.id ? "Cấu Hình Đợt Đăng Ký Tín Chỉ" : "Tạo Đợt Đăng Ký Tín Chỉ Mới"}
              </h3>
              <button
                onClick={() => setShowPeriodModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePeriod} className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tên đợt đăng ký *</label>
                <input
                  type="text"
                  required
                  value={editingPeriod.name || ""}
                  onChange={(e) => setEditingPeriod({ ...editingPeriod, name: e.target.value })}
                  placeholder="Ví dụ: Đăng ký tín chỉ Học kỳ II - 2025-2026"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-medium text-slate-900"
                />
              </div>

              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-semibold text-slate-700">Học kỳ áp dụng</label>
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomPeriodSemester(!isCustomPeriodSemester);
                          if (!isCustomPeriodSemester) {
                            setCustomPeriodSemesterName("");
                          }
                        }}
                        className="text-xs text-indigo-600 hover:text-indigo-800 font-medium cursor-pointer"
                      >
                        {isCustomPeriodSemester ? "← Chọn có sẵn" : "+ Viết học kỳ mới"}
                      </button>
                    </div>

                    {!isCustomPeriodSemester ? (
                      <select
                        value={editingPeriod.semesterId || selectedSemesterId}
                        onChange={(e) => {
                          if (e.target.value === "__NEW_CUSTOM__") {
                            setIsCustomPeriodSemester(true);
                            setCustomPeriodSemesterName("");
                          } else {
                            setEditingPeriod({ ...editingPeriod, semesterId: e.target.value });
                          }
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-medium text-slate-900"
                      >
                        {allSemesters.map(sem => (
                          <option key={sem.id} value={sem.id}>
                            {sem.name} {sem.isCustom ? " (Tùy chỉnh)" : ""}
                          </option>
                        ))}
                        <option value="__NEW_CUSTOM__">+ Thêm học kỳ tùy chỉnh khác...</option>
                      </select>
                    ) : (
                      <input
                        type="text"
                        required
                        placeholder="Nhập tên học kỳ (VD: Học kỳ Phụ 2025-2026)"
                        value={customPeriodSemesterName}
                        onChange={(e) => setCustomPeriodSemesterName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-indigo-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-medium text-slate-900 bg-indigo-50/30"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Trạng thái cổng</label>
                    <select
                      value={editingPeriod.status || "OPEN"}
                      onChange={(e) => setEditingPeriod({ ...editingPeriod, status: e.target.value as any })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-semibold text-slate-900"
                    >
                      <option value="OPEN">Đang mở (Sinh viên được đăng ký)</option>
                      <option value="UPCOMING">Sắp mở (Hiển thị đếm ngược)</option>
                      <option value="CLOSED">Đã đóng sổ (Chỉ xem)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ngày bắt đầu</label>
                  <input
                    type="date"
                    value={editingPeriod.startDate || ""}
                    onChange={(e) => setEditingPeriod({ ...editingPeriod, startDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-medium"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ngày kết thúc</label>
                  <input
                    type="date"
                    value={editingPeriod.endDate || ""}
                    onChange={(e) => setEditingPeriod({ ...editingPeriod, endDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tối thiểu (Tín chỉ)</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={editingPeriod.minCreditsPerStudent || 12}
                    onChange={(e) => setEditingPeriod({ ...editingPeriod, minCreditsPerStudent: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-medium"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tối đa (Tín chỉ)</label>
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={editingPeriod.maxCreditsPerStudent || 24}
                    onChange={(e) => setEditingPeriod({ ...editingPeriod, maxCreditsPerStudent: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Hướng dẫn sinh viên</label>
                <textarea
                  rows={3}
                  value={editingPeriod.instructions || ""}
                  onChange={(e) => setEditingPeriod({ ...editingPeriod, instructions: e.target.value })}
                  placeholder="Ghi chú quy chế, điều kiện tín chỉ..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-normal"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowPeriodModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-xs cursor-pointer"
                >
                  Lưu & Đồng Bộ Đám Mây
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL THÊM / SỬA MÔN HỌC ─────────────────────────────────── */}
      {showOfferingModal && editingOffering && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-xl border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-base">
                {editingOffering.id ? "Chỉnh Sửa Học Phần Tín Chỉ" : "Thêm Học Phần Tín Chỉ Mới"}
              </h3>
              <button
                onClick={() => setShowOfferingModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveOffering} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mã học phần *</label>
                  <input
                    type="text"
                    required
                    value={editingOffering.subjectCode || ""}
                    onChange={(e) => setEditingOffering({ ...editingOffering, subjectCode: e.target.value })}
                    placeholder="VD: VPS7251"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-mono font-bold uppercase text-slate-900"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Tên học phần *</label>
                  <input
                    type="text"
                    required
                    value={editingOffering.subjectName || ""}
                    onChange={(e) => setEditingOffering({ ...editingOffering, subjectName: e.target.value })}
                    placeholder="VD: Cơ sở Tự nhiên và Xã hội"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-medium text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Số tín chỉ *</label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    required
                    value={editingOffering.credits || 3}
                    onChange={(e) => setEditingOffering({ ...editingOffering, credits: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Giảng viên giảng dạy</label>
                  <input
                    type="text"
                    value={editingOffering.teacherName || ""}
                    onChange={(e) => setEditingOffering({ ...editingOffering, teacherName: e.target.value })}
                    placeholder="TS. Nguyễn Văn A"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Lớp áp dụng (để trống = toàn trường)
                </label>
                <input
                  type="text"
                  value={targetClassesRaw}
                  onChange={(e) => setTargetClassesRaw(e.target.value)}
                  placeholder="K2-GDTH A, K2-GDTH B (ngăn cách bằng dấu phẩy)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Sĩ số tối đa (0 = không giới hạn)</label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={editingOffering.maxCapacity ?? ""}
                    onChange={(e) => setEditingOffering({ ...editingOffering, maxCapacity: e.target.value ? Number(e.target.value) : undefined })}
                    placeholder="VD: 60"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-mono font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Học phần tiên quyết (Mã HP)</label>
                  <input
                    type="text"
                    value={prerequisitesRaw}
                    onChange={(e) => setPrerequisitesRaw(e.target.value)}
                    placeholder="VD: INT101, MAT102"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Thứ học</label>
                  <select
                    value={editingOffering.scheduleDayOfWeek || ""}
                    onChange={(e) => setEditingOffering({ ...editingOffering, scheduleDayOfWeek: e.target.value ? Number(e.target.value) : undefined })}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-white"
                  >
                    <option value="">Chưa xếp</option>
                    {[2, 3, 4, 5, 6, 7].map(d => (
                      <option key={d} value={d}>Thứ {d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tiết BĐ</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={editingOffering.scheduleStartPeriod ?? ""}
                    onChange={(e) => setEditingOffering({ ...editingOffering, scheduleStartPeriod: e.target.value ? Number(e.target.value) : undefined })}
                    placeholder="1"
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tiết KT</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={editingOffering.scheduleEndPeriod ?? ""}
                    onChange={(e) => setEditingOffering({ ...editingOffering, scheduleEndPeriod: e.target.value ? Number(e.target.value) : undefined })}
                    placeholder="3"
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phòng học</label>
                  <input
                    type="text"
                    value={editingOffering.room || ""}
                    onChange={(e) => setEditingOffering({ ...editingOffering, room: e.target.value })}
                    placeholder="A204"
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ghi chú học phần</label>
                <input
                  type="text"
                  value={editingOffering.notes || ""}
                  onChange={(e) => setEditingOffering({ ...editingOffering, notes: e.target.value })}
                  placeholder="Điều kiện tiên quyết, phòng máy, địa điểm..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="offeringActive"
                  checked={editingOffering.isActive !== false}
                  onChange={(e) => setEditingOffering({ ...editingOffering, isActive: e.target.checked })}
                  className="w-4 h-4 rounded-sm text-indigo-600 focus:ring-indigo-500"
                />
                <label htmlFor="offeringActive" className="text-xs font-medium text-slate-700">
                  Mở học phần này cho sinh viên được đăng ký
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowOfferingModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-xs cursor-pointer"
                >
                  Lưu Học Phần
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL CHI TIẾT ĐĂNG KÝ CỦA SINH VIÊN ────────────────────── */}
      {selectedStudentDetail && (() => {
        const student = students.find(s => s.id === selectedStudentDetail);
        const stats = studentCreditStats.get(selectedStudentDetail);
        const ens = stats?.list || [];
        const totalTC = stats?.totalCredits || 0;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white w-full max-w-xl rounded-2xl shadow-xl border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Chi Tiết Đăng Ký Tín Chỉ Sinh Viên</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {student?.name} • MSSV: <strong className="font-mono text-slate-700">{student?.id}</strong> • Lớp: {student?.classId}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedStudentDetail(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4 text-xs">
                <div className="bg-slate-50 p-4 rounded-xl flex items-center justify-between border border-slate-200">
                  <div>
                    <span className="text-xs text-slate-500 font-medium">Tổng số tín chỉ đăng ký</span>
                    <div className="text-xl font-bold font-mono text-indigo-700 mt-0.5">{totalTC} Tín chỉ</div>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                    totalTC >= (currentPeriod?.minCreditsPerStudent || 12)
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-rose-100 text-rose-800"
                  }`}>
                    {totalTC >= (currentPeriod?.minCreditsPerStudent || 12) ? "ĐẠT CHUẨN" : "CHƯA ĐẠT CHUẨN TỐI THIỂU"}
                  </span>
                </div>

                <h4 className="font-bold text-slate-800 uppercase tracking-wider text-xs">Danh Sách Các Học Phần ({ens.length})</h4>
                <div className="border border-slate-100 rounded-xl overflow-hidden divide-y divide-slate-100 max-h-64 overflow-y-auto">
                  {ens.map(en => (
                    <div key={en.id} className="p-3.5 flex items-center justify-between hover:bg-slate-50/50">
                      <div>
                        <div className="font-bold text-slate-900 text-xs flex items-center gap-2">
                          <span className="font-mono text-indigo-600">{en.subjectCode}</span>
                          <span>{en.subjectName}</span>
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-mono font-bold text-xs">
                            {en.credits} TC
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          GV: {en.teacherName} • ĐK lúc: {new Date(en.registeredAt).toLocaleString("vi-VN")}
                        </div>
                      </div>
                      <button
                        onClick={async () => {
                          if ((await requestConfirm(`Xác nhận hủy môn "${en.subjectName}" (${en.subjectCode}) của sinh viên ${student?.name}?`))) {
                            await cancelCreditEnrollment(en.id);
                            showFeedback(`Đã hủy học phần ${en.subjectCode}`);
                          }
                        }}
                        className="px-2.5 py-1 text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-medium cursor-pointer"
                      >
                        Hủy môn này
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 flex justify-end">
                <button
                  onClick={() => setSelectedStudentDetail(null)}
                  className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ─── MODAL QUẢN LÝ HỌC KỲ TÙY CHỈNH ───────────────────────── */}
      {showSemesterManagerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-xl border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Quản Lý Danh Sách Học Kỳ</h3>
                <p className="text-xs text-slate-500 mt-0.5">Thêm học kỳ tùy chỉnh mới hoặc xóa học kỳ không còn áp dụng</p>
              </div>
              <button
                onClick={() => setShowSemesterManagerModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-xs overflow-y-auto flex-1">
              {/* Form thêm mới */}
              <div className="bg-indigo-50/60 p-4 rounded-xl border border-indigo-100 space-y-3">
                <label className="block font-semibold text-indigo-950">
                  Thêm học kỳ tùy chỉnh mới
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="VD: Học kỳ Phụ (Hè) 2025-2026..."
                    value={newSemesterInput}
                    onChange={(e) => setNewSemesterInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (newSemesterInput.trim()) {
                          (async () => {
                            try {
                              setActionLoading(true);
                              const created = await addCustomSemester(newSemesterInput.trim());
                              setNewSemesterInput("");
                              setSelectedSemesterId(created.id);
                              showFeedback(`Đã thêm học kỳ "${created.name}" thành công!`);
                            } catch (err: any) {
                              showFeedback("Lỗi: " + err.message, "error");
                            } finally {
                              setActionLoading(false);
                            }
                          })();
                        }
                      }
                    }}
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-white border border-indigo-200 text-slate-900 placeholder:text-slate-400 text-xs focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    disabled={!newSemesterInput.trim() || actionLoading}
                    onClick={async () => {
                      if (!newSemesterInput.trim()) return;
                      try {
                        setActionLoading(true);
                        const created = await addCustomSemester(newSemesterInput.trim());
                        setNewSemesterInput("");
                        setSelectedSemesterId(created.id);
                        showFeedback(`Đã thêm học kỳ "${created.name}" thành công!`);
                      } catch (err: any) {
                        showFeedback("Lỗi: " + err.message, "error");
                      } finally {
                        setActionLoading(false);
                      }
                    }}
                    className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold rounded-xl text-xs shadow-xs transition-all cursor-pointer whitespace-nowrap active:scale-95"
                  >
                    + Thêm mới
                  </button>
                </div>
                <p className="text-xs text-indigo-700/80">
                  Mã học kỳ (ID) sẽ tự động tạo và lưu trữ đồng bộ lên CSDL đám mây cho cả sinh viên và phòng ban.
                </p>
              </div>

              {/* Danh sách học kỳ */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-slate-700 font-semibold">
                  <span>Danh sách tất cả học kỳ ({allSemesters.length})</span>
                  <span className="text-xs text-slate-400">Gồm cố định & tùy chỉnh</span>
                </div>
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-60 overflow-y-auto">
                  {allSemesters.map(sem => (
                    <div key={sem.id} className="p-3 flex items-center justify-between hover:bg-slate-50 transition-colors">
                      <div>
                        <div className="font-semibold text-slate-900 text-xs flex items-center gap-2">
                          <span>{sem.name}</span>
                          {sem.isCustom ? (
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 text-xs font-bold border border-amber-200">
                              Tùy chỉnh
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs font-medium">
                              Cố định
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-xs text-slate-400 mt-0.5">ID: {sem.id}</div>
                      </div>
                      {sem.isCustom && (
                        <button
                          type="button"
                          onClick={async () => {
                            if ((await requestConfirm(`Xác nhận xóa học kỳ tùy chỉnh "${sem.name}"?`))) {
                              try {
                                setActionLoading(true);
                                await deleteCustomSemester(sem.id);
                                showFeedback(`Đã xóa học kỳ "${sem.name}"`);
                              } catch (err: any) {
                                showFeedback("Lỗi khi xóa: " + err.message, "error");
                              } finally {
                                setActionLoading(false);
                              }
                            }
                          }}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          title="Xóa học kỳ tùy chỉnh"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowSemesterManagerModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold cursor-pointer text-xs"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
