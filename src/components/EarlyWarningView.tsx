import React, { useState, useMemo } from "react";
import {
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  PhoneCall,
  Search,
  MessageSquarePlus,
  History,
  UserCheck,
  TrendingDown,
  Wallet,
  CalendarX,
  Award,
  X
} from "lucide-react";
import { useUniHub, normalizeClassId } from "../state";
import { Student, UserRole } from "../types";
import { notifyToast } from "./UiFeedback";

interface RiskProfile {
  student: Student;
  riskScore: number;
  riskLevel: "HIGH" | "MEDIUM" | "LOW";
  signals: string[];
  gpa: number;
  conductScore: number;
  debtTuition: number;
  absentSessionsCount: number;
  interventionsCount: number;
}

export const EarlyWarningView: React.FC = () => {
  const {
    currentUser,
    students,
    results,
    selectedSemesterId,
    courseAttendanceSessions,
    earlyWarningLogs,
    addEarlyWarningIntervention
  } = useUniHub();

  const [riskFilter, setRiskFilter] = useState<"ALL" | "HIGH" | "MEDIUM" | "LOW">("ALL");
  const [classFilter, setClassFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Intervention Modal
  const [selectedProfile, setSelectedProfile] = useState<RiskProfile | null>(null);
  const [actionTaken, setActionTaken] = useState<string>("");
  const [contactedFamily, setContactedFamily] = useState<boolean>(false);
  const [outcomeNote, setOutcomeNote] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);

  // Scoped students by role
  const scopedStudents = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === UserRole.ADVISER && currentUser.targetId) {
      const targetNorm = normalizeClassId(currentUser.targetId);
      return students.filter(s => normalizeClassId(s.classId) === targetNorm);
    }
    if (currentUser.role === UserRole.FACULTY && currentUser.targetId) {
      const targetFac = currentUser.targetId.toLowerCase();
      return students.filter(
        s =>
          (s.facultyId || "").toLowerCase() === targetFac ||
          (s.facultyInCharge || "").toLowerCase().includes(targetFac)
      );
    }
    return students;
  }, [students, currentUser]);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    scopedStudents.forEach(s => {
      if (s.classId) set.add(s.classId);
    });
    return Array.from(set).sort();
  }, [scopedStudents]);

  // Compute real multi-signal Risk Score (0-100) for every scoped student
  const riskProfiles = useMemo<RiskProfile[]>(() => {
    const resultByStudent = new Map<string, number>();
    results.forEach(r => {
      resultByStudent.set(r.studentId.toLowerCase(), r.totalPoints);
    });

    const absentByStudent = new Map<string, number>();
    courseAttendanceSessions.forEach(sess => {
      sess.records.forEach(rec => {
        if (rec.status === "ABSENT") {
          const key = rec.studentId.toLowerCase();
          absentByStudent.set(key, (absentByStudent.get(key) || 0) + 1);
        }
      });
    });

    const interventionsByStudent = new Map<string, number>();
    earlyWarningLogs.forEach(log => {
      const key = log.studentId.toLowerCase();
      interventionsByStudent.set(key, (interventionsByStudent.get(key) || 0) + 1);
    });

    return scopedStudents
      .map(student => {
        const key = student.id.toLowerCase();
        const semData = student.academicDataByPeriod?.[selectedSemesterId];
        const gpa = Number(semData?.gpa ?? student.gpa ?? 0);
        const conductScore = resultByStudent.get(key) ?? 70;
        const debtTuition = Number(student.debtTuition || 0);
        const absentSessionsCount = absentByStudent.get(key) || 0;
        const learningStatusLower = (semData?.learningStatus || student.learningStatus || "").toLowerCase();
        const isWarned = Boolean(
          semData?.learningWarning ||
            student.learningWarning ||
            learningStatusLower.includes("cảnh báo") ||
            learningStatusLower.includes("đình chỉ") ||
            learningStatusLower.includes("buộc thôi học")
        );

        let score = 0;
        const signals: string[] = [];

        // Tín hiệu 1: Học lực / GPA / Cảnh báo học vụ (tối đa 40đ)
        if (isWarned) {
          score += 35;
          signals.push(`Bị cảnh báo học vụ (${semData?.learningStatus || student.learningStatus || "Cần lưu ý"})`);
        } else if (gpa > 0 && gpa < 1.5) {
          score += 35;
          signals.push(`GPA rất thấp (${gpa.toFixed(2)}/4.0)`);
        } else if (gpa > 0 && gpa < 2.0) {
          score += 24;
          signals.push(`GPA dưới mức Trung bình (${gpa.toFixed(2)}/4.0)`);
        } else if (gpa > 0 && gpa < 2.3) {
          score += 10;
          signals.push(`GPA sát ngưỡng cảnh báo (${gpa.toFixed(2)}/4.0)`);
        }

        // Tín hiệu 2: Vắng không phép trên lớp học phần (tối đa 25đ)
        if (absentSessionsCount >= 4) {
          score += 25;
          signals.push(`Vắng không phép ${absentSessionsCount} buổi (nguy cơ cấm thi)`);
        } else if (absentSessionsCount >= 2) {
          score += 15;
          signals.push(`Vắng không phép ${absentSessionsCount} buổi`);
        }

        // Tín hiệu 3: Điểm rèn luyện thấp (tối đa 20đ)
        if (conductScore < 35) {
          score += 20;
          signals.push(`ĐRL loại Kém (${conductScore}đ)`);
        } else if (conductScore < 50) {
          score += 15;
          signals.push(`ĐRL loại Yếu (${conductScore}đ)`);
        } else if (conductScore < 65) {
          score += 6;
          signals.push(`ĐRL loại Trung bình (${conductScore}đ)`);
        }

        // Tín hiệu 4: Công nợ học phí (tối đa 15đ)
        if (debtTuition >= 3000000) {
          score += 15;
          signals.push(`Nợ học phí ${(debtTuition / 1000000).toFixed(1)} triệu đ`);
        } else if (debtTuition > 0) {
          score += 8;
          signals.push(`Còn dư nợ học phí (${debtTuition.toLocaleString("vi-VN")}đ)`);
        }

        const clamped = Math.min(100, score);
        const riskLevel: "HIGH" | "MEDIUM" | "LOW" =
          clamped >= 50 ? "HIGH" : clamped >= 22 ? "MEDIUM" : "LOW";

        return {
          student,
          riskScore: clamped,
          riskLevel,
          signals,
          gpa,
          conductScore,
          debtTuition,
          absentSessionsCount,
          interventionsCount: interventionsByStudent.get(key) || 0
        };
      })
      .sort((a, b) => b.riskScore - a.riskScore);
  }, [scopedStudents, results, selectedSemesterId, courseAttendanceSessions, earlyWarningLogs]);

  const filteredProfiles = useMemo(() => {
    return riskProfiles.filter(p => {
      if (riskFilter !== "ALL" && p.riskLevel !== riskFilter) return false;
      if (classFilter !== "ALL" && p.student.classId !== classFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        if (
          !p.student.id.toLowerCase().includes(q) &&
          !p.student.name.toLowerCase().includes(q) &&
          !(p.student.classId || "").toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [riskProfiles, riskFilter, classFilter, searchQuery]);

  const summary = useMemo(() => {
    return {
      total: riskProfiles.length,
      high: riskProfiles.filter(p => p.riskLevel === "HIGH").length,
      medium: riskProfiles.filter(p => p.riskLevel === "MEDIUM").length,
      low: riskProfiles.filter(p => p.riskLevel === "LOW").length,
      interventions: earlyWarningLogs.length
    };
  }, [riskProfiles, earlyWarningLogs]);

  const selectedStudentHistory = useMemo(() => {
    if (!selectedProfile) return [];
    return earlyWarningLogs.filter(
      l => l.studentId.toLowerCase() === selectedProfile.student.id.toLowerCase()
    );
  }, [selectedProfile, earlyWarningLogs]);

  const handleSaveIntervention = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProfile || !actionTaken.trim()) {
      notifyToast("Vui lòng nhập biện pháp tư vấn / hỗ trợ sinh viên.", "warning");
      return;
    }
    try {
      setSaving(true);
      await addEarlyWarningIntervention({
        studentId: selectedProfile.student.id,
        studentName: selectedProfile.student.name,
        classId: selectedProfile.student.classId,
        semesterId: selectedSemesterId,
        riskScore: selectedProfile.riskScore,
        riskLevel: selectedProfile.riskLevel,
        actionTaken: actionTaken.trim(),
        contactedFamily,
        outcomeNote: outcomeNote.trim() || undefined,
        createdBy: currentUser?.name || "Cố vấn học tập",
        createdRole: currentUser?.role || "ADVISER"
      });
      setActionTaken("");
      setContactedFamily(false);
      setOutcomeNote("");
      notifyToast(`Đã lưu nhật ký tư vấn hỗ trợ cho SV ${selectedProfile.student.name}!`, "success");
    } catch (err: any) {
      notifyToast("Lỗi khi lưu nhật ký tư vấn: " + (err?.message || err), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-12 font-sans">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 shadow-sm ring-1 ring-slate-900/5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-50 text-rose-700 text-xs font-semibold uppercase tracking-wider">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Early Warning System • Phân tích 4 Tín hiệu Rủi ro</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 leading-tight">
            Cảnh báo sớm Học vụ &amp; Nhật ký Tư vấn Cố vấn Học tập
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
            Tổng hợp tự động Chỉ số Rủi ro Học vụ (0–100 điểm) từ GPA, Điểm danh Học phần, Điểm rèn luyện và Công nợ học phí để kịp thời đồng hành cùng sinh viên.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
          <div className="bg-rose-50/80 rounded-xl px-4 py-3 ring-1 ring-rose-600/15 text-right">
            <div className="text-xs font-semibold text-rose-800 uppercase tracking-wider">Nguy cơ Cao</div>
            <div className="text-xl font-bold font-mono tabular-nums text-rose-700 mt-0.5">{summary.high}</div>
          </div>
          <div className="bg-amber-50/80 rounded-xl px-4 py-3 ring-1 ring-amber-600/15 text-right">
            <div className="text-xs font-semibold text-amber-800 uppercase tracking-wider">Cần theo dõi</div>
            <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-0.5">{summary.medium}</div>
          </div>
          <div className="bg-emerald-50/80 rounded-xl px-4 py-3 ring-1 ring-emerald-600/15 text-right">
            <div className="text-xs font-semibold text-emerald-800 uppercase tracking-wider">Ổn định</div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">{summary.low}</div>
          </div>
          <div className="bg-blue-50/80 rounded-xl px-4 py-3 ring-1 ring-blue-600/15 text-right">
            <div className="text-xs font-semibold text-blue-800 uppercase tracking-wider">Lượt tư vấn</div>
            <div className="text-xl font-bold font-mono tabular-nums text-blue-700 mt-0.5">{summary.interventions}</div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm ring-1 ring-slate-900/5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {([
            { id: "ALL", label: `Tất cả (${summary.total})` },
            { id: "HIGH", label: `Nguy cơ cao (${summary.high})` },
            { id: "MEDIUM", label: `Cần theo dõi (${summary.medium})` },
            { id: "LOW", label: `Ổn định (${summary.low})` }
          ] as const).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRiskFilter(tab.id)}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                riskFilter === tab.id
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={classFilter}
            onChange={e => setClassFilter(e.target.value)}
            className="min-h-[44px] px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          >
            <option value="ALL">Tất cả lớp ({classOptions.length})</option>
            {classOptions.map(c => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Tìm tên, MSSV, lớp..."
              className="min-h-[44px] pl-9 pr-3 py-2 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 w-52"
            />
          </div>
        </div>
      </div>

      {/* Risk Table */}
      <div className="bg-white rounded-2xl shadow-sm ring-1 ring-slate-900/5 overflow-hidden">
        {filteredProfiles.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">Không có sinh viên nào trong phân tầng này</div>
            <p className="text-xs text-slate-500">Hãy thay đổi bộ lọc mức rủi ro hoặc lớp học để xem thêm.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase tracking-wider border-b border-slate-200/80">
                  <th className="py-3.5 px-4">Sinh viên</th>
                  <th className="py-3.5 px-3 text-right">Chỉ số rủi ro</th>
                  <th className="py-3.5 px-3 text-right">GPA (4)</th>
                  <th className="py-3.5 px-3 text-right">ĐRL</th>
                  <th className="py-3.5 px-4">Tín hiệu phát hiện</th>
                  <th className="py-3.5 px-4 text-right">Can thiệp / Tư vấn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredProfiles.slice(0, 120).map(p => (
                  <tr key={p.student.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{p.student.name}</div>
                      <div className="text-xs font-mono text-slate-500">
                        {p.student.id} • {p.student.classId}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-mono text-xs font-bold tabular-nums ${
                          p.riskLevel === "HIGH"
                            ? "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20"
                            : p.riskLevel === "MEDIUM"
                            ? "bg-amber-50 text-amber-800 ring-1 ring-amber-600/20"
                            : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20"
                        }`}
                      >
                        {p.riskScore}/100
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-800">
                      {p.gpa > 0 ? p.gpa.toFixed(2) : "—"}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-800">
                      {p.conductScore}
                    </td>
                    <td className="py-3 px-4">
                      {p.signals.length === 0 ? (
                        <span className="text-xs text-emerald-700 font-medium inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Tiến độ học tập bình thường
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {p.signals.map((sig, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-medium"
                            >
                              {sig}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedProfile(p)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageSquarePlus className="w-4 h-4" />
                        <span>
                          Ghi nhật ký {p.interventionsCount > 0 ? `(${p.interventionsCount})` : ""}
                        </span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Intervention & Family Contact Modal */}
      {selectedProfile && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl ring-1 ring-slate-900/10 overflow-hidden my-auto">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Nhật ký Tư vấn &amp; Hỗ trợ Sinh viên
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedProfile.student.name} ({selectedProfile.student.id} • {selectedProfile.student.classId}) — Rủi ro:{" "}
                  <strong className="font-mono text-rose-700">{selectedProfile.riskScore}/100</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProfile(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              {/* Family Contact Quick Info */}
              <div className="bg-slate-50 rounded-xl p-4 ring-1 ring-slate-900/5 text-xs grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex items-center gap-2">
                  <PhoneCall className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>
                    SĐT Sinh viên: <strong className="font-mono text-slate-900">{selectedProfile.student.phone || "Chưa cập nhật"}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Phụ huynh:{" "}
                    <strong className="font-mono text-slate-900">
                      {selectedProfile.student.fatherPhone || selectedProfile.student.motherPhone || "Chưa có SĐT"}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Log Form */}
              <form onSubmit={handleSaveIntervention} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nội dung buổi làm việc / Biện pháp tư vấn (*)
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={actionTaken}
                    onChange={e => setActionTaken(e.target.value)}
                    placeholder="VD: Gặp trao đổi trực tiếp với sinh viên về kế hoạch đăng ký học lại học phần yếu và sắp xếp nhóm bạn cùng tiến..."
                    className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cam kết / Kết quả theo dõi tiếp theo
                  </label>
                  <input
                    type="text"
                    value={outcomeNote}
                    onChange={e => setOutcomeNote(e.target.value)}
                    placeholder="VD: Sinh viên cam kết đi học đầy đủ từ tuần tới, hẹn đánh giá lại sau 2 tuần."
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>

                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={contactedFamily}
                    onChange={e => setContactedFamily(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span>Đã liên hệ phối hợp với gia đình / phụ huynh sinh viên</span>
                </label>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedProfile(null)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {saving ? "Đang lưu..." : "Lưu nhật ký tư vấn"}
                  </button>
                </div>
              </form>

              {/* History */}
              <div className="space-y-2.5 pt-3 border-t border-slate-100">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <History className="w-4 h-4" />
                  <span>Lịch sử can thiệp trước đó ({selectedStudentHistory.length})</span>
                </div>
                {selectedStudentHistory.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">Chưa có biên bản tư vấn nào được ghi nhận cho sinh viên này.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedStudentHistory.map(log => (
                      <div key={log.id} className="p-3 rounded-xl bg-slate-50 ring-1 ring-slate-200/80 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-slate-900">{log.createdBy}</strong>
                          <span className="font-mono text-slate-500">
                            {new Date(log.createdAt).toLocaleString("vi-VN", { hour12: false })}
                          </span>
                        </div>
                        <p className="text-slate-700 leading-relaxed">{log.actionTaken}</p>
                        {log.outcomeNote && (
                          <p className="text-blue-700 font-medium">Kết quả: {log.outcomeNote}</p>
                        )}
                        {log.contactedFamily && (
                          <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                            Đã liên hệ gia đình
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
