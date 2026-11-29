import React, { useState, useEffect } from "react";
import { ClipboardCheck, Sparkles, CheckCircle2, Send, ShieldCheck, Layers } from "lucide-react";
import type { EvaluationResult } from "../types";
import { classifyConductGrade } from "../utils/academicRules";
import { notifyToast } from "./UiFeedback";

interface StudentSelfEvaluationCardProps {
  studentId: string;
  liveResult?: EvaluationResult | null;
  isLocked: boolean;
  onSubmitSelfScore: (
    studentId: string,
    scores: {
      studyPoints: number;
      violationPoints: number;
      extracurricularPoints: number;
      communityPoints: number;
      achievementPoints: number;
      selfComment?: string;
    }
  ) => Promise<void>;
}

const CRITERIA_ROWS = [
  { key: "studyPoints", code: "TC1", label: "Ý thức tham gia học tập", max: 20 },
  { key: "violationPoints", code: "TC2", label: "Ý thức chấp hành nội quy, quy chế, quy định", max: 25 },
  { key: "extracurricularPoints", code: "TC3", label: "Ý thức tham gia hoạt động chính trị, xã hội, văn hóa, CLB", max: 30 },
  { key: "communityPoints", code: "TC4", label: "Ý thức công dân trong quan hệ cộng đồng", max: 15 },
  { key: "achievementPoints", code: "TC5", label: "Ý thức & kết quả tham gia công tác cán bộ lớp, Đoàn - Hội, thành tích", max: 10 }
] as const;

export const StudentSelfEvaluationCard: React.FC<StudentSelfEvaluationCardProps> = ({
  studentId,
  liveResult,
  isLocked,
  onSubmitSelfScore
}) => {
  const existingSelf = liveResult?.studentSelfScore;

  const [studyPoints, setStudyPoints] = useState<number>(existingSelf?.studyPoints ?? liveResult?.studyPoints ?? 0);
  const [violationPoints, setViolationPoints] = useState<number>(existingSelf?.violationPoints ?? liveResult?.violationPoints ?? 25);
  const [extracurricularPoints, setExtracurricularPoints] = useState<number>(existingSelf?.extracurricularPoints ?? liveResult?.extracurricularPoints ?? 0);
  const [communityPoints, setCommunityPoints] = useState<number>(existingSelf?.communityPoints ?? liveResult?.communityPoints ?? 0);
  const [achievementPoints, setAchievementPoints] = useState<number>(existingSelf?.achievementPoints ?? liveResult?.achievementPoints ?? 0);
  const [selfComment, setSelfComment] = useState<string>(existingSelf?.selfComment || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (existingSelf) {
      setStudyPoints(existingSelf.studyPoints);
      setViolationPoints(existingSelf.violationPoints);
      setExtracurricularPoints(existingSelf.extracurricularPoints);
      setCommunityPoints(existingSelf.communityPoints);
      setAchievementPoints(existingSelf.achievementPoints);
      setSelfComment(existingSelf.selfComment || "");
    } else if (liveResult) {
      setStudyPoints(liveResult.studyPoints);
      setViolationPoints(liveResult.violationPoints);
      setExtracurricularPoints(liveResult.extracurricularPoints);
      setCommunityPoints(liveResult.communityPoints);
      setAchievementPoints(liveResult.achievementPoints);
    }
  }, [existingSelf?.submittedAt, liveResult?.studentId]);

  const selfTotal = studyPoints + violationPoints + extracurricularPoints + communityPoints + achievementPoints;
  const selfGrade = classifyConductGrade(selfTotal);

  const valuesMap: Record<(typeof CRITERIA_ROWS)[number]["key"], [number, (v: number) => void]> = {
    studyPoints: [studyPoints, setStudyPoints],
    violationPoints: [violationPoints, setViolationPoints],
    extracurricularPoints: [extracurricularPoints, setExtracurricularPoints],
    communityPoints: [communityPoints, setCommunityPoints],
    achievementPoints: [achievementPoints, setAchievementPoints]
  };

  const handleCopySuggested = () => {
    if (!liveResult) return;
    setStudyPoints(liveResult.studyPoints);
    setViolationPoints(liveResult.violationPoints);
    setExtracurricularPoints(liveResult.extracurricularPoints);
    setCommunityPoints(liveResult.communityPoints);
    setAchievementPoints(liveResult.achievementPoints);
    notifyToast("Đã điền nhanh theo mức điểm hệ thống gợi ý.", "info");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId || isLocked) return;
    try {
      setSaving(true);
      await onSubmitSelfScore(studentId, {
        studyPoints,
        violationPoints,
        extracurricularPoints,
        communityPoints,
        achievementPoints,
        selfComment
      });
      notifyToast(`Đã nộp Phiếu tự đánh giá ĐRL (${selfTotal}/100đ — ${selfGrade}) thành công!`, "success");
    } catch (err: any) {
      notifyToast("Lỗi khi nộp phiếu tự đánh giá: " + (err?.message || err), "error");
    } finally {
      setSaving(false);
    }
  };

  const workflowStages = [
    { label: "1. SV tự chấm", done: Boolean(existingSelf), score: existingSelf?.totalPoints },
    { label: "2. Tổ trưởng", done: Boolean(liveResult?.groupLeaderScore?.approved), score: liveResult?.groupLeaderScore?.totalPoints },
    { label: "3. BCS lớp", done: ["APPROVED_CLASS", "APPROVED_ADVISER", "APPROVED_FACULTY", "APPROVED_ADMIN", "LOCKED"].includes(liveResult?.status || ""), score: liveResult?.totalPoints },
    { label: "4. CVHT duyệt", done: ["APPROVED_ADVISER", "APPROVED_FACULTY", "APPROVED_ADMIN", "LOCKED"].includes(liveResult?.status || ""), score: liveResult?.totalPoints },
    { label: "5. Khoa / Phân hiệu", done: ["APPROVED_FACULTY", "APPROVED_ADMIN", "LOCKED"].includes(liveResult?.status || ""), score: liveResult?.totalPoints }
  ];

  return (
    <section className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm ring-1 ring-slate-900/5 space-y-5 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-slate-900 leading-tight">
                Phiếu Sinh viên Tự Đánh Giá Điểm Rèn Luyện
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 ring-1 ring-blue-600/15">
                Chuẩn Thông tư 16/2015/TT-BGDĐT
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Đối chiếu song song 5 cấp thẩm định (Hệ thống → SV tự chấm → Tổ trưởng → BCS lớp → CVHT & Khoa).
            </p>
          </div>
        </div>

        {!isLocked && (
          <button
            type="button"
            onClick={handleCopySuggested}
            className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-white ring-1 ring-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 active:scale-[0.98] transition-all inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Sparkles className="w-4 h-4 text-blue-600" />
            <span>Điền theo gợi ý hệ thống</span>
          </button>
        )}
      </div>

      {/* 5-Stage Progress Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {workflowStages.map((st, idx) => (
          <div
            key={idx}
            className={`rounded-xl p-3 ring-1 transition-all ${
              st.done
                ? "bg-emerald-50/70 ring-emerald-200 text-emerald-900"
                : "bg-slate-50/80 ring-slate-200/80 text-slate-600"
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-semibold truncate">{st.label}</span>
              {st.done ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
            </div>
            <div className="mt-1.5 text-sm font-bold font-mono tabular-nums">
              {st.done && st.score !== undefined ? `${st.score} đ` : "Chờ duyệt"}
            </div>
          </div>
        ))}
      </div>

      {/* Parallel 5-Criteria Self-Scoring Table */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="overflow-x-auto rounded-xl ring-1 ring-slate-200/80">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase tracking-wider border-b border-slate-200/80">
                <th className="py-3 px-4">Nhóm tiêu chí</th>
                <th className="py-3 px-3 text-right">Khung tối đa</th>
                <th className="py-3 px-3 text-right">Hệ thống gợi ý</th>
                <th className="py-3 px-3 text-right">Tổ trưởng</th>
                <th className="py-3 px-4 text-right">SV tự chấm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {CRITERIA_ROWS.map(row => {
                const [val, setter] = valuesMap[row.key];
                const sysVal = liveResult ? (liveResult as any)[row.key] ?? 0 : 0;
                const glVal = liveResult?.groupLeaderScore ? (liveResult.groupLeaderScore as any)[row.key] : undefined;
                return (
                  <tr key={row.code} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{row.code}. {row.label}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500 font-medium">
                      {row.max}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-blue-700 font-semibold">
                      {sysVal}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 font-medium">
                      {glVal !== undefined ? glVal : "—"}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <input
                        type="number"
                        min={0}
                        max={row.max}
                        disabled={isLocked}
                        value={val}
                        onChange={e => {
                          const num = Math.max(0, Math.min(row.max, Number(e.target.value) || 0));
                          setter(num);
                        }}
                        className="w-20 min-h-[40px] px-2.5 py-1.5 text-right font-mono tabular-nums font-bold text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 disabled:bg-slate-100 disabled:text-slate-500"
                      />
                    </td>
                  </tr>
                );
              })}
              <tr className="bg-slate-50/90 font-bold text-slate-900">
                <td className="py-3.5 px-4">TỔNG ĐIỂM RÈN LUYỆN</td>
                <td className="py-3.5 px-3 text-right font-mono tabular-nums">100</td>
                <td className="py-3.5 px-3 text-right font-mono tabular-nums text-blue-700">{liveResult?.totalPoints ?? 0}</td>
                <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700">
                  {liveResult?.groupLeaderScore?.totalPoints ?? "—"}
                </td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums text-indigo-700 text-base">
                  {selfTotal} <span className="text-xs font-sans font-semibold text-slate-600">({selfGrade})</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700">
            Tự nhận xét / Giải trình minh chứng (gửi Ban Cán sự lớp & Cố vấn học tập):
          </label>
          <textarea
            rows={2}
            disabled={isLocked}
            value={selfComment}
            onChange={e => setSelfComment(e.target.value)}
            placeholder="VD: Tham gia đầy đủ hoạt động Đoàn - Hội, nộp minh chứng hiến máu nhân đạo và giữ vững nề nếp lớp..."
            className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 disabled:bg-slate-50"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            {existingSelf ? (
              <span>
                Đã nộp phiếu tự chấm gần nhất lúc{" "}
                <strong className="font-mono text-slate-700">
                  {new Date(existingSelf.submittedAt).toLocaleString("vi-VN", { hour12: false })}
                </strong>
              </span>
            ) : (
              <span>Chưa nộp phiếu tự chấm trong học kỳ hiện tại.</span>
            )}
          </div>

          <button
            type="submit"
            disabled={isLocked || saving}
            className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-sm shadow-blue-600/20 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{saving ? "Đang nộp phiếu..." : existingSelf ? "Cập nhật phiếu tự chấm" : "Ký xác nhận & Nộp phiếu"}</span>
          </button>
        </div>
      </form>
    </section>
  );
};
