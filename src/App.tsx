/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Component, Suspense, lazy, useState, useEffect } from "react";
import * as QRCode from "qrcode";
import { 
  getPortalMode, 
  isStaffPortal, 
  isStudentPortal, 
  isAdminPortal,
  STAFF_PORTAL_URL, 
  STUDENT_PORTAL_URL,
  ADMIN_PORTAL_URL 
} from "./utils/portalMode";
import { UniHubProvider, useUniHub, normalizeClassId, getCachedAvatar, rememberAvatar } from "./state";
import { UserRole, isOrgRole, STUDENT_FIELDS_META, Student, SEMESTER_LIST, convertGoogleDriveUrlToDirectUrl, getStudentStartYear, getSemesterStartYear } from "./types";
import { TnuLogo } from "./components/TnuLogo";
import { StudentVerificationPage } from "./components/StudentVerificationPage";
import { UiFeedbackHost, notifyToast, requestConfirm } from "./components/UiFeedback";
import { getFriendlyRoleName } from "./constants/terminology";
import { 
  LogOut, 
  School, 
  BookOpen, 
  User, 
  Cpu, 
  HelpCircle,
  GraduationCap,
  Users,
  UserCheck,
  ShieldAlert,
  Settings,
  Home,
  ClipboardList,
  Award,
  Calendar,
  FileText,
  PlusCircle,
  Megaphone,
  UserPlus,
  UploadCloud,
  FileCode,
  BarChart2,
  Lock,
  Clock,
  ChevronLeft,
  ChevronRight,
  Bell,
  Trash2,
  Inbox,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Check,
  Info,
  X,
  MapPin,
  Sparkles,
  ChevronDown,
  RefreshCw,
  Upload,
  MessageSquare,
  FileSpreadsheet,
  Grid,
  Menu,
  Globe,
  LayoutDashboard,
  IdCard,
  Vote,
  Building2,
  Wallet
} from "lucide-react";

const AdviserIcon = ShieldAlert;

import { uploadAvatarHybrid } from "./utils/imageCompressor";
import { LoginScreen } from "./components/LoginScreen";
import {
  STUDENT_CARD_DEFAULT_AVATAR,
  STUDENT_CARD_TEMPLATE,
  STUDENT_VERIFICATION_PATH,
  formatFacultyName,
  formatStudentDob,
  getStudentCardCourse,
  getStudentCardValidity,
  getStudentVerificationUrl,
  formatStudentCardName,
  resolveTrainingStudent
} from "./utils/studentCard";
import { getRouteForTab, getDefaultTabForRole } from "./utils/routeUtils";
const safeLazy = (importer: () => Promise<any>, namedExport: string) => {
  return lazy(async () => {
    try {
      const module = await importer();
      const Component = module[namedExport] || module.default;
      if (!Component) {
        throw new Error(`Export ${namedExport} not found in module`);
      }
      return { default: Component };
    } catch (err) {
      console.error(`Chunk load failure for ${namedExport}:`, err);
      const reloadKey = `chunk_reload_${namedExport}`;
      if (typeof window !== "undefined" && !sessionStorage.getItem(reloadKey)) {
        sessionStorage.setItem(reloadKey, "true");
        window.location.reload();
      }
      const SafeFallback: React.FC = () => (
        <div className="p-8 text-center bg-white rounded-2xl shadow-xs border border-slate-200 m-6 max-w-lg mx-auto">
          <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <ShieldAlert size={28} />
          </div>
          <h3 className="text-base font-bold text-slate-800">Không thể nạp phân hệ</h3>
          <p className="text-xs text-slate-500 mt-1">Đã có bản cập nhật mới hoặc kết nối mạng bị gián đoạn. Vui lòng bấm để tải lại.</p>
          <button
            onClick={() => {
              sessionStorage.removeItem(reloadKey);
              window.location.reload();
            }}
            className="mt-4 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
          >
            Tải lại phân hệ
          </button>
        </div>
      );
      return { default: SafeFallback };
    }
  });
};

import { SEED_STUDENTS } from "./data";
const StudentPortal = safeLazy(() => import("./components/StudentPortal"), "StudentPortal");
const OrganizerPortal = safeLazy(() => import("./components/OrganizerPortal"), "OrganizerPortal");
const TrainingPortal = safeLazy(() => import("./components/TrainingPortal"), "TrainingPortal");
const ClassPortal = safeLazy(() => import("./components/ClassPortal"), "ClassPortal");
const AdviserPortal = safeLazy(() => import("./components/AdviserPortal"), "AdviserPortal");
const FacultyPortal = safeLazy(() => import("./components/FacultyPortal"), "FacultyPortal");
const AdminPortal = safeLazy(() => import("./components/AdminPortal"), "AdminPortal");
const TeacherPortal = safeLazy(() => import("./components/TeacherPortal"), "TeacherPortal");
const ClassStatisticsBottom = safeLazy(() => import("./components/ClassStatisticsBottom"), "ClassStatisticsBottom");
const CongressPortal = safeLazy(() => import("./components/CongressPortal"), "CongressPortal");
const OneStopServicesView = safeLazy(() => import("./components/OneStopServicesView"), "OneStopServicesView");
const CurriculumTuitionView = safeLazy(() => import("./components/CurriculumTuitionView"), "CurriculumTuitionView");
const EarlyWarningView = safeLazy(() => import("./components/EarlyWarningView"), "EarlyWarningView");
const ResidencyDormView = safeLazy(() => import("./components/ResidencyDormView"), "ResidencyDormView");
const RegulationAssistantModal = safeLazy(() => import("./components/RegulationAssistantModal"), "RegulationAssistantModal");

const PortalLoader: React.FC = () => (
  <div className="min-h-[45vh] flex items-center justify-center">
    <div className="rounded-3xl border border-white/60 bg-white/80 px-8 py-6 text-center shadow-2xl shadow-indigo-100/60 backdrop-blur-xl">
      <div className="mx-auto mb-4 h-11 w-11 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
      <p className="text-sm font-bold text-slate-700">Đang tải phân hệ...</p>
      <p className="mt-1 text-xs text-slate-500">UniHub đang tối ưu tài nguyên cho đúng vai trò của bạn.</p>
    </div>
  </div>
);
interface NotificationItem {
  id: string;
  title: string;
  message: string;
  time: string;
  type: "info" | "success" | "warning" | "alert";
  isRead: boolean;
  linkTab?: string;
  isClubAnnouncement?: boolean;
  clubName?: string;
  fullContent?: string;
  activityId?: string;
}

const AppContent: React.FC = () => {
  const { 
    currentUser, 
    logout, 
    period, 
    activePortletTab, 
    setActivePortletTab,
    announcements,
    activities,
    registerForActivity,
    attendance,
    students,
    organizations,
    members,
    resetToSeeds,
    updateStudentProfile,
    selectedSemesterId,
    setSelectedSemesterId,
    evidence,
    classReviews,
    facultyReviews,
    feedbacks,
    results,
    dailyAttendance,
    groupAttendances,
    sendSystemFeedback,
    themeConfig,
    unlockRequests,
    gradeAppeals,
    teacherAssignments,
    syncFreshFromCloud,
    systemNotifications,
    classCongresses,
    serviceRequests
  } = useUniHub();

  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [showRegulationAssistant, setShowRegulationAssistant] = useState(false);
  const [showNotificationsDropdown, setShowNotificationsDropdown] = useState(false);
  const [showProfileDropdown, setShowProfileDropdown] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileTab, setProfileTab] = useState<"info" | "password">("info");
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  // Tự động làm mới dữ liệu từ Cloud khi người dùng truy cập / có phiên đăng nhập
  React.useEffect(() => {
    if (currentUser?.id) {
      syncFreshFromCloud().catch(err => {
        console.warn("Auto fresh sync cloud error:", err);
      });
    }
  }, [currentUser?.id]);

  // Safeguard: Automatically normalize and redirect invalid cross-portal URLs
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const portalMode = getPortalMode();
    const pathname = window.location.pathname;

    if (portalMode === "STUDENT") {
      const staffPrefixes = ["/to-chuc", "/dao-tao", "/co-van", "/khoa", "/giang-vien", "/quan-tri", "/ban-can-su"];
      const isStaffRoute = staffPrefixes.some(p => pathname.startsWith(p));
      if (isStaffRoute) {
        console.warn(`[RouteGuard] Normalizing route from ${pathname} on Student Portal.`);
        if (currentUser) {
          setActivePortletTab("TRANG_CHU");
          window.history.replaceState({ role: currentUser.role, tab: "TRANG_CHU" }, "", "/sinh-vien/trang-chu");
        } else {
          window.history.replaceState(null, "", "/");
        }
      }
    } else if (portalMode === "STAFF") {
      if (pathname.startsWith("/sinh-vien")) {
        console.warn(`[RouteGuard] Normalizing student route from ${pathname} on Staff Portal.`);
        if (currentUser) {
          const defaultTab = getDefaultTabForRole(currentUser.role);
          setActivePortletTab(defaultTab);
          const defaultPath = getRouteForTab(currentUser.role, defaultTab);
          window.history.replaceState({ role: currentUser.role, tab: defaultTab }, "", defaultPath);
        } else {
          window.history.replaceState(null, "", "/");
        }
      }
    }
  }, [currentUser?.role, currentUser?.id]);

  const handleFreshSync = async () => {
    setIsSyncingCloud(true);
    try {
      await syncFreshFromCloud();
    } catch (e) {
      console.warn("Lỗi sync cloud:", e);
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [feedbackCategory, setFeedbackCategory] = useState("Giao diện");
  const [feedbackTitle, setFeedbackTitle] = useState("");
  const [feedbackContent, setFeedbackContent] = useState("");
  const [isSendingFeedback, setIsSendingFeedback] = useState(false);

  // States for Editing profile
  const [editName, setEditName] = useState("");
  const [editAvatar, setEditAvatar] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editOldPassword, setEditOldPassword] = useState("");
  const [editPasswordConfirm, setEditPasswordConfirm] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [showStudentIdCard, setShowStudentIdCard] = useState(false);
  const [studentCardQrDataUrl, setStudentCardQrDataUrl] = useState("");
  const [profileSuccessMsg, setProfileSuccessMsg] = useState("");
  const [profileFields, setProfileFields] = useState<Partial<any>>({});
  const [activeSubProfileTab, setActiveSubProfileTab] = useState<"personal" | "family" | "education" | "account">("personal");

  const isStudentOrMonitor = currentUser?.role === UserRole.STUDENT || currentUser?.role === UserRole.CLASS_MONITOR;
  const studentObj = isStudentOrMonitor 
    ? (() => {
        const found = resolveTrainingStudent(currentUser, students, SEED_STUDENTS);
        if (!found || !found.id) return undefined;
        const targetId = found.id || currentUser?.targetId || currentUser?.username?.split("@")[0] || "";
        const persistentAvatar = found.avatar || currentUser?.avatar || getCachedAvatar(targetId, currentUser?.targetId, currentUser?.username, currentUser?.id, currentUser?.email);
        if (persistentAvatar) {
          rememberAvatar(persistentAvatar, targetId, currentUser?.targetId, currentUser?.username, currentUser?.id, currentUser?.email);
        }
        return {
          ...found,
          avatar: persistentAvatar || found.avatar
        } as Student;
      })()
    : undefined;
  const studentId = studentObj?.id || (isStudentOrMonitor ? currentUser?.targetId : undefined);

  // Sync profile editing states for detailed student fields
  React.useEffect(() => {
    if (currentUser && !showProfileModal) {
      const persistentAvatar = studentObj?.avatar || currentUser?.avatar || getCachedAvatar(studentId, currentUser?.targetId, currentUser?.username, currentUser?.id, currentUser?.email) || `https://api.dicebear.com/7.x/avataaars/svg?seed=${currentUser.username}`;
      setEditName(currentUser.name);
      setEditAvatar(persistentAvatar);
      
      const seedMatch = SEED_STUDENTS.find(s => 
        (currentUser.targetId && s.id === currentUser.targetId) ||
        (currentUser.username && (s.id === currentUser.username || (s as any).code === currentUser.username)) ||
        (currentUser.email && s.email === currentUser.email) ||
        (currentUser.targetId && s.id.toLowerCase() === currentUser.targetId.toLowerCase()) ||
        (currentUser.username && (s.id.toLowerCase() === currentUser.username.toLowerCase() || (s as any).code?.toLowerCase() === currentUser.username.toLowerCase())) ||
        (currentUser.email && s.email && s.email.toLowerCase() === currentUser.email.toLowerCase())
      );
      const effectiveStudent = {
        ...(seedMatch || {}),
        ...(studentObj || {})
      };

      const fields: Partial<any> = {};
      STUDENT_FIELDS_META.forEach(f => {
        let val = (effectiveStudent as any)?.[f.key];
        if (val === undefined || val === null) {
          if (f.key === "id") val = currentUser.targetId || currentUser.username || currentUser.id;
          if (f.key === "name") val = currentUser.name;
          if (f.key === "email") val = currentUser.email;
          if (f.key === "avatar") val = persistentAvatar;
          if (f.key === "classId") val = (currentUser as any).classId;
          if (f.key === "facultyId") val = (currentUser as any).facultyId;
        }
        fields[f.key] = val || "";
      });
      setProfileFields(fields);
    }
  }, [currentUser, studentObj, showProfileModal]);

  const safeParseArray = (key: string): string[] => {
    const cached = localStorage.getItem(key);
    if (!cached) return [];
    try {
      const parsed = JSON.parse(cached);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  // Local state to track read and deleted notification IDs
  const [readNotifIds, setReadNotifIds] = useState<string[]>(() => currentUser ? safeParseArray(`unihub_read_notifs_${currentUser.id}`) : []);
  const [deletedNotifIds, setDeletedNotifIds] = useState<string[]>(() => currentUser ? safeParseArray(`unihub_deleted_notifs_${currentUser.id}`) : []);
  const [seenActivityIds, setSeenActivityIds] = useState<string[]>(() => currentUser ? safeParseArray(`unihub_seen_activities_${currentUser.id}`) : []);
  const [seenRejectedEvidenceIds, setSeenRejectedEvidenceIds] = useState<string[]>(() => currentUser ? safeParseArray(`unihub_seen_rejected_ev_${currentUser.id}`) : []);
  const [seenFacultyReviewIds, setSeenFacultyReviewIds] = useState<string[]>(() => currentUser ? safeParseArray(`unihub_seen_faculty_reviews_${currentUser.id}`) : []);
  const [seenPendingMemberIds, setSeenPendingMemberIds] = useState<string[]>(() => currentUser ? safeParseArray(`unihub_seen_pending_members_${currentUser.id}`) : []);
  const [seenPendingEvidenceIds, setSeenPendingEvidenceIds] = useState<string[]>(() => currentUser ? safeParseArray(`unihub_seen_pending_evidence_${currentUser.id}`) : []);
  const [seenClassReviewIds, setSeenClassReviewIds] = useState<string[]>(() => currentUser ? safeParseArray(`unihub_seen_class_reviews_${currentUser.id}`) : []);
  const [seenAdviserReviews, setSeenAdviserReviews] = useState<string[]>(() => currentUser ? safeParseArray(`unihub_seen_adviser_reviews_${currentUser.id}`) : []);

  // Synchronize local states when currentUser changes (e.g. login/logout/switch user)
  React.useEffect(() => {
    if (!currentUser) {
      setReadNotifIds([]);
      setDeletedNotifIds([]);
      setSeenActivityIds([]);
      setSeenRejectedEvidenceIds([]);
      setSeenFacultyReviewIds([]);
      setSeenPendingMemberIds([]);
      setSeenPendingEvidenceIds([]);
      setSeenClassReviewIds([]);
      setSeenAdviserReviews([]);
      return;
    }

    setReadNotifIds(safeParseArray(`unihub_read_notifs_${currentUser.id}`));
    setDeletedNotifIds(safeParseArray(`unihub_deleted_notifs_${currentUser.id}`));
    setSeenActivityIds(safeParseArray(`unihub_seen_activities_${currentUser.id}`));
    setSeenRejectedEvidenceIds(safeParseArray(`unihub_seen_rejected_ev_${currentUser.id}`));
    setSeenFacultyReviewIds(safeParseArray(`unihub_seen_faculty_reviews_${currentUser.id}`));
    setSeenPendingMemberIds(safeParseArray(`unihub_seen_pending_members_${currentUser.id}`));
    setSeenPendingEvidenceIds(safeParseArray(`unihub_seen_pending_evidence_${currentUser.id}`));
    setSeenClassReviewIds(safeParseArray(`unihub_seen_class_reviews_${currentUser.id}`));
    setSeenAdviserReviews(safeParseArray(`unihub_seen_adviser_reviews_${currentUser.id}`));
  }, [currentUser?.id]);

  const [selectedAnnForModal, setSelectedAnnForModal] = useState<any | null>(null);

  const saveReadNotifIds = (ids: string[]) => {
    if (!currentUser) return;
    setReadNotifIds(ids);
    localStorage.setItem(`unihub_read_notifs_${currentUser.id}`, JSON.stringify(ids));
  };

  const saveDeletedNotifIds = (ids: string[]) => {
    if (!currentUser) return;
    setDeletedNotifIds(ids);
    localStorage.setItem(`unihub_deleted_notifs_${currentUser.id}`, JSON.stringify(ids));
  };

  const saveSeenActivityIds = (ids: string[]) => {
    if (!currentUser) return;
    setSeenActivityIds(ids);
    localStorage.setItem(`unihub_seen_activities_${currentUser.id}`, JSON.stringify(ids));
  };

  const saveSeenRejectedEvidenceIds = (ids: string[]) => {
    if (!currentUser) return;
    setSeenRejectedEvidenceIds(ids);
    localStorage.setItem(`unihub_seen_rejected_ev_${currentUser.id}`, JSON.stringify(ids));
  };

  const saveSeenFacultyReviewIds = (ids: string[]) => {
    if (!currentUser) return;
    setSeenFacultyReviewIds(ids);
    localStorage.setItem(`unihub_seen_faculty_reviews_${currentUser.id}`, JSON.stringify(ids));
  };

  const saveSeenPendingMemberIds = (ids: string[]) => {
    if (!currentUser) return;
    setSeenPendingMemberIds(ids);
    localStorage.setItem(`unihub_seen_pending_members_${currentUser.id}`, JSON.stringify(ids));
  };

  const saveSeenPendingEvidenceIds = (ids: string[]) => {
    if (!currentUser) return;
    setSeenPendingEvidenceIds(ids);
    localStorage.setItem(`unihub_seen_pending_evidence_${currentUser.id}`, JSON.stringify(ids));
  };

  const saveSeenClassReviewIds = (ids: string[]) => {
    if (!currentUser) return;
    setSeenClassReviewIds(ids);
    localStorage.setItem(`unihub_seen_class_reviews_${currentUser.id}`, JSON.stringify(ids));
  };

  const saveSeenAdviserReviews = (ids: string[]) => {
    if (!currentUser) return;
    setSeenAdviserReviews(ids);
    localStorage.setItem(`unihub_seen_adviser_reviews_${currentUser.id}`, JSON.stringify(ids));
  };



  // Generate dynamic notification list based on roles and DB states
  const notifications: NotificationItem[] = React.useMemo(() => {
    if (!currentUser) return [];
    const list: NotificationItem[] = [];
    const targetId = currentUser.targetId || studentObj?.id || "";
    const todayStr = new Date().toISOString().split("T")[0];

    if (currentUser.role === UserRole.STUDENT) {
      // 1. Evidence approved/rejected
      evidence.forEach(ev => {
        if (ev.studentId === targetId && (ev.status === "APPROVED" || ev.status === "REJECTED")) {
          list.push({
            id: `ev-${ev.id}-${ev.status}`,
            title: ev.status === "APPROVED" ? "✅ Minh chứng được duyệt" : "❌ Minh chứng bị từ chối",
            message: ev.status === "APPROVED"
              ? `Minh chứng '${ev.activityName}' (+${ev.pointsRequested}đ) của bạn đã được phê duyệt.`
              : `Minh chứng '${ev.activityName}' (+${ev.pointsRequested}đ) của bạn đã bị từ chối.`,
            time: ev.submittedAt,
            type: ev.status === "APPROVED" ? "success" : "warning",
            isRead: readNotifIds.includes(`ev-${ev.id}-${ev.status}`),
            linkTab: "DIEM"
          });
        }
      });

      // 2. Club membership approved
      members.forEach(m => {
        if (m.studentId === targetId && m.status === "ACTIVE") {
          const org = organizations.find(o => o.id === m.orgId);
          list.push({
            id: `member-${m.id}`,
            title: "🎉 Thành viên CLB chính thức",
            message: `Yêu cầu tham gia CLB '${org?.name || m.orgId}' của bạn đã được phê duyệt thành công.`,
            time: m.joinedDate,
            type: "success",
            isRead: readNotifIds.includes(`member-${m.id}`),
            linkTab: "CLB"
          });
        }
      });

      // 3. New club announcements / BCH Meeting Announcements
      announcements.forEach(ann => {
        const titleLower = ann.title.toLowerCase();
        const contentLower = ann.content.toLowerCase();
        const isBCHMeeting = titleLower.includes("họp bch") || 
                             titleLower.includes("họp ban chấp hành") ||
                             contentLower.includes("họp bch") || 
                             contentLower.includes("họp ban chấp hành");

        if (isBCHMeeting) {
          // Check if student holds active BCH role in the publishing organization
          let isEligible = false;
          if (ann.orgId === "DOANTN") {
            isEligible = members.some(m => 
              m.studentId === targetId && 
              m.orgId === "DOANTN" && 
              m.status === "ACTIVE" && 
              ["BAN CHẤP HÀNH", "ỦY VIÊN", "CHỦ NHIỆM"].includes(m.role)
            );
          } else if (ann.orgId === "HOISV") {
            isEligible = members.some(m => 
              m.studentId === targetId && 
              m.orgId === "HOISV" && 
              m.status === "ACTIVE" && 
              ["BAN CHẤP HÀNH", "ỦY VIÊN", "CHỦ NHIỆM"].includes(m.role)
            );
          } else if (ann.orgId === "DOAN_HOI") {
            isEligible = members.some(m => 
              m.studentId === targetId && 
              (m.orgId === "DOANTN" || m.orgId === "HOISV") && 
              m.status === "ACTIVE" && 
              ["BAN CHẤP HÀNH", "ỦY VIÊN", "CHỦ NHIỆM"].includes(m.role)
            );
          } else {
            // For general clubs/orgs, check if active member has BCH/Leader role
            isEligible = members.some(m => 
              m.studentId === targetId && 
              m.orgId === ann.orgId && 
              m.status === "ACTIVE" && 
              ["BAN CHẤP HÀNH", "ỦY VIÊN", "CHỦ NHIỆM"].includes(m.role)
            );
          }

          if (!isEligible) return; // Non-BCH members do not get this notification

          if (ann.expiryDate && todayStr > ann.expiryDate) return;

          list.push({
            id: `ann-${ann.id}`,
            title: `📅 HỌP BCH KHẨN: ${ann.title}`,
            message: `${ann.content.substring(0, 80)}${ann.content.length > 80 ? "..." : ""}`,
            time: ann.createdAt,
            type: "warning",
            isRead: readNotifIds.includes(`ann-${ann.id}`),
            linkTab: "CLB",
            isClubAnnouncement: true,
            clubName: ann.orgName,
            fullContent: ann.content,
            activityId: ann.activityId
          });
        } else {
          // Normal announcement: check if active member
          const isMember = members.some(m => m.studentId === targetId && m.orgId === ann.orgId && m.status === "ACTIVE");
          if (isMember) {
            if (ann.expiryDate && todayStr > ann.expiryDate) return;
            list.push({
              id: `ann-${ann.id}`,
              title: `📢 THÔNG BÁO CLB: ${ann.title}`,
              message: `${ann.content.substring(0, 80)}${ann.content.length > 80 ? "..." : ""}`,
              time: ann.createdAt,
              type: "info",
              isRead: readNotifIds.includes(`ann-${ann.id}`),
              linkTab: "CLB",
              isClubAnnouncement: true,
              clubName: ann.orgName,
              fullContent: ann.content,
              activityId: ann.activityId
            });
          }
        }
      });

      // 4. Feedback from Adviser
      feedbacks.forEach(fb => {
        const studentObj = students.find(s => s.id === targetId);
        if ((fb.studentId === targetId || (fb.toClassId === studentObj?.classId && !fb.studentId)) && !fb.resolved) {
          list.push({
            id: `fb-${fb.id}`,
            title: `⚠️ Lưu ý từ ${fb.fromRole === UserRole.ADVISER ? "GVCN" : "Cán sự"} ${fb.fromName}`,
            message: fb.comment,
            time: fb.createdAt,
            type: "warning",
            isRead: readNotifIds.includes(`fb-${fb.id}`),
            linkTab: "DIEM"
          });
        }
      });

      // 5. Grade appeal status updates
      gradeAppeals.forEach(ga => {
        if (ga.studentId === targetId || (studentObj?.id && ga.studentId === studentObj.id)) {
          if (ga.status === "UPDATED" || ga.status === "REJECTED" || ga.status === "REVIEWING") {
            list.push({
              id: `appeal-${ga.id}-${ga.status}`,
              title: ga.status === "UPDATED" ? "✅ Đơn phúc khảo được chấp nhận" : ga.status === "REJECTED" ? "❌ Đơn phúc khảo bị từ chối" : "🔍 Đơn phúc khảo đang được xử lý",
              message: `Môn ${ga.subjectName || ga.subjectCode}: Điểm mới ${ga.newScore !== undefined ? ga.newScore : "Giữ nguyên"}.${ga.teacherResponse ? ` GV phản hồi: "${ga.teacherResponse}"` : ""}`,
              time: ga.reviewedAt || ga.createdAt,
              type: ga.status === "UPDATED" ? "success" : ga.status === "REJECTED" ? "warning" : "info",
              isRead: readNotifIds.includes(`appeal-${ga.id}-${ga.status}`),
              linkTab: "DIEM"
            });
          }
        }
      });
    }

    else if (currentUser.role === UserRole.CLASS_MONITOR) {
      // 1. Pending evidence in their class
      evidence.forEach(ev => {
        if (ev.classId === targetId && ev.status === "PENDING") {
          list.push({
            id: `ev-pending-${ev.id}`,
            title: "📝 Minh chứng mới chờ duyệt",
            message: `Sinh viên ${ev.studentName} đã gửi minh chứng '${ev.activityName}' (+${ev.pointsRequested}đ) đang chờ bạn xét duyệt.`,
            time: ev.submittedAt,
            type: "alert",
            isRead: readNotifIds.includes(`ev-pending-${ev.id}`),
            linkTab: "TRANG_CHU"
          });
        }
      });

      // 2. Feedback unresolved for their class
      feedbacks.forEach(fb => {
        if (fb.toClassId === targetId && !fb.resolved) {
          list.push({
            id: `fb-class-${fb.id}`,
            title: "⚠️ Phản hồi nề nếp thi đua lớp",
            message: `${fb.fromName} lưu ý: "${fb.comment}"`,
            time: fb.createdAt,
            type: "warning",
            isRead: readNotifIds.includes(`fb-class-${fb.id}`),
            linkTab: "TRANG_CHU"
          });
        }
      });
    }

    else if (currentUser.role === UserRole.ADVISER) {
      // 1. Class scores submitted by Monitor
      classReviews.forEach(cr => {
        if (cr.classId === targetId && cr.representativeApproved && !cr.adviserApproved) {
          list.push({
            id: `class-sub-${cr.classId}`,
            title: "📊 Điểm lớp đã chốt",
            message: `Ban cán sự lớp ${cr.classId} đã gửi báo cáo tự xếp loại điểm rèn luyện, chờ bạn xét duyệt chính thức.`,
            time: cr.representativeApprovedAt || new Date().toISOString().split("T")[0],
            type: "alert",
            isRead: readNotifIds.includes(`class-sub-${cr.classId}`),
            linkTab: "TRANG_CHU"
          });
        }
      });

      // 2. Pending evidence in their class
      evidence.forEach(ev => {
        if (ev.classId === targetId && ev.status === "PENDING") {
          list.push({
            id: `ev-adv-pending-${ev.id}`,
            title: "📝 Minh chứng mới chờ duyệt",
            message: `Sinh viên ${ev.studentName} gửi minh chứng '${ev.activityName}' đang chờ Cố vấn lớp duyệt.`,
            time: ev.submittedAt,
            type: "info",
            isRead: readNotifIds.includes(`ev-adv-pending-${ev.id}`),
            linkTab: "TRANG_CHU"
          });
        }
      });
    }

    else if (isOrgRole(currentUser.role)) {
      // 1. Pending membership applications
      members.forEach(m => {
        if (m.orgId === targetId && m.status === "PENDING") {
          list.push({
            id: `member-pending-${m.id}`,
            title: "📥 Đăng ký gia nhập CLB mới",
            message: `Sinh viên ${m.studentName} (${m.classId}) gửi hồ sơ ứng tuyển xin gia nhập CLB của bạn.`,
            time: m.joinedDate,
            type: "alert",
            isRead: readNotifIds.includes(`member-pending-${m.id}`),
            linkTab: "DS_THANHVIEN"
          });
        }
      });
    }

    else if (currentUser.role === UserRole.FACULTY) {
      // 1. Adviser approved class scores in their faculty
      classReviews.forEach(cr => {
        const belongsToFaculty = students.some(s => s.classId === cr.classId && s.facultyId === targetId);
        if (belongsToFaculty && cr.adviserApproved && !cr.facultyApproved) {
          list.push({
            id: `fac-review-${cr.classId}`,
            title: "📋 Lớp hoàn thành duyệt ký số",
            message: `Cố vấn lớp ${cr.classId} đã ký phê duyệt bảng rèn luyện, chờ Khoa ký duyệt số để khóa sổ.`,
            time: cr.adviserApprovedAt || new Date().toISOString().split("T")[0],
            type: "alert",
            isRead: readNotifIds.includes(`fac-review-${cr.classId}`),
            linkTab: "LOCKS"
          });
        }
      });
    }

    else if (currentUser.role === UserRole.TEACHER) {
      // 1. Pending grade appeals for this teacher
      gradeAppeals.forEach(ga => {
        const isMyAppeal = (ga.teacherId && (ga.teacherId === currentUser.id || ga.teacherId === currentUser.username)) ||
          (!ga.teacherId && teacherAssignments.some(ta => (ta.teacherId === currentUser.id || ta.teacherId === currentUser.username) && ta.subjectCode === ga.subjectCode && normalizeClassId(ta.classId) === normalizeClassId(ga.classId)));
        if (isMyAppeal && ga.status === "PENDING") {
          list.push({
            id: `teach-appeal-${ga.id}`,
            title: "📝 Đơn phúc khảo điểm mới",
            message: `Sinh viên ${ga.studentName} (${ga.classId}) gửi đơn phúc khảo môn ${ga.subjectName || ga.subjectCode}.`,
            time: ga.createdAt,
            type: "alert",
            isRead: readNotifIds.includes(`teach-appeal-${ga.id}`),
            linkTab: "TEACHER_GRADES"
          });
        }
      });

      // 2. Unlock request status updates
      unlockRequests.forEach(ur => {
        if (ur.teacherId === currentUser.id || ur.teacherId === currentUser.username) {
          if (ur.status === "APPROVED" || ur.status === "REJECTED") {
            list.push({
              id: `unlock-${ur.id}-${ur.status}`,
              title: ur.status === "APPROVED" ? "✅ Yêu cầu mở khóa điểm được chấp thuận" : "❌ Yêu cầu mở khóa điểm bị từ chối",
              message: `Bảng điểm lớp ${ur.classId} môn ${ur.subjectCode} đã ${ur.status === "APPROVED" ? "được phê duyệt mở khóa" : "bị từ chối mở khóa"}.`,
              time: ur.reviewedAt || ur.createdAt,
              type: ur.status === "APPROVED" ? "success" : "warning",
              isRead: readNotifIds.includes(`unlock-${ur.id}-${ur.status}`),
              linkTab: "TEACHER_GRADES"
            });
          }
        }
      });
    }

    else if (currentUser.role === UserRole.TRAINING_DEPT) {
      // 1. Faculty locked their scores
      facultyReviews.forEach(fr => {
        if (fr.locked) {
          list.push({
            id: `fac-locked-${fr.facultyId}`,
            title: "🔒 Khoa đã khóa dữ liệu rèn luyện",
            message: `Khoa '${fr.facultyId}' đã ký duyệt và khóa sổ kết quả rèn luyện học kỳ, sẵn sàng đồng bộ.`,
            time: fr.lockedAt || new Date().toISOString().split("T")[0],
            type: "success",
            isRead: readNotifIds.includes(`fac-locked-${fr.facultyId}`),
            linkTab: "LIST"
          });
        }
      });

      // 2. Pending grade unlock requests
      unlockRequests.forEach(ur => {
        if (ur.status === "PENDING") {
          list.push({
            id: `unlock-pending-${ur.id}`,
            title: "🔓 Yêu cầu mở khóa bảng điểm",
            message: `Giảng viên ${ur.teacherName} yêu cầu mở khóa điểm lớp ${ur.classId} (${ur.subjectName || ur.subjectCode}). Lý do: ${ur.reason}`,
            time: ur.createdAt,
            type: "alert",
            isRead: readNotifIds.includes(`unlock-pending-${ur.id}`),
            linkTab: "UNLOCK_REQUESTS"
          });
        }
      });
    }

    else if (currentUser.role === UserRole.ADMIN) {
      if (period.status === "LOCKED") {
        list.push({
          id: `period-locked-${period.id}`,
          title: "🔒 Đợt đánh giá đã khóa",
          message: `Học kỳ hiện tại ${period.semester} (${period.academicYear}) đã được khóa sổ rèn luyện thành công.`,
          time: period.endDate,
          type: "warning",
          isRead: readNotifIds.includes(`period-locked-${period.id}`),
          linkTab: "PERIOD"
        });
      }
    }

    // Default welcome notification for all roles
    list.push({
      id: "welcome-notif",
      title: "👋 Chào mừng bạn",
      message: `Chào mừng bạn quay lại hệ thống quản lý rèn luyện tự động hóa UniHubHG.`,
      time: new Date().toISOString().split("T")[0],
      type: "info",
      isRead: readNotifIds.includes("welcome-notif")
    });

    // System-wide notifications from Admin (visible to all users)
    systemNotifications.forEach(sn => {
      list.push({
        id: `sysnotif-${sn.id}`,
        title: `📢 ${sn.title}`,
        message: sn.message,
        time: sn.createdAt,
        type: sn.type === "alert" ? "alert" : sn.type === "warning" ? "warning" : "info",
        isRead: readNotifIds.includes(`sysnotif-${sn.id}`)
      });
    });

    return list.filter(n => !deletedNotifIds.includes(n.id));
  }, [currentUser, evidence, members, organizations, announcements, feedbacks, students, classReviews, facultyReviews, period, readNotifIds, deletedNotifIds, gradeAppeals, unlockRequests, teacherAssignments, studentObj, systemNotifications]);

  // Reactively mark notifications/activities as seen/read when visiting tabs
  React.useEffect(() => {
    if (!currentUser) return;

    if (currentUser.role === UserRole.STUDENT) {
      if (activePortletTab === "TRANG_CHU") {
        const unread = notifications.filter(n => !n.isRead && (n.linkTab === "TRANG_CHU" || n.id === "welcome-notif"));
        if (unread.length > 0) {
          const newReadIds = [...readNotifIds, ...unread.map(n => n.id)];
          saveReadNotifIds(Array.from(new Set(newReadIds)));
        }
      } else if (activePortletTab === "DIEM") {
        const unread = notifications.filter(n => !n.isRead && n.linkTab === "DIEM");
        if (unread.length > 0) {
          const newReadIds = [...readNotifIds, ...unread.map(n => n.id)];
          saveReadNotifIds(Array.from(new Set(newReadIds)));
        }
      } else if (activePortletTab === "CLB") {
        const unread = notifications.filter(n => !n.isRead && n.linkTab === "CLB");
        if (unread.length > 0) {
          const newReadIds = [...readNotifIds, ...unread.map(n => n.id)];
          saveReadNotifIds(Array.from(new Set(newReadIds)));
        }
      } else if (activePortletTab === "HOATDONG") {
        const upcomingUnregisteredIds = activities
          .filter(a => a.status === "UPCOMING" && a.registrationOpen && !attendance.some(att => att.activityId === a.id && att.studentId === studentId))
          .map(a => a.id);
        const newSeenIds = Array.from(new Set([...seenActivityIds, ...upcomingUnregisteredIds]));
        if (newSeenIds.length !== seenActivityIds.length) {
          saveSeenActivityIds(newSeenIds);
        }
      } else if (activePortletTab === "MINHCHUNG") {
        const rejectedEvIds = evidence
          .filter(ev => ev.studentId === studentId && ev.status === "REJECTED")
          .map(ev => ev.id);
        const newSeenRejectedIds = Array.from(new Set([...seenRejectedEvidenceIds, ...rejectedEvIds]));
        if (newSeenRejectedIds.length !== seenRejectedEvidenceIds.length) {
          saveSeenRejectedEvidenceIds(newSeenRejectedIds);
        }
      }
    } else if (isOrgRole(currentUser.role)) {
      if (activePortletTab === "DS_THANHVIEN") {
        const orgId = currentUser.targetId || (currentUser.role === UserRole.YOUTH_UNION ? "DOANTN" : currentUser.role === UserRole.STUDENT_UNION ? "HOISV" : "");
        const pendingMemberIds = orgId ? members.filter(m => m.orgId === orgId && m.status === "PENDING").map(m => m.id) : [];
        const newSeenIds = Array.from(new Set([...seenPendingMemberIds, ...pendingMemberIds]));
        if (newSeenIds.length !== seenPendingMemberIds.length) {
          saveSeenPendingMemberIds(newSeenIds);
        }
      }
    } else if (currentUser.role === UserRole.CLASS_MONITOR) {
      if (activePortletTab === "TRANG_CHU") {
        const classId = currentUser.targetId || "";
        const pendingEvIds = evidence.filter(ev => ev.classId === classId && ev.status === "PENDING").map(ev => ev.id);
        const newSeenIds = Array.from(new Set([...seenPendingEvidenceIds, ...pendingEvIds]));
        if (newSeenIds.length !== seenPendingEvidenceIds.length) {
          saveSeenPendingEvidenceIds(newSeenIds);
        }
      }
    } else if (currentUser.role === UserRole.ADVISER) {
      if (activePortletTab === "ADVISER_DUYETDEM" || activePortletTab === "ADVISER_MINHCHUNG") {
        const classId = currentUser.targetId || "";
        const pendingEvIds = evidence.filter(ev => ev.classId === classId && ev.status === "PENDING").map(ev => ev.id);
        const newSeenIds = Array.from(new Set([...seenPendingEvidenceIds, ...pendingEvIds]));
        if (newSeenIds.length !== seenPendingEvidenceIds.length) {
          saveSeenPendingEvidenceIds(newSeenIds);
        }
        
        const reviewClassIds = classReviews.filter(cr => cr.classId === classId && cr.representativeApproved && !cr.adviserApproved).map(cr => cr.classId);
        const newSeenReviews = Array.from(new Set([...seenAdviserReviews, ...reviewClassIds]));
        if (newSeenReviews.length !== seenAdviserReviews.length) {
          saveSeenAdviserReviews(newSeenReviews);
        }
      }
    } else if (currentUser.role === UserRole.FACULTY) {
      if (activePortletTab === "LOCKS") {
        const facultyId = currentUser.targetId || "";
        const pendingReviewClassIds = classReviews.filter(cr => {
          const studentObj = students.find(s => s.classId === cr.classId);
          return studentObj?.facultyId === facultyId && cr.adviserApproved && !cr.facultyApproved;
        }).map(cr => cr.classId);
        const newSeenIds = Array.from(new Set([...seenClassReviewIds, ...pendingReviewClassIds]));
        if (newSeenIds.length !== seenClassReviewIds.length) {
          saveSeenClassReviewIds(newSeenIds);
        }
      }
    } else if (currentUser.role === UserRole.TRAINING_DEPT) {
      if (activePortletTab === "LIST") {
        const lockedIds = facultyReviews.filter(fr => fr.locked).map(fr => fr.facultyId);
        const newSeenIds = Array.from(new Set([...seenFacultyReviewIds, ...lockedIds]));
        if (newSeenIds.length !== seenFacultyReviewIds.length) {
          saveSeenFacultyReviewIds(newSeenIds);
        }
      }
    }
  }, [activePortletTab, currentUser, notifications, activities, attendance, studentId, evidence, members, classReviews, facultyReviews, students, seenActivityIds, seenRejectedEvidenceIds, seenPendingMemberIds, seenPendingEvidenceIds, seenClassReviewIds, seenAdviserReviews, seenFacultyReviewIds, readNotifIds]);

  React.useEffect(() => {
    if (!showStudentIdCard || !studentId) {
      setStudentCardQrDataUrl("");
      return;
    }

    let ignore = false;
    QRCode.toDataURL(getStudentVerificationUrl(studentId), {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 220,
      color: { dark: "#0f172aff", light: "#ffffffff" }
    })
      .then(url => {
        if (!ignore) setStudentCardQrDataUrl(url);
      })
      .catch(err => {
        console.warn("Student card QR generation failed:", err);
        if (!ignore) setStudentCardQrDataUrl("");
      });

    return () => {
      ignore = true;
    };
  }, [showStudentIdCard, studentId]);

  // Mở thẻ sinh viên khi tab THE_SINH_VIEN được kích hoạt.
  // LƯU Ý: Hook phải nằm TRƯỚC mọi early return (Rules of Hooks) — nếu đặt sau
  // `if (!currentUser) return <LoginScreen />`, số hook thay đổi giữa lần render
  // chưa đăng nhập và đã đăng nhập → React ném lỗi #310 / #318 và sập toàn trang.
  useEffect(() => {
    if (activePortletTab === "THE_SINH_VIEN") {
      setShowStudentIdCard(true);
    }
  }, [activePortletTab]);

  const isStudentVerificationRoute = window.location.pathname === STUDENT_VERIFICATION_PATH;
  if (isStudentVerificationRoute) {
    return <StudentVerificationPage />;
  }

  if (!currentUser) {
    return <LoginScreen />;
  }

  const unreadCount = notifications.filter(n => !n.isRead).length;

  const handleMarkAsRead = (id: string) => {
    if (!readNotifIds.includes(id)) {
      saveReadNotifIds([...readNotifIds, id]);
    }
  };

  const handleMarkAllAsRead = () => {
    const allIds = notifications.map(n => n.id);
    saveReadNotifIds(Array.from(new Set([...readNotifIds, ...allIds])));
  };

  const handleDeleteNotification = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!deletedNotifIds.includes(id)) {
      saveDeletedNotifIds([...deletedNotifIds, id]);
    }
  };

  const handleClearAll = () => {
    const allIds = notifications.map(n => n.id);
    saveDeletedNotifIds(Array.from(new Set([...deletedNotifIds, ...allIds])));
  };

  const handleNotificationClick = (n: any) => {
    if (n.isClubAnnouncement) {
      if (!readNotifIds.includes(n.id)) {
        saveReadNotifIds([...readNotifIds, n.id]);
      }
      setSelectedAnnForModal(n);
    } else {
      handleMarkAsRead(n.id);
      if (n.linkTab) {
        setActivePortletTab(n.linkTab);
      }
    }
    setShowNotificationsDropdown(false);
  };

  const openProfileEditModal = () => {
    const seedMatch = SEED_STUDENTS.find(s => 
      (currentUser?.targetId && s.id === currentUser.targetId) ||
      (currentUser?.username && (s.id === currentUser.username || (s as any).code === currentUser.username)) ||
      (currentUser?.email && s.email === currentUser.email) ||
      (currentUser?.targetId && s.id.toLowerCase() === currentUser.targetId.toLowerCase()) ||
      (currentUser?.username && (s.id.toLowerCase() === currentUser.username.toLowerCase() || (s as any).code?.toLowerCase() === currentUser.username.toLowerCase())) ||
      (currentUser?.email && s.email && s.email.toLowerCase() === currentUser.email.toLowerCase())
    );
    const effectiveStudent = {
      ...(seedMatch || {}),
      ...(studentObj || {})
    };
    const targetUserId = currentUser?.targetId || currentUser?.username || currentUser?.id || "";
    const persistentAvatar = effectiveStudent?.avatar || currentUser?.avatar || (targetUserId ? localStorage.getItem(`unihub_avatar_${targetUserId}`) : null) || "";
    setEditName(currentUser?.name || effectiveStudent?.name || "");
    setEditAvatar(persistentAvatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${currentUser?.username}`);
    
    const fields: Partial<any> = {};
    STUDENT_FIELDS_META.forEach(f => {
      let val = (effectiveStudent as any)?.[f.key];
      if (val === undefined || val === null) {
        if (f.key === "id") val = currentUser?.targetId || currentUser?.username || currentUser?.id;
        if (f.key === "name") val = currentUser?.name;
        if (f.key === "email") val = currentUser?.email;
        if (f.key === "avatar") val = persistentAvatar || currentUser?.avatar;
        if (f.key === "classId") val = (currentUser as any)?.classId;
        if (f.key === "facultyId") val = (currentUser as any)?.facultyId;
      }
      fields[f.key] = val || "";
    });
    setProfileFields(fields);

    setEditPassword("");
    setEditOldPassword("");
    setEditPasswordConfirm("");
    setPasswordError("");
    setProfileSuccessMsg("");
    setProfileTab("info");
    setShowProfileModal(true);
    setShowProfileDropdown(false);
  };

  const handleSaveInfo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) {
      notifyToast("Họ và tên không được để trống!");
      return;
    }
    const targetUserId = currentUser.targetId || currentUser.username || currentUser.id;
    updateStudentProfile(targetUserId, editName, editAvatar, undefined, profileFields);
    setProfileSuccessMsg("Đã cập nhật thông tin hồ sơ thành công!");
    setTimeout(() => {
      setProfileSuccessMsg("");
      setShowProfileModal(false);
    }, 1500);
  };

  const handleSavePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError("");
    
    // Verify old password
    const currentPassword = (currentUser as any)?.password?.trim() 
      || (studentObj as any)?.password?.trim() 
      || studentObj?.idCard?.trim() 
      || "123456";
    if (editOldPassword.trim() !== currentPassword) {
      setPasswordError("Mật khẩu hiện tại không chính xác!");
      return;
    }
    
    // Validate new password
    if (!editPassword.trim() || editPassword.trim().length < 6) {
      setPasswordError("Mật khẩu mới phải có ít nhất 6 ký tự!");
      return;
    }
    if (editPassword !== editPasswordConfirm) {
      setPasswordError("Mật khẩu mới và xác nhận không khớp!");
      return;
    }
    
    const targetUserId = currentUser.targetId || currentUser.username || currentUser.id;
    updateStudentProfile(targetUserId, currentUser.name, studentObj?.avatar || editAvatar, editPassword.trim());
    setProfileSuccessMsg("Đã cập nhật mật khẩu đăng nhập thành công!");
    setTimeout(() => {
      setProfileSuccessMsg("");
      setShowProfileModal(false);
    }, 1500);
  };

  const handleSendFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackTitle.trim() || !feedbackContent.trim()) {
      notifyToast("Vui lòng điền đầy đủ tiêu đề và nội dung góp ý!");
      return;
    }
    try {
      setIsSendingFeedback(true);
      await sendSystemFeedback(feedbackCategory, feedbackTitle, feedbackContent);
      notifyToast("Đóng góp ý kiến thành công! Hệ thống đã ghi nhận phản hồi của bạn.");
      setFeedbackTitle("");
      setFeedbackContent("");
      setShowFeedbackModal(false);
    } catch (err) {
      notifyToast("Đã xảy ra lỗi khi gửi góp ý. Vui lòng thử lại!");
    } finally {
      setIsSendingFeedback(false);
    }
  };

  const renderPortal = () => {
    let portal: React.ReactNode;

    if (activePortletTab === "GIAM_SAT_SI_SO" && !isOrgRole(currentUser.role)) {
      portal = <ClassStatisticsBottom />;
    } else if (activePortletTab === "DAI_HOI_CHI_DOAN") {
      portal = <CongressPortal />;
    } else if (activePortletTab === "CHUONG_TRINH_KHUNG") {
      portal = <CurriculumTuitionView />;
    } else if (activePortletTab === "MOT_CUA_HANH_CHINH") {
      portal = <OneStopServicesView />;
    } else if (activePortletTab === "NOI_NGOAI_TRU") {
      portal = <ResidencyDormView />;
    } else if (
      activePortletTab === "CANH_BAO_SOM" &&
      [UserRole.ADVISER, UserRole.FACULTY, UserRole.TRAINING_DEPT, UserRole.ADMIN].includes(currentUser.role)
    ) {
      portal = <EarlyWarningView />;
    } else {
      switch (currentUser.role) {
        case UserRole.STUDENT:
        case UserRole.GROUP_LEADER: // A9 FIX: Tổ trưởng dùng portal sinh viên
          portal = <StudentPortal />;
          break;
        case UserRole.ORGANIZER:
        case UserRole.CLUB_MANAGER:
        case UserRole.YOUTH_UNION:
        case UserRole.STUDENT_UNION:
          portal = <OrganizerPortal />;
          break;
        case UserRole.TRAINING_DEPT:
          portal = <TrainingPortal />;
          break;
        case UserRole.CLASS_MONITOR:
          portal = <ClassPortal />;
          break;
        case UserRole.ADVISER:
          portal = <AdviserPortal />;
          break;
        case UserRole.FACULTY:
          portal = <FacultyPortal />;
          break;
        case UserRole.TEACHER:
          portal = <TeacherPortal />;
          break;
        case UserRole.ADMIN:
          portal = <AdminPortal />;
          break;
        default:
          portal = <StudentPortal />;
      }
    }

    return (
      <ErrorBoundary>
        <Suspense fallback={<PortalLoader />}>{portal}</Suspense>
      </ErrorBoundary>
    );
  };

  const getRoleLabel = (role: UserRole) => {
    switch (role) {
      case UserRole.STUDENT: return { label: "Sinh viên", color: "bg-blue-100 text-blue-800 border-blue-200", icon: GraduationCap };
      case UserRole.ORGANIZER:
      case UserRole.CLUB_MANAGER:
        return { label: "Câu lạc bộ", color: "bg-purple-100 text-purple-800 border-purple-200", icon: Users };
      case UserRole.YOUTH_UNION:
        return { label: "Đoàn Thanh niên", color: "bg-rose-100 text-rose-800 border-rose-200", icon: Users };
      case UserRole.STUDENT_UNION:
        return { label: "Hội Sinh viên", color: "bg-sky-100 text-sky-800 border-sky-200", icon: Users };
      case UserRole.TRAINING_DEPT: return { label: "Phòng Đào tạo", color: "bg-amber-100 text-amber-800 border-amber-200", icon: BookOpen };
      case UserRole.CLASS_MONITOR: return { 
        label: currentUser?.isGroupLeader ? "Tổ trưởng" : "Ban Cán sự Lớp", 
        color: "bg-emerald-100 text-emerald-800 border-emerald-200", 
        icon: UserCheck 
      };
      case UserRole.ADVISER: return { label: "Cố vấn học tập (CVHT)", color: "bg-amber-100 text-amber-800 border-amber-200", icon: AdviserIcon };
      case UserRole.FACULTY: return { label: "Văn phòng Khoa", color: "bg-indigo-100 text-indigo-800 border-indigo-200", icon: School };
      case UserRole.TEACHER: return { label: "Giảng viên Bộ môn", color: "bg-blue-100 text-blue-800 border-blue-200", icon: GraduationCap };
      case UserRole.ADMIN: return { label: "Phòng CTHSSV (Admin)", color: "bg-slate-800 text-white border-slate-700", icon: Settings };
    }
  };

  const roleMeta = getRoleLabel(currentUser.role);
  const IconComp = roleMeta.icon;

  // Active side tabs maps matching Attachment 1 design
  const getSidebarTabs = () => {
    switch (currentUser.role) {
      case UserRole.TEACHER:
        return [
          { id: "TEACHER_GRADES", label: "Nhập & Nạp Điểm Học Phần", icon: GraduationCap },
          { id: "DAI_HOI_CHI_DOAN", label: "Đại hội Chi đoàn", icon: Vote }
        ];
      case UserRole.STUDENT:
        return [
          { id: "TRANG_CHU", label: "Trang chủ", icon: Home },
          { id: "THE_SINH_VIEN", label: "Thẻ sinh viên điện tử", icon: IdCard },
          { id: "DAI_HOI_CHI_DOAN", label: "Đại hội Chi đoàn", icon: Vote },
          { id: "DIEM", label: "Điểm số", icon: Award },
          { id: "DANG_KY_TIN_CHI", label: "Đăng ký tín chỉ", icon: BookOpen },
          { id: "CHUONG_TRINH_KHUNG", label: "Chương trình & Học phí", icon: Wallet },
          { id: "MOT_CUA_HANH_CHINH", label: "Một cửa Hành chính", icon: Building2 },
          { id: "NOI_NGOAI_TRU", label: "KTX & Ngoại trú", icon: MapPin },
          { id: "THOI_KHOA_BIEU", label: "Thời khóa biểu", icon: Clock },
          { id: "HOATDONG", label: "Sự kiện & ngoại khóa", icon: Calendar },
          { id: "CLB", label: "Câu lạc bộ", icon: Users },
          { id: "MINHCHUNG", label: "Minh chứng", icon: FileText },
          { id: "GIAM_SAT_SI_SO", label: "Sĩ số", icon: ClipboardList }
        ];
      case UserRole.YOUTH_UNION:
        return [
          { id: "DAI_HOI_CHI_DOAN", label: "Đại hội Chi đoàn", icon: Vote },
          { id: "DS_THANHVIEN", label: "Danh sách Đoàn viên", icon: Users },
          { id: "TAO_HOATDONG", label: "Khai báo hoạt động Đoàn", icon: PlusCircle },
          { id: "TAO_THONGBAO", label: "Bảng thông báo Đoàn", icon: Megaphone },
          { id: "QUANLY_DIEMDANH", label: "Sổ điểm danh phong trào", icon: UserCheck }
        ];
      case UserRole.STUDENT_UNION:
        return [
          { id: "DAI_HOI_CHI_DOAN", label: "Đại hội Chi đoàn", icon: Vote },
          { id: "DS_THANHVIEN", label: "Danh sách Hội viên", icon: Users },
          { id: "TAO_HOATDONG", label: "Khai báo hoạt động Hội", icon: PlusCircle },
          { id: "TAO_THONGBAO", label: "Bảng thông báo Hội", icon: Megaphone },
          { id: "QUANLY_DIEMDANH", label: "Sổ điểm danh phong trào", icon: UserCheck }
        ];
      case UserRole.ORGANIZER:
      case UserRole.CLUB_MANAGER:
        return [
          { id: "DAI_HOI_CHI_DOAN", label: "Đại hội Chi đoàn", icon: Vote },
          { id: "DS_THANHVIEN", label: "Danh sách thành viên CLB", icon: Users },
          { id: "TAO_HOATDONG", label: "Khai báo hoạt động CLB", icon: PlusCircle },
          { id: "TAO_THONGBAO", label: "Bảng thông báo CLB", icon: Megaphone },
          { id: "QUANLY_DIEMDANH", label: "Sổ điểm danh & Sự kiện", icon: UserCheck },
          ...(currentUser.targetId?.toUpperCase() === "CLBNCKH" ? [{ id: "EXT_SRC", label: "Web CLB SRC", icon: Globe }] : [])
        ];
      case UserRole.TRAINING_DEPT:
        return [
          { id: "OVERVIEW", label: "Tổng Quan Đào Tạo", icon: LayoutDashboard },
          { id: "DAI_HOI_CHI_DOAN", label: "Đại hội Chi đoàn", icon: Vote },
          { id: "IMPORT", label: "Nạp & Tổng Hợp Điểm HK", icon: FileSpreadsheet },
          { id: "DANG_KY_TIN_CHI", label: "Đăng Ký Tín Chỉ", icon: BookOpen },
          { id: "TEACHER_ASSIGNMENTS", label: "Phân Công Giảng Dạy", icon: Users },
          { id: "UNLOCK_REQUESTS", label: "Duyệt Mở Khóa Điểm", icon: Lock },
          { id: "GRADE_APPEALS", label: "Xử Lý Phúc Khảo", icon: Bell },
          { id: "IMPORT_CLASSES", label: "Nạp Danh Sách SV Lớp Mới", icon: UploadCloud },
          { id: "LIST", label: "Danh Sách Học Vụ SV", icon: Grid },
          { id: "THOI_KHOA_BIEU", label: "Thời khóa biểu lớp", icon: Clock },
          { id: "MOT_CUA_HANH_CHINH", label: "Một cửa Hành chính SV", icon: Building2 },
          { id: "CANH_BAO_SOM", label: "Cảnh báo sớm học vụ", icon: ShieldAlert },
          { id: "NOI_NGOAI_TRU", label: "KTX & Ngoại trú", icon: MapPin },
          { id: "GIAM_SAT_SI_SO", label: "Sĩ số", icon: ClipboardList },
          { id: "XET_HOC_BONG", label: "Xét Học Bổng", icon: Award }
        ];
      case UserRole.FACULTY:
        return [
          { id: "STAT", label: "Theo dõi rèn luyện khoa", icon: BarChart2 },
          { id: "DAI_HOI_CHI_DOAN", label: "Đại hội Chi đoàn", icon: Vote },
          { id: "CANH_BAO_SOM", label: "Cảnh báo sớm học vụ", icon: ShieldAlert },
          { id: "MOT_CUA_HANH_CHINH", label: "Một cửa SV", icon: Building2 },
          { id: "NOI_NGOAI_TRU", label: "KTX & Ngoại trú", icon: MapPin },
          { id: "LOCKS", label: "Khóa dữ liệu & Ký duyệt", icon: Lock },
          { id: "EVENTS", label: "Phát động & Cộng điểm", icon: Megaphone },
          { id: "GIAM_SAT_SI_SO", label: "Sĩ số", icon: ClipboardList }
        ];
      case UserRole.ADMIN:
        return [
          { id: "CONFIG", label: "Cấu hình quy chế điểm", icon: Settings },
          { id: "DAI_HOI_CHI_DOAN", label: "Đại hội Chi đoàn", icon: Vote },
          { id: "MOT_CUA_HANH_CHINH", label: "Một cửa Hành chính SV", icon: Building2 },
          { id: "CANH_BAO_SOM", label: "Cảnh báo sớm học vụ", icon: ShieldAlert },
          { id: "NOI_NGOAI_TRU", label: "KTX & Ngoại trú", icon: MapPin },
          { id: "PERIOD", label: "Quản lý Đợt đánh giá", icon: Clock },
          { id: "STATIONS", label: "Vận hành & Giám sát hệ thống", icon: Cpu },
          { id: "CLUBS", label: "Quản lý Tổ chức & CLB", icon: Users },
          { id: "GIAM_SAT_SI_SO", label: "Sĩ số", icon: ClipboardList }
        ];
      case UserRole.CLASS_MONITOR:
        if (currentUser?.isGroupLeader) {
          return [
            { id: "TRANG_CHU", label: "Trang chủ Tổ", icon: Home },
            { id: "THE_SINH_VIEN", label: "Thẻ sinh viên điện tử", icon: IdCard },
            { id: "DAI_HOI_CHI_DOAN", label: "Đại hội Chi đoàn", icon: Vote },
            { id: "BCS_DIEMDANH", label: "Điểm danh Tổ", icon: Users },
            { id: "BCS_XETDUYET", label: "Đề xuất ĐRL Tổ", icon: BookOpen }
          ];
        }
        return [
          { id: "TRANG_CHU", label: "Trang chủ tổng quan", icon: Home },
          { id: "THE_SINH_VIEN", label: "Thẻ sinh viên điện tử", icon: IdCard },
          { id: "DAI_HOI_CHI_DOAN", label: "Đại hội Chi đoàn", icon: Vote },
          { id: "BCS_DIEMDANH", label: "Giám sát sĩ số & điểm danh", icon: ClipboardList },
          { id: "BCS_DUYET_TO", label: "Phê duyệt Tổ", icon: CheckCircle2 },
          { id: "BCS_THONG_KE", label: "Thống kê chuyên cần", icon: ClipboardList },
          { id: "BCS_CHIA_TO", label: "Phân Tổ & Cấp quyền", icon: UserPlus },
          { id: "BCS_XETDUYET", label: "Xét duyệt ĐRL & Minh chứng", icon: BookOpen }
        ];
      case UserRole.ADVISER:
        return [
          { id: "ADVISER_DUYETDEM", label: "Thống kê & Xét duyệt lớp", icon: BookOpen },
          { id: "CANH_BAO_SOM", label: "Cảnh báo sớm học vụ", icon: ShieldAlert },
          { id: "MOT_CUA_HANH_CHINH", label: "Một cửa SV", icon: Building2 },
          { id: "NOI_NGOAI_TRU", label: "KTX & Ngoại trú", icon: MapPin },
          { id: "DAI_HOI_CHI_DOAN", label: "Đại hội Chi đoàn", icon: Vote },
          { id: "ADVISER_MINHCHUNG", label: "Minh chứng của lớp", icon: FileText },
          { id: "ADVISER_NOTIFICATIONS", label: "Nhật ký sĩ số & Thư từ lớp", icon: MessageSquare },
          { id: "GIAM_SAT_SI_SO", label: "Sĩ số", icon: ClipboardList }
        ];
      default:
        return [
          { id: "DAI_HOI_CHI_DOAN", label: "Đại hội Chi đoàn", icon: Vote },
          { id: "GIAM_SAT_SI_SO", label: "Sĩ số", icon: ClipboardList }
        ];
    }
  };

  const getTabBadgeCount = (tabId: string): number => {
    if (!currentUser) return 0;
    
    if (tabId === "MOT_CUA_HANH_CHINH") {
      if ([UserRole.ADMIN, UserRole.TRAINING_DEPT, UserRole.FACULTY, UserRole.ADVISER].includes(currentUser.role)) {
        return serviceRequests.filter(r => r.status === "SUBMITTED" || r.status === "PROCESSING").length;
      }
      return 0;
    }

    if (tabId === "DAI_HOI_CHI_DOAN") {
      if (currentUser.role === UserRole.STUDENT || currentUser.role === UserRole.CLASS_MONITOR) {
        const allKnown = students.length > 0 ? students : SEED_STUDENTS;
        const student = allKnown.find(s => 
          (currentUser.targetId && s.id.toLowerCase() === currentUser.targetId.toLowerCase()) ||
          (currentUser.username && (s.id.toLowerCase() === currentUser.username.toLowerCase() || (s.email && s.email.toLowerCase() === currentUser.username.toLowerCase())))
        );
        const studentClass = student?.classId || (currentUser as any)?.classId || currentUser.classSecretaryForClassId || "";
        const cong = classCongresses.find(c => normalizeClassId(c.classId) === normalizeClassId(studentClass));
        if (cong && cong.status === "VOTING") {
          const studentId = currentUser.targetId || currentUser.username || "";
          const unvoted = cong.ballotBoxes.filter(box => {
            if (box.status !== "OPEN") return false;
            const hash = btoa(`${cong.campaignId}_${cong.classId}_${box.id}_${studentId.trim().toUpperCase()}`);
            return !box.votes.some(v => v.voterHash === hash);
          });
          return unvoted.length;
        }
      } else if (currentUser.role === UserRole.ADVISER) {
        const cong = classCongresses.find(c => normalizeClassId(c.classId) === normalizeClassId(currentUser.targetId || ""));
        if (cong && (cong.status === "WAITING_ADVISER_APPROVAL" || cong.status === "COUNTED" || cong.status === "APPOINTMENT_PENDING")) {
          return 1;
        }
      } else if (currentUser.role === UserRole.ADMIN || currentUser.role === UserRole.YOUTH_UNION) {
        return classCongresses.filter(c => c.status === "SUBMITTED").length;
      }
      return 0;
    }

    if (currentUser.role === UserRole.STUDENT) {
      const studentId = currentUser.targetId || (currentUser.role === UserRole.STUDENT ? currentUser.username : "") || "";
      switch (tabId) {
        case "TRANG_CHU":
          // Unread notifications linking to TRANG_CHU or welcome
          return notifications.filter(n => !n.isRead && (n.linkTab === "TRANG_CHU" || n.id === "welcome-notif")).length;
        case "DIEM":
          // Unread notifications linking to DIEM (e.g. gpa update, adviser feedback, evidence status changes)
          return notifications.filter(n => !n.isRead && n.linkTab === "DIEM").length;
        case "HOATDONG":
          // Number of upcoming activities open for registration that the student has not registered for and has not seen yet
          return activities.filter(a => 
            a.status === "UPCOMING" && 
            a.registrationOpen && 
            (studentId ? !attendance.some(att => att.activityId === a.id && att.studentId === studentId) : true) &&
            !seenActivityIds.includes(a.id)
          ).length;
        case "CLB":
          // Unread notifications linking to CLB (e.g. club announcements, membership approved)
          return notifications.filter(n => !n.isRead && n.linkTab === "CLB").length;
        case "MINHCHUNG":
          // Count of rejected evidence submissions that the student has not seen yet
          return studentId ? evidence.filter(ev => 
            ev.studentId === studentId && 
            ev.status === "REJECTED" &&
            !seenRejectedEvidenceIds.includes(ev.id)
          ).length : 0;
        default:
          return 0;
      }
    }
    
    if (isOrgRole(currentUser.role)) {
      const orgId = currentUser.targetId || (currentUser.role === UserRole.YOUTH_UNION ? "DOANTN" : currentUser.role === UserRole.STUDENT_UNION ? "HOISV" : "");
      switch (tabId) {
        case "DS_THANHVIEN":
          return orgId ? members.filter(m => m.orgId === orgId && m.status === "PENDING" && !seenPendingMemberIds.includes(m.id)).length : 0;
        default:
          return 0;
      }
    }
    
    if (currentUser.role === UserRole.CLASS_MONITOR) {
      const classId = currentUser.isGroupLeader 
        ? (students.find(s => s.id === currentUser.targetId)?.classId || "") 
        : (currentUser.targetId || "");
      switch (tabId) {
        case "BCS_XETDUYET":
          if (currentUser.isGroupLeader) {
            const groupName = currentUser.groupInCharge;
            const groupStudentIds = students.filter(s => s.classId === classId && s.groupName === groupName).map(s => s.id);
            const pendingResults = results.filter(r => r.classId === classId && groupStudentIds.includes(r.studentId) && (r.status === "AUTO" || r.status === "DRAFT")).length;
            const pendingEv = evidence.filter(ev => groupStudentIds.includes(ev.studentId) && ev.status === "PENDING").length;
            return pendingResults + pendingEv;
          } else {
            const pendingResults = results.filter(r => r.classId === classId && (r.status === "AUTO" || r.status === "DRAFT")).length;
            const pendingEv = evidence.filter(ev => ev.classId === classId && ev.status === "PENDING").length;
            return pendingResults + pendingEv;
          }
        case "BCS_DUYET_TO":
          return groupAttendances.filter(ga => ga.classId === classId && ga.status === "PENDING").length;
        default:
          return 0;
      }
    }
    
    if (currentUser.role === UserRole.ADVISER) {
      const classId = currentUser.targetId || "";
      const classStudents = students.filter(s => s.classId === classId).map(s => s.id);
      switch (tabId) {
        case "ADVISER_DUYETDEM":
          return results.filter(r => r.classId === classId).length;
        case "ADVISER_MINHCHUNG":
          return evidence.filter(e => classStudents.includes(e.studentId) && e.status === "PENDING").length;
        case "ADVISER_NOTIFICATIONS":
          return dailyAttendance.filter(da => da.classId === classId).length;
        default:
          return 0;
      }
    }
    
    if (currentUser.role === UserRole.FACULTY) {
      const facultyId = currentUser.targetId || "";
      switch (tabId) {
        case "LOCKS":
          return classReviews.filter(cr => {
            const studentObj = students.find(s => s.classId === cr.classId);
            return studentObj?.facultyId === facultyId && cr.adviserApproved && !cr.facultyApproved && !seenClassReviewIds.includes(cr.classId);
          }).length;
        default:
          return 0;
      }
    }

    if (currentUser.role === UserRole.TRAINING_DEPT) {
      switch (tabId) {
        case "OVERVIEW":
          return unlockRequests.filter(r => r.status === "PENDING").length + gradeAppeals.filter(a => a.status === "PENDING" || a.status === "REVIEWING").length;
        case "UNLOCK_REQUESTS":
          return unlockRequests.filter(r => r.status === "PENDING").length;
        case "GRADE_APPEALS":
          return gradeAppeals.filter(a => a.status === "PENDING" || a.status === "REVIEWING").length;
        case "LIST":
          return facultyReviews.filter(fr => fr.locked && !seenFacultyReviewIds.includes(fr.facultyId)).length;
        default:
          return 0;
      }
    }
    
    return 0;
  };

  const sidebarTabs = getSidebarTabs();

  const handleTabClick = (tabId: string) => {
    if (tabId === "EXT_SRC") {
      window.open("https://src-phhg.vercel.app/", "_blank");
    } else if (tabId === "THE_SINH_VIEN") {
      setShowStudentIdCard(true);
      setActivePortletTab("THE_SINH_VIEN");
    } else {
      setShowStudentIdCard(false);
      setActivePortletTab(tabId);
    }
  };

  return (
    <div className="h-screen h-dvh w-full max-w-full bg-white flex flex-col selection:bg-indigo-500 selection:text-white font-sans overflow-hidden" id="unihub-app-layout">
      
      {/* 1. TOP HORIZONTAL FULL-WIDTH HEADER (Xuyên thẳng sang trái toàn màn hình) */}
      <header className="bg-white border-b border-slate-200/80 sticky top-0 z-40 backdrop-blur-md bg-white/90 shadow-2xs shrink-0 h-16 flex items-center justify-between px-2.5 sm:px-5 lg:px-6 w-full gap-1.5">
        
        <div className="flex items-center gap-1.5 sm:gap-3 text-left min-w-0 flex-1 overflow-hidden pr-1">
          {/* Nút 3 vạch thu gọn / mở rộng menu (Hamburger Toggle Button) */}
          <button
            type="button"
            onClick={() => setIsSidebarExpanded(!isSidebarExpanded)}
            className="p-1.5 sm:p-2 hover:bg-slate-100 active:bg-slate-200 text-slate-600 hover:text-slate-900 rounded-xl cursor-pointer transition-colors shrink-0 flex items-center justify-center mr-0.5"
            title={isSidebarExpanded ? "Thu gọn menu" : "Mở rộng menu"}
            aria-label="Toggle Sidebar"
          >
            <Menu size={18} />
          </button>

          {/* Institution Logo Badge (Dynamic from Admin Page) */}
          <div className="w-7 h-7 min-[360px]:w-8 min-[360px]:h-8 sm:w-10 sm:h-10 bg-white rounded-full shadow-sm border border-slate-200/90 flex items-center justify-center overflow-hidden shrink-0 p-0.5">
            {themeConfig?.logoUrl ? (
              <img 
                src={convertGoogleDriveUrlToDirectUrl(themeConfig.logoUrl)} 
                alt="Logo" 
                className="w-full h-full object-contain rounded-full"
              />
            ) : (
              <TnuLogo size={32} />
            )}
          </div>

          {/* Typography Header Block (Tự động co giãn vừa khít, giãn dòng cho dấu tiếng Việt rõ nét) */}
          <div className="flex flex-col justify-center min-w-0 flex-1 overflow-hidden py-0.5">
            <span className="text-xs font-bold text-blue-950 uppercase font-sans leading-tight block truncate">
              PHÂN HIỆU ĐẠI HỌC THÁI NGUYÊN TẠI HÀ GIANG
            </span>
            <h1 className="text-xs sm:text-base font-black text-slate-900 leading-tight font-sans mt-0.5 block truncate">
              {themeConfig?.loginTitle ? (
                themeConfig.loginTitle
              ) : (
                <>
                  CỔNG THÔNG TIN <span className="text-blue-900">UNIHUBHG</span>
                </>
              )}
            </h1>
          </div>
        </div>

          <div className="flex items-center gap-2.5 font-sans">
            {/* Trợ lý Sổ tay Quy chế AI Quick Button */}
            <button
              type="button"
              onClick={() => setShowRegulationAssistant(true)}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 ring-1 ring-blue-600/15 text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer active:scale-[0.98]"
              title="Tra cứu Sổ tay Quy chế & Pháp chế Sinh viên AI"
            >
              <Sparkles size={15} className="text-blue-600 shrink-0" />
              <span className="hidden lg:inline">Sổ tay Quy chế AI</span>
            </button>
            
            {/* Stream indicator pill */}
            {isStudentPortal() ? (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold">
                <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                <span>Cổng Sinh viên</span>
              </span>
            ) : isAdminPortal() ? (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-50 border border-purple-200 text-purple-700 text-xs font-bold">
                <span className="w-2 h-2 rounded-full bg-purple-600 animate-pulse" />
                <span>Cổng Quản trị Hệ thống</span>
              </span>
            ) : (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
                <span>Cổng Cán bộ & Tổ chức</span>
              </span>
            )}

            {/* Top-Right Compact Profile Avatar + Name Block */}
            <div className="relative flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowProfileDropdown(!showProfileDropdown)}
                className="flex items-center gap-2.5 bg-white hover:bg-slate-50 border border-slate-200/80 p-1.5 pr-3 rounded-2xl transition-all cursor-pointer group shadow-2xs min-h-[44px] active:scale-[0.98]"
              >
                {/* Profile Image/Avatar representation */}
                <div className="relative shrink-0">
                  {studentObj?.avatar || isStudentOrMonitor ? (
                    <img 
                      referrerPolicy="no-referrer"
                      src={studentObj?.avatar || currentUser?.avatar || (studentId ? localStorage.getItem(`unihub_avatar_${studentId}`) : null) || `https://api.dicebear.com/7.x/avataaars/svg?seed=${currentUser.name}`} 
                      alt={currentUser.name} 
                      className="w-8 h-8 rounded-xl object-cover border border-slate-100 group-hover:scale-105 transition-transform"
                      onError={(e) => {
                        e.currentTarget.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${currentUser.name}`;
                      }}
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-500 to-indigo-600 text-white flex items-center justify-center font-bold text-xs group-hover:scale-105 transition-transform">
                      {(currentUser.name || currentUser.username || "U").trim().substring(0, 1).toUpperCase()}
                    </div>
                  )}
                  <span className="absolute bottom-0 right-0 h-2 w-2 rounded-full bg-emerald-500 ring-1 ring-white" />
                </div>
                
                <div className="hidden md:flex flex-col text-right font-sans">
                  <span className="text-xs font-bold text-slate-900 leading-none group-hover:text-indigo-600 transition-colors">{currentUser.name || currentUser.username}</span>
                  <span className="text-xs font-medium text-slate-500 mt-1 leading-none">
                    {getFriendlyRoleName(currentUser.role)}
                  </span>
                </div>
                
                <ChevronDown size={14} className="text-slate-400 group-hover:text-slate-600 transition-colors shrink-0" />
              </button>

              {showProfileDropdown && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowProfileDropdown(false)} />
                  <div className="fixed md:absolute top-20 md:top-12 left-1/2 -translate-x-1/2 md:translate-x-0 md:left-auto md:right-0 mt-2 bg-white border border-slate-200/90 shadow-2xl rounded-2xl w-[92vw] max-w-[340px] md:w-80 overflow-hidden z-[200] animate-fade-in text-left divide-y divide-slate-100 shrink-0 ring-1 ring-slate-900/10">
                    <div className="p-4 bg-slate-50/80 flex items-center gap-3.5">
                      <div>
                        {studentObj?.avatar || isStudentOrMonitor ? (
                          <img 
                            referrerPolicy="no-referrer"
                            src={studentObj?.avatar || currentUser?.avatar || (studentId ? localStorage.getItem(`unihub_avatar_${studentId}`) : null) || `https://api.dicebear.com/7.x/avataaars/svg?seed=${currentUser.name || currentUser.username}`} 
                            alt={currentUser.name || currentUser.username} 
                            className="w-12 h-12 rounded-2xl object-cover border border-slate-200/80 shadow-2xs"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-500 to-indigo-600 text-white flex items-center justify-center font-bold text-base shadow-2xs">
                            {(currentUser.name || currentUser.username || "U").trim().substring(0, 1).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <h4 className="text-sm font-bold text-slate-900 leading-tight truncate">{currentUser.name}</h4>
                        <p className="text-xs font-mono text-slate-500 font-medium leading-none">{currentUser.username}</p>
                        <span className="inline-block text-xs font-semibold px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-md mt-1 ring-1 ring-indigo-600/10">
                          {currentUser.role === "STUDENT" ? "Sinh viên chính quy" : getFriendlyRoleName(currentUser.role)}
                        </span>
                      </div>
                    </div>

                    <div className="p-3.5 space-y-3 font-sans">
                      <div className="bg-slate-50 rounded-xl p-3 ring-1 ring-slate-900/5 space-y-2.5">
                        {currentUser.role === "STUDENT" && studentObj && (
                          <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 text-left">
                            <div>
                              <span className="text-xs text-slate-400 block font-medium">Lớp</span>
                              <span className="font-semibold text-slate-900">{studentObj.classId}</span>
                            </div>
                            <div>
                              <span className="text-xs text-slate-400 block font-medium">Khoa</span>
                              <span className="font-semibold text-slate-900 truncate block">{formatFacultyName(studentObj.facultyInCharge || studentObj.facultyId) || studentObj.facultyId}</span>
                            </div>
                          </div>
                        )}
                      
                        <div className="space-y-1">
                          <label className="text-xs font-medium text-slate-600 flex items-center gap-1.5 text-left">
                            <Calendar size={13} className="text-slate-400" />
                            <span>Học kỳ truy vấn:</span>
                          </label>
                          <select
                            value={selectedSemesterId}
                            onChange={(e) => setSelectedSemesterId(e.target.value)}
                            className="w-full bg-white border border-slate-200 text-xs font-semibold rounded-xl px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 focus:border-indigo-500 cursor-pointer shadow-2xs transition-all"
                          >
                            {SEMESTER_LIST.filter(sem => {
                              if (currentUser.role === UserRole.STUDENT) {
                                const startYear = getStudentStartYear(studentObj);
                                return getSemesterStartYear(sem.academicYear || sem.id) >= startYear;
                              }
                              return true;
                            }).map(sem => (
                              <option key={sem.id} value={sem.id}>
                                {sem.name} {sem.id === (period?.id || "HOCKY_1_2026_2027") ? " (Hiện tại)" : ""}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <button 
                          onClick={openProfileEditModal}
                          className="w-full text-left font-medium text-xs text-slate-700 hover:text-indigo-600 hover:bg-slate-50 px-3 py-2.5 rounded-xl transition-all flex items-center gap-2.5 cursor-pointer min-h-[44px]"
                        >
                          <User size={15} className="text-slate-400 shrink-0" />
                          <span>Sửa hồ sơ & mật khẩu</span>
                        </button>

                        {currentUser.role === "STUDENT" && (
                          <button 
                            onClick={() => {
                              setShowStudentIdCard(true);
                              setActivePortletTab("THE_SINH_VIEN");
                              setShowProfileDropdown(false);
                            }}
                            className="w-full text-left font-medium text-xs text-slate-700 hover:text-indigo-600 hover:bg-slate-50 px-3 py-2.5 rounded-xl transition-all flex items-center gap-2.5 cursor-pointer min-h-[44px]"
                          >
                            <IdCard size={15} className="text-slate-400 shrink-0" />
                            <span>Thẻ sinh viên điện tử</span>
                          </button>
                        )}

                        <button 
                          onClick={logout}
                          className="w-full text-left font-medium text-xs text-rose-600 hover:bg-rose-50 px-3 py-2.5 rounded-xl transition-all flex items-center gap-2.5 cursor-pointer min-h-[44px]"
                        >
                          <LogOut size={15} className="text-rose-400 shrink-0" />
                          <span>Đăng xuất tài khoản</span>
                        </button>

                        {currentUser.role === UserRole.ADMIN && (
                          <div className="pt-1 border-t border-slate-100">
                            <button 
                              onClick={async () => {
                                const confirmed = await requestConfirm({
                                  title: "Khôi phục dữ liệu mẫu ban đầu",
                                  message: "Thao tác này sẽ tải lại toàn bộ dữ liệu mẫu ban đầu và đặt lại dữ liệu đánh giá học kỳ cục bộ. Bạn có muốn tiếp tục không?",
                                  confirmText: "Khôi phục dữ liệu",
                                  tone: "warning"
                                });
                                if (confirmed) {
                                  resetToSeeds();
                                  notifyToast("Đã khôi phục dữ liệu mẫu ban đầu thành công!", "success");
                                  setTimeout(() => window.location.reload(), 600);
                                }
                              }}
                              className="w-full text-left font-medium text-xs text-slate-500 hover:text-amber-700 hover:bg-amber-50/70 px-3 py-2 rounded-lg transition-all flex items-center gap-2 cursor-pointer min-h-[40px]"
                            >
                              <RefreshCw size={14} className="text-slate-400 shrink-0" />
                              <span>Khôi phục dữ liệu mẫu</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Bell Notification Button and Dropdown Icon Block */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotificationsDropdown(!showNotificationsDropdown)}
                className={`relative p-2.5 hover:bg-slate-50 border border-slate-200/85 hover:border-slate-300 rounded-xl text-slate-500 hover:text-indigo-600 transition-all cursor-pointer flex items-center justify-center ${
                  showNotificationsDropdown ? "bg-slate-50 border-slate-300 text-indigo-600" : "bg-white"
                }`}
                title="Thông báo cá nhân"
              >
                <Bell size={16} className={unreadCount > 0 ? "animate-swing" : ""} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-4.5 w-4.5 bg-rose-500 text-white rounded-full flex items-center justify-center text-xs font-black shadow-sm ring-1 ring-white animate-pulse">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotificationsDropdown && (
                <>
                  {/* Click overlay layer */}
                  <div className="fixed inset-0 z-40" onClick={() => setShowNotificationsDropdown(false)} />
                  
                  {/* Floating Droplist Panel */}
                  <div className="fixed md:absolute top-20 md:top-11 left-1/2 -translate-x-1/2 md:translate-x-0 md:left-auto md:right-0 mt-2 bg-white border border-slate-200/90 shadow-2xl rounded-2xl w-[92vw] max-w-[360px] md:w-[380px] overflow-hidden z-50 text-left animate-fade-in divide-y divide-slate-100/80">
                    {/* Header */}
                    <div className="px-4 py-3 bg-indigo-50/50 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Bell size={13} className="text-indigo-600" />
                        <span className="text-xs font-black text-slate-700 uppercase tracking-wider">Thông báo ({unreadCount})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button 
                          onClick={handleMarkAllAsRead} 
                          className="text-xs text-indigo-600 hover:text-indigo-800 font-extrabold px-1.5 py-0.5 rounded hover:bg-indigo-100/60 transition-colors cursor-pointer"
                        >
                          Đọc hết
                        </button>
                        <span className="text-slate-300">|</span>
                        <button 
                          onClick={handleClearAll}
                          className="text-xs text-rose-600 hover:text-rose-800 font-extrabold px-1.5 py-0.5 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          Xóa hết
                        </button>
                      </div>
                    </div>

                    {/* Scroll Body */}
                    <div className="max-h-[300px] overflow-y-auto divide-y divide-slate-100/60 custom-scrollbar text-slate-800 text-slate-800">
                      {notifications.length === 0 ? (
                        <div className="p-8 text-center flex flex-col items-center justify-center text-slate-400 gap-2">
                          <Inbox size={22} className="text-slate-300" />
                          <p className="text-xs font-bold text-slate-500">Bạn đã xem hết thông báo!</p>
                          <p className="text-xs text-slate-400 max-w-[240px] leading-relaxed mx-auto">Tất cả thông báo phê duyệt, phản hồi, cập nhật dữ liệu của bạn sẽ nằm gọn ở đây.</p>
                        </div>
                      ) : (
                        notifications.map((n: any) => {
                          let typeColorBg = "bg-blue-50/60 text-blue-600 border-blue-100 border-blue-100";
                          let TypeIcon = Info;
                          if (n.type === "success") {
                            typeColorBg = "bg-emerald-50/60 text-emerald-600 border-emerald-100";
                            TypeIcon = CheckCircle2;
                          } else if (n.type === "warning") {
                            typeColorBg = "bg-amber-50/60 text-amber-600 border-amber-100";
                            TypeIcon = AlertTriangle;
                          } else if (n.type === "alert") {
                            typeColorBg = "bg-rose-50/60 text-rose-600 border-rose-100";
                            TypeIcon = AlertCircle;
                          } else if (n.isClubAnnouncement) {
                            typeColorBg = "bg-amber-50/60 text-amber-700 border-amber-200";
                            TypeIcon = Megaphone;
                          }

                          return (
                            <div 
                              key={n.id}
                              onClick={() => handleNotificationClick(n)}
                              className={`p-3 hover:bg-slate-50 transition-all flex gap-3 cursor-pointer relative items-start group ${
                                !n.isRead ? "bg-indigo-50/10" : ""
                              }`}
                            >
                              {!n.isRead && (
                                <span className="absolute left-0 top-0 bottom-0 w-0.5 bg-indigo-600 rounded-l" />
                              )}
                              
                              <div className={`p-1.5 rounded-lg border shrink-0 ${typeColorBg}`}>
                                <TypeIcon size={12} />
                              </div>

                              <div className="flex-1 space-y-0.5">
                                <div className="flex justify-between items-start gap-2">
                                  <h5 className={`text-xs leading-snug text-left ${!n.isRead ? "font-black text-slate-900" : "font-bold text-slate-700"}`}>
                                    {n.title}
                                  </h5>
                                  <span className="text-xs font-mono font-medium text-slate-400 shrink-0 mt-0.5">{n.time}</span>
                                </div>
                                <p className="text-xs text-slate-500 text-left font-sans">
                                  {n.message}
                                </p>
                                {((n.linkTab && !n.isClubAnnouncement) || (n.isClubAnnouncement && n.activityId)) && (
                                  <span className="inline-block text-xs font-black text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200 uppercase tracking-tight mt-1.5">
                                    {n.isClubAnnouncement ? "Xem & Đăng ký sự kiện" : "Bấm để giải quyết ngay"}
                                  </span>
                                )}
                              </div>

                              <button 
                                onClick={(e) => handleDeleteNotification(n.id, e)}
                                className="opacity-0 group-hover:opacity-100 hover:opacity-100 p-1 text-slate-300 hover:text-rose-600 transition-opacity rounded cursor-pointer self-center shrink-0"
                                title="Xóa thông báo"
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="px-3.5 py-2 bg-slate-50/80 text-center text-xs text-slate-500 font-mono flex justify-between items-center">
                      <span>Trung tâm thông báo hệ thống</span>
                      <span>Hà Giang © 2026</span>
                    </div>
                  </div>
                </>
              )}
            </div>

          </div>

        </header>

        {/* 2. BODY CONTAINER (SIDEBAR MENU + MAIN CONTENT AREA) */}
        <div className="flex-1 flex flex-row min-w-0 min-h-0 bg-[#f8fafc] overflow-hidden">
          
          {/* DYNAMIC EXPANDABLE/COLLAPSIBLE LEFT MENU SIDEBAR (Hạ xuống dưới header) */}
          <aside 
            className={`hidden md:flex flex-col py-3 justify-start bg-white border-r border-slate-200 h-full z-30 shrink-0 transition-all duration-300 ease-in-out ${
              isSidebarExpanded ? "w-[240px] px-3" : "w-[72px] items-center px-0"
            }`}
          >
            <div className="flex flex-col items-center w-full overflow-y-auto custom-scrollbar">
              {/* Dynamic Menu Icons based on active logged in Portal */}
              <div className={`flex flex-col gap-1.5 w-full ${isSidebarExpanded ? "items-stretch px-1" : "items-center px-0"}`}>
                {sidebarTabs.map((tab) => {
                  const TabIcon = tab.icon;
                  const isActive = activePortletTab === tab.id || (tab.id === "THE_SINH_VIEN" && showStudentIdCard);
                  const badgeCount = getTabBadgeCount(tab.id);
                  
                  if (isSidebarExpanded) {
                    return (
                      <button
                        key={tab.id}
                        onClick={() => handleTabClick(tab.id)}
                        className={`px-3.5 py-2.5 rounded-xl transition-all relative group flex items-center gap-3 cursor-pointer w-full text-left border ${
                          isActive 
                            ? "bg-indigo-50 text-indigo-600 border-indigo-200/80 shadow-2xs font-extrabold" 
                            : "text-slate-600 hover:text-slate-900 hover:bg-slate-50 border-transparent font-medium"
                        }`}
                      >
                        <TabIcon size={16} className="shrink-0" />
                        <span className="text-xs tracking-tight truncate whitespace-nowrap transition-all duration-300">
                          {tab.label}
                        </span>
                        {badgeCount > 0 && (
                          <span className="ml-auto bg-rose-500 text-white text-xs font-black h-4.5 min-w-4.5 px-1 rounded-full flex items-center justify-center shadow-xs ring-1 ring-white">
                            {badgeCount}
                          </span>
                        )}
                      </button>
                    );
                  }

                  return (
                    <button
                      key={tab.id}
                      onClick={() => handleTabClick(tab.id)}
                      className={`p-3 rounded-xl transition-all relative group flex items-center justify-center cursor-pointer border ${
                        isActive 
                          ? "bg-indigo-50 text-indigo-600 border-indigo-200/80 shadow-xs scale-[1.02]" 
                          : "text-slate-400 hover:text-slate-700 hover:bg-slate-50 border-transparent"
                      }`}
                      title={tab.label}
                    >
                      <TabIcon size={18} />
                      {badgeCount > 0 && (
                        <span className="absolute top-1 right-1 bg-rose-500 text-white text-xs font-black h-4.5 min-w-4.5 px-1 rounded-full flex items-center justify-center shadow-xs ring-1 ring-white animate-pulse">
                          {badgeCount}
                        </span>
                      )}
                      <span className="absolute left-[78px] bg-slate-900 border border-slate-800 text-white text-xs font-bold px-2 py-1.5 rounded-lg shadow-md opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Scrollable container for main content and footer */}
          <div className="flex-1 overflow-y-auto w-full flex flex-col min-w-0">
            {/* Core Main Viewport Panel */}
            <main className="flex-1 w-full p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto">
              {renderPortal()}
            </main>

            {/* Clean Bottom Footer */}
            <footer className="bg-white border-t border-slate-200 py-5 px-6 lg:px-8 text-center text-xs text-slate-500 shrink-0 pb-20 md:pb-5">
              <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                <div>
                  UniHub Rèn luyện © 2026. Công cụ quản lý tự động hoá thuộc Phân hiệu ĐHTN tại Hà Giang UniHubHG.
                </div>
                <div className="font-mono text-xs text-slate-400 flex items-center gap-1">
                  <Cpu size={12} className="text-slate-300" />
                  <span>Xử lý và tính điểm tự động từ minh chứng thực tế</span>
                </div>
              </div>
            </footer>
          </div>

        </div>

      {selectedAnnForModal && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in font-sans">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-2xl max-w-lg w-full overflow-hidden transform transition-all scale-100 flex flex-col max-h-[90vh] max-h-[90dvh]">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <div className="flex items-center gap-2">
                <span className="text-xs bg-indigo-50 border border-indigo-200 text-indigo-700 px-2 py-0.5 rounded-md font-black">
                  {selectedAnnForModal.clubName}
                </span>
                <span className="text-xs font-mono text-slate-400">
                  {selectedAnnForModal.time}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAnnForModal(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer p-1 rounded-full hover:bg-slate-100 transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 text-left">
              <h3 className="text-base font-black text-slate-900 leading-snug">
                {selectedAnnForModal.title}
              </h3>
              <div className="text-xs text-slate-600 whitespace-pre-wrap leading-relaxed">
                {selectedAnnForModal.fullContent}
              </div>
            </div>
            <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedAnnForModal(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 font-bold hover:bg-slate-100 rounded-xl text-xs transition-colors cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {showProfileModal && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in font-sans">
          <div className={`bg-white rounded-2xl border border-slate-100 border-slate-200 shadow-2xl ${currentUser?.role === UserRole.STUDENT ? 'max-w-2xl' : 'max-w-md'} w-full overflow-hidden transform transition-all scale-100 flex flex-col max-h-[90vh] max-h-[90dvh] animate-fade-in-up`}>
            
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <User size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 leading-tight">
                    Cấu Hình Tài Khoản Cá Nhân
                  </h3>
                  <p className="text-xs text-slate-500">Chỉnh sửa hồ sơ và thiết lập mật khẩu truy cập</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Tab Navigation */}
            <div className="flex border-b border-slate-100 bg-slate-50/70 p-2 gap-1.5 shrink-0 select-none">
              <button
                type="button"
                onClick={() => setProfileTab("info")}
                className={`flex-1 py-2 text-center text-xs font-semibold rounded-xl transition-all cursor-pointer min-h-[38px] ${
                  profileTab === "info"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                }`}
              >
                Thông tin hồ sơ
              </button>
              <button
                type="button"
                onClick={() => setProfileTab("password")}
                className={`flex-1 py-2 text-center text-xs font-semibold rounded-xl transition-all cursor-pointer min-h-[38px] ${
                  profileTab === "password"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                }`}
              >
                Đổi mật khẩu
              </button>
            </div>

            {/* Form Content */}
            <div className="p-6 overflow-y-auto flex-1 text-left">
              {profileSuccessMsg && (
                <div className="p-3 mb-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                  <span>{profileSuccessMsg}</span>
                </div>
              )}

              {profileTab === "info" ? (
                <form onSubmit={handleSaveInfo} className="space-y-4">
                  {currentUser?.role === UserRole.STUDENT ? (
                    <>
                      {/* Sub-tab Navigation for student fields */}
                      <div className="flex border-b border-slate-100 bg-slate-50/50 p-1 overflow-x-auto shrink-0 gap-1 rounded-xl select-none mb-4">
                        <button
                          type="button"
                          onClick={() => setActiveSubProfileTab("personal")}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                            activeSubProfileTab === "personal"
                              ? "bg-indigo-600 text-white shadow-xs"
                              : "text-slate-500 hover:bg-slate-100"
                          }`}
                        >
                          Cá nhân & Liên lạc
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveSubProfileTab("family")}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                            activeSubProfileTab === "family"
                              ? "bg-indigo-600 text-white shadow-xs"
                              : "text-slate-500 hover:bg-slate-100"
                          }`}
                        >
                          Gia đình
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveSubProfileTab("education")}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                            activeSubProfileTab === "education"
                              ? "bg-indigo-600 text-white shadow-xs"
                              : "text-slate-500 hover:bg-slate-100"
                          }`}
                        >
                          Đào tạo & Học phí
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveSubProfileTab("account")}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                            activeSubProfileTab === "account"
                              ? "bg-indigo-600 text-white shadow-xs"
                              : "text-slate-500 hover:bg-slate-100"
                          }`}
                        >
                          Tên & Ảnh đại diện
                        </button>
                      </div>

                      {/* Render based on sub-tabs */}
                      {activeSubProfileTab === "account" && (
                        <div className="space-y-4 animate-fade-in">
                          {/* Avatar Preview & Randomizer */}
                          <div className="flex flex-col items-center gap-2 py-2">
                            <div className="relative group">
                              <img
                                src={editAvatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${editName || 'avatar'}`}
                                alt="Avatar Preview"
                                className="w-20 h-20 rounded-2xl object-cover border-2 border-indigo-200 shadow-md group-hover:scale-105 transition-transform"
                                onError={(e) => {
                                  e.currentTarget.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=fallback`;
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const randomSeed = Math.random().toString(36).substring(7);
                                  const seedUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${randomSeed}`;
                                  setEditAvatar(seedUrl);
                                  setProfileFields(prev => ({ ...prev, avatar: seedUrl }));
                                }}
                                className="absolute -bottom-1 -right-1 p-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 shadow-md transition-colors cursor-pointer"
                                title="Đổi avatar ngẫu nhiên"
                              >
                                <RefreshCw size={12} />
                              </button>
                            </div>
                            <span className="text-xs text-slate-400 font-mono">Nhập hoặc click đổi ngẫu nhiên</span>
                          </div>

                          {/* Name Input */}
                          <div className="space-y-1.5">
                            <label className="block text-xs font-black uppercase text-slate-500 tracking-wider">Họ và tên</label>
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => {
                                setEditName(e.target.value);
                                setProfileFields(prev => ({ ...prev, name: e.target.value }));
                              }}
                              placeholder="Nhập họ và tên..."
                              className="w-full bg-white border border-slate-200 text-xs font-bold rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 text-slate-800 focus:border-indigo-500 transition-all placeholder-slate-350"
                              required
                            />
                          </div>
                          {/* Avatar URL/Seed Input & File Uploader */}
                          <div className="space-y-1.5">
                            <label className="block text-xs font-black uppercase text-slate-500 tracking-wider">Ảnh đại diện (URL hoặc tải từ máy)</label>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={editAvatar}
                                onChange={(e) => {
                                  setEditAvatar(e.target.value);
                                  setProfileFields(prev => ({ ...prev, avatar: e.target.value }));
                                }}
                                placeholder="Đường dẫn ảnh hoặc mã seed..."
                                className="flex-1 bg-white border border-slate-200 text-xs font-mono rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 text-slate-800 focus:border-indigo-500 transition-all placeholder-slate-350"
                              />
                              <label className="cursor-pointer shrink-0">
                                <div className="px-3.5 py-2.5 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 h-full">
                                  {isUploadingAvatar ? (
                                    <>
                                      <RefreshCw size={14} className="animate-spin text-indigo-600" />
                                      <span>Đang nén...</span>
                                    </>
                                  ) : (
                                    <>
                                      <Upload size={14} />
                                      <span>Tải ảnh</span>
                                    </>
                                  )}
                                </div>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  disabled={isUploadingAvatar}
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      setIsUploadingAvatar(true);
                                      try {
                                        const targetId = studentId || currentUser?.targetId || currentUser?.username || "student";
                                        const avatarUrl = await uploadAvatarHybrid(file, targetId);
                                        if (avatarUrl) {
                                          setEditAvatar(avatarUrl);
                                          rememberAvatar(avatarUrl, targetId, currentUser?.targetId, currentUser?.username, currentUser?.id, currentUser?.email);
                                          setProfileFields(prev => ({ ...prev, avatar: avatarUrl }));
                                        }
                                      } catch (err) {
                                        console.warn("Lỗi upload avatar:", err);
                                      } finally {
                                        setIsUploadingAvatar(false);
                                        try { e.target.value = ""; } catch {}
                                      }
                                    }
                                  }}
                                />
                              </label>
                            </div>
                          </div>
                        </div>
                      )}

                      {activeSubProfileTab === "personal" && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[45vh] overflow-y-auto pr-1 py-1 animate-fade-in">
                          {STUDENT_FIELDS_META.filter(meta => meta.category === "personal").map(meta => {
                            const isReadOnly = meta.readOnly;
                            const value = (profileFields as any)[meta.key] ?? "";
                            
                            return (
                              <div key={meta.key} className={meta.key === "permanentAddress" || meta.key === "temporaryAddress" ? "sm:col-span-2" : ""}>
                                <label className="block text-xs font-black uppercase text-slate-500 tracking-wider mb-1">{meta.label}</label>
                                {meta.type === "select" ? (
                                  <select
                                    value={value}
                                    disabled={isReadOnly}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setProfileFields(prev => ({ ...prev, [meta.key]: val }));
                                      if (meta.key === "name") {
                                        setEditName(val);
                                      }
                                    }}
                                    className={`w-full px-3 py-2 text-xs rounded-xl border focus:outline-none text-slate-800 bg-white ${
                                      isReadOnly ? "bg-slate-50 cursor-not-allowed border-slate-200 text-slate-400" : "border-slate-200 focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-600"
                                    }`}
                                  >
                                    <option value="">-- Chọn {meta.label} --</option>
                                    {meta.options?.map(opt => (
                                      <option key={opt} value={opt}>{opt}</option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type={meta.type === "number" ? "number" : meta.type === "date" ? "date" : "text"}
                                    value={value}
                                    disabled={isReadOnly}
                                    onChange={(e) => {
                                      const val = meta.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value;
                                      setProfileFields(prev => ({ ...prev, [meta.key]: val }));
                                      if (meta.key === "name") {
                                        setEditName(e.target.value);
                                      }
                                    }}
                                    className={`w-full px-3 py-2 text-xs rounded-xl border focus:outline-none text-slate-800 bg-white ${
                                      isReadOnly ? "bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed font-semibold animate-none" : "border-slate-200 focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-600"
                                    }`}
                                  />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {activeSubProfileTab === "family" && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[45vh] overflow-y-auto pr-1 py-1 animate-fade-in">
                          {STUDENT_FIELDS_META.filter(meta => meta.category === "family").map(meta => {
                            const value = (profileFields as any)[meta.key] ?? "";
                            return (
                              <div key={meta.key}>
                                <label className="block text-xs font-black uppercase text-slate-500 tracking-wider mb-1">{meta.label}</label>
                                <input
                                  type="text"
                                  value={value}
                                  onChange={(e) => setProfileFields(prev => ({ ...prev, [meta.key]: e.target.value }))}
                                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-600 text-slate-800 bg-white"
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {activeSubProfileTab === "education" && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[45vh] overflow-y-auto pr-1 py-1 animate-fade-in">
                          {STUDENT_FIELDS_META.filter(meta => meta.category === "education" || meta.category === "finance").map(meta => {
                            const isReadOnly = meta.readOnly;
                            const value = (profileFields as any)[meta.key] ?? "";
                            return (
                              <div key={meta.key} className={meta.key === "creditClassesList" || meta.key === "enrollmentNotes" ? "sm:col-span-2" : ""}>
                                <label className="block text-xs font-black uppercase text-slate-500 tracking-wider mb-1">{meta.label}</label>
                                <input
                                  type={meta.type === "number" ? "number" : "text"}
                                  value={value}
                                  disabled={isReadOnly}
                                  onChange={(e) => setProfileFields(prev => ({ ...prev, [meta.key]: meta.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value }))}
                                  className={`w-full px-3 py-2 text-xs rounded-xl border focus:outline-none text-slate-800 bg-white ${
                                    isReadOnly ? "bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed font-semibold" : "border-slate-200 focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-600"
                                  }`}
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      {/* Non-student simple fields */}
                      {/* Avatar Preview & Randomizer */}
                      <div className="flex flex-col items-center gap-2 py-2">
                        <div className="relative group">
                          <img
                            src={editAvatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${editName || 'avatar'}`}
                            alt="Avatar Preview"
                            className="w-20 h-20 rounded-2xl object-cover border-2 border-indigo-200 shadow-md group-hover:scale-105 transition-transform"
                            onError={(e) => {
                              e.currentTarget.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=fallback`;
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const randomSeed = Math.random().toString(36).substring(7);
                              setEditAvatar(`https://api.dicebear.com/7.x/avataaars/svg?seed=${randomSeed}`);
                            }}
                            className="absolute -bottom-1 -right-1 p-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 shadow-md transition-colors cursor-pointer"
                            title="Đổi avatar ngẫu nhiên"
                          >
                            <RefreshCw size={12} />
                          </button>
                        </div>
                        <span className="text-xs text-slate-400 font-mono">Nhập hoặc click đổi ngẫu nhiên</span>
                      </div>

                      {/* Avatar URL/Seed Input & File Uploader */}
                      <div className="space-y-1.5">
                        <label className="block text-xs font-black uppercase text-slate-500 tracking-wider">Ảnh đại diện (URL hoặc tải từ máy)</label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={editAvatar}
                            onChange={(e) => setEditAvatar(e.target.value)}
                            placeholder="Đường dẫn ảnh hoặc mã seed..."
                            className="flex-1 bg-white border border-slate-200 text-xs font-mono rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 text-slate-800 focus:border-indigo-500 transition-all placeholder-slate-350"
                          />
                          <label className="cursor-pointer shrink-0">
                            <div className="px-3.5 py-2.5 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 h-full">
                              {isUploadingAvatar ? (
                                <>
                                  <RefreshCw size={14} className="animate-spin text-indigo-600" />
                                  <span>Đang nén...</span>
                                </>
                              ) : (
                                <>
                                  <Upload size={14} />
                                  <span>Tải ảnh</span>
                                </>
                              )}
                            </div>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={isUploadingAvatar}
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  setIsUploadingAvatar(true);
                                  try {
                                    const targetId = currentUser?.targetId || currentUser?.username || currentUser?.id || "user";
                                    const avatarUrl = await uploadAvatarHybrid(file, targetId);
                                    if (avatarUrl) {
                                      setEditAvatar(avatarUrl);
                                      rememberAvatar(avatarUrl, targetId, currentUser?.targetId, currentUser?.username, currentUser?.id, currentUser?.email);
                                    }
                                  } catch (err) {
                                    console.warn("Lỗi upload avatar:", err);
                                  } finally {
                                    setIsUploadingAvatar(false);
                                  }
                                }
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    </>
                  )}

                  {/* Submit Button */}
                  <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowProfileModal(false)}
                      className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-all cursor-pointer min-h-[44px]"
                    >
                      Đóng
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold rounded-xl shadow-sm shadow-blue-500/20 transition-all cursor-pointer min-h-[44px]"
                    >
                      Lưu thông tin hồ sơ
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSavePassword} className="space-y-4">
                  {passwordError && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-2">
                      <AlertCircle size={14} />
                      {passwordError}
                    </div>
                  )}

                  {/* Old Password */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">Mật khẩu hiện tại</label>
                    <input
                      type="password"
                      value={editOldPassword}
                      onChange={(e) => setEditOldPassword(e.target.value)}
                      placeholder="Nhập mật khẩu hiện tại..."
                      className="w-full bg-white border border-slate-200 text-xs sm:text-sm rounded-xl px-3.5 py-2.5 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 text-slate-800 transition-all placeholder-slate-400"
                      required
                    />
                  </div>

                  {/* New Password */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">Mật khẩu mới <span className="text-slate-400 font-normal">(tối thiểu 6 ký tự)</span></label>
                    <input
                      type="password"
                      value={editPassword}
                      onChange={(e) => setEditPassword(e.target.value)}
                      placeholder="Nhập mật khẩu mới..."
                      className="w-full bg-white border border-slate-200 text-xs sm:text-sm rounded-xl px-3.5 py-2.5 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 text-slate-800 transition-all placeholder-slate-400"
                      required
                      minLength={6}
                    />
                  </div>

                  {/* Confirm Password */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">Xác nhận mật khẩu mới</label>
                    <input
                      type="password"
                      value={editPasswordConfirm}
                      onChange={(e) => setEditPasswordConfirm(e.target.value)}
                      placeholder="Nhập lại mật khẩu mới..."
                      className="w-full bg-white border border-slate-200 text-xs sm:text-sm rounded-xl px-3.5 py-2.5 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 text-slate-800 transition-all placeholder-slate-400"
                      required
                    />
                  </div>

                  {/* Submit Button */}
                  <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowProfileModal(false)}
                      className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-all cursor-pointer min-h-[44px]"
                    >
                      Đóng
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold rounded-xl shadow-sm shadow-blue-500/20 transition-all cursor-pointer min-h-[44px]"
                    >
                      Lưu mật khẩu mới
                    </button>
                  </div>
                </form>
              )}
            </div>

          </div>
        </div>
      )}
      {showStudentIdCard && isStudentOrMonitor && (() => {
        const s = resolveTrainingStudent(currentUser, students, SEED_STUDENTS);
        const cardName = formatStudentCardName(s.name || currentUser?.name || "");
        const cardId = (s.id || currentUser?.targetId || currentUser?.username?.split("@")[0] || "").trim();
        const cardClass = (s.classId || (currentUser as any)?.classId || "").trim();
        const cardData: Partial<Student> = { ...s, id: cardId, classId: cardClass };
        const rawFaculty = (s.facultyInCharge || s.facultyId || (currentUser as any)?.facultyId || "").trim();
        const cardFaculty = formatFacultyName(rawFaculty);
        const cardDob = formatStudentDob(s.dob || (currentUser as any)?.dob || "");
        const cardCourse = getStudentCardCourse(cardData, cardClass);
        const cachedCardAvatar = getCachedAvatar(cardId, (s as any).code, currentUser?.targetId, currentUser?.username, currentUser?.id, currentUser?.email);
        const cardAvatar = (s.avatar || currentUser?.avatar || cachedCardAvatar || "").trim();
        const { startDateStr, expiryDateStr } = getStudentCardValidity(cardData, cardId);
        const verificationUrl = getStudentVerificationUrl(cardId);

        return (
          <div 
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-md z-[100] flex items-center justify-center p-3 sm:p-4" 
            onClick={() => {
              setShowStudentIdCard(false);
              if (activePortletTab === "THE_SINH_VIEN") {
                setActivePortletTab("TRANG_CHU");
              }
            }}
          >
            <div className="w-full max-w-[620px] flex flex-col items-center gap-4" onClick={e => e.stopPropagation()}>
              
              {/* Card Container - Exactly matches 1448 x 954 aspect ratio */}
              <div 
                className="relative w-full aspect-[1448/954] rounded-2xl sm:rounded-3xl overflow-hidden shadow-[0_25px_60px_-15px_rgba(0,0,0,0.6)] ring-1 ring-white/30 select-none bg-white"
                id="student-id-card-view"
              >
                {/* 1. Default/avatar layer stays below transparent photo window in official frame */}
                <div 
                  style={{ position: 'absolute', top: '25.3%', left: '74.3%', width: '23%', height: '43%' }}
                  className="z-0 overflow-hidden rounded-[10px] sm:rounded-[14px] md:rounded-[18px] bg-slate-100 pointer-events-none"
                >
                  <img 
                    src={STUDENT_CARD_DEFAULT_AVATAR}
                    alt="Ảnh mặc định thẻ sinh viên"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
                {cardAvatar && (
                  <div 
                    style={{ position: 'absolute', top: '25.3%', left: '74.3%', width: '23%', height: '43%' }}
                    className="z-10 overflow-hidden rounded-[10px] sm:rounded-[14px] md:rounded-[18px] bg-slate-100 pointer-events-none"
                  >
                    <img 
                      src={cardAvatar} 
                      alt="Ảnh thẻ sinh viên" 
                      className="w-full h-full object-cover object-center"
                    />
                  </div>
                )}

                {/* 2. Official template frame sits above avatar layers */}
                <img 
                  src={STUDENT_CARD_TEMPLATE} 
                  alt="Thẻ sinh viên điện tử" 
                  className="absolute inset-0 z-20 w-full h-full object-fill pointer-events-none" 
                />

                {/* 3. Per-student QR stays above non-transparent QR area on template */}
                <div
                  style={{ position: 'absolute', top: '35.1%', left: '6.8%', width: '14.0%', height: '21.2%' }}
                  className="absolute z-30 flex items-center justify-center rounded-[6px] bg-white p-[2px] shadow-sm ring-1 ring-slate-900/10 pointer-events-none"
                  title={verificationUrl}
                >
                  {studentCardQrDataUrl ? (
                    <img src={studentCardQrDataUrl} alt={`QR xác thực sinh viên ${cardId}`} className="h-full w-full object-contain" />
                  ) : (
                    <div className="h-full w-full animate-pulse rounded bg-slate-200" aria-label="Đang tạo QR xác thực" />
                  )}
                </div>

                {/* 4. Dynamic Field Overlays - Aligned horizontally with labels */}
                {/* Họ tên: sits immediately after colon (34.60% colon right) -> 35.4%, mid 39.5% */}
                <div 
                  style={{ position: 'absolute', top: '39.5%', left: '35.4%', width: '38.5%', transform: 'translateY(-50%)' }} 
                  className="z-30 text-slate-900 font-extrabold text-xs sm:text-[13px] md:text-[15.5px] truncate leading-snug pointer-events-none tracking-wide py-0.5"
                >
                  {cardName}
                </div>

                {/* Ngày sinh: sits immediately after colon (39.09% colon right) -> 39.9%, mid 45.1% */}
                <div 
                  style={{ position: 'absolute', top: '45.1%', left: '39.9%', width: '34.0%', transform: 'translateY(-50%)' }} 
                  className="z-30 text-slate-900 font-extrabold text-xs sm:text-[13px] md:text-[15.5px] truncate leading-none pointer-events-none"
                >
                  {cardDob}
                </div>

                {/* Lớp: sits immediately after colon (31.15% colon right) -> 32.0%, mid 50.8% */}
                <div 
                  style={{ position: 'absolute', top: '50.8%', left: '32.0%', width: '42.0%', transform: 'translateY(-50%)' }} 
                  className="z-30 text-slate-900 font-extrabold text-xs sm:text-[13px] md:text-[15.5px] truncate leading-none pointer-events-none"
                >
                  {cardClass}
                </div>

                {/* Khoa: sits immediately after colon (32.94% colon right) -> 33.8%, mid 56.1% */}
                <div 
                  style={{ position: 'absolute', top: '56.1%', left: '33.8%', width: '40.0%', transform: 'translateY(-50%)' }} 
                  className="z-30 text-slate-900 font-extrabold text-xs sm:text-[13px] md:text-[15.5px] truncate leading-none pointer-events-none"
                >
                  {cardFaculty}
                </div>

                {/* Khóa học: sits immediately after colon (38.60% colon right) -> 39.4%, mid 61.7% */}
                <div 
                  style={{ position: 'absolute', top: '61.7%', left: '39.4%', width: '34.5%', transform: 'translateY(-50%)' }} 
                  className="z-30 text-slate-900 font-extrabold text-xs sm:text-[13px] md:text-[15.5px] truncate leading-none pointer-events-none"
                >
                  {cardCourse}
                </div>

                {/* MSSV: sits immediately after colon (33.84% colon right) -> 34.7%, mid 67.4% */}
                <div 
                  style={{ position: 'absolute', top: '67.4%', left: '34.7%', width: '39.0%', transform: 'translateY(-50%)' }} 
                  className="z-30 text-slate-900 font-extrabold text-xs sm:text-[13px] md:text-[15.5px] truncate leading-none pointer-events-none"
                >
                  {cardId}
                </div>

                {/* 5. Dates Overlay (Start date & Expiry date after 6 years: 01/25  01/31) */}
                <div 
                  style={{ position: 'absolute', top: '81.8%', left: '17.0%', width: '23.4%', height: '5.8%', transform: 'translateY(-50%)' }} 
                  className="z-30 bg-[#eff8fe]/95 flex items-center justify-between px-0.5 text-slate-900 font-extrabold font-mono text-xs sm:text-[13px] md:text-[15.5px] tracking-wider pointer-events-none"
                >
                  <span>{startDateStr}</span>
                  <span>{expiryDateStr}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowStudentIdCard(false);
                    if (activePortletTab === "THE_SINH_VIEN") {
                      setActivePortletTab("TRANG_CHU");
                    }
                  }}
                  className="px-6 py-2.5 bg-white hover:bg-slate-50 text-slate-700 font-bold rounded-xl text-sm transition-all cursor-pointer shadow-lg hover:shadow-xl ring-1 ring-slate-200 active:scale-95 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
                >
                  Đóng thẻ
                </button>
              </div>

            </div>
          </div>
        );
      })()}
      {/* Mobile Navigation Bottom Bar for high-quality universal platform layout */}
      {(() => {
        const isScrollableNav = sidebarTabs.length > 4;
        return (
          <nav 
            className={`md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 py-1.5 z-50 flex shadow-[0_-4px_12px_rgba(15,23,42,0.06)] bg-white/95 backdrop-blur-md scrollbar-none ${
              isScrollableNav 
                ? "overflow-x-auto justify-start gap-2.5 px-3 whitespace-nowrap" 
                : "justify-around items-center px-1"
            }`}
          >
            {sidebarTabs.map((tab) => {
              const TabIcon = tab.icon;
              const isActive = activePortletTab === tab.id || (tab.id === "THE_SINH_VIEN" && showStudentIdCard);
              const badgeCount = getTabBadgeCount(tab.id);
              return (
                <button
                  key={tab.id}
                  onClick={() => handleTabClick(tab.id)}
                  className={`flex flex-col items-center gap-1.5 py-1 px-2 rounded-xl transition-all cursor-pointer relative ${
                    isScrollableNav ? "shrink-0 min-w-[70px]" : ""
                  } ${
                    isActive 
                      ? "text-indigo-600 font-extrabold scale-[1.02]" 
                      : "text-slate-600 hover:text-slate-800"
                  }`}
                >
                  <div className="relative">
                    <TabIcon size={18} className={isActive ? "text-indigo-600" : "text-slate-400"} />
                    {badgeCount > 0 && (
                      <span className="absolute -top-1.5 -right-2 bg-rose-500 text-white text-xs font-black h-4 min-w-4 px-1 rounded-full flex items-center justify-center shadow-xs ring-1 ring-white">
                        {badgeCount}
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-bold tracking-tight truncate max-w-[76px]">
                    {tab.label.split(" & ")[0].split(" / ")[0]}
                  </span>
                </button>
              );
            })}
          </nav>
        );
      })()}

      {/* FLOATING SYSTEM FEEDBACK BUTTON (FAB) */}
      {currentUser && (
        <button
          onClick={() => setShowFeedbackModal(true)}
          className="fixed bottom-20 md:bottom-6 right-6 z-40 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white p-3.5 rounded-full shadow-lg shadow-indigo-200/50 hover:shadow-indigo-300/60 transform hover:scale-105 active:scale-95 transition-all duration-200 flex items-center justify-center cursor-pointer group border-0"
          title="Góp ý & Báo lỗi hệ thống"
        >
          <MessageSquare size={20} className="group-hover:rotate-6 transition-transform" />
          <span className="max-w-0 overflow-hidden group-hover:max-w-xs transition-all duration-500 ease-in-out font-bold text-xs uppercase tracking-wider pl-0 group-hover:pl-2 whitespace-nowrap">
            Góp ý hệ thống
          </span>
        </button>
      )}

      {/* SYSTEM FEEDBACK MODAL */}
      {showFeedbackModal && currentUser && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in animate-duration-200">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden flex flex-col justify-between transform transition-all duration-300 text-left">
            {/* Header */}
            <div className="bg-gradient-to-r from-slate-50 to-slate-100/50 px-5 py-4 border-b border-slate-200 flex justify-between items-center shrink-0">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
                  <MessageSquare size={16} />
                </div>
                <div>
                  <h3 className="text-xs font-black text-slate-800 uppercase tracking-wide font-mono">Hòm Thư Góp Ý Phát Triển</h3>
                  <p className="text-xs text-slate-400 font-semibold mt-0.5">Ý kiến đóng góp giúp UniHub hoàn thiện hơn</p>
                </div>
              </div>
              <button 
                onClick={() => setShowFeedbackModal(false)}
                className="text-slate-400 hover:text-slate-600 transition-colors p-1 rounded-lg hover:bg-slate-100 cursor-pointer border-0 bg-transparent flex items-center justify-center"
              >
                <X size={16} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSendFeedback} className="p-5 space-y-4">
              {/* Sender Info (read-only info card) */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between text-xs">
                <div className="space-y-0.5">
                  <span className="text-slate-400 block font-semibold text-xs uppercase tracking-wider">Người gửi</span>
                  <span className="font-extrabold text-slate-800">{currentUser.name}</span>
                </div>
                <div className="text-right space-y-0.5">
                  <span className="text-slate-400 block font-semibold text-xs uppercase tracking-wider">Vai trò</span>
                  <span className="px-2 py-0.5 bg-indigo-50 border border-indigo-200 text-indigo-600 font-black rounded-lg text-xs">
                    {currentUser.role === UserRole.STUDENT ? "Sinh viên" : 
                     currentUser.role === UserRole.CLASS_MONITOR ? (currentUser.isGroupLeader ? "Tổ trưởng" : "Ban Cán sự") : 
                     currentUser.role === UserRole.ADVISER ? "Cố vấn học tập (CVHT)" : 
                     currentUser.role === UserRole.FACULTY ? "Văn phòng Khoa" : 
                     currentUser.role === UserRole.TEACHER ? "Giảng viên Bộ môn" :
                     currentUser.role === UserRole.TRAINING_DEPT ? "Phòng Đào tạo" : 
                     currentUser.role === UserRole.YOUTH_UNION ? "Đoàn Thanh niên" :
                     currentUser.role === UserRole.STUDENT_UNION ? "Hội Sinh viên" :
                     currentUser.role === UserRole.CLUB_MANAGER || currentUser.role === UserRole.ORGANIZER ? "Câu lạc bộ" : "Phòng CTHSSV (Admin)"}
                  </span>
                </div>
              </div>

              {/* Category Dropdown */}
              <div className="space-y-1.5">
                <label className="block text-xs font-black uppercase text-slate-500 tracking-wider">Phân loại góp ý</label>
                <select
                  value={feedbackCategory}
                  onChange={(e) => setFeedbackCategory(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:bg-white transition-all cursor-pointer"
                >
                  <option value="Giao diện">Cải tiến giao diện (UI/UX)</option>
                  <option value="Tính năng">Đề xuất tính năng mới</option>
                  <option value="Báo lỗi">Báo cáo lỗi hệ thống (Bug)</option>
                  <option value="Khác">Góp ý khác</option>
                </select>
              </div>

              {/* Title Input */}
              <div className="space-y-1.5">
                <label className="block text-xs font-black uppercase text-slate-500 tracking-wider">Tiêu đề góp ý</label>
                <input
                  type="text"
                  value={feedbackTitle}
                  onChange={(e) => setFeedbackTitle(e.target.value)}
                  placeholder="Nhập tiêu đề ngắn gọn..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:bg-white transition-all placeholder-slate-400"
                  required
                />
              </div>

              {/* Content Textarea */}
              <div className="space-y-1.5">
                <label className="block text-xs font-black uppercase text-slate-500 tracking-wider">Nội dung chi tiết</label>
                <textarea
                  value={feedbackContent}
                  onChange={(e) => setFeedbackContent(e.target.value)}
                  placeholder="Mô tả ý kiến hoặc lỗi bạn gặp phải..."
                  rows={4}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:bg-white transition-all placeholder-slate-400 resize-none"
                  required
                ></textarea>
              </div>

              {/* Submit Buttons */}
              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowFeedbackModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer border-0"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSendingFeedback}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-md shadow-indigo-100 border-0 flex items-center gap-1.5"
                >
                  {isSendingFeedback ? (
                    <>
                      <RefreshCw size={12} className="animate-spin" />
                      <span>Đang gửi...</span>
                    </>
                  ) : (
                    <span>Gửi góp ý</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Trợ lý Sổ tay Quy chế AI Modal */}
      {showRegulationAssistant && (
        <Suspense fallback={null}>
          <RegulationAssistantModal
            isOpen={showRegulationAssistant}
            onClose={() => setShowRegulationAssistant(false)}
          />
        </Suspense>
      )}

    </div>
  );
};

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare props: ErrorBoundaryProps;
  state: ErrorBoundaryState = {
    hasError: false,
    error: null
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("ErrorBoundary caught error:", error, errorInfo);
    // Automatic silent self-healing mechanism:
    // Clear corrupted local session cache once and auto-reload page seamlessly after 400ms
    const autoRecoveredKey = "unihub_auto_heal_attempted";
    if (!sessionStorage.getItem(autoRecoveredKey)) {
      sessionStorage.setItem(autoRecoveredKey, "true");
      try {
        localStorage.removeItem("unihub_current_user");
        localStorage.removeItem("unihub_theme_config");
        localStorage.removeItem("unihub_custom_classes");
      } catch {}
      setTimeout(() => {
        window.location.reload();
      }, 400);
    }
  }

  handleResetCache = () => {
    try {
      localStorage.removeItem("unihub_current_user");
      localStorage.removeItem("unihub_theme_config");
      localStorage.removeItem("unihub_custom_classes");
      sessionStorage.clear();
    } catch {}
    window.location.href = window.location.origin;
  };

  handleReload = () => {
    try {
      sessionStorage.clear();
    } catch {}
    window.location.href = window.location.origin;
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center p-6 font-sans">
          <div className="max-w-md w-full bg-slate-800 border border-slate-700 rounded-3xl p-6 shadow-2xl space-y-4 text-center">
            <div className="w-14 h-14 bg-rose-500/20 text-rose-400 rounded-2xl flex items-center justify-center mx-auto border border-rose-500/30">
              <ShieldAlert size={32} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Khôi phục Giao diện Hệ thống</h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Phát hiện dữ liệu đệm phiên cũ không tương thích. Vui lòng bấm nút bên dưới để tự động khôi phục giao diện.
              </p>
            </div>

            {this.state.error && (
              <div className="p-3 bg-slate-900/80 rounded-xl text-left border border-slate-700/60 overflow-x-auto text-xs font-mono text-rose-300">
                {this.state.error.toString()}
              </div>
            )}

            <div className="flex flex-col gap-2 pt-2">
              <button
                onClick={this.handleResetCache}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-lg transition-all cursor-pointer"
              >
                🧹 Xóa bộ nhớ đệm & Đăng nhập lại
              </button>
              <button
                onClick={this.handleReload}
                className="w-full py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 font-medium text-xs rounded-xl transition-all cursor-pointer"
              >
                🔄 Trở về Trang chủ Cổng
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <UniHubProvider>
        <ErrorBoundary>
          <AppContent />
          <UiFeedbackHost />
        </ErrorBoundary>
      </UniHubProvider>
    </ErrorBoundary>
  );
}

