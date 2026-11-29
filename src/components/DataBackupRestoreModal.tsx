import React, { useState, useRef } from "react";
import { Download, Upload, ShieldCheck, Database, RefreshCw, X, AlertTriangle, CheckCircle2, FileJson, Trash2, RotateCcw, Clock } from "lucide-react";
import { useUniHub } from "../state";
import { UserRole } from "../types";
import { notifyToast, requestConfirm } from "./UiFeedback";

interface DataBackupRestoreModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DataBackupRestoreModal: React.FC<DataBackupRestoreModalProps> = ({ isOpen, onClose }) => {
  const { 
    currentUser,
    students, 
    users, 
    teacherAssignments, 
    subjectGradeSheets, 
    schedules, 
    results, 
    evidence, 
    organizations, 
    members, 
    activities, 
    attendance, 
    dailyAttendance,
    announcements, 
    criteria,
    classReviews,
    facultyReviews,
    groupCriteria,
    groupAttendances,
    systemFeedbacks,
    gradingRules,
    period,
    customClasses,
    gradeAppeals,
    unlockRequests,
    gradeAuditLogs,
    registrationPeriods,
    courseOfferings,
    creditEnrollments,
    customSemesters,
    congressCampaigns,
    classCongresses,
    courseAttendanceSessions,
    serviceRequests,
    residencyRecords,
    earlyWarningLogs,
    graduationChecklists,
    systemNotifications,
    restoreAllDataBackup,
    recycleBin,
    restoreClassFromRecycleBin,
    purgeClassPermanently
  } = useUniHub();

  const [restoreStatus, setRestoreStatus] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
    return (
      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in text-sans">
        <div className="bg-white rounded-2xl border border-rose-200 shadow-2xl max-w-md w-full p-6 text-center space-y-4">
          <div className="w-12 h-12 bg-rose-100 rounded-full flex items-center justify-center mx-auto text-rose-600">
            <AlertTriangle size={24} />
          </div>
          <h3 className="text-base font-bold text-slate-800">Không có quyền truy cập Sao lưu CSDL</h3>
          <p className="text-xs text-slate-500">Chức năng sao lưu và khôi phục CSDL chỉ dành cho Quản trị viên (Admin) và Cán bộ Phòng Đào tạo.</p>
          <button onClick={onClose} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer">Đóng</button>
        </div>
      </div>
    );
  }

  // 1. Export JSON backup of entire database
  const handleExportBackup = () => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      notifyToast("Chỉ Quản trị viên hệ thống (Admin) hoặc Phòng Đào tạo mới có quyền xuất bản sao lưu CSDL.");
      return;
    }
    try {
      const backupPayload = {
        metadata: {
          system: "UniHubHG - Đại học Thái Nguyên tại Hà Giang",
          version: "5.0.0",
          schemaPolicy: "NON_DESTRUCTIVE_ADDITIVE_MERGE",
          exportedAt: new Date().toISOString(),
          totalStudents: students.length,
          totalUsers: users.length,
          totalClasses: customClasses.length,
          totalAppeals: gradeAppeals.length,
          totalCreditEnrollments: creditEnrollments.length,
          totalServiceRequests: serviceRequests.length,
          totalResidencyRecords: residencyRecords.length
        },
        data: {
          students,
          users,
          teacherAssignments,
          subjectGradeSheets,
          schedules,
          results,
          evidence,
          organizations,
          members,
          activities,
          attendance,
          dailyAttendance,
          announcements,
          criteria,
          classReviews,
          facultyReviews,
          groupCriteria,
          groupAttendances,
          systemFeedbacks,
          systemNotifications,
          gradingRules,
          period,
          customClasses,
          gradeAppeals,
          unlockRequests,
          gradeAuditLogs,
          registrationPeriods,
          courseOfferings,
          creditEnrollments,
          customSemesters,
          congressCampaigns,
          classCongresses,
          courseAttendanceSessions,
          serviceRequests,
          residencyRecords,
          earlyWarningLogs,
          graduationChecklists,
          recycleBin
        }
      };

      const jsonStr = JSON.stringify(backupPayload, null, 2);
      const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const dateStr = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `UniHubHG_Backup_CSDL_${dateStr}_${Date.now()}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      notifyToast("Lỗi khi xuất file sao lưu: " + (err?.message || err));
    }
  };

  // 2. Import JSON backup and restore into state, localStorage, and Firestore
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setRestoreError(null);
    setRestoreStatus(null);

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);

        // Kiểm tra tính hợp lệ của file backup
        const dataPayload = parsed.data || parsed;
        if (!dataPayload.students && !dataPayload.users) {
          throw new Error("Tệp không đúng định dạng sao lưu UniHubHG (thiếu mảng students/users).");
        }

        if (currentUser?.role !== UserRole.ADMIN) {
          throw new Error("Chỉ Quản trị viên hệ thống (Admin) mới có quyền khôi phục CSDL.");
        }

        if (restoreAllDataBackup) {
          await restoreAllDataBackup(dataPayload);
          setRestoreStatus(`Khôi phục thành công! Đã phục hồi ${(dataPayload.students || []).length} sinh viên, ${(dataPayload.users || []).length} tài khoản người dùng và toàn bộ dữ liệu kèm theo.`);
        } else {
          // Fallback lưu trực tiếp
          localStorage.setItem("unihub_students", JSON.stringify(dataPayload.students || []));
          localStorage.setItem("unihub_students_backup", JSON.stringify(dataPayload.students || []));
          localStorage.setItem("unihub_users", JSON.stringify(dataPayload.users || []));
          localStorage.setItem("unihub_users_backup", JSON.stringify(dataPayload.users || []));
          setRestoreStatus("Đã khôi phục dữ liệu vào bộ nhớ an toàn. Vui lòng tải lại trang.");
        }
      } catch (err: any) {
        setRestoreError("Không thể đọc hoặc khôi phục tệp: " + (err?.message || err));
      } finally {
        setIsProcessing(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    };

    reader.onerror = () => {
      setRestoreError("Đã xảy ra lỗi trong quá trình đọc tệp tin.");
      setIsProcessing(false);
    };

    reader.readAsText(file);
  };

  // Phục hồi nhanh từ bản sao lưu Local Storage tự động
  const handleRestoreFromLocalShield = async () => {
    try {
      if (currentUser?.role !== UserRole.ADMIN) {
        notifyToast("Chỉ Quản trị viên hệ thống (Admin) mới có quyền khôi phục dữ liệu.");
        return;
      }
      const backupStuds = localStorage.getItem("unihub_students_backup");
      const backupUsers = localStorage.getItem("unihub_users_backup");
      if (!backupStuds && !backupUsers) {
        notifyToast("Chưa có bản sao lưu dự phòng tự động nào được ghi nhận trên trình duyệt này!");
        return;
      }
      const studs = backupStuds ? JSON.parse(backupStuds) : [];
      const usrs = backupUsers ? JSON.parse(backupUsers) : [];
      if ((await requestConfirm(`Tìm thấy bản sao lưu bảo vệ gồm ${studs.length} sinh viên và ${usrs.length} tài khoản. Bạn có chắc chắn muốn khôi phục ngay không?`))) {
        if (restoreAllDataBackup) {
          restoreAllDataBackup({ students: studs, users: usrs });
        }
        notifyToast("Đã khôi phục thành công từ bản sao lưu dự phòng tự động!");
      }
    } catch (e: any) {
      notifyToast("Lỗi khi khôi phục từ bản dự phòng: " + e.message);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in text-sans">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full overflow-hidden flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="p-2 bg-indigo-500/20 text-indigo-300 rounded-xl border border-indigo-400/20">
              <ShieldCheck size={20} />
            </span>
            <div>
              <h3 className="text-sm font-black uppercase tracking-wide">Trung Tâm Bảo Vệ & Sao Lưu Dữ Liệu</h3>
              <p className="text-xs text-slate-300">Bảo toàn vĩnh viễn dữ liệu sinh viên, học vụ và tài khoản người dùng</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 text-xs text-slate-700 max-h-[75vh] overflow-y-auto">
          {/* Status summary banner */}
          <div className="p-3.5 bg-indigo-50/80 border border-indigo-200 rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Database className="text-indigo-600" size={18} />
              <div>
                <span className="text-xs text-slate-500 font-bold uppercase block">Trạng thái CSDL hiện thời</span>
                <span className="text-xs font-black text-slate-900">
                  {students.length} Sinh viên &bull; {users.length} Tài khoản &bull; {teacherAssignments.length} Lớp học phần
                </span>
              </div>
            </div>
            <span className="px-2 py-1 text-xs font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 rounded-md border border-emerald-200">
              Đã kích hoạt lá chắn bảo vệ
            </span>
          </div>

          {/* Option 1: Tải file sao lưu JSON về máy cá nhân */}
          <div className="p-4 bg-white border border-slate-200 hover:border-indigo-200 rounded-xl space-y-2.5 shadow-2xs">
            <div className="flex items-start justify-between">
              <div className="space-y-0.5">
                <div className="font-extrabold text-slate-900 flex items-center gap-1.5 text-xs">
                  <Download size={14} className="text-indigo-600" />
                  <span>1. Xuất file Sao lưu Toàn bộ CSDL về Máy tính (.json)</span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Tải về bản sao lưu toàn vẹn chứa tất cả danh sách sinh viên, điểm GPA, thời khóa biểu, tài khoản và quy chế. Quý Thầy/Cô có thể lưu vào máy cá nhân hoặc Google Drive để không bao giờ bị mất dữ liệu.
                </p>
              </div>
            </div>
            <button
              onClick={handleExportBackup}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl flex items-center gap-2 cursor-pointer shadow-sm transition-all"
            >
              <Download size={13} />
              <span>Tải Bản Sao Lưu (.json) Về Máy</span>
            </button>
          </div>

          {currentUser?.role === UserRole.ADMIN ? (
            <>
              {/* Option 2: Nạp file sao lưu JSON để khôi phục */}
              <div className="p-4 bg-white border border-slate-200 hover:border-emerald-200 rounded-xl space-y-2.5 shadow-2xs">
                <div className="space-y-0.5">
                  <div className="font-extrabold text-slate-900 flex items-center gap-1.5 text-xs">
                    <Upload size={14} className="text-emerald-600" />
                    <span>2. Khôi phục CSDL từ File Sao lưu (.json)</span>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Khôi phục lại toàn bộ sinh viên và tài khoản từ file backup đã lưu trước đó. Dữ liệu sẽ được ghi đè an toàn và đồng bộ ngay tức thì lên đám mây.
                  </p>
                </div>

                <input 
                  type="file" 
                  ref={fileInputRef}
                  accept=".json" 
                  onChange={handleFileSelect}
                  className="hidden" 
                  id="data-backup-file-input"
                />
                <label
                  htmlFor="data-backup-file-input"
                  className={`px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl inline-flex items-center gap-2 cursor-pointer shadow-sm transition-all ${isProcessing ? "opacity-50 pointer-events-none" : ""}`}
                >
                  <FileJson size={13} />
                  <span>{isProcessing ? "Đang xử lý..." : "Chọn Tệp JSON Để Khôi Phục"}</span>
                </label>
              </div>

              {/* Option 3: Phục hồi tức thì từ Bản dự phòng ngầm (Local Shield Slot) */}
              <div className="p-4 bg-amber-50/50 border border-amber-200/80 rounded-xl space-y-2.5">
                <div className="space-y-0.5">
                  <div className="font-extrabold text-amber-900 flex items-center gap-1.5 text-xs">
                    <RefreshCw size={13} className="text-amber-700" />
                    <span>3. Phục hồi khẩn cấp từ Bản sao ngầm (Local Backup Slot)</span>
                  </div>
                  <p className="text-xs text-amber-800 leading-relaxed">
                    Hệ thống luôn tự động lưu riêng một bản sao dự phòng của danh sách sinh viên & tài khoản. Nếu vừa bấm nhầm hoặc bị lỗi hiển thị, Thầy/Cô có thể bấm khôi phục ngay.
                  </p>
                </div>
                <button
                  onClick={handleRestoreFromLocalShield}
                  className="px-3.5 py-1.5 bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs rounded-lg inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
                >
                  <RefreshCw size={12} />
                  <span>Khôi Phục Bản Sao Ngầm</span>
                </button>
              </div>
            </>
          ) : (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-slate-600">
              <div className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                <AlertTriangle size={14} className="text-amber-500" />
                <span>Quyền khôi phục CSDL dành riêng cho Quản trị viên (Admin)</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-500">
                Cán bộ Phòng Đào tạo được phép xuất file sao lưu để lưu trữ ngoại tuyến an toàn. Để khôi phục dữ liệu toàn hệ thống từ tệp sao lưu, vui lòng liên hệ Quản trị viên.
              </p>
            </div>
          )}

          {/* Section: Thùng Rác Lớp Học (Lưu trữ ngầm 7 ngày) */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-extrabold text-slate-900 text-xs">
                <Trash2 size={14} className="text-rose-600" />
                <span>Thùng Rác Lớp Học (Tự Động Xóa Sau 7 Ngày)</span>
              </div>
              <span className="px-2 py-0.5 bg-rose-100 text-rose-700 text-xs font-bold rounded-full">
                {recycleBin.length} mục
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Các lớp đã xóa được đóng gói lưu ngầm trong 7 ngày để đảm bảo an toàn. Chỉ khôi phục khi cán bộ bấm thủ công bên dưới. Sau 7 ngày, hệ thống sẽ tự động tiêu hủy vĩnh viễn.
            </p>

            {recycleBin.length === 0 ? (
              <div className="p-3 bg-white border border-dashed border-slate-200 rounded-lg text-center text-slate-400 text-xs">
                Thùng rác trống. Không có lớp nào bị xóa trong 7 ngày qua.
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {recycleBin.map((item) => {
                  const daysLeft = Math.max(0, Math.ceil((new Date(item.expiresAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000)));
                  return (
                    <div 
                      key={item.id} 
                      className="p-3 bg-white border border-slate-200 rounded-lg flex items-center justify-between gap-3 shadow-2xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-slate-900 text-xs truncate">{item.name}</span>
                          <span className={`px-2 py-0.5 text-xs font-bold rounded flex items-center gap-1 ${daysLeft <= 2 ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800"}`}>
                            <Clock size={10} />
                            <span>Còn {daysLeft} ngày</span>
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {item.itemCount || item.data?.students?.length || 0} SV &bull; Xóa bởi {item.deletedBy} &bull; {new Date(item.deletedAt).toLocaleDateString("vi-VN")}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={async () => {
                            if ((await requestConfirm(`Bạn có chắc muốn khôi phục Lớp "${item.name}" cùng toàn bộ sinh viên và dữ liệu học vụ trở lại hệ thống hoạt động?`))) {
                              setIsProcessing(true);
                              try {
                                await restoreClassFromRecycleBin(item.name);
                                setRestoreStatus(`Đã khôi phục thành công Lớp ${item.name}! Lớp đã xuất hiện trở lại trong danh mục hoạt động.`);
                              } catch (err: any) {
                                setRestoreError(`Lỗi khi khôi phục lớp: ${err?.message || err}`);
                              } finally {
                                setIsProcessing(false);
                              }
                            }
                          }}
                          disabled={isProcessing}
                          className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg inline-flex items-center gap-1 cursor-pointer shadow-xs transition-all disabled:opacity-50"
                          title="Khôi phục lớp học này"
                        >
                          <RotateCcw size={11} />
                          <span>Khôi Phục</span>
                        </button>

                        <button
                          onClick={async () => {
                            if ((await requestConfirm(`CẢNH BÁO: Bạn có chắc muốn XÓA VĨNH VIỄN Lớp "${item.name}" khỏi Thùng rác ngay bây giờ? Hành động này không thể hoàn tác!`))) {
                              setIsProcessing(true);
                              try {
                                await purgeClassPermanently(item.name);
                                setRestoreStatus(`Đã xóa vĩnh viễn Lớp ${item.name} khỏi Thùng rác!`);
                              } catch (err: any) {
                                setRestoreError(`Lỗi khi xóa vĩnh viễn: ${err?.message || err}`);
                              } finally {
                                setIsProcessing(false);
                              }
                            }
                          }}
                          disabled={isProcessing}
                          className="px-2 py-1.5 bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 font-bold text-xs rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                          title="Xóa vĩnh viễn khỏi thùng rác ngay"
                        >
                          <Trash2 size={11} />
                          <span>Xóa Luôn</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Result alerts */}
          {restoreStatus && (
            <div className="p-3.5 bg-emerald-50 text-emerald-800 rounded-xl border border-emerald-200 flex items-start gap-2">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
              <div className="text-xs font-medium leading-relaxed">{restoreStatus}</div>
            </div>
          )}

          {restoreError && (
            <div className="p-3.5 bg-rose-50 text-rose-800 rounded-xl border border-rose-200 flex items-start gap-2">
              <AlertTriangle size={16} className="text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs font-medium leading-relaxed">{restoreError}</div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-3.5 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs rounded-xl cursor-pointer transition-colors"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
