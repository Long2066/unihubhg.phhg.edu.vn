import React, { useState, useMemo } from "react";
import {
  CalendarCheck,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Users,
  Save,
  ShieldAlert
} from "lucide-react";
import type { CourseAttendanceSession, CourseClassAssignment, SubjectStudentGrade } from "../types";
import { useUniHub, normalizeClassId } from "../state";
import { notifyToast, requestConfirm } from "./UiFeedback";

interface CourseAttendancePanelProps {
  assignment: CourseClassAssignment;
  currentGrades: SubjectStudentGrade[];
  isLocked: boolean;
  onSyncCcScores: (ccScoreMap: Record<string, { cc: number; bannedFromExam: boolean; absenceRate: number }>) => void;
}

type AttendanceStatus = "PRESENT" | "LATE" | "EXCUSED" | "ABSENT";

const STATUS_META: Record<AttendanceStatus, { label: string; short: string; cls: string }> = {
  PRESENT: { label: "Có mặt", short: "Có mặt", cls: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  LATE: { label: "Đi muộn", short: "Muộn", cls: "bg-amber-50 text-amber-700 ring-amber-600/20" },
  EXCUSED: { label: "Nghỉ có phép", short: "Có phép", cls: "bg-sky-50 text-sky-700 ring-sky-600/20" },
  ABSENT: { label: "Nghỉ không phép", short: "Không phép", cls: "bg-rose-50 text-rose-700 ring-rose-600/20" }
};

export const CourseAttendancePanel: React.FC<CourseAttendancePanelProps> = ({
  assignment,
  currentGrades,
  isLocked,
  onSyncCcScores
}) => {
  const {
    currentUser,
    courseAttendanceSessions,
    saveCourseAttendanceSession,
    deleteCourseAttendanceSession
  } = useUniHub();

  const [sessionDate, setSessionDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
  const [periodsCount, setPeriodsCount] = useState<number>(3);
  const [topic, setTopic] = useState<string>("");
  const [draftStatuses, setDraftStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [saving, setSaving] = useState(false);

  const assignmentSessions = useMemo(() => {
    const normClass = normalizeClassId(assignment.classId);
    return courseAttendanceSessions.filter(
      s =>
        s.assignmentId === assignment.id ||
        (s.semesterId === assignment.semesterId &&
          normalizeClassId(s.classId) === normClass &&
          s.subjectCode.toUpperCase() === assignment.subjectCode.toUpperCase())
    );
  }, [courseAttendanceSessions, assignment]);

  // Tổng số tiết chuẩn theo tín chỉ (1 TC lý thuyết = 15 tiết)
  const plannedTotalPeriods = Math.max(15, (Number(assignment.credits) || 3) * 15);
  const recordedTotalPeriods = useMemo(
    () => assignmentSessions.reduce((sum, s) => sum + (Number(s.periodsCount) || 3), 0),
    [assignmentSessions]
  );

  // Thống kê chuyên cần, điểm CC tự động và cảnh báo cấm thi (>20% tổng số tiết)
  const studentAttendanceSummary = useMemo(() => {
    const denomPeriods = Math.max(recordedTotalPeriods, plannedTotalPeriods);
    return currentGrades.map(g => {
      let presentSessions = 0;
      let lateSessions = 0;
      let excusedPeriods = 0;
      let absentPeriods = 0;

      assignmentSessions.forEach(sess => {
        const pCount = Number(sess.periodsCount) || 3;
        const rec = sess.records.find(r => r.studentId === g.studentId);
        const st = rec?.status || "PRESENT";
        if (st === "PRESENT") presentSessions++;
        else if (st === "LATE") lateSessions++;
        else if (st === "EXCUSED") excusedPeriods += pCount;
        else if (st === "ABSENT") absentPeriods += pCount;
      });

      const totalMissedPeriods = excusedPeriods + absentPeriods;
      const absenceRate = denomPeriods > 0 ? Math.round((totalMissedPeriods / denomPeriods) * 1000) / 10 : 0;
      const bannedFromExam = absenceRate > 20;

      // Công thức điểm CC chuẩn 10 điểm: khởi điểm 10, nghỉ không phép trừ 1.0đ/buổi (3 tiết), nghỉ có phép trừ 0.4đ/buổi, đi muộn trừ 0.3đ/lần
      const rawCc = 10 - (absentPeriods / 3) * 1.0 - (excusedPeriods / 3) * 0.4 - lateSessions * 0.3;
      const ccScore = bannedFromExam ? 0 : Math.max(0, Math.min(10, Math.round(rawCc * 10) / 10));

      return {
        studentId: g.studentId,
        studentName: g.studentName,
        presentSessions,
        lateSessions,
        excusedPeriods,
        absentPeriods,
        totalMissedPeriods,
        absenceRate,
        bannedFromExam,
        ccScore
      };
    });
  }, [currentGrades, assignmentSessions, recordedTotalPeriods, plannedTotalPeriods]);

  const bannedCount = studentAttendanceSummary.filter(s => s.bannedFromExam).length;

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentGrades.length === 0) {
      notifyToast("Chưa có danh sách sinh viên trong lớp học phần này.", "warning");
      return;
    }
    try {
      setSaving(true);
      const records = currentGrades.map(g => ({
        studentId: g.studentId,
        studentName: g.studentName,
        status: draftStatuses[g.studentId] || "PRESENT"
      }));

      const newSession: CourseAttendanceSession = {
        id: `CATT_${assignment.id}_${sessionDate}_${Date.now()}`,
        assignmentId: assignment.id,
        semesterId: assignment.semesterId,
        classId: assignment.classId,
        subjectCode: assignment.subjectCode,
        subjectName: assignment.subjectName,
        teacherId: assignment.teacherId || currentUser?.email || "",
        teacherName: assignment.teacherName || currentUser?.name || "Giảng viên",
        sessionDate,
        periodsCount: Math.max(1, Math.min(10, Number(periodsCount) || 3)),
        topic: topic.trim() || `Buổi học ngày ${sessionDate}`,
        records,
        createdAt: new Date().toISOString()
      };

      await saveCourseAttendanceSession(newSession);
      setTopic("");
      setDraftStatuses({});
      notifyToast(`Đã lưu sổ điểm danh buổi ${sessionDate} (${records.length} sinh viên)!`, "success");
    } catch (err: any) {
      notifyToast("Lỗi lưu buổi điểm danh: " + (err?.message || err), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSyncToGradeSheet = () => {
    if (isLocked) {
      notifyToast("Bảng điểm đã khóa nộp. Vui lòng gửi yêu cầu mở khóa trước khi đồng bộ điểm CC.", "warning");
      return;
    }
    if (assignmentSessions.length === 0) {
      notifyToast("Chưa có buổi điểm danh nào để tính điểm chuyên cần (CC).", "warning");
      return;
    }
    const map: Record<string, { cc: number; bannedFromExam: boolean; absenceRate: number }> = {};
    studentAttendanceSummary.forEach(row => {
      map[row.studentId] = {
        cc: row.ccScore,
        bannedFromExam: row.bannedFromExam,
        absenceRate: row.absenceRate
      };
    });
    onSyncCcScores(map);
    notifyToast(`Đã đồng bộ điểm Chuyên cần (CC) & cảnh báo cấm thi cho ${studentAttendanceSummary.length} sinh viên sang Sổ điểm!`, "success");
  };

  return (
    <div className="space-y-6 font-sans">
      {/* KPI Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 shadow-sm ring-1 ring-slate-900/5">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Số buổi đã điểm danh</div>
          <div className="mt-1.5 text-2xl font-black font-mono tabular-nums text-slate-900">{assignmentSessions.length}</div>
          <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">{recordedTotalPeriods}/{plannedTotalPeriods} tiết kế hoạch</div>
        </div>
        <div className="bg-white rounded-2xl p-4 shadow-sm ring-1 ring-slate-900/5">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Sĩ số lớp học phần</div>
          <div className="mt-1.5 text-2xl font-black font-mono tabular-nums text-blue-700">{currentGrades.length}</div>
          <div className="text-xs text-slate-500 mt-0.5">{assignment.classId} • {assignment.credits} TC</div>
        </div>
        <div className="bg-white rounded-2xl p-4 shadow-sm ring-1 ring-slate-900/5">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Nguy cơ cấm thi (&gt;20%)</div>
          <div className={`mt-1.5 text-2xl font-black font-mono tabular-nums ${bannedCount > 0 ? "text-rose-600" : "text-emerald-600"}`}>
            {bannedCount}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Theo Quy chế đào tạo tín chỉ</div>
        </div>
        <div className="bg-white rounded-2xl p-4 shadow-sm ring-1 ring-slate-900/5 flex flex-col justify-between">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Liên thông Sổ điểm</div>
          <button
            type="button"
            disabled={isLocked || assignmentSessions.length === 0}
            onClick={handleSyncToGradeSheet}
            className="mt-2 min-h-[44px] w-full px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Đồng bộ điểm CC sang Sổ điểm</span>
          </button>
        </div>
      </div>

      {/* Create New Attendance Session */}
      <form onSubmit={handleSaveSession} className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm ring-1 ring-slate-900/5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <CalendarCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Điểm danh buổi học mới</h3>
              <p className="text-xs text-slate-500">Mặc định toàn bộ sinh viên là Có mặt — chỉ cần bấm đổi trạng thái các sinh viên vắng/muộn.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDraftStatuses({})}
            className="min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 bg-white ring-1 ring-slate-300 hover:bg-slate-50 cursor-pointer shrink-0"
          >
            Đặt tất cả: Có mặt
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày giảng dạy</label>
            <input
              type="date"
              required
              value={sessionDate}
              onChange={e => setSessionDate(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Số tiết buổi học</label>
            <input
              type="number"
              min={1}
              max={10}
              required
              value={periodsCount}
              onChange={e => setPeriodsCount(Number(e.target.value) || 3)}
              className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nội dung / Chương bài</label>
            <input
              type="text"
              value={topic}
              onChange={e => setTopic(e.target.value)}
              placeholder="VD: Chương 2 - Thực hành phương pháp giảng dạy"
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl ring-1 ring-slate-200/80 max-h-[380px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-slate-50 z-10 border-b border-slate-200/80">
              <tr className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4">Sinh viên</th>
                <th className="py-3 px-4 text-right">Trạng thái buổi học</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {currentGrades.map(g => {
                const currentStatus = draftStatuses[g.studentId] || "PRESENT";
                return (
                  <tr key={g.studentId} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900">{g.studentName}</div>
                      <div className="text-xs font-mono text-slate-500">{g.studentId}</div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {(["PRESENT", "LATE", "EXCUSED", "ABSENT"] as AttendanceStatus[]).map(st => {
                          const active = currentStatus === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() => setDraftStatuses(prev => ({ ...prev, [g.studentId]: st }))}
                              className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ring-1 ${
                                active
                                  ? STATUS_META[st].cls + " shadow-2xs"
                                  : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"
                              }`}
                            >
                              {STATUS_META[st].short}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || currentGrades.length === 0}
            className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 active:scale-[0.98] disabled:opacity-50 transition-all inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? "Đang lưu..." : "Lưu buổi điểm danh"}</span>
          </button>
        </div>
      </form>

      {/* Cumulative Attendance & CC Projection Table */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm ring-1 ring-slate-900/5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-slate-700" />
            <h3 className="text-base font-bold text-slate-900">Tổng hợp Chuyên cần, Điểm CC dự kiến & Điều kiện dự thi</h3>
          </div>
          <span className="text-xs font-semibold text-slate-500">Ngưỡng cấm thi: nghỉ &gt; 20% tổng số tiết</span>
        </div>

        <div className="overflow-x-auto rounded-xl ring-1 ring-slate-200/80">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase tracking-wider border-b border-slate-200/80">
                <th className="py-3 px-4">Sinh viên</th>
                <th className="py-3 px-3 text-right">Có mặt</th>
                <th className="py-3 px-3 text-right">Đi muộn</th>
                <th className="py-3 px-3 text-right">Tiết nghỉ (CP/KP)</th>
                <th className="py-3 px-3 text-right">Tỷ lệ nghỉ</th>
                <th className="py-3 px-3 text-right">Điểm CC tính toán</th>
                <th className="py-3 px-4 text-right">Điều kiện dự thi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {studentAttendanceSummary.map(row => (
                <tr key={row.studentId} className={row.bannedFromExam ? "bg-rose-50/50" : "hover:bg-slate-50/60"}>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{row.studentName}</div>
                    <div className="text-xs font-mono text-slate-500">{row.studentId}</div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">{row.presentSessions}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-700">{row.lateSessions}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                    {row.excusedPeriods} / <span className={row.absentPeriods > 0 ? "text-rose-600 font-bold" : ""}>{row.absentPeriods}</span>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold">
                    <span className={row.bannedFromExam ? "text-rose-600" : row.absenceRate > 12 ? "text-amber-600" : "text-slate-700"}>
                      {row.absenceRate.toFixed(1)}%
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-blue-700">
                    {row.ccScore.toFixed(1)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {row.bannedFromExam ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Không đủ ĐK thi
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Đủ điều kiện
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Recorded Sessions History */}
        {assignmentSessions.length > 0 && (
          <div className="pt-2 space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Lịch sử buổi điểm danh ({assignmentSessions.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {assignmentSessions.map(sess => {
                const absCount = sess.records.filter(r => r.status === "ABSENT" || r.status === "EXCUSED").length;
                return (
                  <div
                    key={sess.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 ring-1 ring-slate-200/70"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">{sess.topic || `Buổi ${sess.sessionDate}`}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        {sess.sessionDate} • {sess.periodsCount} tiết • Vắng: <strong className={absCount > 0 ? "text-rose-600" : "text-emerald-700"}>{absCount}</strong>/{sess.records.length}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (await requestConfirm(`Xóa buổi điểm danh ngày ${sess.sessionDate}?`)) {
                          await deleteCourseAttendanceSession(sess.id);
                          notifyToast("Đã xóa buổi điểm danh.", "info");
                        }
                      }}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                      title="Xóa buổi điểm danh"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
