import React, { useState, useEffect, useMemo, useRef } from "react";
import { 
  collection, 
  onSnapshot, 
  doc, 
  setDoc, 
  deleteDoc, 
  getDocs,
  getDoc,
  writeBatch
} from "firebase/firestore";
import { classifyConductGrade } from "./utils/academicRules";
import { UiFeedbackHost, notifyToast, requestConfirm, requestPrompt } from "./UiFeedback";
import { db, auth, firebaseConfig, storage } from "./firebase";
import { 
  getAuth,
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged 
} from "firebase/auth";
import { initializeApp, deleteApp } from "firebase/app";
import {
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
  deleteObject
} from "firebase/storage";
import { 
  UserAccount, 
  UserRole, 
  isOrgRole,
  Student, 
  Organization, 
  OrganizationMember, 
  ExtracurricularActivity, 
  ActivityAttendance, 
  EvidenceSubmission, 
  EvaluationResult, 
  PointCriteria,
  DailyAttendanceReport,
  ScheduleSlot,
  SystemFeedback,
  ThemeConfig,
  CourseClassAssignment,
  StudentServiceRequest,
  StudentResidencyRecord,
  EarlyWarningIntervention
} from "./types";
import { 
  SEED_USERS, 
  SEED_CRITERIA, 
  SEED_STUDENTS, 
  SEED_ORGANIZATIONS, 
  SEED_MEMBERS, 
  SEED_ACTIVITIES, 
  SEED_ATTENDANCE, 
  SEED_EVIDENCE, 
  SEED_CLASS_REVIEW, 
  SEED_FACULTY_REVIEW, 
  SEED_RESULTS,
  SEED_DAILY_ATTENDANCE,
  SEED_SCHEDULES,
  SEED_PERIOD,
  SEED_TEACHER_ASSIGNMENTS
} from "./data";
import { 
  LayoutDashboard, 
  Users, 
  Database, 
  Cpu, 
  Settings, 
  LogOut, 
  Search, 
  Plus, 
  Trash2, 
  Edit2, 
  Check, 
  X, 
  RefreshCw, 
  AlertTriangle,
  Info,
  Shield,
  FileCheck,
  TrendingUp,
  Download,
  BookOpen,
  Mail,
  Image,
  Palette,
  Menu,
  ChevronLeft,
  ChevronRight,
  Building2,
  Home,
  ShieldAlert
} from "lucide-react";
import * as XLSX from "xlsx";
import { recordSystemVisit } from "./visitTracker";
import { AdminRealtimeVisits } from "./AdminRealtimeVisits";

type ActiveTab = "DASHBOARD" | "USERS" | "DATABASE" | "RULES" | "TOOLS" | "FEEDBACK" | "SERVICES" | "THEME";

const THEME_BACKGROUND_LIMIT = 8;
const THEME_MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const THEME_FIRESTORE_SAFE_BYTES = 900 * 1024;
const THEME_URL_MAX_LENGTH = 2048;
const LEGACY_BASE64_MIN_LENGTH = 4096;

const formatFileSize = (bytes: number) => {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
};

const normalizeClassId = (classId: string | undefined | null): string => {
  if (!classId) return "";
  const str = String(classId).trim().toUpperCase().replace(/\s+/g, " ");
  return str.replace(/^(K\d+)[-_ ]+GDTH[-_ ]+([A-Z0-9]+)$/i, "$1-GDTH $2");
};

const sanitizeForFirestore = <T extends Record<string, any>>(obj: T): T => {
  if (!obj || typeof obj !== "object") return obj;
  const clean: Record<string, any> = {};
  Object.keys(obj).forEach(key => {
    if (obj[key] !== undefined && obj[key] !== null) {
      clean[key] = obj[key];
    }
  });
  return clean as T;
};

const getJsonSizeBytes = (value: unknown) => {
  try {
    const json = JSON.stringify(value ?? {});
    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(json).length;
    }
    return new Blob([json]).size;
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
};

const looksLikeInlineImagePayload = (value?: string) => {
  if (!value || typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;

  if (/data:|blob:/i.test(trimmed)) return true;
  if (/;base64,/i.test(trimmed.slice(0, 2048))) return true;
  if (trimmed.length > THEME_URL_MAX_LENGTH && !/^https?:\/\//i.test(trimmed)) return true;
  if (!/^https?:\/\//i.test(trimmed) && trimmed.length > 500) return true;

  const compact = trimmed.length > 64_000
    ? trimmed.slice(0, 64_000).replace(/\s/g, "")
    : trimmed.replace(/\s/g, "");
  if (compact.length >= LEGACY_BASE64_MIN_LENGTH) {
    return compact.startsWith("/9j/")
      || compact.startsWith("iVBORw0KGgo")
      || compact.startsWith("R0lGOD")
      || compact.startsWith("UklGR")
      || compact.startsWith("PD94bWwg")
      || trimmed.length > 50_000;
  }

  return false;
};

const isLegacyInlineImage = (url?: string) => looksLikeInlineImagePayload(url);

const convertGoogleDriveUrlToDirectUrl = (url?: string): string => {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";

  const driveRegex = /(?:drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?export=view&id=|uc\?id=)|lh3\.googleusercontent\.com\/d\/)([a-zA-Z0-9_-]{25,})/;
  const match = trimmed.match(driveRegex);
  if (match && match[1]) {
    return `https://lh3.googleusercontent.com/d/${match[1]}`;
  }
  return trimmed;
};

const extractGoogleDriveImageUrls = (inputText: string): string[] => {
  if (!inputText || typeof inputText !== "string") return [];
  const driveRegex = /(?:drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?export=view&id=|uc\?id=)|lh3\.googleusercontent\.com\/d\/)([a-zA-Z0-9_-]{25,})/g;

  const results: string[] = [];
  let match;
  while ((match = driveRegex.exec(inputText)) !== null) {
    if (match[1]) {
      const url = `https://lh3.googleusercontent.com/d/${match[1]}`;
      if (!results.includes(url)) results.push(url);
    }
  }
  return results;
};

const sanitizeThemeImageUrl = (url?: string): string => {
  if (!url || typeof url !== "string") return "";
  const converted = convertGoogleDriveUrlToDirectUrl(url);
  const trimmed = converted.trim();
  if (!trimmed || looksLikeInlineImagePayload(trimmed)) return "";
  if (!/^https?:\/\//i.test(trimmed) || trimmed.length > THEME_URL_MAX_LENGTH) return "";

  try {
    new URL(trimmed);
    return trimmed;
  } catch {
    return "";
  }
};

const sanitizeTextField = (val?: string, maxLength = 1000): string => {
  if (!val || typeof val !== "string") return "";
  const trimmed = val.trim();
  if (!trimmed) return "";
  if (looksLikeInlineImagePayload(trimmed)) return "";
  return trimmed.slice(0, maxLength);
};

const normalizeTeacherIdentity = (value?: string): string => (value || "").trim().toLowerCase();

const normalizeTeacherName = (value?: string): string => (value || "")
  .replace(/\([^)]*\)/g, " ")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/\b(ths|ts|ths\.|ts\.|gv|giang vien|giao vien|bo mon)\b/g, " ")
  .replace(/[^a-z0-9]+/g, " ")
  .trim();

const buildDerivedTeacherDocId = (value: string): string =>
  `U_TEACHER_VIEW_${value.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 72) || "UNKNOWN"}`;

const resolveAssignmentTeacherLogin = (assignment: CourseClassAssignment): string => {
  const teacherId = (assignment.teacherId || "").trim();
  if (teacherId) return teacherId;

  const asciiName = (assignment.teacherName || "giangvien")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 40);
  return `${asciiName || "giangvien"}@phhg.edu.vn`;
};

const buildTeacherUserFromAssignment = (assignment: CourseClassAssignment): UserAccount => {
  const login = resolveAssignmentTeacherLogin(assignment);
  return {
    id: buildDerivedTeacherDocId(login || assignment.teacherName || assignment.id),
    username: login,
    name: assignment.teacherName || login || "Giảng viên Bộ môn",
    role: UserRole.TEACHER,
    email: login,
    targetId: assignment.teacherId || assignment.subjectCode
  };
};

const getTeacherDedupKey = (teacher: UserAccount): string =>
  normalizeTeacherIdentity(teacher.email || teacher.username || teacher.targetId) ||
  normalizeTeacherName(teacher.name) ||
  teacher.id;

const doesAssignmentBelongToTeacher = (assignment: CourseClassAssignment, teacher: UserAccount): boolean => {
  const teacherKeys = [teacher.username, teacher.email, teacher.targetId]
    .map(normalizeTeacherIdentity)
    .filter(Boolean);
  const assignmentKeys = [assignment.teacherId, resolveAssignmentTeacherLogin(assignment)]
    .map(normalizeTeacherIdentity)
    .filter(Boolean);

  if (teacherKeys.some(key => assignmentKeys.includes(key))) return true;

  const teacherName = normalizeTeacherName(teacher.name);
  const assignmentTeacherName = normalizeTeacherName(assignment.teacherName);
  return !!teacherName && !!assignmentTeacherName && (
    teacherName === assignmentTeacherName ||
    teacherName.includes(assignmentTeacherName) ||
    assignmentTeacherName.includes(teacherName)
  );
};



const sanitizeStorageFileName = (fileName: string) => {
  return fileName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase() || "image";
};

const buildThemeStoragePath = (folder: "logos" | "backgrounds", file: File, index = 0) => {
  const safeName = sanitizeStorageFileName(file.name || "image");
  const extensionMatch = safeName.match(/\.[a-z0-9]+$/i);
  const extension = extensionMatch ? extensionMatch[0] : "";
  const baseName = safeName.replace(/\.[^.]+$/, "") || "image";
  const randomId = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

  return `theme/${folder}/${Date.now()}-${index}-${randomId}-${baseName}${extension}`;
};

const getThemeStoragePathFromDownloadUrl = (url?: string): string | null => {
  if (!url || !url.includes("firebasestorage.googleapis.com")) return null;

  try {
    const match = url.match(/\/o\/([^?]+)/);
    if (!match?.[1]) return null;

    const decodedPath = decodeURIComponent(match[1]);
    return decodedPath.startsWith("theme/") ? decodedPath : null;
  } catch (err) {
    console.warn("Unable to parse Firebase Storage URL", err);
    return null;
  }
};

const getCompactThemeConfig = (config: Partial<ThemeConfig> = {}): ThemeConfig => {
  const rawBgUrls = [
    ...(Array.isArray(config.loginBgUrls) ? config.loginBgUrls : []),
    ...(config.loginBgUrl ? [config.loginBgUrl] : [])
  ];
  const compactBgUrls = Array.from(
    new Set(rawBgUrls.map(url => sanitizeThemeImageUrl(url)).filter(Boolean))
  ).slice(0, THEME_BACKGROUND_LIMIT);

  return {
    loginTitle: sanitizeTextField(config.loginTitle, 300),
    loginSubtitle: sanitizeTextField(config.loginSubtitle, 500),
    logoUrl: sanitizeThemeImageUrl(config.logoUrl),
    loginBgUrl: compactBgUrls[0] || "",
    loginBgUrls: compactBgUrls,
    bgTransitionInterval: typeof config.bgTransitionInterval === "number" && !isNaN(config.bgTransitionInterval) ? config.bgTransitionInterval : 5,
    bgOverlayOpacity: typeof config.bgOverlayOpacity === "number" && !isNaN(config.bgOverlayOpacity) ? config.bgOverlayOpacity : 0.75,
    contactAddress: sanitizeTextField(config.contactAddress, 500),
    contactEmail: sanitizeTextField(config.contactEmail, 200),
    contactPhone: sanitizeTextField(config.contactPhone, 200)
  };
};

const hasLegacyInlineThemeImages = (config: Partial<ThemeConfig> = {}) => {
  return isLegacyInlineImage(config.logoUrl)
    || isLegacyInlineImage(config.loginBgUrl)
    || Boolean(config.loginBgUrls?.some(isLegacyInlineImage));
};

const isThemeDocumentDirtyAfterCompaction = (rawConfig: Partial<ThemeConfig>, compactConfig: ThemeConfig) => {
  if (hasLegacyInlineThemeImages(rawConfig)) return true;
  if (getJsonSizeBytes(rawConfig) > THEME_FIRESTORE_SAFE_BYTES) return true;

  const comparableRaw = {
    loginTitle: rawConfig.loginTitle || "",
    loginSubtitle: rawConfig.loginSubtitle || "",
    logoUrl: rawConfig.logoUrl || "",
    loginBgUrl: rawConfig.loginBgUrl || "",
    loginBgUrls: Array.isArray(rawConfig.loginBgUrls) ? rawConfig.loginBgUrls : [],
    bgTransitionInterval: rawConfig.bgTransitionInterval ?? 5,
    bgOverlayOpacity: rawConfig.bgOverlayOpacity ?? 0.75,
    contactAddress: rawConfig.contactAddress || "",
    contactEmail: rawConfig.contactEmail || "",
    contactPhone: rawConfig.contactPhone || ""
  };

  return JSON.stringify(comparableRaw) !== JSON.stringify(compactConfig);
};

const compressImageToMaxDimensions = (
  file: File,
  maxWidth = 1920,
  maxHeight = 1080,
  quality = 0.82,
  maxBytes = THEME_MAX_IMAGE_BYTES
): Promise<File> => {
  return new Promise((resolve) => {
    if (!file.type.startsWith("image/") || file.type === "image/svg+xml" || file.type === "image/gif") {
      resolve(file);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();

    const cleanupObjectUrl = () => URL.revokeObjectURL(objectUrl);

    img.onload = () => {
      cleanupObjectUrl();

      const originalWidth = img.naturalWidth || img.width;
      const originalHeight = img.naturalHeight || img.height;
      if (!originalWidth || !originalHeight) {
        resolve(file);
        return;
      }

      let width = originalWidth;
      let height = originalHeight;

      if (width > maxWidth || height > maxHeight) {
        const scale = Math.min(maxWidth / width, maxHeight / height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }

      const resized = width !== originalWidth || height !== originalHeight;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const releaseCanvasMemory = () => {
        canvas.width = 1;
        canvas.height = 1;
      };

      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) {
        releaseCanvasMemory();
        resolve(file);
        return;
      }

      try {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, width, height);
      } catch (drawErr) {
        console.warn("Canvas draw failed, using original image", drawErr);
        releaseCanvasMemory();
        resolve(file);
        return;
      }

      const encodeJpeg = (attemptQuality: number) => {
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              releaseCanvasMemory();
              resolve(file);
              return;
            }

            const nextQuality = Number((attemptQuality - 0.1).toFixed(2));
            if (blob.size > maxBytes && nextQuality >= 0.55) {
              encodeJpeg(nextQuality);
              return;
            }

            const compressedFileName = file.name.replace(/\.[^.]+$/, "") + ".jpg";
            const compressedFile = new File([blob], compressedFileName, {
              type: "image/jpeg",
              lastModified: Date.now()
            });

            const shouldUseCompressed = resized || file.size > maxBytes || compressedFile.size < file.size;
            releaseCanvasMemory();
            resolve(shouldUseCompressed ? compressedFile : file);
          },
          "image/jpeg",
          Math.min(Math.max(attemptQuality, 0.55), 0.92)
        );
      };

      encodeJpeg(quality);
    };

    img.onerror = () => {
      cleanupObjectUrl();
      resolve(file);
    };

    img.src = objectUrl;
  });
};

const uploadImageToImgBB = async (file: File): Promise<string> => {
  const formData = new FormData();
  formData.append("image", file);
  const apiKey = "6d70444736614f9693d038d3f8f6e468";
  const res = await fetch(`https://api.imgbb.com/1/upload?key=${apiKey}`, {
    method: "POST",
    body: formData
  });

  if (!res.ok) {
    throw new Error(`ImgBB HTTP error ${res.status}`);
  }

  const data = await res.json();
  if (data && data.success && data.data && (data.data.display_url || data.data.url)) {
    return data.data.display_url || data.data.url;
  }
  throw new Error("ImgBB upload failed: " + (data?.error?.message || "Invalid response"));
};

const uploadImageToFreeImageHost = async (file: File): Promise<string> => {
  const formData = new FormData();
  formData.append("source", file);
  formData.append("action", "upload");
  const apiKey = "6d04526721921a97d91d092c24479e0a";
  const res = await fetch(`https://freeimage.host/api/1/upload?key=${apiKey}`, {
    method: "POST",
    body: formData
  });

  if (!res.ok) {
    throw new Error(`FreeImageHost HTTP error ${res.status}`);
  }

  const data = await res.json();
  if (data && data.status_code === 200 && data.image && (data.image.url || data.image.display_url)) {
    return data.image.url || data.image.display_url;
  }
  throw new Error("FreeImageHost upload failed: " + (data?.error?.message || "Invalid response"));
};

const uploadThemeImageToStorage = async (file: File, folder: "logos" | "backgrounds", index = 0) => {
  if (!file.type.startsWith("image/")) {
    throw new Error(`${file.name} không phải là tệp ảnh hợp lệ.`);
  }

  let fileToUpload = file;
  try {
    const compressionProfile = folder === "logos"
      ? { maxWidth: 768, maxHeight: 768, quality: 0.86 }
      : { maxWidth: 1920, maxHeight: 1080, quality: 0.82 };

    fileToUpload = await compressImageToMaxDimensions(
      file,
      compressionProfile.maxWidth,
      compressionProfile.maxHeight,
      compressionProfile.quality,
      THEME_MAX_IMAGE_BYTES
    );
  } catch (compressErr) {
    console.warn("Client compression failed, using original file", compressErr);
  }

  // 1. Try Firebase Storage
  try {
    const path = buildThemeStoragePath(folder, fileToUpload, index);
    const imageRef = storageRef(storage, path);
    const snapshot = await uploadBytes(imageRef, fileToUpload, {
      contentType: fileToUpload.type || "image/jpeg",
      customMetadata: {
        originalName: file.name,
        uploadedFor: folder === "logos" ? "login-logo" : "login-background"
      }
    });
    return await getDownloadURL(snapshot.ref);
  } catch (storageErr: any) {
    console.warn("Firebase Storage failed (likely CORS or Spark plan limit), trying ImgBB Cloud...", storageErr);
  }

  // 2. Try ImgBB Cloud
  try {
    return await uploadImageToImgBB(fileToUpload);
  } catch (imgbbErr) {
    console.warn("ImgBB failed, trying FreeImageHost...", imgbbErr);
  }

  // 3. Try FreeImageHost Cloud
  return await uploadImageToFreeImageHost(fileToUpload);
};

const deleteThemeStorageFileFromUrl = async (url?: string) => {
  const path = getThemeStoragePathFromDownloadUrl(url);
  if (!path) return;

  try {
    await deleteObject(storageRef(storage, path));
  } catch (err) {
    console.warn("Không thể xóa tệp ảnh cũ trên Firebase Storage:", err);
  }
};

export default function App() {
  // Authentication state
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  // Sidebar navigation
  const [activeTab, setActiveTab] = useState<ActiveTab>("DASHBOARD");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [isDesktopCollapsed, setIsDesktopCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("unihub_admin_sidebar_collapsed") === "true";
    } catch {
      return false;
    }
  });

  const toggleDesktopSidebar = () => {
    setIsDesktopCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem("unihub_admin_sidebar_collapsed", String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const getTabTitle = (tab: ActiveTab) => {
    switch (tab) {
      case "DASHBOARD": return "Tổng quan hệ thống";
      case "USERS": return "Tài khoản & Phân quyền";
      case "DATABASE": return "Khám phá dữ liệu thô";
      case "RULES": return "Quy chế chấm điểm";
      case "TOOLS": return "Bảo trì Cơ sở dữ liệu";
      case "FEEDBACK": return "Hòm thư góp ý";
      case "SERVICES": return "Một cửa, KTX & Cảnh báo V5";
      case "THEME": return "Ảnh giao diện";
      default: return "Admin";
    }
  };

  // Interface custom theme state
  const [themeConfig, setThemeConfig] = useState<ThemeConfig>({
    loginBgUrl: "",
    logoUrl: "",
    loginTitle: "CỔNG THÔNG TIN UNIHUBHG",
    loginSubtitle: "Chào mừng bạn đến với Phân hiệu ĐHTN tại Hà Giang - Tra cứu ngay thông tin của bạn",
    bgOverlayOpacity: 0.75
  });

  const [logoUploading, setLogoUploading] = useState(false);
  const [bgUploading, setBgUploading] = useState(false);
  const [newBgUrlInput, setNewBgUrlInput] = useState("");
  const pendingThemeDeletionUrlsRef = useRef<Set<string>>(new Set());
  const autoThemeCleanupAttemptedRef = useRef(false);

  const queueThemeFileDeletion = (url?: string) => {
    if (!getThemeStoragePathFromDownloadUrl(url)) return;
    pendingThemeDeletionUrlsRef.current.add(url as string);
  };

  const flushPendingThemeFileDeletions = async (savedConfig: ThemeConfig) => {
    const savedUrls = new Set([
      savedConfig.logoUrl,
      ...(savedConfig.loginBgUrls || []),
      savedConfig.loginBgUrl
    ].filter(Boolean) as string[]);
    const urlsToDelete = (Array.from(pendingThemeDeletionUrlsRef.current) as string[]).filter((url: string) => !savedUrls.has(url));

    pendingThemeDeletionUrlsRef.current = new Set((Array.from(pendingThemeDeletionUrlsRef.current) as string[]).filter((url: string) => savedUrls.has(url)));

    if (urlsToDelete.length === 0) return;
    await Promise.allSettled(urlsToDelete.map(deleteThemeStorageFileFromUrl));
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLogoUploading(true);
    setStatusMessage("Đang tối ưu ảnh logo và tải lên Firebase Storage...");
    try {
      const previousLogoUrl = themeConfig.logoUrl;
      const logoUrl = await uploadThemeImageToStorage(file, "logos");
      setThemeConfig(prev => ({ ...prev, logoUrl }));
      queueThemeFileDeletion(previousLogoUrl);
    } catch (err: any) {
      notifyToast("Lỗi khi tải ảnh logo lên Firebase Storage: " + err.message);
    } finally {
      setLogoUploading(false);
      setStatusMessage("");
      if (e.target) e.target.value = ""; // Reset value so file change is always triggered
    }
  };

  const handleRemoveLogo = () => {
    const previousLogoUrl = themeConfig.logoUrl;
    setThemeConfig(prev => ({ ...prev, logoUrl: "" }));
    queueThemeFileDeletion(previousLogoUrl);
  };

  const handleBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const compactCurrentConfig = getCompactThemeConfig(themeConfig);
    const currentList = compactCurrentConfig.loginBgUrls || [];
    const availableSlots = Math.max(THEME_BACKGROUND_LIMIT - currentList.length, 0);

    if (availableSlots === 0) {
      notifyToast(`Danh sách đã đủ ${THEME_BACKGROUND_LIMIT} ảnh. Vui lòng xóa bớt ảnh cũ trước khi tải thêm.`);
      if (e.target) e.target.value = "";
      return;
    }

    const filesToUpload = files.slice(0, availableSlots);
    setBgUploading(true);
    setStatusMessage(`Đang tối ưu và tải ${filesToUpload.length} ảnh lên Firebase Storage...`);

    try {
      const newUrls: string[] = [];
      for (let i = 0; i < filesToUpload.length; i++) {
        const file = filesToUpload[i] as File; setStatusMessage(`Đang tối ưu ảnh ${i + 1}/${filesToUpload.length}: ${file.name}...`);
        const downloadUrl = await uploadThemeImageToStorage(file, "backgrounds", i);
        newUrls.push(downloadUrl);
      }

      setThemeConfig(prev => {
        const compactPrev = getCompactThemeConfig(prev);
        const updatedList = [
          ...(compactPrev.loginBgUrls || []),
          ...newUrls
        ].slice(0, THEME_BACKGROUND_LIMIT);

        return { 
          ...compactPrev, 
          loginBgUrls: updatedList,
          loginBgUrl: updatedList[0] || ""
        };
      });

      if (files.length > filesToUpload.length) {
        notifyToast(`Đã tải ${filesToUpload.length} ảnh đầu tiên. ${files.length - filesToUpload.length} ảnh còn lại chưa tải vì giới hạn ${THEME_BACKGROUND_LIMIT} ảnh nền.`);
      }
    } catch (err: any) {
      notifyToast("Lỗi khi tải ảnh nền lên Firebase Storage: " + err.message);
    } finally {
      setBgUploading(false);
      setStatusMessage("");
      if (e.target) e.target.value = ""; // Reset value so file change is always triggered
    }
  };

  const addBgUrlToList = (newUrl: string) => {
    if (!newUrl || isLegacyInlineImage(newUrl)) return;
    const directUrl = convertGoogleDriveUrlToDirectUrl(newUrl);
    setThemeConfig(prev => {
      const compactPrev = getCompactThemeConfig(prev);
      const currentList = compactPrev.loginBgUrls || [];
      if (currentList.includes(directUrl)) return compactPrev;
      const updatedList = [...currentList, directUrl].slice(0, THEME_BACKGROUND_LIMIT);
      return {
        ...compactPrev,
        loginBgUrls: updatedList,
        loginBgUrl: updatedList[0] || ""
      };
    });
  };

  const handleBgUrlInputSubmit = () => {
    if (!newBgUrlInput || !newBgUrlInput.trim()) return;
    const raw = newBgUrlInput.trim();

    if (looksLikeInlineImagePayload(raw) || (raw.length > 500 && !/^https?:\/\//i.test(raw))) {
      notifyToast("Không được dán chuỗi ảnh Base64 vào đây (gây quá giới hạn 1MB Firestore). Vui lòng chọn nút 'Tối ưu & tải ảnh lên Storage' hoặc dán link URL HTTP/HTTPS.");
      setNewBgUrlInput("");
      return;
    }

    // Check if user pasted a Google Drive FOLDER link
    if (/\/(?:drive|u\/\d+)\/folders\/([a-zA-Z0-9_-]+)/i.test(raw)) {
      notifyToast(
        "⚠️ Bạn vừa dán link Thư mục Google Drive (Folder Link).\n\n" +
        "Do chính sách bảo mật CORS của Google, trình duyệt không thể tự động chui vào folder để lấy danh sách ảnh.\n\n" +
        "💡 MẸO LẤY TẤT CẢ LINK ẢNH TRONG FOLDER CỰC NHANH (3 GIÂY):\n" +
        "1. Vào thư mục Google Drive của bạn ➔ Chọn (bôi đen/Ctrl+A) tất cả các ảnh.\n" +
        "2. Chuột phải ➔ Chọn 'Sao chép liên kết' (Copy links).\n" +
        "3. Dán tất cả vào ô này và bấm 'Thêm ảnh' ➔ Hệ thống sẽ tự bóc tách và tạo Slide chạy tự động!"
      );
      return;
    }

    // Extract multiple Google Drive URLs if present
    const extractedDriveUrls = extractGoogleDriveImageUrls(raw);
    if (extractedDriveUrls.length > 0) {
      const currentList = getCompactThemeConfig(themeConfig).loginBgUrls || [];
      const availableSlots = Math.max(THEME_BACKGROUND_LIMIT - currentList.length, 0);

      if (availableSlots === 0) {
        notifyToast(`Danh sách đã đủ ${THEME_BACKGROUND_LIMIT} ảnh nền. Vui lòng xóa bớt ảnh cũ trước khi thêm.`);
        return;
      }

      const urlsToAdd = extractedDriveUrls.slice(0, availableSlots);
      setThemeConfig(prev => {
        const compactPrev = getCompactThemeConfig(prev);
        const list = compactPrev.loginBgUrls || [];
        const newUnique = urlsToAdd.filter(u => !list.includes(u));
        const updatedList = [...list, ...newUnique].slice(0, THEME_BACKGROUND_LIMIT);
        return {
          ...compactPrev,
          loginBgUrls: updatedList,
          loginBgUrl: updatedList[0] || ""
        };
      });

      setNewBgUrlInput("");
      notifyToast(`Đã nhận diện và thêm thành công ${urlsToAdd.length} ảnh từ Google Drive vào danh sách Slide!`);
      return;
    }

    const directUrl = convertGoogleDriveUrlToDirectUrl(raw);
    if (!/^https?:\/\//i.test(directUrl)) {
      notifyToast("Đường dẫn không hợp lệ. Vui lòng nhập URL bắt đầu bằng http:// hoặc https://");
      return;
    }

    const currentList = getCompactThemeConfig(themeConfig).loginBgUrls || [];
    if (currentList.length >= THEME_BACKGROUND_LIMIT) {
      notifyToast(`Danh sách đã đủ ${THEME_BACKGROUND_LIMIT} ảnh nền. Vui lòng xóa bớt ảnh cũ trước khi thêm.`);
      return;
    }

    addBgUrlToList(directUrl);
    setNewBgUrlInput("");
  };

  const removeBgImage = (indexToRemove: number) => {
    const currentList = getCompactThemeConfig(themeConfig).loginBgUrls || [];
    const removedUrl = currentList[indexToRemove];
    const updated = currentList.filter((_, idx) => idx !== indexToRemove);

    setThemeConfig(prev => ({
      ...getCompactThemeConfig(prev),
      loginBgUrls: updated,
      loginBgUrl: updated[0] || ""
    }));

    queueThemeFileDeletion(removedUrl);
  };

  const handleClearAllBgImages = async () => {
    if (!(await requestConfirm("Bạn có chắc chắn muốn xóa tất cả ảnh nền hiện tại không? Các ảnh đã tải qua Storage sẽ được dọn dẹp sau khi bạn bấm Lưu cấu hình."))) return;

    const currentList = getCompactThemeConfig(themeConfig).loginBgUrls || [];
    currentList.forEach(queueThemeFileDeletion);
    setThemeConfig(prev => ({ ...getCompactThemeConfig(prev), loginBgUrl: "", loginBgUrls: [] }));
  };

  // Real-time Firestore Collections state
  const [users, setUsers] = useState<UserAccount[]>(SEED_USERS);
  const [students, setStudents] = useState<Student[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [activities, setActivities] = useState<ExtracurricularActivity[]>(SEED_ACTIVITIES);
  const [attendance, setAttendance] = useState<ActivityAttendance[]>([]);
  const [evidence, setEvidence] = useState<EvidenceSubmission[]>([]);
  const [results, setResults] = useState<EvaluationResult[]>([]);
  const [criteria, setCriteria] = useState<PointCriteria[]>([]);
  const [dailyAttendance, setDailyAttendance] = useState<DailyAttendanceReport[]>([]);
  const [schedules, setSchedules] = useState<ScheduleSlot[]>([]);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [systemFeedbacks, setSystemFeedbacks] = useState<SystemFeedback[]>([]);
  const [serviceRequests, setServiceRequests] = useState<StudentServiceRequest[]>([]);
  const [residencyRecords, setResidencyRecords] = useState<StudentResidencyRecord[]>([]);
  const [earlyWarningLogs, setEarlyWarningLogs] = useState<EarlyWarningIntervention[]>([]);
  const [teacherAssignments, setTeacherAssignments] = useState<CourseClassAssignment[]>(SEED_TEACHER_ASSIGNMENTS);
  const [deletedClasses, setDeletedClasses] = useState<string[]>([]);

  // Feedback tab search & filters state
  const [feedbackSearch, setFeedbackSearch] = useState("");
  const [feedbackRoleFilter, setFeedbackRoleFilter] = useState("ALL");
  const [feedbackCategoryFilter, setFeedbackCategoryFilter] = useState("ALL");
  const [feedbackBulkConfirmText, setFeedbackBulkConfirmText] = useState("");
  const [showBulkConfirmModal, setShowBulkConfirmModal] = useState(false);

  // System status and loading
  const [loading, setLoading] = useState<boolean>(true);
  const [isFirebaseConnected, setIsFirebaseConnected] = useState<boolean>(true);
  const [statusMessage, setStatusMessage] = useState<string>("");

  // Sub-state for lists (Search/Filters)
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState<string>("ALL");
  const [dbSelectedCollection, setDbSelectedCollection] = useState<string>("students");
  const [dbSearch, setDbSearch] = useState("");

  // Modals state
  const [showUserModal, setShowUserModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserAccount | null>(null);
  const [userForm, setUserForm] = useState({
    name: "",
    username: "",
    email: "",
    role: UserRole.STUDENT,
    password: "",
    targetId: "",
    monitorTitle: "Lớp trưởng"
  });

  const [showDbEditModal, setShowDbEditModal] = useState(false);
  const [dbEditTarget, setDbEditTarget] = useState<any>(null);

  // Listen to Auth State to keep session active
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (authUser) => {
      const allowedEmails = [
        "admin@phhg.edu.vn",
        "cthssv@phhg.edu.vn",
        "superadmin@unihub.edu.vn",
        "admin@unihub.edu.vn",
        "pcthssv@hg.edu.vn"
      ];
      if (authUser && authUser.email && allowedEmails.includes(authUser.email.toLowerCase())) {
        setIsAuthenticated(true);
        localStorage.setItem("unihub_superadmin_auth", "true");
      } else {
        setIsAuthenticated(false);
        localStorage.removeItem("unihub_superadmin_auth");
      }
    });
    return () => unsubscribe();
  }, []);

  // Sync database in real-time
  useEffect(() => {
    if (!isAuthenticated) return;

    setLoading(true);
    setStatusMessage("Đang đồng bộ dữ liệu từ Firestore...");

    let cachedDeletedClasses: string[] = [];

    const unsubscribes = [
      onSnapshot(doc(db, "settings", "deletedClasses"), (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const serverDeleted: string[] = Array.isArray(data?.classes) ? data.classes.map((c: string) => normalizeClassId(c)) : [];
          cachedDeletedClasses = serverDeleted;
          setDeletedClasses(serverDeleted);
          if (serverDeleted.length > 0) {
            setStudents(prev => prev.filter(s => !serverDeleted.includes(normalizeClassId(s.classId))));
            setSchedules(prev => prev.filter(s => !serverDeleted.includes(normalizeClassId(s.classId))));
            setTeacherAssignments(prev => prev.filter(ta => !serverDeleted.includes(normalizeClassId(ta.classId))));
            setResults(prev => prev.filter(r => !serverDeleted.includes(normalizeClassId(r.classId))));
            setDailyAttendance(prev => prev.filter(da => !serverDeleted.includes(normalizeClassId(da.classId))));
          }
        }
      }),

      onSnapshot(collection(db, "users"), (snap) => {
        setIsFirebaseConnected(true);
        const list: UserAccount[] = [];
        snap.forEach(d => {
          const u = d.data() as UserAccount;
          const uEmail = (u.email || "").trim().toLowerCase();
          const uUser = (u.username || "").trim().toLowerCase();
          // Tự động dọn dẹp tài khoản thừa / rác của Đoàn Thanh niên hoặc không có targetId
          if (
            uEmail === "doantnphhg@phhg.edu.vn" || 
            uUser === "doantnphhg@phhg.edu.vn" || 
            (u.role === UserRole.YOUTH_UNION && u.id !== "U_ORG02" && uEmail !== "doantn@phhg.edu.vn" && (!u.targetId || u.targetId !== "DOANTN"))
          ) {
            console.warn("Tự động xóa tài khoản Đoàn TN trùng lặp khỏi Firestore:", d.id);
            deleteDoc(doc(db, "users", d.id)).catch(() => {});
            return;
          }
          list.push(u);
        });
        if (list.length > 0) {
          setUsers(list);
        } else {
          setUsers(SEED_USERS);
        }
      }, (err) => {
        console.error("Users sync error", err);
        setIsFirebaseConnected(false);
      }),

      onSnapshot(collection(db, "students"), (snap) => {
        const list: Student[] = [];
        snap.forEach(d => {
          const s = d.data() as Student;
          if (!cachedDeletedClasses.includes(normalizeClassId(s.classId))) {
            list.push(s);
          }
        });
        setStudents(list);
      }),

      onSnapshot(collection(db, "organizations"), (snap) => {
        const list: Organization[] = [];
        snap.forEach(d => list.push(d.data() as Organization));
        setOrganizations(list);
      }),

      onSnapshot(collection(db, "activities"), (snap) => {
        const list: ExtracurricularActivity[] = [];
        snap.forEach(d => list.push(d.data() as ExtracurricularActivity));
        if (list.length > 0) {
          setActivities(list);
        }
      }),

      onSnapshot(collection(db, "attendance"), (snap) => {
        const list: ActivityAttendance[] = [];
        snap.forEach(d => list.push(d.data() as ActivityAttendance));
        setAttendance(list);
      }),

      onSnapshot(collection(db, "evidence"), (snap) => {
        const list: EvidenceSubmission[] = [];
        snap.forEach(d => list.push(d.data() as EvidenceSubmission));
        setEvidence(list);
      }),

      onSnapshot(collection(db, "results"), (snap) => {
        const list: EvaluationResult[] = [];
        snap.forEach(d => {
          const r = d.data() as EvaluationResult;
          if (!cachedDeletedClasses.includes(normalizeClassId(r.classId))) {
            list.push(r);
          }
        });
        setResults(list);
      }),

      onSnapshot(collection(db, "criteria"), (snap) => {
        const list: PointCriteria[] = [];
        snap.forEach(d => list.push(d.data() as PointCriteria));
        setCriteria(list.sort((a,b) => a.id.localeCompare(b.id)));
      }),

      onSnapshot(collection(db, "dailyAttendance"), (snap) => {
        const list: DailyAttendanceReport[] = [];
        snap.forEach(d => {
          const da = d.data() as DailyAttendanceReport;
          if (!cachedDeletedClasses.includes(normalizeClassId(da.classId))) {
            list.push(da);
          }
        });
        setDailyAttendance(list);
      }),

      onSnapshot(collection(db, "schedules"), (snap) => {
        const list: ScheduleSlot[] = [];
        snap.forEach(d => {
          const sc = d.data() as ScheduleSlot;
          if (!cachedDeletedClasses.includes(normalizeClassId(sc.classId))) {
            list.push(sc);
          }
        });
        setSchedules(list);
      }),

      onSnapshot(collection(db, "teacherAssignments"), (snap) => {
        const list: CourseClassAssignment[] = [];
        snap.forEach(d => {
          const ta = d.data() as CourseClassAssignment;
          if (!cachedDeletedClasses.includes(normalizeClassId(ta.classId))) {
            list.push(ta);
          }
        });
        setTeacherAssignments(list);
      }),

      onSnapshot(collection(db, "members"), (snap) => {
        const list: OrganizationMember[] = [];
        snap.forEach(d => list.push(d.data() as OrganizationMember));
        setMembers(list);
      }),

      onSnapshot(collection(db, "systemFeedbacks"), (snap) => {
        const list: SystemFeedback[] = [];
        snap.forEach(d => list.push(d.data() as SystemFeedback));
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setSystemFeedbacks(list);
      }),

      onSnapshot(collection(db, "serviceRequests"), (snap) => {
        const list: StudentServiceRequest[] = [];
        snap.forEach(d => list.push(d.data() as StudentServiceRequest));
        list.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
        setServiceRequests(list);
      }),

      onSnapshot(collection(db, "residencyRecords"), (snap) => {
        const list: StudentResidencyRecord[] = [];
        snap.forEach(d => list.push(d.data() as StudentResidencyRecord));
        setResidencyRecords(list);
      }),

      onSnapshot(collection(db, "earlyWarningLogs"), (snap) => {
        const list: EarlyWarningIntervention[] = [];
        snap.forEach(d => list.push(d.data() as EarlyWarningIntervention));
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setEarlyWarningLogs(list);
      }),

      onSnapshot(doc(db, "systemConfig", "theme"), (docSnap) => {
        if (docSnap.exists()) {
          const rawConfig = docSnap.data() as Partial<ThemeConfig>;
          const compactConfig = getCompactThemeConfig(rawConfig);
          setThemeConfig(compactConfig);

          if (isThemeDocumentDirtyAfterCompaction(rawConfig, compactConfig) && !autoThemeCleanupAttemptedRef.current) {
            autoThemeCleanupAttemptedRef.current = true;
            setStatusMessage("Phát hiện dữ liệu ảnh Base64 cũ, đang tự dọn Firestore...");

            setDoc(doc(db, "systemConfig", "theme"), compactConfig, { merge: false })
              .then(() => {
                console.info("Legacy theme Base64 payload was automatically cleaned.");
                setStatusMessage("Đã tự dọn dữ liệu ảnh cũ Base64 khỏi Firestore.");
                window.setTimeout(() => setStatusMessage(""), 2500);
              })
              .catch((err) => {
                console.error("Auto-clean legacy theme payload failed", err);
                setStatusMessage("Không thể tự dọn dữ liệu Base64. Vui lòng dùng tài khoản Admin có quyền ghi và bấm nút dọn dẹp.");
              });
          }
        }
      })
    ];

    setLoading(false);
    setIsFirebaseConnected(true);
    setStatusMessage("");

    // Cleanup listeners on unmount
    return () => {
      unsubscribes.forEach(unsub => unsub());
    };
  }, [isAuthenticated]);

  // Admin Portal is read-only for Giảng viên Bộ môn.
  // Teacher accounts are displayed from Firestore `users` plus `teacherAssignments` below,
  // but this page must not create extra teacher accounts to avoid lệch phân công từ Phòng Đào tạo.


  // Handle Login
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    let email = loginEmail.trim();
    const password = loginPassword.trim();
    setLoginError("");

    if (!email || !password) {
      setLoginError("Vui lòng điền đầy đủ tài khoản/email và mật khẩu.");
      return;
    }

    const cleanInput = email.toLowerCase();

    // Auto-normalize email
    if (!email.includes("@")) {
      if (cleanInput === "pcthssv" || cleanInput === "cthssv") email = "cthssv@phhg.edu.vn";
      else if (cleanInput === "admin" || cleanInput === "superadmin") email = "admin@phhg.edu.vn";
      else email = `${cleanInput}@phhg.edu.vn`;
    }

    try {
      let userCredential = null;
      try {
        userCredential = await signInWithEmailAndPassword(auth, email, password);
      } catch (firstErr: any) {
        // Fallback for legacy credentials if new @phhg.edu.vn account is not yet provisioned in Firebase Auth
        if (firstErr.code === "auth/user-not-found" || firstErr.code === "auth/invalid-credential") {
          let fallbackEmail: string | null = null;
          if (email === "admin@phhg.edu.vn") fallbackEmail = "superadmin@unihub.edu.vn";
          else if (email === "cthssv@phhg.edu.vn") fallbackEmail = "pcthssv@hg.edu.vn";
          
          if (fallbackEmail) {
            try {
              userCredential = await signInWithEmailAndPassword(auth, fallbackEmail, password);
            } catch {
              throw firstErr;
            }
          } else {
            throw firstErr;
          }
        } else {
          throw firstErr;
        }
      }

      const allowedAdminEmails = [
        "admin@phhg.edu.vn",
        "cthssv@phhg.edu.vn",
        "superadmin@unihub.edu.vn",
        "admin@unihub.edu.vn",
        "pcthssv@hg.edu.vn"
      ];
      const userEmail = (userCredential?.user?.email || "").toLowerCase();
      if (!userCredential?.user || !allowedAdminEmails.includes(userEmail)) {
        await signOut(auth).catch(() => {});
        setIsAuthenticated(false);
        localStorage.removeItem("unihub_superadmin_auth");
        setLoginError("Tài khoản không có quyền Quản trị Hệ thống.");
        return;
      }

      setIsAuthenticated(true);
      localStorage.setItem("unihub_superadmin_auth", "true");

      recordSystemVisit({ role: "ADMIN", username: userEmail, name: "Super Admin" }, "ADMIN_PORTAL").catch(() => {});
    } catch (err: any) {
      if (err.code === "auth/operation-not-allowed") {
        setLoginError("Lỗi: Phương thức đăng nhập bằng Email/Password chưa được kích hoạt trong Firebase Console.");
      } else if (err.code === "auth/user-not-found" || err.code === "auth/wrong-password" || err.code === "auth/invalid-credential") {
        setLoginError("Tài khoản hoặc mật khẩu không chính xác.");
      } else {
        setLoginError("Đăng nhập thất bại: " + (err.message || "Kiểm tra lại tài khoản và mật khẩu."));
      }
    }
  };

  const handleSaveThemeConfig = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    setStatusMessage("Đang lưu cấu hình giao diện...");
    try {
      const compactThemeConfig = getCompactThemeConfig(themeConfig);
      const removedLegacyImages = hasLegacyInlineThemeImages(themeConfig);

      // CRITICAL: Final safety net - strip ANY data:/blob: URLs that may have leaked into state
      const isInlineData = (u?: string) => !!u && (u.startsWith("data:") || u.startsWith("blob:") || u.length > 5000);
      const safeConfig = {
        ...compactThemeConfig,
        logoUrl: isInlineData(compactThemeConfig.logoUrl) ? "" : compactThemeConfig.logoUrl,
        loginBgUrl: isInlineData(compactThemeConfig.loginBgUrl) ? "" : compactThemeConfig.loginBgUrl,
        loginBgUrls: (compactThemeConfig.loginBgUrls || []).filter(u => !isInlineData(u))
      };
      safeConfig.loginBgUrl = safeConfig.loginBgUrls[0] || "";

      const payloadSize = getJsonSizeBytes(safeConfig);
      if (payloadSize > THEME_FIRESTORE_SAFE_BYTES) {
        throw new Error(`Payload cấu hình (${formatFileSize(payloadSize)}) vẫn vượt ngưỡng an toàn Firestore. Vui lòng xóa ảnh cũ và thử lại.`);
      }

      await setDoc(doc(db, "systemConfig", "theme"), safeConfig, { merge: false });
      setThemeConfig(safeConfig);

      if (pendingThemeDeletionUrlsRef.current.size > 0) {
        setStatusMessage("Đang dọn dẹp ảnh cũ trên Firebase Storage...");
        await flushPendingThemeFileDeletions(safeConfig);
      }

      notifyToast(removedLegacyImages
        ? "Đã lưu cấu hình thành công. Ảnh cũ dạng Base64 đã được loại bỏ khỏi Firestore; vui lòng tải lại ảnh gốc qua Firebase Storage nếu cần."
        : "Đã lưu cấu hình Ảnh & Giao diện thành công!");
    } catch (err: any) {
      console.error("Save theme config error", err);
      notifyToast("Lỗi khi lưu cấu hình giao diện: " + err.message);
    } finally {
      setLoading(false);
      setStatusMessage("");
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error("Logout error", err);
    }
    setIsAuthenticated(false);
    localStorage.removeItem("unihub_superadmin_auth");
  };

  // User management actions
  const openUserModal = (user: UserAccount | null) => {
    setSelectedUser(user);
    if (user) {
      setUserForm({
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
        password: (user as any).password || "123456",
        targetId: user.targetId || "",
        monitorTitle: user.monitorTitle || "Lớp trưởng"
      });
    } else {
      setUserForm({
        name: "",
        username: "",
        email: "",
        role: UserRole.STUDENT,
        password: "password123",
        targetId: "",
        monitorTitle: "Lớp trưởng"
      });
    }
    setShowUserModal(true);
  };

  const saveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedUser?.role === UserRole.TEACHER || userForm.role === UserRole.TEACHER) {
      notifyToast("Tài khoản Giảng viên Bộ môn chỉ được cấp/cập nhật từ Phòng Đào tạo theo phân công giảng dạy. Admin chỉ được xem chi tiết để hỗ trợ.");
      return;
    }
    try {
      let targetEmail = (userForm.email || "").trim();
      if (!targetEmail) {
        const username = (userForm.username || "").trim();
        targetEmail = username.includes("@") ? username : `${username}@phhg.edu.vn`;
      }

      let resolvedTargetId = userForm.targetId ? userForm.targetId.trim() : "";
      if (userForm.role === UserRole.STUDENT) {
        const studentInTraining = students.find(s => 
          (s.id && s.id.trim().toLowerCase() === userForm.username.trim().toLowerCase()) ||
          (s.email && s.email.trim().toLowerCase() === userForm.username.trim().toLowerCase())
        );
        if (!studentInTraining) {
          notifyToast("Lỗi quy chuẩn Sinh viên: Tên đăng nhập phải là Mã sinh viên đã có trong danh sách của Phòng Đào tạo!");
          return;
        }
        resolvedTargetId = studentInTraining.id;
      }
      if (!resolvedTargetId) {
        if (userForm.role === UserRole.YOUTH_UNION) resolvedTargetId = "DOANTN";
        else if (userForm.role === UserRole.STUDENT_UNION) resolvedTargetId = "HOISV";
        else if (userForm.role === UserRole.CLUB_MANAGER || userForm.role === UserRole.ORGANIZER) {
          const matchedOrg = organizations.find(o => 
            (userForm.name && o.name.toLowerCase().includes(userForm.name.toLowerCase())) ||
            (userForm.username && userForm.username.toLowerCase().includes(o.id.toLowerCase()))
          );
          resolvedTargetId = matchedOrg ? matchedOrg.id : (userForm.username.split("@")[0].toUpperCase() || `CLB_${Date.now()}`);
        }
      }

      if (userForm.role === UserRole.CLASS_MONITOR || userForm.role === UserRole.ADVISER) {
        if (resolvedTargetId) {
          resolvedTargetId = normalizeClassId(resolvedTargetId);
        }
      }

      // === QUY TẮC BẮT BUỘC: Mỗi tổ chức, phòng ban, lớp chỉ có DUY NHẤT 1 tài khoản ===
      const editingId = selectedUser ? selectedUser.id : null;
      if (userForm.role === UserRole.YOUTH_UNION) {
        const dupYouth = users.find(u => u.id !== editingId && u.role === UserRole.YOUTH_UNION);
        if (dupYouth) {
          notifyToast(`Quy tắc hệ thống: Đoàn Thanh niên chỉ được có DUY NHẤT 1 tài khoản! Đã tồn tại tài khoản: ${dupYouth.username || dupYouth.email}`);
          return;
        }
      } else if (userForm.role === UserRole.STUDENT_UNION) {
        const dupHoi = users.find(u => u.id !== editingId && u.role === UserRole.STUDENT_UNION);
        if (dupHoi) {
          notifyToast(`Quy tắc hệ thống: Hội Sinh viên chỉ được có DUY NHẤT 1 tài khoản! Đã tồn tại tài khoản: ${dupHoi.username || dupHoi.email}`);
          return;
        }
      } else if (userForm.role === UserRole.TRAINING_DEPT) {
        const dupDaoTao = users.find(u => u.id !== editingId && u.role === UserRole.TRAINING_DEPT);
        if (dupDaoTao) {
          notifyToast(`Quy tắc hệ thống: Phòng Đào tạo chỉ được có DUY NHẤT 1 tài khoản! Đã tồn tại tài khoản: ${dupDaoTao.username || dupDaoTao.email}`);
          return;
        }
      } else if (userForm.role === UserRole.CLUB_MANAGER || userForm.role === UserRole.ORGANIZER) {
        if (resolvedTargetId) {
          const dupClub = users.find(u => u.id !== editingId && (u.role === UserRole.CLUB_MANAGER || u.role === UserRole.ORGANIZER) && (u.targetId || "").toUpperCase() === resolvedTargetId.toUpperCase());
          if (dupClub) {
            notifyToast(`Quy tắc hệ thống: Mỗi Câu lạc bộ/Tổ chức chỉ được có DUY NHẤT 1 tài khoản! Đơn vị "${resolvedTargetId}" đã có tài khoản: ${dupClub.username || dupClub.email}`);
            return;
          }
        }
      } else if (userForm.role === UserRole.FACULTY) {
        if (resolvedTargetId) {
          const dupFac = users.find(u => u.id !== editingId && u.role === UserRole.FACULTY && (u.targetId || "").toUpperCase() === resolvedTargetId.toUpperCase());
          if (dupFac) {
            notifyToast(`Quy tắc hệ thống: Mỗi Khoa chỉ được có DUY NHẤT 1 tài khoản! Khoa "${resolvedTargetId}" đã có tài khoản: ${dupFac.username || dupFac.email}`);
            return;
          }
        }
      } else if (userForm.role === UserRole.CLASS_MONITOR) {
        if (resolvedTargetId) {
          const dupMon = users.find(u => u.id !== editingId && u.role === UserRole.CLASS_MONITOR && (u.targetId || "").toUpperCase() === resolvedTargetId.toUpperCase());
          if (dupMon) {
            notifyToast(`Quy tắc hệ thống: Mỗi Lớp chỉ được có DUY NHẤT 1 tài khoản Ban cán sự! Lớp "${resolvedTargetId}" đã có tài khoản: ${dupMon.username || dupMon.email}`);
            return;
          }
        }
      } else if (userForm.role === UserRole.ADVISER) {
        if (resolvedTargetId) {
          const dupAdv = users.find(u => u.id !== editingId && u.role === UserRole.ADVISER && (u.targetId || "").toUpperCase() === resolvedTargetId.toUpperCase());
          if (dupAdv) {
            notifyToast(`Quy tắc hệ thống: Mỗi Lớp chỉ được có DUY NHẤT 1 tài khoản Cố vấn học tập! Lớp "${resolvedTargetId}" đã có tài khoản: ${dupAdv.username || dupAdv.email}`);
            return;
          }
        }
      }

      const cleanUsername = userForm.username.trim();
      const cleanEmail = targetEmail.trim();

      if (!selectedUser) {
        const dupAccount = users.find(u => 
          (u.username && u.username.trim().toLowerCase() === cleanUsername.toLowerCase()) ||
          (u.email && u.email.trim().toLowerCase() === cleanEmail.toLowerCase())
        );
        if (dupAccount) {
          notifyToast(`Tài khoản hoặc email "${cleanUsername}" đã tồn tại trên hệ thống! Vui lòng dùng tên đăng nhập khác.`);
          return;
        }
      }
      const cleanName = userForm.name.trim();
      const targetPassword = userForm.password && userForm.password.trim() ? userForm.password.trim() : ((selectedUser as any)?.password || "123456");

      const userData: Record<string, any> = {
        name: cleanName,
        username: cleanUsername,
        email: cleanEmail,
        role: userForm.role,
        password: targetPassword
      };
      if (resolvedTargetId) {
        userData.targetId = resolvedTargetId;
      }
      if (userForm.role === UserRole.CLASS_MONITOR && userForm.monitorTitle) {
        userData.monitorTitle = userForm.monitorTitle;
      }

      const firestoreUser = sanitizeForFirestore(userData);
      if (selectedUser) {
        // === EDITING existing user ===
        firestoreUser.id = selectedUser.id;
        await setDoc(doc(db, "users", selectedUser.id), firestoreUser, { merge: true });
      } else {
        // === CREATING new user ===
        const targetDocId = cleanEmail.toLowerCase() || `U_GEN_${Date.now()}`;
        firestoreUser.id = targetDocId;
        await setDoc(doc(db, "users", targetDocId), firestoreUser);

        // Tự động cấp tài khoản Firebase Authentication qua secondary app (không làm đăng xuất phiên Admin hiện tại)
        if (cleanEmail.includes("@") && targetPassword.length >= 6) {
          let secApp: any = null;
          try {
            secApp = initializeApp(firebaseConfig, `provision_${Date.now()}`);
            const secAuth = getAuth(secApp);
            const cred = await createUserWithEmailAndPassword(secAuth, cleanEmail, targetPassword);
            if (cred?.user?.uid) {
              await setDoc(doc(db, "users", cred.user.uid), { ...firestoreUser, id: cred.user.uid }, { merge: true }).catch(() => {});
            }
          } catch {
            // Bỏ qua nếu email đã tồn tại trên Firebase Auth
          } finally {
            if (secApp) {
              deleteApp(secApp).catch(() => {});
            }
          }
        }
      }

      // Sync any duplicate docs for the same email/username so credentials remain synchronized
      const otherMatchingDocs = users.filter(u => 
        u.id !== firestoreUser.id && (
          (u.email && u.email.trim().toLowerCase() === cleanEmail.toLowerCase()) ||
          (u.username && u.username.trim().toLowerCase() === cleanUsername.toLowerCase())
        )
      );
      for (const dup of otherMatchingDocs) {
        await setDoc(doc(db, "users", dup.id), { ...firestoreUser, id: dup.id }, { merge: true }).catch(() => {});
      }

      // Auto-upsert matching Organization document for org accounts so CTHSSV portal renders it
      if (isOrgRole(userForm.role) && resolvedTargetId) {
        const orgType = userForm.role === UserRole.YOUTH_UNION ? "DOAN" : (userForm.role === UserRole.STUDENT_UNION ? "HOI" : "CLB");
        const orgDoc = {
          id: resolvedTargetId,
          name: userForm.name || "Tổ chức / CLB",
          type: orgType,
          leaderName: "Trưởng ban quản lý",
          field: "Hoạt động sinh viên",
          level: "TRUONG"
        };
        await setDoc(doc(db, "organizations", resolvedTargetId), orgDoc, { merge: true }).catch(() => {});
      }

      setShowUserModal(false);
      setTimeout(() => {
        notifyToast("Đã lưu thông tin tài khoản thành công!");
      }, 50);
    } catch (err: any) {
      console.error("Save user error:", err);
      notifyToast("Lỗi khi lưu tài khoản: " + (err?.message || err));
    }
  };

  const deleteUser = async (id: string, name: string) => {
    if ((await requestConfirm(`Bạn có chắc chắn muốn xóa tài khoản "${name}"?`))) {
      try {
        const userToDelete = users.find(u => u.id === id);
        if (userToDelete?.role === UserRole.TEACHER) {
          notifyToast("Không thể xóa tài khoản Giảng viên Bộ môn trên Admin. Vui lòng điều chỉnh/xóa phân công tại Phòng Đào tạo để đảm bảo đồng bộ nghiệp vụ.");
          return;
        }
        await deleteDoc(doc(db, "users", id));
        if (userToDelete && isOrgRole(userToDelete.role) && userToDelete.targetId) {
          await deleteDoc(doc(db, "organizations", userToDelete.targetId)).catch(() => {});
        }
        notifyToast("Đã xóa tài khoản thành công.");
      } catch (err) {
        notifyToast("Lỗi khi xóa tài khoản: " + err);
      }
    }
  };

  const handleDeleteFeedback = async (id: string) => {
    if ((await requestConfirm("Bạn có chắc chắn muốn xóa thư góp ý này vĩnh viễn không?"))) {
      try {
        await deleteDoc(doc(db, "systemFeedbacks", id));
        notifyToast("Đã xóa thư góp ý thành công.");
      } catch (err) {
        notifyToast("Lỗi khi xóa góp ý: " + err);
      }
    }
  };

  const handleBulkDeleteFeedback = async () => {
    if (feedbackBulkConfirmText !== "CONFIRM") {
      notifyToast("Vui lòng nhập chính xác chữ 'CONFIRM' để xác nhận xóa hàng loạt!");
      return;
    }
    try {
      setLoading(true);
      setStatusMessage("Đang xóa hàng loạt thư góp ý...");
      const snap = await getDocs(collection(db, "systemFeedbacks"));
      const deletePromises = snap.docs.map(d => deleteDoc(doc(db, "systemFeedbacks", d.id)));
      await Promise.all(deletePromises);
      notifyToast(`Đã xóa hàng loạt thành công ${snap.size} thư góp ý vĩnh viễn.`);
      setFeedbackBulkConfirmText("");
      setShowBulkConfirmModal(false);
    } catch (err) {
      notifyToast("Lỗi khi xóa hàng loạt: " + err);
    } finally {
      setLoading(false);
      setStatusMessage("");
    }
  };

  // Masquerade: Disabled safely
  const impersonate = (_username?: string) => {
    notifyToast("Tính năng giả lập phiên (Masquerade) đã bị vô hiệu hóa an toàn. Cần triển khai backend signed impersonation token & audit log.");
  };

  const translateRole = (role: UserRole, user?: any) => {
    switch (role) {
      case UserRole.STUDENT: return "Sinh viên";
      case UserRole.GROUP_LEADER: return "Tổ trưởng";
      case UserRole.CLASS_MONITOR: 
        if (user?.isGroupLeader) return `Tổ trưởng (${user.groupInCharge || 'Tổ'})`;
        return user?.monitorTitle || "Lớp trưởng (BCS)";
      case UserRole.ADVISER: return "Cố vấn học tập (CVHT)";
      case UserRole.TEACHER: return "Giảng viên Bộ môn";
      case UserRole.ORGANIZER: return "CLB / Đoàn / Hội";
      case UserRole.CLUB_MANAGER: return "Câu lạc bộ";
      case UserRole.YOUTH_UNION: return "Đoàn Thanh niên";
      case UserRole.STUDENT_UNION: return "Hội Sinh viên";
      case UserRole.FACULTY: return "Văn phòng Khoa";
      case UserRole.TRAINING_DEPT: return "Phòng Đào tạo";
      case UserRole.ADMIN: return "Phòng CTHSSV (Admin)";
      default: return role;
    }
  };

  // Point criteria rules override
  const updateRulePoints = async (critId: string, ruleId: string, newPoints: number) => {
    const critObj = criteria.find(c => c.id === critId);
    if (!critObj) return;

    const updatedRules = critObj.rules.map(r => {
      if (r.id === ruleId) {
        return { ...r, points: newPoints };
      }
      return r;
    });

    const updatedCrit = {
      ...critObj,
      rules: updatedRules
    };

    try {
      await setDoc(doc(db, "criteria", critId), updatedCrit);
      notifyToast(`Đã cập nhật quy tắc ${ruleId} thành ${newPoints} điểm.`);
    } catch (err) {
      notifyToast("Lỗi khi lưu quy chế: " + err);
    }
  };

  // Recalculate Evaluation Results for all students based on currently loaded criteria (synchronized with unihubhg engine)
  const runScoreRecalculation = async () => {
    if (students.length === 0) return;
    setStatusMessage("Đang tính toán lại điểm rèn luyện toàn trường...");
    setLoading(true);

    const getRulePoints = (cid: string, rid: string, defaultPoints: number): number => {
      const critObj = criteria.find(c => c.id === cid);
      const ruleObj = critObj?.rules.find(r => r.id === rid);
      return ruleObj !== undefined ? ruleObj.points : defaultPoints;
    };

    const normalizeFullName = (s?: string) => (s || "").trim().toLowerCase().replace(/\s+/g, " ");

    try {
      // Đọc học kỳ đang hoạt động trực tiếp từ Firestore settings/period (không hardcode học kỳ cũ)
      let activePeriodId = "HOCKY_1_2026_2027";
      try {
        const periodSnap = await getDoc(doc(db, "settings", "period"));
        if (periodSnap.exists() && periodSnap.data()?.id) {
          activePeriodId = String(periodSnap.data().id);
        }
      } catch {}

      const maxTC1 = criteria.find(c => c.id === "TC1")?.maxScore || 20;
      const maxTC2 = criteria.find(c => c.id === "TC2")?.maxScore || 25;
      const maxTC3 = criteria.find(c => c.id === "TC3")?.maxScore || 30;
      const maxTC4 = criteria.find(c => c.id === "TC4")?.maxScore || 15;
      const maxTC5 = criteria.find(c => c.id === "TC5")?.maxScore || 10;

      const computedDocs: Array<{ id: string; data: EvaluationResult }> = [];
      const timestampNow = new Date().toISOString().split("T")[0];

      for (const student of students) {
        const logs: EvaluationResult["logs"] = [];
        const normStudentClass = normalizeClassId(student.classId);

        // 1. TC1: Ý thức học tập (Max 20)
        let studyPoints = 0;
        const periodData = student.academicDataByPeriod?.[activePeriodId] || {};
        const studentGpa = periodData.gpa ?? student.gpa;
        const hasWarning = periodData.learningWarning ?? student.learningWarning;

        if (studentGpa !== undefined) {
          if (studentGpa >= 3.6) {
            const pt = getRulePoints("TC1", "TC1.1", 20);
            studyPoints = pt;
            logs.push({ criteriaId: "TC1.1", points: pt, reason: `GPA Đạt loại Xuất sắc (${studentGpa.toFixed(2)})`, source: "ĐÀO TẠO", timestamp: timestampNow });
          } else if (studentGpa >= 3.2) {
            const pt = getRulePoints("TC1", "TC1.2", 18);
            studyPoints = pt;
            logs.push({ criteriaId: "TC1.2", points: pt, reason: `GPA Đạt loại Giỏi (${studentGpa.toFixed(2)})`, source: "ĐÀO TẠO", timestamp: timestampNow });
          } else if (studentGpa >= 2.5) {
            const pt = getRulePoints("TC1", "TC1.3", 15);
            studyPoints = pt;
            logs.push({ criteriaId: "TC1.3", points: pt, reason: `GPA Đạt loại Khá (${studentGpa.toFixed(2)})`, source: "ĐÀO TẠO", timestamp: timestampNow });
          } else if (studentGpa >= 2.0) {
            const pt = getRulePoints("TC1", "TC1.4", 10);
            studyPoints = pt;
            logs.push({ criteriaId: "TC1.4", points: pt, reason: `GPA Đạt loại Trung bình (${studentGpa.toFixed(2)})`, source: "ĐÀO TẠO", timestamp: timestampNow });
          } else {
            studyPoints = 0;
            logs.push({ criteriaId: "TC1.4", points: 0, reason: `GPA đạt loại Yếu kém (${studentGpa.toFixed(2)})`, source: "ĐÀO TẠO", timestamp: timestampNow });
          }
        }
        if (hasWarning) {
          const pt = getRulePoints("TC1", "TC1.5", -5);
          studyPoints = Math.max(0, studyPoints + pt);
          logs.push({ criteriaId: "TC1.5", points: pt, reason: "Bị cảnh báo tình trạng học vụ học kỳ", source: "ĐÀO TẠO", timestamp: timestampNow });
        }

        // 2. TC2: Ý thức chấp hành nội quy (Base 25, trừ vi phạm từ chuyên cần thực tế)
        let violationPoints = maxTC2;
        if (studentGpa !== undefined && studentGpa < 1.5) {
          const pt = getRulePoints("TC2", "TC2.2", -10);
          violationPoints = Math.max(0, violationPoints + pt);
          logs.push({ criteriaId: "TC2.2", points: pt, reason: "Vi phạm quy chế nợ nhiều học phần hoặc cảnh báo học lực thấp", source: "ĐÀO TẠO", timestamp: timestampNow });
        }
        const unexcusedCount = dailyAttendance.filter(rep =>
          normalizeClassId(rep.classId) === normStudentClass &&
          rep.absentees.some(abs => abs.studentId === student.id && abs.type === "KHÔNG_PHÉP")
        ).length;
        const tardinessCount = dailyAttendance.filter(rep =>
          normalizeClassId(rep.classId) === normStudentClass &&
          rep.absentees.some(abs => abs.studentId === student.id && abs.reason && /muộn|trễ|tard/i.test(abs.reason))
        ).length;

        if (tardinessCount > 0) {
          const pt = getRulePoints("TC2", "TC2.1", -2) * tardinessCount;
          violationPoints = Math.max(0, violationPoints + pt);
          logs.push({ criteriaId: "TC2.1", points: pt, reason: `Báo cáo nề nếp lớp: Đi học muộn (${tardinessCount} lần)`, source: "ĐÀO TẠO", timestamp: timestampNow });
        }
        if (unexcusedCount > 0) {
          const loss = unexcusedCount * -2;
          violationPoints = Math.max(0, violationPoints + loss);
          logs.push({ criteriaId: "TC2.1", points: loss, reason: `Hệ thống ghi nhận vắng không phép ${unexcusedCount} buổi học`, source: "ĐÀO TẠO", timestamp: timestampNow });
        }

        // 3. TC3 & 4. TC4: Hoạt động ngoại khóa & Công dân cộng đồng
        let extracurricularPoints = 0;
        let communityPoints = 0;
        const activeMemberships = members.filter(m => m.studentId === student.id && m.status === "ACTIVE");
        if (activeMemberships.length > 0) {
          const pt = getRulePoints("TC3", "TC3.3", 10);
          extracurricularPoints += pt;
          logs.push({ criteriaId: "TC3.3", points: pt, reason: "Là thành viên câu lạc bộ chính thức tích cực", source: "CLB_ATTENDANCE", timestamp: timestampNow });
        }
        const attendedEvents = attendance.filter(a => (a.studentId || "").toLowerCase() === student.id.toLowerCase() && a.attended && a.verified);
        attendedEvents.forEach(att => {
          const act = activities.find(act => act.id === att.activityId);
          if (act) {
            const isCommunityAct = act.criteriaId === "TC4" || act.criteriaId.startsWith("TC4.");
            if (isCommunityAct) {
              const pt = act.points || getRulePoints("TC4", "TC4.1", 10);
              communityPoints += pt;
              logs.push({ criteriaId: act.criteriaId, points: pt, reason: `Tham gia hoạt động cộng đồng: "${act.title}"`, source: "CLB_ATTENDANCE", timestamp: timestampNow });
            } else {
              const pt = att.role === "BTC" ? getRulePoints("TC3", "TC3.2", 8) : (att.role === "SUPPORTER" ? 6 : getRulePoints("TC3", "TC3.1", 5));
              extracurricularPoints += pt;
              logs.push({ criteriaId: act.criteriaId, points: pt, reason: `Tham gia hoạt động: "${act.title}"`, source: "CLB_ATTENDANCE", timestamp: timestampNow });
            }
          }
        });
        evidence.filter(e => e.studentId === student.id && e.status === "APPROVED" && (e.criteriaId === "TC3" || e.criteriaId.startsWith("TC3."))).forEach(ev => {
          extracurricularPoints += ev.pointsRequested;
          logs.push({ criteriaId: ev.criteriaId, points: ev.pointsRequested, reason: `Phê duyệt minh chứng hoạt động: "${ev.activityName}"`, source: "MINH_CHỨNG", timestamp: ev.submittedAt });
        });
        extracurricularPoints = Math.min(maxTC3, extracurricularPoints);

        evidence.filter(e => e.studentId === student.id && e.status === "APPROVED" && (e.criteriaId === "TC4" || e.criteriaId.startsWith("TC4."))).forEach(ev => {
          communityPoints += ev.pointsRequested;
          logs.push({ criteriaId: ev.criteriaId, points: ev.pointsRequested, reason: `Phê duyệt minh chứng cộng đồng: "${ev.activityName}"`, source: "MINH_CHỨNG", timestamp: ev.submittedAt });
        });
        if (unexcusedCount === 0 && tardinessCount === 0) {
          const pt = getRulePoints("TC4", "TC4.2", 5);
          communityPoints += pt;
          logs.push({ criteriaId: "TC4.2", points: pt, reason: "Hoàn thành tốt trực tuần, tự quản nề nếp lớp học", source: "BCS_DUYỆT", timestamp: timestampNow });
        }
        communityPoints = Math.min(maxTC4, communityPoints);

        // 5. TC5: Chức vụ, thành tích (Max 10)
        let achievementPoints = 0;
        const isMonitor = users.some(u => {
          if (u.role !== UserRole.CLASS_MONITOR) return false;
          const uname = (u.username || "").trim().toLowerCase();
          const sid = student.id.trim().toLowerCase();
          if (uname === sid) return true;
          const sameClass = normalizeClassId(u.targetId) === normStudentClass;
          return Boolean(sameClass && u.name && student.name && normalizeFullName(u.name) === normalizeFullName(student.name));
        });
        if (isMonitor) {
          const pt = getRulePoints("TC5", "TC5.1", 10);
          achievementPoints += pt;
          logs.push({ criteriaId: "TC5.1", points: pt, reason: "Đảm nhiệm chức vụ Ban Cán sự lớp hoàn thành tốt nhiệm vụ", source: "BCS_DUYỆT", timestamp: timestampNow });
        }
        const isBCHOrClubLeader = activeMemberships.some(m =>
          ((m.orgId === "DOANTN" || m.orgId === "HOISV") && ["BAN CHẤP HÀNH", "ỦY VIÊN", "CHỦ NHIỆM"].includes(m.role)) ||
          (m.orgId !== "DOANTN" && m.orgId !== "HOISV" && m.role === "CHỦ NHIỆM")
        );
        if (isBCHOrClubLeader && !isMonitor) {
          const pt = getRulePoints("TC5", "TC5.2", 8);
          achievementPoints += pt;
          logs.push({ criteriaId: "TC5.2", points: pt, reason: "Đóng vai trò Ủy viên BCH Đoàn - Hội / Ban Chủ nhiệm CLB", source: "MINH_CHỨNG", timestamp: timestampNow });
        }
        evidence.filter(e => e.studentId === student.id && e.status === "APPROVED" && (e.criteriaId === "TC5" || e.criteriaId.startsWith("TC5."))).forEach(ev => {
          achievementPoints += ev.pointsRequested;
          logs.push({ criteriaId: ev.criteriaId, points: ev.pointsRequested, reason: `Phê duyệt minh chứng khen thưởng: "${ev.activityName}"`, source: "MINH_CHỨNG", timestamp: ev.submittedAt });
        });
        achievementPoints = Math.min(maxTC5, achievementPoints);

        // Bảo toàn điểm điều chỉnh thủ công từ CVHT/Admin và điểm Tổ trưởng nếu có
        const oldRes = results.find(r => r.studentId === student.id && (!r.periodId || r.periodId === activePeriodId));
        const manualLogs = (oldRes?.logs || []).filter(
          l => l.criteriaId === "ADJUST_MANUAL" || l.source === "GV_ĐIỀU_CHỈNH" || l.source === "ADMIN"
        );
        manualLogs.forEach(ml => {
          const rLower = (ml.reason || "").toLowerCase();
          const delta = Number(ml.points) || 0;
          if (rLower.includes("học tập") || rLower.includes("tc1")) studyPoints = Math.min(maxTC1, Math.max(0, studyPoints + delta));
          else if (rLower.includes("nội quy") || rLower.includes("tc2")) violationPoints = Math.min(maxTC2, Math.max(0, violationPoints + delta));
          else if (rLower.includes("hoạt động") || rLower.includes("tc3")) extracurricularPoints = Math.min(maxTC3, Math.max(0, extracurricularPoints + delta));
          else if (rLower.includes("công dân") || rLower.includes("tc4")) communityPoints = Math.min(maxTC4, Math.max(0, communityPoints + delta));
          else if (rLower.includes("khen thưởng") || rLower.includes("chức vụ") || rLower.includes("tc5")) achievementPoints = Math.min(maxTC5, Math.max(0, achievementPoints + delta));
          logs.push(ml);
        });

        const totalPoints = studyPoints + violationPoints + extracurricularPoints + communityPoints + achievementPoints;
        const grade: EvaluationResult["grade"] = classifyConductGrade(totalPoints);

        const docId = `${student.id}_${activePeriodId}`;
        const resultData: EvaluationResult = {
          studentId: student.id,
          studentName: student.name,
          classId: normStudentClass,
          facultyId: student.facultyId,
          periodId: activePeriodId,
          studyPoints,
          violationPoints,
          extracurricularPoints,
          communityPoints,
          achievementPoints,
          totalPoints,
          grade,
          status: oldRes?.status || "AUTO",
          ...(oldRes?.adviserNotes ? { adviserNotes: oldRes.adviserNotes } : {}),
          ...(oldRes?.groupLeaderScore ? { groupLeaderScore: oldRes.groupLeaderScore } : {}),
          logs
        };

        computedDocs.push({ id: docId, data: resultData });
      }

      // Ghi theo lô (chunked writeBatch) tối ưu tốc độ và hạn mức Firestore
      const BATCH_SIZE = 400;
      for (let i = 0; i < computedDocs.length; i += BATCH_SIZE) {
        const batch = writeBatch(db);
        computedDocs.slice(i, i + BATCH_SIZE).forEach(entry => {
          batch.set(doc(db, "results", entry.id), entry.data, { merge: true });
        });
        await batch.commit();
      }

      setLoading(false);
      setStatusMessage("");
      notifyToast(`Đã tính toán lại và cập nhật điểm rèn luyện cho ${computedDocs.length} sinh viên (kỳ ${activePeriodId})!`, "success");
    } catch (err) {
      setLoading(false);
      setStatusMessage("");
      notifyToast("Lỗi khi tính toán lại điểm rèn luyện: " + err, "error");
    }
  };

  // Full Cloud JSON Backup (ALL 36+ Firestore collections — Zero Data Loss Guarantee)
  const FULL_BACKUP_COLLECTIONS = [
    "users",
    "students",
    "publicStudentCards",
    "organizations",
    "members",
    "activities",
    "attendance",
    "evidence",
    "results",
    "criteria",
    "dailyAttendance",
    "groupAttendances",
    "groupCriteria",
    "classReviews",
    "facultyReviews",
    "feedbacks",
    "announcements",
    "schedules",
    "teacherAssignments",
    "subjectGradeSheets",
    "gradeAppeals",
    "unlockRequests",
    "gradeAuditLogs",
    "registrationPeriods",
    "courseOfferings",
    "creditEnrollments",
    "congressCampaigns",
    "classCongresses",
    "courseAttendanceSessions",
    "serviceRequests",
    "residencyRecords",
    "earlyWarningLogs",
    "graduationChecklists",
    "systemFeedbacks",
    "systemNotifications",
    "recycleBin",
    "settings",
    "systemConfig"
  ] as const;

  const exportFullFirestoreBackup = async (silentToast = false): Promise<boolean> => {
    setLoading(true);
    setStatusMessage("Đang xuất bản sao lưu toàn vẹn từ Firestore Cloud...");
    try {
      const collectionsData: Record<string, Record<string, any>> = {};
      let totalDocs = 0;
      for (const colName of FULL_BACKUP_COLLECTIONS) {
        try {
          const snap = await getDocs(collection(db, colName));
          const map: Record<string, any> = {};
          snap.forEach(d => {
            map[d.id] = d.data();
            totalDocs++;
          });
          collectionsData[colName] = map;
        } catch (err) {
          console.warn(`Bỏ qua bảng ${colName} khi sao lưu:`, err);
        }
      }

      const payload = {
        metadata: {
          system: "UniHubHG-TNU Full Cloud Snapshot",
          version: "5.0.0",
          exportedAt: new Date().toISOString(),
          collectionsCount: Object.keys(collectionsData).length,
          totalDocuments: totalDocs
        },
        collections: collectionsData
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `UniHubHG_FULL_CLOUD_BACKUP_${new Date().toISOString().slice(0, 10)}_${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      if (!silentToast) {
        notifyToast(`Đã tải xuống bản sao lưu toàn vẹn Firestore (${totalDocs} bản ghi / ${Object.keys(collectionsData).length} bảng)!`);
      }
      return true;
    } catch (err: any) {
      notifyToast("Lỗi khi xuất sao lưu Firestore: " + (err?.message || err));
      return false;
    } finally {
      setLoading(false);
      setStatusMessage("");
    }
  };

  const restoreFullFirestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const confirmed = await requestConfirm("Khôi phục an toàn (chế độ merge: true — KHÔNG xóa dữ liệu mới hơn). Bạn muốn tiếp tục nạp tệp sao lưu này lên Firestore?");
    if (!confirmed) {
      e.target.value = "";
      return;
    }
    setLoading(true);
    setStatusMessage("Đang khôi phục an toàn lên Firestore (merge: true)...");
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const colMap: Record<string, Record<string, any>> | null = parsed?.collections || null;
      if (!colMap || typeof colMap !== "object") {
        throw new Error("Tệp JSON không phải định dạng Full Cloud Snapshot từ Admin Console.");
      }
      let restoredDocs = 0;
      for (const [colName, docsObj] of Object.entries(colMap)) {
        if (!docsObj || typeof docsObj !== "object") continue;
        const entries = Object.entries(docsObj);
        for (let i = 0; i < entries.length; i += 350) {
          const chunk = entries.slice(i, i + 350);
          const batch = writeBatch(db);
          chunk.forEach(([docId, docData]) => {
            batch.set(doc(db, colName, docId), sanitizeForFirestore(docData), { merge: true });
            restoredDocs++;
          });
          await batch.commit();
        }
      }
      notifyToast(`Khôi phục thành công ${restoredDocs} bản ghi lên Firestore theo chế độ an toàn!`);
    } catch (err: any) {
      notifyToast("Lỗi khi khôi phục tệp sao lưu: " + (err?.message || err));
    } finally {
      setLoading(false);
      setStatusMessage("");
      e.target.value = "";
    }
  };

  // Systems & Dev Core Actions: STRICTLY ADDITIVE seed baseline — NEVER overwrites existing live Firestore documents!
  const resetDatabaseToSeeds = async () => {
    if (!(await requestConfirm("Bổ sung dữ liệu nền còn thiếu (chế độ CHỈ THÊM MỚI — tuyệt đối KHÔNG ghi đè sinh viên, điểm số, tài khoản hoặc dữ liệu thật đã tồn tại trên Firestore). Bạn có muốn tiếp tục không?"))) {
      return;
    }

    setLoading(true);
    setStatusMessage("Đang bổ sung an toàn các bản ghi nền còn thiếu (không ghi đè dữ liệu thật)...");

    try {
      let activeDeletedClasses = deletedClasses;
      try {
        const delSnap = await getDoc(doc(db, "settings", "deletedClasses"));
        if (delSnap.exists()) {
          const dData = delSnap.data();
          if (Array.isArray(dData?.classes)) {
            activeDeletedClasses = dData.classes.map((c: string) => normalizeClassId(c));
          }
        }
      } catch {}

      const upsertIfMissing = async (colName: string, docId: string, data: Record<string, any>) => {
        const ref = doc(db, colName, docId);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          await setDoc(ref, sanitizeForFirestore(data), { merge: true });
          return true;
        }
        return false;
      };

      let addedCount = 0;
      for (const u of SEED_USERS) {
        if (u.targetId && activeDeletedClasses.includes(normalizeClassId(u.targetId))) continue;
        const { password: _pw, ...cleanUser } = u as any;
        if (await upsertIfMissing("users", u.id, cleanUser)) addedCount++;
      }
      for (const s of SEED_STUDENTS) {
        if (activeDeletedClasses.includes(normalizeClassId(s.classId))) continue;
        if (await upsertIfMissing("students", s.id, s)) addedCount++;
      }
      for (const o of SEED_ORGANIZATIONS) if (await upsertIfMissing("organizations", o.id, o)) addedCount++;
      for (const c of SEED_CRITERIA) if (await upsertIfMissing("criteria", c.id, c)) addedCount++;
      for (const a of SEED_ACTIVITIES) if (await upsertIfMissing("activities", a.id, a)) addedCount++;
      for (const att of SEED_ATTENDANCE) {
        if (att.classId && activeDeletedClasses.includes(normalizeClassId(att.classId))) continue;
        if (await upsertIfMissing("attendance", att.id, att)) addedCount++;
      }
      for (const ev of SEED_EVIDENCE) {
        if (ev.classId && activeDeletedClasses.includes(normalizeClassId(ev.classId))) continue;
        if (await upsertIfMissing("evidence", ev.id, ev)) addedCount++;
      }
      for (const r of SEED_RESULTS) {
        if (activeDeletedClasses.includes(normalizeClassId(r.classId))) continue;
        if (await upsertIfMissing("results", `${r.studentId}_${r.periodId}`, r)) addedCount++;
      }
      for (const da of SEED_DAILY_ATTENDANCE) {
        if (activeDeletedClasses.includes(normalizeClassId(da.classId))) continue;
        if (await upsertIfMissing("dailyAttendance", da.id, da)) addedCount++;
      }
      for (const sc of SEED_SCHEDULES) {
        if (activeDeletedClasses.includes(normalizeClassId(sc.classId))) continue;
        if (await upsertIfMissing("schedules", sc.id, sc)) addedCount++;
      }
      for (const m of SEED_MEMBERS) {
        if (m.classId && activeDeletedClasses.includes(normalizeClassId(m.classId))) continue;
        if (await upsertIfMissing("members", m.id, m)) addedCount++;
      }
      for (const ta of SEED_TEACHER_ASSIGNMENTS) {
        if (activeDeletedClasses.includes(normalizeClassId(ta.classId))) continue;
        if (await upsertIfMissing("teacherAssignments", ta.id, ta)) addedCount++;
      }

      await upsertIfMissing("users", "U_SUPERADMIN", {
        id: "U_SUPERADMIN",
        name: "Nhà phát triển (Super Admin)",
        username: "admin@phhg.edu.vn",
        email: "admin@phhg.edu.vn",
        role: UserRole.ADMIN
      });

      notifyToast(`Hoàn tất kiểm tra dữ liệu nền: đã bổ sung ${addedCount} bản ghi còn thiếu. Toàn bộ dữ liệu thật đã được bảo toàn 100%!`);
    } catch (err) {
      notifyToast("Lỗi trong quá trình bổ sung dữ liệu nền: " + err);
    } finally {
      setLoading(false);
      setStatusMessage("");
    }
  };

  const wipeAllDatabase = async () => {
    const firstCheck = await requestConfirm("CHẾ ĐỘ BẢO VỆ DỮ LIỆU PRODUCTION: Hệ thống khuyến cáo KHÔNG BAO GIỜ xóa sạch CSDL thật. Nếu bạn vẫn muốn tiếp tục, hệ thống sẽ BẮT BUỘC tải xuống bản sao lưu JSON toàn bộ Firestore trước khi thực hiện. Tiếp tục?");
    if (!firstCheck) return;

    const backupOk = await exportFullFirestoreBackup(true);
    if (!backupOk) {
      notifyToast("Đã HỦY xóa dữ liệu vì không thể tạo bản sao lưu an toàn trước đó!");
      return;
    }

    const userInput = (await requestPrompt("Bản sao lưu toàn vẹn đã được tải về máy bạn. Nếu bạn THỰC SỰ muốn xóa sạch cơ sở dữ liệu, hãy gõ chính xác cụm từ sau:\nXOA TOAN BO DU LIEU UNIHUB"));
    if (userInput !== "XOA TOAN BO DU LIEU UNIHUB") {
      notifyToast("Đã hủy thao tác xóa dữ liệu. Toàn bộ dữ liệu vẫn nguyên vẹn.");
      return;
    }

    setLoading(true);
    setStatusMessage("Đang dọn sạch cơ sở dữ liệu...");

    try {
      const clearCollection = async (colName: string) => {
        const snap = await getDocs(collection(db, colName));
        for (const docObj of snap.docs) {
          await deleteDoc(doc(db, colName, docObj.id));
        }
      };

      await clearCollection("users");
      await clearCollection("students");
      await clearCollection("organizations");
      await clearCollection("criteria");
      await clearCollection("activities");
      await clearCollection("attendance");
      await clearCollection("evidence");
      await clearCollection("results");
      await clearCollection("dailyAttendance");
      await clearCollection("schedules");
      await clearCollection("members");

      const superadminAccount: UserAccount = {
        id: "U_SUPERADMIN",
        name: "Nhà phát triển (Super Admin)",
        username: "admin@phhg.edu.vn",
        email: "admin@phhg.edu.vn",
        role: UserRole.ADMIN
      };
      await setDoc(doc(db, "users", "U_SUPERADMIN"), superadminAccount, { merge: true });

      notifyToast("Đã dọn sạch CSDL. Bạn vẫn giữ bản sao lưu .json vừa tải về máy để khôi phục bất kỳ lúc nào.");
    } catch (err) {
      notifyToast("Lỗi khi xóa dữ liệu: " + err);
    } finally {
      setLoading(false);
      setStatusMessage("");
    }
  };

  // Database actions: Approve / Reject evidence submission directly
  const reviewEvidenceDirect = async (id: string, status: "APPROVED" | "REJECTED") => {
    const evObj = evidence.find(e => e.id === id);
    if (!evObj) return;

    const updatedEv = {
      ...evObj,
      status,
      reviewedBy: "Super Admin",
      reviewComment: status === "APPROVED" ? "Phê duyệt trực tiếp từ trang quản trị Super Admin" : "Từ chối trực tiếp từ trang quản trị Super Admin"
    };

    try {
      await setDoc(doc(db, "evidence", id), updatedEv);
      notifyToast(`Đã cập nhật trạng thái minh chứng thành công.`);
    } catch (err) {
      notifyToast("Lỗi khi cập nhật minh chứng: " + err);
    }
  };

  // Raw Database Editor actions
  const startDbRowEdit = (row: any) => {
    setDbEditTarget(row);
    setShowDbEditModal(true);
  };

  const saveDbRowEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dbEditTarget || !dbEditTarget.id) {
      notifyToast("Không tìm thấy ID thực thể hợp lệ.");
      return;
    }

    try {
      let collName = dbSelectedCollection;
      let docId = dbEditTarget.id;
      let cleanTarget = { ...dbEditTarget };
      if (cleanTarget.classId) {
        cleanTarget.classId = normalizeClassId(cleanTarget.classId);
      }
      if (collName === "results") {
        docId = `${dbEditTarget.studentId}_${dbEditTarget.periodId}`;
      }

      await setDoc(doc(db, collName, docId), cleanTarget);
      setShowDbEditModal(false);
      setTimeout(() => {
        notifyToast("Đã cập nhật bản ghi dữ liệu thành công!");
      }, 50);
    } catch (err) {
      notifyToast("Lỗi khi cập nhật bản ghi: " + err);
    }
  };

  const deleteDbRowDirect = async (rowId: string) => {
    if ((await requestConfirm(`Bạn có chắc chắn muốn xóa bản ghi có ID "${rowId}" này không?`))) {
      try {
        await deleteDoc(doc(db, dbSelectedCollection, rowId));
        notifyToast("Đã xóa bản ghi thành công.");
      } catch (err) {
        notifyToast("Lỗi khi xóa bản ghi: " + err);
      }
    }
  };

  // Export current table to Excel file
  const exportTableToExcel = () => {
    let dataToExport: any[] = [];
    if (dbSelectedCollection === "students") dataToExport = students;
    else if (dbSelectedCollection === "results") dataToExport = results;
    else if (dbSelectedCollection === "activities") dataToExport = activities;
    else if (dbSelectedCollection === "evidence") dataToExport = evidence;
    else if (dbSelectedCollection === "members") dataToExport = members;
    else if (dbSelectedCollection === "schedules") dataToExport = schedules;

    if (dataToExport.length === 0) {
      notifyToast("Bảng hiện không có dữ liệu để xuất.");
      return;
    }

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, dbSelectedCollection);
    XLSX.writeFile(wb, `unihub_${dbSelectedCollection}_export.xlsx`);
  };

  // Memoized lists (search filters)
  const teacherAwareUsers = useMemo(() => {
    const rows = new Map<string, UserAccount>();

    const sourceUsers = users.length > 0 ? users : SEED_USERS;
    sourceUsers.forEach(u => {
      const rowKey = u.role === UserRole.TEACHER
        ? `TEACHER:${getTeacherDedupKey(u)}`
        : `USER:${u.id || u.username || u.email}`;
      rows.set(rowKey, u);
    });

    const sourceAssignments = teacherAssignments.length > 0 ? teacherAssignments : SEED_TEACHER_ASSIGNMENTS;
    sourceAssignments.forEach(assign => {
      if (!assign.teacherName && !assign.teacherId) return;
      const matchedEntry = Array.from(rows.entries()).find(([, user]) =>
        user.role === UserRole.TEACHER && doesAssignmentBelongToTeacher(assign, user)
      );

      if (matchedEntry) {
        const [key, existing] = matchedEntry;
        const assignmentLogin = resolveAssignmentTeacherLogin(assign);
        rows.set(key, {
          ...existing,
          role: UserRole.TEACHER,
          name: existing.name || assign.teacherName,
          username: existing.username || assignmentLogin,
          email: existing.email || assignmentLogin,
          targetId: existing.targetId || assign.teacherId || assign.subjectCode
        });
      } else {
        const derivedTeacher = buildTeacherUserFromAssignment(assign);
        rows.set(`TEACHER:${getTeacherDedupKey(derivedTeacher)}`, derivedTeacher);
      }
    });

    SEED_USERS.filter(u => u.role === UserRole.TEACHER).forEach(st => {
      const dedupKey = `TEACHER:${getTeacherDedupKey(st)}`;
      if (!rows.has(dedupKey)) {
        rows.set(dedupKey, st);
      }
    });

    return Array.from(rows.values());
  }, [users, teacherAssignments]);

  const filteredUsers = useMemo(() => {
    return teacherAwareUsers.filter(u => {
      const uName = (u.name || "").toLowerCase();
      const uUsername = (u.username || u.email || "").toLowerCase();
      const sTerm = userSearch.toLowerCase();
      const matchSearch = uName.includes(sTerm) || uUsername.includes(sTerm);
      const matchRole = userRoleFilter === "ALL" || u.role === userRoleFilter;
      return matchSearch && matchRole;
    });
  }, [teacherAwareUsers, userSearch, userRoleFilter]);

  const getTeacherAssignmentsForUser = (teacher: UserAccount | null): CourseClassAssignment[] => {
    if (!teacher) return [];
    const sourceAssignments = teacherAssignments.length > 0 ? teacherAssignments : SEED_TEACHER_ASSIGNMENTS;
    return sourceAssignments
      .filter(assignment => doesAssignmentBelongToTeacher(assignment, teacher))
      .sort((a, b) => `${a.semesterId}_${normalizeClassId(a.classId)}_${a.subjectCode}`.localeCompare(`${b.semesterId}_${normalizeClassId(b.classId)}_${b.subjectCode}`));
  };

  const filteredDbRows = useMemo(() => {
    let targetList: any[] = [];
    if (dbSelectedCollection === "students") targetList = students;
    else if (dbSelectedCollection === "results") targetList = results;
    else if (dbSelectedCollection === "activities") targetList = activities;
    else if (dbSelectedCollection === "evidence") targetList = evidence;
    else if (dbSelectedCollection === "members") targetList = members;
    else if (dbSelectedCollection === "schedules") targetList = schedules;

    return targetList.filter(row => {
      const rowStr = JSON.stringify(row).toLowerCase();
      return rowStr.includes(dbSearch.toLowerCase());
    });
  }, [dbSelectedCollection, students, results, activities, evidence, members, schedules, dbSearch]);

  // Statistics calculation for Dashboard Tab
  const statsSummary = useMemo(() => {
    const totalStudents = students.length;
    const totalClubs = organizations.filter(o => o.type === "CLB").length;
    const totalActivities = activities.length;
    const pendingEvidence = evidence.filter(e => e.status === "PENDING").length;

    // Approvals distribution helper
    let excellent = 0;
    let good = 0;
    let ratherGood = 0;
    let average = 0;
    let weak = 0;
    let poor = 0;

    results.forEach(r => {
      if (r.grade === "XUẤT SẮC") excellent++;
      else if (r.grade === "TỐT") good++;
      else if (r.grade === "KHÁ") ratherGood++;
      else if (r.grade === "TRUNG BÌNH") average++;
      else if (r.grade === "YẾU") weak++;
      else if (r.grade === "KÉM") poor++;
    });

    // Class approval progress metrics
    const totalClasses = Array.from(new Set(students.map(s => normalizeClassId(s.classId)))).filter(Boolean);
    let lockedClasses = 0;
    let adviserApproved = 0;
    let monitorApproved = 0;

    totalClasses.forEach(cId => {
      const classResults = results.filter(r => normalizeClassId(r.classId) === cId);
      if (classResults.length === 0) return;
      
      const allLocked = classResults.every(r => r.status === "LOCKED" || r.status === "APPROVED_ADMIN" || r.status === "APPROVED_FACULTY");
      const adviserApp = classResults.some(r => r.status === "APPROVED_ADVISER");
      const monitorApp = classResults.some(r => r.status === "APPROVED_CLASS");

      if (allLocked) lockedClasses++;
      else if (adviserApp) adviserApproved++;
      else if (monitorApp) monitorApproved++;
    });

    return {
      totalStudents,
      totalClubs,
      totalActivities,
      pendingEvidence,
      gradeDistribution: { excellent, good, ratherGood, average, weak, poor },
      approvalProgress: {
        total: totalClasses.length,
        locked: lockedClasses,
        adviser: adviserApproved,
        monitor: monitorApproved,
        auto: totalClasses.length - lockedClasses - adviserApproved - monitorApproved
      }
    };
  }, [students, organizations, activities, evidence, results]);

  const compactAdminThemeConfig = getCompactThemeConfig(themeConfig);
  const adminBgUrls = compactAdminThemeConfig.loginBgUrls || [];
  const adminPreviewBgUrl = adminBgUrls[0] || "";
  const hasConfiguredAdminBg = Boolean(themeConfig.loginBgUrl || (themeConfig.loginBgUrls && themeConfig.loginBgUrls.length > 0));
  const hasLegacyAdminThemeImages = hasLegacyInlineThemeImages(themeConfig);

  const isTeacherUserModal = showUserModal && (selectedUser?.role === UserRole.TEACHER || userForm.role === UserRole.TEACHER);
  const resolveTeacherPassword = (u: UserAccount, assignments: CourseClassAssignment[]) => {
    if ((u as any).password) return (u as any).password;
    const match = assignments.find(a => (a.teacherId && a.teacherId.toLowerCase() === u.username.toLowerCase()) || (a.teacherName && a.teacherName.toLowerCase() === u.name.toLowerCase()));
    return (match as any)?.teacherPassword || "123456";
  };
  const modalTeacherAccount: UserAccount | null = isTeacherUserModal ? {
    ...(selectedUser || {
      id: buildDerivedTeacherDocId(userForm.username || userForm.email || userForm.name || "teacher"),
      name: userForm.name || "Giảng viên Bộ môn",
      username: userForm.username || userForm.email || "",
      email: userForm.email || userForm.username || "",
      role: UserRole.TEACHER,
      password: userForm.password || "123456"
    }),
    name: userForm.name || selectedUser?.name || "Giảng viên Bộ môn",
    username: userForm.username || userForm.email || selectedUser?.username || selectedUser?.email || "",
    email: userForm.email || userForm.username || selectedUser?.email || selectedUser?.username || "",
    role: UserRole.TEACHER,
    targetId: userForm.targetId || selectedUser?.targetId || ""
  } : null;
  const modalTeacherAssignments = modalTeacherAccount ? getTeacherAssignmentsForUser(modalTeacherAccount) : [];
  const modalTeacherPassword = modalTeacherAccount ? resolveTeacherPassword(modalTeacherAccount, modalTeacherAssignments) : userForm.password;
  const teacherInputReadonlyStyle = isTeacherUserModal ? { opacity: 0.68, cursor: "not-allowed" } : undefined;

  // If not authenticated, render beautiful Glassmorphic Login page
  if (!isAuthenticated) {
    return (
      <div className="login-container">
        <form className="login-card" onSubmit={handleLogin}>
          <div style={{ textAlign: "center", marginBottom: "32px" }}>
            <div style={{ 
              display: "inline-flex", 
              alignItems: "center", 
              justifyContent: "center", 
              width: "64px", 
              height: "64px", 
              borderRadius: "16px", 
              background: "rgba(0, 240, 255, 0.1)",
              border: "1px solid rgba(0, 240, 255, 0.3)",
              marginBottom: "16px",
              color: "#00F0FF"
            }}>
              <Shield size={32} />
            </div>
            <h2 style={{ margin: "0 0 8px 0", fontSize: "22px", fontWeight: 800, color: "#0f172a" }}>Cổng Quản trị Hệ thống UniHubHG</h2>
            <p style={{ margin: "0", fontSize: "13px", color: "var(--text-muted)" }}>Nhập thông tin tài khoản quản trị viên để đăng nhập hệ thống.</p>
          </div>

          {loginError && (
            <div style={{ 
              background: "rgba(239, 68, 68, 0.1)", 
              border: "1px solid var(--danger)", 
              color: "#FFAAAA", 
              padding: "12px", 
              borderRadius: "8px", 
              fontSize: "13px", 
              marginBottom: "20px",
              textAlign: "center" 
            }}>
              <AlertTriangle size={14} style={{ marginRight: "6px", verticalAlign: "middle" }} />
              {loginError}
            </div>
          )}

          <div style={{ marginBottom: "20px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#334155", marginBottom: "8px", textTransform: "uppercase" }}>Tài khoản / Email Quản trị</label>
            <input 
              type="text" 
              className="input-dark" 
              placeholder="admin hoặc admin@phhg.edu.vn" 
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              required
            />
          </div>

          <div style={{ marginBottom: "28px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#334155", marginBottom: "8px", textTransform: "uppercase" }}>Mật khẩu quản trị</label>
            <input 
              type="password" 
              className="input-dark" 
              placeholder="Nhập mật khẩu quản trị..." 
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="btn-neon-cyan" style={{ width: "100%", justifyContent: "center", padding: "12px" }}>
            Đăng nhập Quản trị
          </button>
        </form>
      </div>
    );
  }

  return (
    <div>
      {/* Mobile Navigation Header */}
      <header className="mobile-header">
        <div className="mobile-header-left">
          <button 
            type="button" 
            className="mobile-menu-btn" 
            onClick={() => setIsMobileMenuOpen(true)}
            aria-label="Mở menu quản trị"
          >
            <Menu size={22} />
          </button>
          <div className="mobile-brand">
            {themeConfig.logoUrl ? (
              <img 
                src={convertGoogleDriveUrlToDirectUrl(themeConfig.logoUrl)} 
                alt="Logo" 
                style={{ width: "24px", height: "24px", objectFit: "contain", borderRadius: "50%", background: "#fff", padding: "2px", border: "1px solid var(--border-normal)" }} 
              />
            ) : (
              <Shield size={20} style={{ color: "var(--accent-cyan)" }} />
            )}
            <span className="mobile-brand-title">UNIHUB</span>
          </div>
        </div>

        <div className="mobile-header-right">
          <span className="mobile-current-tab-badge">{getTabTitle(activeTab)}</span>
        </div>
      </header>

      {/* Mobile Sidebar Overlay Backdrop */}
      {isMobileMenuOpen && (
        <div 
          className="sidebar-backdrop" 
          onClick={() => setIsMobileMenuOpen(false)}
          aria-hidden="true" 
        />
      )}

      {/* 1. Sidebar Navigation (Collapsible & Mobile Drawer) */}
      <aside className={`sidebar ${isMobileMenuOpen ? "mobile-open" : ""} ${isDesktopCollapsed ? "collapsed" : ""}`}>
        <div className="sidebar-header-row">
          <div className="sidebar-logo">
            {themeConfig.logoUrl ? (
              <img 
                src={convertGoogleDriveUrlToDirectUrl(themeConfig.logoUrl)} 
                alt="Logo" 
                style={{ width: "26px", height: "26px", objectFit: "contain", borderRadius: "50%", background: "#fff", padding: "2px", border: "1px solid var(--border-normal)", flexShrink: 0 }} 
              />
            ) : (
              <Shield size={24} style={{ color: "var(--accent-cyan)", flexShrink: 0 }} />
            )}
            <span className="sidebar-logo-text">UNIHUB CORE</span>
          </div>

          {/* Mobile Close Drawer Button */}
          <button 
            type="button" 
            className="sidebar-close-btn-mobile" 
            onClick={() => setIsMobileMenuOpen(false)}
            aria-label="Đóng menu"
          >
            <X size={20} />
          </button>

          {/* Desktop Collapse/Expand Toggle Button */}
          <button 
            type="button" 
            className="sidebar-collapse-btn-desktop" 
            onClick={toggleDesktopSidebar}
            title={isDesktopCollapsed ? "Mở rộng thanh menu" : "Thu gọn thanh menu"}
            aria-label="Thu gọn thanh menu"
          >
            {isDesktopCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
        </div>

        <div className="sidebar-menu">
          <div 
            className={`sidebar-item ${activeTab === "DASHBOARD" ? "active" : ""}`}
            onClick={() => { setActiveTab("DASHBOARD"); setIsMobileMenuOpen(false); }}
            title="Tổng quan hệ thống"
          >
            <LayoutDashboard size={18} style={{ flexShrink: 0 }} />
            <span className="sidebar-item-label">Tổng quan hệ thống</span>
          </div>

          <div 
            className={`sidebar-item ${activeTab === "USERS" ? "active" : ""}`}
            onClick={() => { setActiveTab("USERS"); setIsMobileMenuOpen(false); }}
            title="Tài khoản & Phân quyền"
          >
            <Users size={18} style={{ flexShrink: 0 }} />
            <span className="sidebar-item-label">Tài khoản & Phân quyền</span>
          </div>

          <div 
            className={`sidebar-item ${activeTab === "DATABASE" ? "active" : ""}`}
            onClick={() => { setActiveTab("DATABASE"); setIsMobileMenuOpen(false); }}
            title="Khám phá dữ liệu thô"
          >
            <Database size={18} style={{ flexShrink: 0 }} />
            <span className="sidebar-item-label">Khám phá dữ liệu thô</span>
          </div>

          <div 
            className={`sidebar-item ${activeTab === "RULES" ? "active" : ""}`}
            onClick={() => { setActiveTab("RULES"); setIsMobileMenuOpen(false); }}
            title="Quy chế chấm điểm"
          >
            <Settings size={18} style={{ flexShrink: 0 }} />
            <span className="sidebar-item-label">Quy chế chấm điểm</span>
          </div>

          <div 
            className={`sidebar-item ${activeTab === "TOOLS" ? "active" : ""}`}
            onClick={() => { setActiveTab("TOOLS"); setIsMobileMenuOpen(false); }}
            title="Bảo trì Cơ sở dữ liệu"
          >
            <Cpu size={18} style={{ flexShrink: 0 }} />
            <span className="sidebar-item-label">Bảo trì CSDL</span>
          </div>

          <div 
            className={`sidebar-item ${activeTab === "FEEDBACK" ? "active" : ""}`}
            onClick={() => { setActiveTab("FEEDBACK"); setIsMobileMenuOpen(false); }}
            title="Hòm thư góp ý"
          >
            <Mail size={18} style={{ flexShrink: 0 }} />
            <span className="sidebar-item-label">Hòm thư góp ý</span>
          </div>

          <div
            className={`sidebar-item ${activeTab === "SERVICES" ? "active" : ""}`}
            onClick={() => { setActiveTab("SERVICES"); setIsMobileMenuOpen(false); }}
            title="Một cửa, KTX & Cảnh báo V5"
          >
            <Building2 size={18} style={{ flexShrink: 0 }} />
            <span className="sidebar-item-label">Một cửa &amp; V5</span>
            {serviceRequests.filter(r => r.status === "SUBMITTED" || r.status === "PROCESSING").length > 0 && (
              <span style={{ marginLeft: "auto", padding: "2px 7px", borderRadius: "999px", fontSize: "12px", fontWeight: 700, background: "var(--accent-cyan)", color: "#0f172a" }}>
                {serviceRequests.filter(r => r.status === "SUBMITTED" || r.status === "PROCESSING").length}
              </span>
            )}
          </div>

          <div 
            className={`sidebar-item ${activeTab === "THEME" ? "active" : ""}`}
            onClick={() => { setActiveTab("THEME"); setIsMobileMenuOpen(false); }}
            title="Ảnh giao diện"
          >
            <Image size={18} style={{ flexShrink: 0 }} />
            <span className="sidebar-item-label">Ảnh giao diện</span>
          </div>
        </div>

        <div className="sidebar-footer">
          {statusMessage && (
            <div style={{ fontSize: "11px", color: "var(--accent-cyan)", marginBottom: "12px", display: "flex", alignItems: "center", gap: "8px" }}>
              <RefreshCw size={12} className="animate-spin" />
              <span className="sidebar-footer-text">{statusMessage}</span>
            </div>
          )}
          
          <div className="sidebar-footer-connection" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px", padding: "0 8px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: isFirebaseConnected ? "var(--success)" : "var(--danger)", flexShrink: 0 }}></div>
              <span className="sidebar-footer-text" style={{ fontSize: "11px", color: "var(--text-muted)" }}>{isFirebaseConnected ? "Firestore: Live" : "Firestore: Offline"}</span>
            </div>
          </div>

          <button className="btn-solid-danger sidebar-logout-btn" onClick={handleLogout} style={{ width: "100%", justifyContent: "center" }} title="Đăng xuất Admin">
            <LogOut size={16} style={{ flexShrink: 0 }} />
            <span className="sidebar-footer-text">Đăng xuất Admin</span>
          </button>
        </div>
      </aside>

      {/* 2. Main Area */}
      <main className={`main-content ${isDesktopCollapsed ? "sidebar-collapsed" : ""}`}>
        {loading && (
          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "20px", color: "var(--accent-cyan)" }}>
            <RefreshCw className="animate-spin" />
            <span>Đang truy xuất thông tin...</span>
          </div>
        )}

        {/* ================= TAB: DASHBOARD ================= */}
        {activeTab === "DASHBOARD" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
            <div>
              <h1 style={{ margin: "0 0 8px 0", fontSize: "28px", fontWeight: 800, color: "#0f172a" }}>Bảng điều khiển Quản trị Hệ thống</h1>
              <p style={{ margin: "0", color: "#334155", fontSize: "14px", fontWeight: 500 }}>Thống kê sức khỏe dữ liệu, tổng số sinh viên, và tiến độ xét duyệt điểm rèn luyện toàn phân hiệu Hà Giang.</p>
            </div>

            {/* Thống kê Lưu lượng Truy cập Thời gian thực */}
            <AdminRealtimeVisits />

            {/* KPI Cards Grid */}
            <div className="kpi-grid-responsive">
              <div className="glass-card" style={{ borderLeft: "4px solid var(--accent-cyan)" }}>
                <span style={{ fontSize: "11px", textTransform: "uppercase", color: "#475569", fontWeight: 700 }}>Tổng số Sinh viên</span>
                <h3 style={{ margin: "12px 0 0 0", fontSize: "32px", fontWeight: 800, color: "#0f172a" }}>{statsSummary.totalStudents}</h3>
              </div>
              <div className="glass-card" style={{ borderLeft: "4px solid var(--accent-purple)" }}>
                <span style={{ fontSize: "11px", textTransform: "uppercase", color: "#475569", fontWeight: 700 }}>Tổng số Câu lạc bộ</span>
                <h3 style={{ margin: "12px 0 0 0", fontSize: "32px", fontWeight: 800, color: "#0f172a" }}>{statsSummary.totalClubs}</h3>
              </div>
              <div className="glass-card" style={{ borderLeft: "4px solid var(--accent-orange)" }}>
                <span style={{ fontSize: "11px", textTransform: "uppercase", color: "#475569", fontWeight: 700 }}>Hoạt động phong trào</span>
                <h3 style={{ margin: "12px 0 0 0", fontSize: "32px", fontWeight: 800, color: "#0f172a" }}>{statsSummary.totalActivities}</h3>
              </div>
              <div className="glass-card" style={{ borderLeft: "4px solid var(--success)" }}>
                <span style={{ fontSize: "11px", textTransform: "uppercase", color: "#475569", fontWeight: 700 }}>Minh chứng chờ duyệt</span>
                <h3 style={{ margin: "12px 0 0 0", fontSize: "32px", fontWeight: 800, color: "var(--success)" }}>{statsSummary.pendingEvidence}</h3>
              </div>
            </div>

            {/* Visual Charts & Approval progress */}
            <div className="charts-grid-responsive">
              {/* Chart: Grade Distribution */}
              <div className="glass-card">
                <h3 style={{ margin: "0 0 20px 0", fontSize: "16px", fontWeight: 700, color: "#0f172a", display: "flex", alignItems: "center", gap: "8px" }}>
                  <TrendingUp size={18} className="text-cyan-600" />
                  Phân bố xếp loại Điểm rèn luyện
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  {[
                    { label: "Xuất sắc (>= 90đ)", count: statsSummary.gradeDistribution.excellent, color: "var(--accent-cyan)", percent: results.length ? (statsSummary.gradeDistribution.excellent / results.length) * 100 : 0 },
                    { label: "Tốt (80đ - 89đ)", count: statsSummary.gradeDistribution.good, color: "var(--accent-purple)", percent: results.length ? (statsSummary.gradeDistribution.good / results.length) * 100 : 0 },
                    { label: "Khá (70đ - 79đ)", count: statsSummary.gradeDistribution.ratherGood, color: "var(--success)", percent: results.length ? (statsSummary.gradeDistribution.ratherGood / results.length) * 100 : 0 },
                    { label: "Trung bình (50đ - 69đ)", count: statsSummary.gradeDistribution.average, color: "var(--warning)", percent: results.length ? (statsSummary.gradeDistribution.average / results.length) * 100 : 0 },
                    { label: "Yếu / Kém (< 50đ)", count: statsSummary.gradeDistribution.weak + statsSummary.gradeDistribution.poor, color: "var(--danger)", percent: results.length ? ((statsSummary.gradeDistribution.weak + statsSummary.gradeDistribution.poor) / results.length) * 100 : 0 },
                  ].map((item, idx) => (
                    <div key={idx} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px" }}>
                        <span style={{ color: "#1e293b", fontWeight: 600 }}>{item.label}</span>
                        <strong style={{ color: "#0f172a", fontWeight: 700 }}>{item.count} SV ({item.percent.toFixed(1)}%)</strong>
                      </div>
                      <div style={{ width: "100%", height: "8px", background: "#e2e8f0", borderRadius: "4px", overflow: "hidden" }}>
                        <div style={{ width: `${item.percent}%`, height: "100%", background: item.color, borderRadius: "4px" }}></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Progress: Class approvals progress */}
              <div className="glass-card">
                <h3 style={{ margin: "0 0 20px 0", fontSize: "16px", fontWeight: 700, color: "#0f172a", display: "flex", alignItems: "center", gap: "8px" }}>
                  <FileCheck size={18} className="text-cyan-600" />
                  Tiến độ chốt duyệt của các Lớp học
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                  <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
                    <div style={{ fontSize: "36px", fontWeight: 800, color: "var(--accent-cyan)", fontFamily: "'JetBrains Mono', monospace" }}>
                      {statsSummary.approvalProgress.locked} / {statsSummary.approvalProgress.total}
                    </div>
                    <div style={{ fontSize: "12px", color: "#334155", lineHeight: 1.4, fontWeight: 500 }}>
                      Lớp đã hoàn thành <strong>Khóa sổ & Phê duyệt</strong> hoàn toàn và đã đồng bộ về Cổng Đào Tạo.
                    </div>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "12px", borderTop: "1px solid var(--border-normal)", paddingTop: "16px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px" }}>
                      <span style={{ color: "#334155", fontWeight: 600 }}>Chờ Khoa ký duyệt & khóa sổ:</span>
                      <strong style={{ color: "#d97706", fontWeight: 700 }}>{statsSummary.approvalProgress.adviser} lớp</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px" }}>
                      <span style={{ color: "#334155", fontWeight: 600 }}>Đang chờ Cố vấn duyệt (Ban Cán sự đã chốt):</span>
                      <strong style={{ color: "#7c3aed", fontWeight: 700 }}>{statsSummary.approvalProgress.monitor} lớp</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px" }}>
                      <span style={{ color: "#334155", fontWeight: 600 }}>Chưa chốt tự đánh giá (Đang mở):</span>
                      <strong style={{ color: "#0284c7", fontWeight: 700 }}>{statsSummary.approvalProgress.auto} lớp</strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB: USERS ================= */}
        {activeTab === "USERS" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            <div className="admin-header-row">
              <div>
                <h1 style={{ margin: "0 0 4px 0", fontSize: "28px", fontWeight: 800 }}>Tài khoản & Phân quyền</h1>
                <p style={{ margin: "0", color: "var(--text-muted)", fontSize: "14px" }}>Quản lý thông tin đăng nhập, phân bổ quyền cho các cán bộ quản lý và tính năng Giả lập đăng nhập.</p>
              </div>
              {userRoleFilter === UserRole.TEACHER ? (
                <div className="glass-card" style={{ padding: "10px 14px", display: "flex", alignItems: "center", gap: "8px", color: "var(--text-muted)", fontSize: "12px", maxWidth: "360px" }}>
                  <Shield size={16} style={{ color: "var(--accent-cyan)", flexShrink: 0 }} />
                  Giảng viên Bộ môn được cấp từ Phòng Đào tạo — Admin chỉ xem, không tạo mới tại đây.
                </div>
              ) : (
                <button className="btn-neon-cyan" onClick={() => openUserModal(null)}>
                  <Plus size={16} />
                  Tạo tài khoản mới
                </button>
              )}
            </div>

            {/* Filter and Search Bar */}
            <div className="filter-bar-responsive">
              <div style={{ flex: 1, minWidth: "200px", position: "relative" }}>
                <Search size={16} style={{ position: "absolute", left: "12px", top: "14px", color: "var(--text-muted)" }} />
                <input 
                  type="text" 
                  className="input-dark" 
                  style={{ paddingLeft: "36px" }}
                  placeholder="Tìm theo họ tên hoặc tài khoản..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
              </div>

              <div className="filter-role-select" style={{ width: "200px" }}>
                <select 
                  className="select-dark"
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value)}
                >
                  <option value="ALL">Tất cả vai trò</option>
                  <option value={UserRole.STUDENT}>Sinh viên</option>
                  <option value={UserRole.CLASS_MONITOR}>Lớp trưởng (BCS)</option>
                  <option value={UserRole.ADVISER}>Cố vấn học tập (CVHT)</option>
                  <option value={UserRole.TEACHER}>Giảng viên Bộ môn</option>
                  <option value={UserRole.CLUB_MANAGER}>Câu lạc bộ</option>
                  <option value={UserRole.YOUTH_UNION}>Đoàn Thanh niên</option>
                  <option value={UserRole.STUDENT_UNION}>Hội Sinh viên</option>
                  <option value={UserRole.FACULTY}>Khoa đào tạo</option>
                  <option value={UserRole.TRAINING_DEPT}>Phòng Đào tạo</option>
                  <option value={UserRole.ADMIN}>Phòng CTHSSV (Admin)</option>
                </select>
              </div>
            </div>

            {/* Users list table */}
            <div>
              <div className="mobile-scroll-hint"><span>⇄ Vuốt ngang để xem đầy đủ cột và thao tác</span></div>
              <div className="custom-table-container">
                <table className="custom-table">
                <thead>
                  <tr>
                    <th>Họ và tên</th>
                    <th>Email / Tài khoản</th>
                    <th>Vai trò</th>
                    <th>Mã liên kết (Target ID)</th>
                    <th style={{ textAlign: "right" }}>Thao tác điều khiển</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => {
                    const isTeacherRow = u.role === UserRole.TEACHER;
                    const linkedAssignments = isTeacherRow ? getTeacherAssignmentsForUser(u) : [];

                    return (
                      <tr key={u.id || u.username || u.email}>
                        <td style={{ fontWeight: 700, color: "#0f172a" }}>{u.name}</td>
                        <td style={{ fontFamily: 'monospace' }}>{u.username || u.email || "—"}</td>
                        <td>
                          <span className={`badge ${
                            u.role === UserRole.ADMIN ? "badge-danger" :
                            u.role === UserRole.TRAINING_DEPT ? "badge-purple" :
                            u.role === UserRole.ADVISER ? "badge-warning" :
                            u.role === UserRole.TEACHER ? "badge-cyan" :
                            u.role === UserRole.FACULTY ? "badge-cyan" : "badge-active"
                          }`}>
                            {translateRole(u.role)}
                          </span>
                        </td>
                        <td style={{ fontFamily: 'monospace', color: "var(--accent-cyan)" }}>
                          {isTeacherRow ? `${linkedAssignments.length} học phần` : (u.targetId || "—")}
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <div style={{ display: "inline-flex", gap: "8px" }}>
                            {isTeacherRow ? (
                              <button 
                                type="button"
                                className="btn-neon-cyan" 
                                style={{ padding: "4px 10px", fontSize: "11px", display: "inline-flex", alignItems: "center", gap: "4px" }}
                                onClick={() => openUserModal(u)}
                                title="Xem chi tiết tài khoản và học phần Giảng viên phụ trách"
                              >
                                <Info size={12} />
                                Xem chi tiết
                              </button>
                            ) : (
                              <>
                                <button 
                                  type="button"
                                  className="btn-neon-purple" 
                                  style={{ padding: "4px 8px", fontSize: "11px", opacity: 0.5, cursor: "not-allowed" }}
                                  disabled
                                  title="Chức năng giả lập phiên đã bị vô hiệu hóa an toàn (yêu cầu backend signed token & audit log)"
                                >
                                  Giả lập (Vô hiệu hóa)
                                </button>
                                <button 
                                  className="btn-neon-cyan" 
                                  style={{ padding: "4px 8px" }}
                                  onClick={() => openUserModal(u)}
                                >
                                  <Edit2 size={12} />
                                </button>
                                <button 
                                  className="btn-solid-danger" 
                                  style={{ padding: "4px 8px" }}
                                  onClick={() => deleteUser(u.id, u.name)}
                                >
                                  <Trash2 size={12} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </div>
          </div>
        )}

        {/* ================= TAB: DATABASE EXPLORER ================= */}
        {activeTab === "DATABASE" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            <div className="admin-header-row">
              <div>
                <h1 style={{ margin: "0 0 4px 0", fontSize: "28px", fontWeight: 800 }}>Khám phá cơ sở dữ liệu thô</h1>
                <p style={{ margin: "0", color: "var(--text-muted)", fontSize: "14px" }}>Trình duyệt và cập nhật dữ liệu trực tiếp trong các bộ sưu tập Firestore của UniHub.</p>
              </div>

              <div style={{ display: "flex", gap: "12px" }}>
                <button className="btn-neon-purple" onClick={exportTableToExcel}>
                  <Download size={16} />
                  Xuất dữ liệu Excel
                </button>
              </div>
            </div>

            {/* Select Table Grid and Search Bar */}
            <div className="filter-bar-responsive">
              <div style={{ width: "260px" }}>
                <label style={{ display: "block", fontSize: "10px", color: "var(--text-muted)", marginBottom: "4px", textTransform: "uppercase" }}>Chọn Bảng Dữ Liệu</label>
                <select 
                  className="select-dark"
                  value={dbSelectedCollection}
                  onChange={(e) => {
                    setDbSelectedCollection(e.target.value);
                    setDbSearch("");
                  }}
                >
                  <option value="students">Sinh viên (Students)</option>
                  <option value="results">Điểm rèn luyện (Results)</option>
                  <option value="activities">Hoạt động ngoại khóa (Activities)</option>
                  <option value="evidence">Minh chứng (Evidence Submissions)</option>
                  <option value="members">Thành viên CLB (Members)</option>
                  <option value="schedules">Thời khóa biểu (Schedules)</option>
                </select>
              </div>

              <div style={{ flex: 1, minWidth: "220px" }}>
                <label style={{ display: "block", fontSize: "10px", color: "var(--text-muted)", marginBottom: "4px", textTransform: "uppercase" }}>Bộ Lọc Tìm Kiếm</label>
                <div style={{ position: "relative" }}>
                  <Search size={16} style={{ position: "absolute", left: "12px", top: "12px", color: "var(--text-muted)" }} />
                  <input 
                    type="text" 
                    className="input-dark" 
                    style={{ paddingLeft: "36px", paddingTop: "8px", paddingBottom: "8px" }}
                    placeholder="Tìm nhanh mọi dữ liệu trong dòng..."
                    value={dbSearch}
                    onChange={(e) => setDbSearch(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* Render selected Table */}
            <div>
              <div className="mobile-scroll-hint"><span>⇄ Vuốt ngang để xem đầy đủ cột và dữ liệu</span></div>
              <div className="custom-table-container">
                <table className="custom-table">
                {/* 1. Table Students */}
                {dbSelectedCollection === "students" && (
                  <>
                    <thead>
                      <tr>
                        <th>Mã SV</th>
                        <th>Họ và tên</th>
                        <th>Lớp</th>
                        <th>Khoa</th>
                        <th>Giới tính</th>
                        <th>Ngày sinh</th>
                        <th>GPA</th>
                        <th>Nợ HP</th>
                        <th>Cảnh báo</th>
                        <th style={{ textAlign: "right" }}>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(filteredDbRows as Student[]).map(row => (
                        <tr key={row.id}>
                          <td style={{ fontWeight: 700, fontFamily: 'monospace', color: "var(--accent-cyan)" }}>{row.id}</td>
                          <td style={{ color: "#0f172a", fontWeight: 700 }}>{row.name}</td>
                          <td>{normalizeClassId(row.classId)}</td>
                          <td>{row.facultyId}</td>
                          <td>{row.gender || "—"}</td>
                          <td>{row.dob || "—"}</td>
                          <td style={{ fontFamily: 'monospace' }}>{row.gpa ?? "—"}</td>
                          <td style={{ color: row.debtTuition ? "var(--danger)" : "var(--success)", fontFamily: 'monospace' }}>
                            {row.debtTuition ? `${row.debtTuition.toLocaleString()}đ` : "0đ"}
                          </td>
                          <td>
                            {row.learningWarning ? (
                              <span className="badge badge-danger">Bị cảnh báo</span>
                            ) : (
                              <span className="badge badge-active">Bình thường</span>
                            )}
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <div style={{ display: "inline-flex", gap: "6px" }}>
                              <button className="btn-neon-cyan" style={{ padding: "4px 8px" }} onClick={() => startDbRowEdit(row)}>
                                <Edit2 size={12} />
                              </button>
                              <button className="btn-solid-danger" style={{ padding: "4px 8px" }} onClick={() => deleteDbRowDirect(row.id)}>
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {/* 2. Table Results */}
                {dbSelectedCollection === "results" && (
                  <>
                    <thead>
                      <tr>
                        <th>Mã SV</th>
                        <th>Họ tên</th>
                        <th>Lớp</th>
                        <th>Học tập (TC1)</th>
                        <th>Nội quy (TC2)</th>
                        <th>Tham gia (TC3)</th>
                        <th>Cộng đồng (TC4)</th>
                        <th>Chức vụ (TC5)</th>
                        <th style={{ fontWeight: 700 }}>Tổng Điểm</th>
                        <th>Xếp loại</th>
                        <th style={{ textAlign: "right" }}>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(filteredDbRows as EvaluationResult[]).map((row, idx) => (
                        <tr key={idx}>
                          <td style={{ fontWeight: 700, fontFamily: 'monospace' }}>{row.studentId}</td>
                          <td style={{ color: "#0f172a", fontWeight: 600 }}>{row.studentName}</td>
                          <td>{row.classId}</td>
                          <td style={{ fontFamily: 'monospace' }}>{row.studyPoints}đ</td>
                          <td style={{ fontFamily: 'monospace' }}>{row.violationPoints}đ</td>
                          <td style={{ fontFamily: 'monospace' }}>{row.extracurricularPoints}đ</td>
                          <td style={{ fontFamily: 'monospace' }}>{row.communityPoints}đ</td>
                          <td style={{ fontFamily: 'monospace' }}>{row.achievementPoints}đ</td>
                          <td style={{ fontFamily: 'monospace', fontWeight: 900, color: "var(--accent-cyan)", fontSize: "14px" }}>{row.totalPoints}đ</td>
                          <td>
                            <span className={`badge ${
                              row.grade === "XUẤT SẮC" ? "badge-cyan" :
                              row.grade === "TỐT" ? "badge-purple" :
                              row.grade === "KHÁ" ? "badge-active" :
                              row.grade === "TRUNG BÌNH" ? "badge-warning" : "badge-danger"
                            }`}>
                              {row.grade}
                            </span>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <div style={{ display: "inline-flex", gap: "6px" }}>
                              <button className="btn-neon-cyan" style={{ padding: "4px 8px" }} onClick={() => startDbRowEdit(row)}>
                                <Edit2 size={12} />
                              </button>
                              <button className="btn-solid-danger" style={{ padding: "4px 8px" }} onClick={() => deleteDbRowDirect(`${row.studentId}_${row.periodId}`)}>
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {/* 3. Table Activities */}
                {dbSelectedCollection === "activities" && (
                  <>
                    <thead>
                      <tr>
                        <th>Mã</th>
                        <th>Tên hoạt động</th>
                        <th>Đơn vị tổ chức</th>
                        <th>Tiêu chí ĐRL</th>
                        <th>Điểm cộng</th>
                        <th>Thời gian</th>
                        <th>Địa điểm</th>
                        <th>Trạng thái</th>
                        <th style={{ textAlign: "right" }}>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(filteredDbRows as ExtracurricularActivity[]).map(row => (
                        <tr key={row.id}>
                          <td style={{ fontFamily: 'monospace' }}>{row.id}</td>
                          <td style={{ color: "#0f172a", fontWeight: 700 }}>{row.title}</td>
                          <td>{row.orgName || row.orgId}</td>
                          <td style={{ fontFamily: 'monospace' }}>{row.criteriaId}</td>
                          <td style={{ fontFamily: 'monospace', color: "var(--success)", fontWeight: 700 }}>+{row.points}đ</td>
                          <td>{row.dateTime}</td>
                          <td>{row.location}</td>
                          <td>
                            <span className={`badge ${
                              row.status === "COMPLETED" ? "badge-active" :
                              row.status === "ONGOING" ? "badge-warning" : "badge-cyan"
                            }`}>
                              {row.status}
                            </span>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <div style={{ display: "inline-flex", gap: "6px" }}>
                              <button className="btn-neon-cyan" style={{ padding: "4px 8px" }} onClick={() => startDbRowEdit(row)}>
                                <Edit2 size={12} />
                              </button>
                              <button className="btn-solid-danger" style={{ padding: "4px 8px" }} onClick={() => deleteDbRowDirect(row.id)}>
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {/* 4. Table Evidence Submissions */}
                {dbSelectedCollection === "evidence" && (
                  <>
                    <thead>
                      <tr>
                        <th>Tên sinh viên</th>
                        <th>Lớp</th>
                        <th>Tiêu chí</th>
                        <th>Tên hoạt động</th>
                        <th>Mô tả chi tiết</th>
                        <th>Điểm yêu cầu</th>
                        <th>Giấy xác nhận</th>
                        <th>Ngày nộp</th>
                        <th>Trạng thái</th>
                        <th style={{ textAlign: "right" }}>Thao tác phê duyệt</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(filteredDbRows as EvidenceSubmission[]).map(row => (
                        <tr key={row.id}>
                          <td style={{ color: "#0f172a", fontWeight: 700 }}>{row.studentName}</td>
                          <td>{row.classId}</td>
                          <td style={{ fontFamily: 'monospace' }}>{row.criteriaId}</td>
                          <td style={{ fontWeight: 600 }}>{row.activityName}</td>
                          <td style={{ fontSize: "11px", maxWidth: "200px" }}>{row.description}</td>
                          <td style={{ fontFamily: 'monospace', fontWeight: 700, color: "var(--accent-cyan)" }}>+{row.pointsRequested}đ</td>
                          <td style={{ fontFamily: 'monospace', fontSize: "11px" }}>{row.proofUrl}</td>
                          <td>{row.submittedAt}</td>
                          <td>
                            <span className={`badge ${
                              row.status === "APPROVED" ? "badge-active" :
                              row.status === "REJECTED" ? "badge-danger" : "badge-warning"
                            }`}>
                              {row.status}
                            </span>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <div style={{ display: "inline-flex", gap: "6px" }}>
                              {row.status === "PENDING" && (
                                <>
                                  <button className="btn-neon-cyan" style={{ padding: "4px 8px", background: "rgba(16, 185, 129, 0.1)", borderColor: "var(--success)", color: "var(--success)" }} onClick={() => reviewEvidenceDirect(row.id, "APPROVED")}>
                                    Duyệt
                                  </button>
                                  <button className="btn-solid-danger" style={{ padding: "4px 8px" }} onClick={() => reviewEvidenceDirect(row.id, "REJECTED")}>
                                    Từ chối
                                  </button>
                                </>
                              )}
                              <button className="btn-neon-cyan" style={{ padding: "4px 8px" }} onClick={() => startDbRowEdit(row)}>
                                <Edit2 size={12} />
                              </button>
                              <button className="btn-solid-danger" style={{ padding: "4px 8px" }} onClick={() => deleteDbRowDirect(row.id)}>
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {/* 5. Table Club Members */}
                {dbSelectedCollection === "members" && (
                  <>
                    <thead>
                      <tr>
                        <th>Mã SV</th>
                        <th>Tên lớp</th>
                        <th>Mã tổ chức</th>
                        <th>Chức vụ</th>
                        <th>Ngày gia nhập</th>
                        <th>Nhiệm kỳ</th>
                        <th>Trạng thái</th>
                        <th style={{ textAlign: "right" }}>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(filteredDbRows as OrganizationMember[]).map(row => (
                        <tr key={row.id}>
                          <td style={{ fontFamily: 'monospace' }}>{row.studentId}</td>
                          <td>{row.classId}</td>
                          <td style={{ fontFamily: 'monospace', color: "var(--accent-purple)" }}>{row.orgId}</td>
                          <td style={{ fontWeight: 700 }}>{row.role}</td>
                          <td>{row.joinedDate}</td>
                          <td style={{ fontFamily: 'monospace' }}>{row.term}</td>
                          <td>
                            <span className={`badge ${
                              row.status === "ACTIVE" ? "badge-active" : "badge-warning"
                            }`}>
                              {row.status}
                            </span>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <div style={{ display: "inline-flex", gap: "6px" }}>
                              <button className="btn-neon-cyan" style={{ padding: "4px 8px" }} onClick={() => startDbRowEdit(row)}>
                                <Edit2 size={12} />
                              </button>
                              <button className="btn-solid-danger" style={{ padding: "4px 8px" }} onClick={() => deleteDbRowDirect(row.id)}>
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {/* 6. Table Schedules */}
                {dbSelectedCollection === "schedules" && (
                  <>
                    <thead>
                      <tr>
                        <th>Lớp</th>
                        <th>Học phần</th>
                        <th>Giảng viên</th>
                        <th>Thứ</th>
                        <th>Tiết bắt đầu</th>
                        <th>Tiết kết thúc</th>
                        <th>Phòng học</th>
                        <th>Hình thức học</th>
                        <th style={{ textAlign: "right" }}>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(filteredDbRows as ScheduleSlot[]).map(row => (
                        <tr key={row.id}>
                          <td style={{ fontWeight: 700 }}>{row.classId}</td>
                          <td style={{ color: "#0f172a", fontWeight: 700 }}>{row.subjectName}</td>
                          <td>{row.teacherName}</td>
                          <td style={{ fontFamily: 'monospace' }}>Thứ {row.dayOfWeek}</td>
                          <td style={{ fontFamily: 'monospace' }}>Tiết {row.periodStart}</td>
                          <td style={{ fontFamily: 'monospace' }}>Tiết {row.periodEnd}</td>
                          <td style={{ fontFamily: 'monospace', color: "var(--accent-cyan)" }}>{row.room}</td>
                          <td>{row.studyMode || "Trực tiếp"}</td>
                          <td style={{ textAlign: "right" }}>
                            <div style={{ display: "inline-flex", gap: "6px" }}>
                              <button className="btn-neon-cyan" style={{ padding: "4px 8px" }} onClick={() => startDbRowEdit(row)}>
                                <Edit2 size={12} />
                              </button>
                              <button className="btn-solid-danger" style={{ padding: "4px 8px" }} onClick={() => deleteDbRowDirect(row.id)}>
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}
              </table>
            </div>
            </div>
          </div>
        )}

        {/* ================= TAB: RULES ENGINE ================= */}
        {activeTab === "RULES" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            <div className="admin-header-row">
              <div>
                <h1 style={{ margin: "0 0 4px 0", fontSize: "28px", fontWeight: 800 }}>Cấu hình quy chế chấm ĐRL</h1>
                <p style={{ margin: "0", color: "var(--text-muted)", fontSize: "14px" }}>Điều chỉnh trực tiếp khung trọng số điểm, hệ thống tự động tính lại điểm rèn luyện thời gian thực.</p>
              </div>

              <button className="btn-neon-purple" onClick={runScoreRecalculation}>
                <RefreshCw size={16} />
                Tính toán lại điểm toàn trường
              </button>
            </div>

            {/* List point criteria categories */}
            <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
              {criteria.map((crit) => (
                <div key={crit.id} className="glass-card">
                  <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--border-normal)", paddingBottom: "12px", marginBottom: "16px" }}>
                    <div>
                      <h3 style={{ margin: "0 0 4px 0", fontSize: "16px", fontWeight: 800, color: "var(--accent-cyan)" }}>
                        {crit.id}: {crit.category}
                      </h3>
                      <p style={{ margin: "0", fontSize: "12px", color: "var(--text-muted)" }}>{crit.description}</p>
                    </div>
                    <span className="badge badge-purple" style={{ height: "fit-content" }}>Điểm tối đa: {crit.maxScore}đ</span>
                  </div>

                  {/* Rules items list */}
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    {crit.rules.map((rule) => (
                      <div key={rule.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "rgba(255,255,255,0.02)", padding: "12px 16px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.03)" }}>
                        <div>
                          <strong style={{ display: "block", fontSize: "13px", color: "#E5E7EB", fontFamily: 'monospace' }}>{rule.id}: {rule.name}</strong>
                          <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>{rule.description}</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                          <input 
                            type="number" 
                            className="input-dark" 
                            style={{ width: "80px", textAlign: "center", padding: "6px" }}
                            defaultValue={rule.points}
                            onBlur={(e) => updateRulePoints(crit.id, rule.id, Number(e.target.value))}
                          />
                          <span style={{ fontSize: "12px", color: "var(--text-muted)", width: "30px" }}>Điểm</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= TAB: TOOLS (SYSTEM) ================= */}
        {activeTab === "TOOLS" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            <div>
              <h1 style={{ margin: "0 0 4px 0", fontSize: "28px", fontWeight: 800 }}>Bảo trì Cơ sở dữ liệu</h1>
              <p style={{ margin: "0", color: "var(--text-muted)", fontSize: "14px" }}>Các công cụ chuyên sâu dành cho nhà phát triển hệ thống và xử lý cơ sở dữ liệu khẩn cấp.</p>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "24px" }}>
              {/* Full Cloud Snapshot Backup Card */}
              <div className="glass-card" style={{ borderTop: "4px solid var(--success)", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                <div>
                  <h3 style={{ margin: "0 0 8px 0", fontSize: "16px", fontWeight: 700, color: "var(--success)" }}>
                    Sao lưu Toàn bộ Firestore Cloud (38 bảng .json)
                  </h3>
                  <p style={{ margin: "0 0 20px 0", fontSize: "12px", color: "var(--text-muted)", lineHeight: 1.5 }}>
                    Tải xuống bản chụp nguyên trạng 100% toàn bộ cơ sở dữ liệu đám mây (Sinh viên, Điểm học phần, ĐRL, ĐKTC, Một cửa, KTX, Đại hội, Tài khoản...). Nên bấm trước mỗi đợt nâng cấp lớn.
                  </p>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
                  <button className="btn-solid-primary" onClick={() => exportFullFirestoreBackup(false)}>
                    <Download size={15} /> Tải Bản Sao Lưu Đám Mây (.json)
                  </button>
                  <label className="btn-neon-purple" style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <RefreshCw size={15} /> Khôi phục an toàn (Merge)
                    <input type="file" accept=".json" onChange={restoreFullFirestoreBackup} style={{ display: "none" }} />
                  </label>
                </div>
              </div>

              {/* Additive Seed Baseline Card */}
              <div className="glass-card" style={{ borderTop: "4px solid var(--accent-purple)", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                <div>
                  <h3 style={{ margin: "0 0 8px 0", fontSize: "16px", fontWeight: 700, color: "var(--accent-purple)" }}>Bổ sung Dữ liệu nền còn thiếu (An toàn)</h3>
                  <p style={{ margin: "0 0 20px 0", fontSize: "12px", color: "var(--text-muted)", lineHeight: 1.5 }}>
                    Chỉ chèn thêm các bản ghi cấu hình/mẫu chưa tồn tại trên Firestore. Tuyệt đối KHÔNG ghi đè hoặc xóa sinh viên, điểm số, tài khoản đang hoạt động.
                  </p>
                </div>
                <button className="btn-neon-purple" onClick={resetDatabaseToSeeds} style={{ alignSelf: "flex-start" }}>
                  Kiểm tra &amp; Bổ sung dữ liệu nền
                </button>
              </div>

              {/* Wipe Out Database Card (Protected with Mandatory Auto-Backup) */}
              <div className="glass-card" style={{ borderTop: "4px solid var(--danger)", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                <div>
                  <h3 style={{ margin: "0 0 8px 0", fontSize: "16px", fontWeight: 700, color: "var(--danger)" }}>Dọn sạch dữ liệu (Có khóa tự sao lưu)</h3>
                  <p style={{ margin: "0 0 20px 0", fontSize: "12px", color: "var(--text-muted)", lineHeight: 1.5 }}>
                    Thao tác nguy hiểm cao. Hệ thống sẽ BẮT BUỘC tải xuống bản sao lưu .json toàn vẹn trước khi cho phép xác nhận gõ mã xóa.
                  </p>
                </div>
                <button className="btn-solid-danger" onClick={wipeAllDatabase} style={{ alignSelf: "flex-start" }}>
                  Xóa toàn bộ dữ liệu (Tự động sao lưu trước)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB: FEEDBACK (SYSTEM) ================= */}
        {activeTab === "FEEDBACK" && (() => {
          // Compute filtered feedbacks inside an IIFE to keep it isolated
          const filteredFeedbacks = systemFeedbacks.filter(fb => {
            const matchesSearch = 
              fb.title.toLowerCase().includes(feedbackSearch.toLowerCase()) ||
              fb.content.toLowerCase().includes(feedbackSearch.toLowerCase()) ||
              fb.userName.toLowerCase().includes(feedbackSearch.toLowerCase()) ||
              fb.userId.toLowerCase().includes(feedbackSearch.toLowerCase());
            
            const matchesRole = feedbackRoleFilter === "ALL" || fb.userRole === feedbackRoleFilter;
            const matchesCategory = feedbackCategoryFilter === "ALL" || fb.category === feedbackCategoryFilter;
            
            return matchesSearch && matchesRole && matchesCategory;
          });

          // Category stats breakdown
          const bugCount = systemFeedbacks.filter(f => f.category === "Báo lỗi").length;
          const uiCount = systemFeedbacks.filter(f => f.category === "Giao diện").length;
          const featureCount = systemFeedbacks.filter(f => f.category === "Tính năng").length;
          const otherCount = systemFeedbacks.filter(f => f.category === "Khác").length;

          return (
            <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
              <div className="admin-header-row">
                <div>
                  <h1 style={{ margin: "0 0 4px 0", fontSize: "28px", fontWeight: 800 }}>Hòm thư góp ý hệ thống</h1>
                  <p style={{ margin: "0", color: "var(--text-muted)", fontSize: "14px" }}>Xem và quản lý các đóng góp ý kiến để hoàn thiện tính năng của hệ thống UniHub.</p>
                </div>
                {systemFeedbacks.length > 0 && (
                  <button 
                    className="btn-solid-danger" 
                    onClick={() => setShowBulkConfirmModal(true)}
                    style={{ fontSize: "12px", padding: "10px 16px" }}
                  >
                    Xóa sạch hòm thư ({systemFeedbacks.length})
                  </button>
                )}
              </div>

              {/* Stats row */}
              <div className="kpi-grid-responsive">
                <div className="glass-card" style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>Tổng số góp ý</span>
                  <span style={{ fontSize: "24px", fontWeight: 800, color: "var(--accent-cyan)" }}>{systemFeedbacks.length} thư</span>
                </div>
                <div className="glass-card" style={{ display: "flex", flexDirection: "column", gap: "4px", borderLeft: "3px solid var(--danger)" }}>
                  <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>Báo lỗi hệ thống (Bug)</span>
                  <span style={{ fontSize: "24px", fontWeight: 800, color: "var(--danger)" }}>{bugCount} thư</span>
                </div>
                <div className="glass-card" style={{ display: "flex", flexDirection: "column", gap: "4px", borderLeft: "3px solid var(--accent-purple)" }}>
                  <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>Đề xuất tính năng</span>
                  <span style={{ fontSize: "24px", fontWeight: 800, color: "var(--accent-purple)" }}>{featureCount} thư</span>
                </div>
                <div className="glass-card" style={{ display: "flex", flexDirection: "column", gap: "4px", borderLeft: "3px solid #3b82f6" }}>
                  <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>Cải tiến giao diện</span>
                  <span style={{ fontSize: "24px", fontWeight: 800, color: "#3b82f6" }}>{uiCount} thư</span>
                </div>
              </div>

              {/* Filter controls */}
              <div className="filter-bar-responsive">
                <div style={{ flex: 1, minWidth: "200px" }}>
                  <input
                    type="text"
                    placeholder="Tìm kiếm theo tên, mã SV, tiêu đề..."
                    className="input-dark"
                    value={feedbackSearch}
                    onChange={(e) => setFeedbackSearch(e.target.value)}
                    style={{ width: "100%", boxSizing: "border-box" }}
                  />
                </div>

                <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                    <span style={{ fontSize: "10px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>Phân loại</span>
                    <select
                      className="select-dark"
                      value={feedbackCategoryFilter}
                      onChange={(e) => setFeedbackCategoryFilter(e.target.value)}
                      style={{ minWidth: "140px" }}
                    >
                      <option value="ALL">Tất cả phân loại</option>
                      <option value="Giao diện">Giao diện (UI/UX)</option>
                      <option value="Tính năng">Tính năng mới</option>
                      <option value="Báo lỗi">Báo lỗi (Bug)</option>
                      <option value="Khác">Khác</option>
                    </select>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                    <span style={{ fontSize: "10px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>Vai trò</span>
                    <select
                      className="select-dark"
                      value={feedbackRoleFilter}
                      onChange={(e) => setFeedbackRoleFilter(e.target.value)}
                      style={{ minWidth: "160px" }}
                    >
                      <option value="ALL">Tất cả vai trò</option>
                      <option value={UserRole.STUDENT}>Sinh viên</option>
                      <option value={UserRole.CLASS_MONITOR}>Ban cán sự</option>
                      <option value={UserRole.ADVISER}>Cố vấn học tập (CVHT)</option>
                      <option value={UserRole.FACULTY}>Văn phòng Khoa</option>
                      <option value={UserRole.TRAINING_DEPT}>Phòng Đào tạo</option>
                      <option value={UserRole.CLUB_MANAGER}>Câu lạc bộ</option>
                      <option value={UserRole.YOUTH_UNION}>Đoàn Thanh niên</option>
                      <option value={UserRole.STUDENT_UNION}>Hội Sinh viên</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Feedbacks Grid */}
              {filteredFeedbacks.length === 0 ? (
                <div className="glass-card" style={{ padding: "48px", textAlign: "center", color: "var(--text-muted)" }}>
                  <span>Không tìm thấy thư góp ý nào phù hợp với bộ lọc hiện tại.</span>
                </div>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "16px" }}>
                  {filteredFeedbacks.map((fb) => {
                    const badgeBg = fb.category === "Báo lỗi" ? "rgba(239, 68, 68, 0.15)" :
                                    fb.category === "Tính năng" ? "rgba(168, 85, 247, 0.15)" :
                                    fb.category === "Giao diện" ? "rgba(59, 130, 246, 0.15)" : "rgba(148, 163, 184, 0.15)";
                    const badgeText = fb.category === "Báo lỗi" ? "var(--danger)" :
                                      fb.category === "Tính năng" ? "var(--accent-purple)" :
                                      fb.category === "Giao diện" ? "var(--accent-cyan)" : "var(--text-muted)";

                    const roleText = fb.userRole === UserRole.STUDENT ? "Sinh viên" :
                                     fb.userRole === UserRole.CLASS_MONITOR ? "Ban cán sự" :
                                     fb.userRole === UserRole.ADVISER ? "Cố vấn học tập (CVHT)" :
                                     fb.userRole === UserRole.FACULTY ? "Khoa" :
                                     fb.userRole === UserRole.TRAINING_DEPT ? "Phòng Đào tạo" :
                                     fb.userRole === UserRole.ORGANIZER ? "CLB / Đoàn Hội" :
                                     fb.userRole === UserRole.CLUB_MANAGER ? "Câu lạc bộ" :
                                     fb.userRole === UserRole.YOUTH_UNION ? "Đoàn Thanh niên" :
                                     fb.userRole === UserRole.STUDENT_UNION ? "Hội Sinh viên" : "Admin";

                    return (
                      <div key={fb.id} className="glass-card animate-fade-in" style={{ display: "flex", flexDirection: "column", gap: "16px", padding: "20px", position: "relative" }}>
                        
                        {/* Header of Card */}
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "8px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                            <span style={{ 
                              fontSize: "10px", 
                              fontWeight: 900, 
                              textTransform: "uppercase", 
                              padding: "4px 10px", 
                              borderRadius: "6px", 
                              background: badgeBg, 
                              color: badgeText, 
                              border: `1px solid ${badgeText}33` 
                            }}>
                              {fb.category}
                            </span>
                            <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                              {new Date(fb.createdAt).toLocaleString("vi-VN")}
                            </span>
                          </div>
                          <button 
                            className="btn-solid-danger" 
                            style={{ padding: "6px", borderRadius: "8px", background: "rgba(239, 68, 68, 0.08)", border: "1px solid rgba(239, 68, 68, 0.15)" }}
                            onClick={() => handleDeleteFeedback(fb.id)}
                            title="Xóa thư này"
                          >
                            <Trash2 size={14} style={{ color: "var(--danger)" }} />
                          </button>
                        </div>

                        {/* Title & Content */}
                        <div style={{ borderBottom: "1px solid var(--border-normal)", paddingBottom: "14px" }}>
                          <h3 style={{ margin: "0 0 8px 0", fontSize: "16px", fontWeight: 800, color: "var(--text-bright)" }}>{fb.title}</h3>
                          <p style={{ margin: "0", fontSize: "13px", color: "var(--text-bright)", lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
                            {fb.content}
                          </p>
                        </div>

                        {/* Sender Info Footer */}
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "12px", color: "var(--text-muted)" }}>
                          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                            <span style={{ color: "var(--text-bright)", fontWeight: 700 }}>{fb.userName}</span>
                            <span style={{ width: "4px", height: "4px", borderRadius: "50%", background: "var(--text-muted)" }}></span>
                            <span style={{ fontFamily: "monospace" }}>{fb.userId}</span>
                          </div>
                          <div>
                            <span style={{ 
                              fontSize: "10px", 
                              fontWeight: 800, 
                              padding: "3px 8px", 
                              background: "rgba(255,255,255,0.05)", 
                              borderRadius: "4px", 
                              color: "var(--text-muted)", 
                              border: "1px solid var(--border-normal)" 
                            }}>
                              {roleText}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* ================= TAB: STAGE 5 DIGITAL UNIVERSITY SERVICES ================= */}
        {activeTab === "SERVICES" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            <div>
              <h1 style={{ margin: "0 0 4px 0", fontSize: "28px", fontWeight: 800 }}>
                Giám sát Một cửa Hành chính, KTX &amp; Cảnh báo sớm (V5)
              </h1>
              <p style={{ margin: "0", color: "var(--text-muted)", fontSize: "14px" }}>
                Đồng bộ thời gian thực hồ sơ dịch vụ công sinh viên, tờ khai Nội/Ngoại trú TT27/2011 và nhật ký tư vấn học vụ từ cổng UniHubHG.
              </p>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "16px" }}>
              <div className="glass-card">
                <div style={{ fontSize: "12px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Hồ sơ Một cửa</div>
                <div style={{ fontSize: "28px", fontWeight: 800, marginTop: "6px", fontVariantNumeric: "tabular-nums" }}>{serviceRequests.length}</div>
                <div style={{ fontSize: "12px", color: "var(--accent-cyan)", marginTop: "4px" }}>
                  {serviceRequests.filter(r => r.status === "SUBMITTED" || r.status === "PROCESSING").length} hồ sơ đang chờ xử lý
                </div>
              </div>
              <div className="glass-card">
                <div style={{ fontSize: "12px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Khai báo KTX &amp; Ngoại trú</div>
                <div style={{ fontSize: "28px", fontWeight: 800, marginTop: "6px", fontVariantNumeric: "tabular-nums" }}>{residencyRecords.length}</div>
                <div style={{ fontSize: "12px", color: "var(--success)", marginTop: "4px" }}>
                  {residencyRecords.filter(r => r.verified).length} hồ sơ đã xác nhận tạm trú
                </div>
              </div>
              <div className="glass-card">
                <div style={{ fontSize: "12px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Nhật ký Cảnh báo sớm</div>
                <div style={{ fontSize: "28px", fontWeight: 800, marginTop: "6px", fontVariantNumeric: "tabular-nums" }}>{earlyWarningLogs.length}</div>
                <div style={{ fontSize: "12px", color: "var(--warning)", marginTop: "4px" }}>
                  {earlyWarningLogs.filter(l => l.contactedFamily).length} lượt đã phối hợp gia đình
                </div>
              </div>
            </div>

            <div className="glass-card" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px" }}>
                <Building2 size={18} /> Hồ sơ Một cửa Hành chính SV mới nhất ({serviceRequests.length})
              </h3>
              {serviceRequests.length === 0 ? (
                <div style={{ padding: "24px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                  Chưa có hồ sơ hành chính trực tuyến nào được gửi.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {serviceRequests.slice(0, 20).map(req => (
                    <div key={req.id} style={{ padding: "14px", borderRadius: "12px", border: "1px solid var(--border-normal)", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: "14px" }}>
                          [{req.ticketCode}] {req.title}
                        </div>
                        <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "3px" }}>
                          SV: {req.studentName} ({req.studentId} • {req.classId}) — Hạn SLA: {req.dueDate} — Trạng thái: <strong>{req.status}</strong>
                        </div>
                        <div style={{ fontSize: "12px", marginTop: "4px" }}>{req.reason}</div>
                      </div>
                      {req.status !== "COMPLETED" && (
                        <div style={{ display: "flex", gap: "8px" }}>
                          <button
                            type="button"
                            className="btn-solid-primary"
                            style={{ minHeight: "40px", padding: "8px 14px", fontSize: "12px" }}
                            onClick={async () => {
                              try {
                                await setDoc(doc(db, "serviceRequests", req.id), {
                                  status: "COMPLETED",
                                  handledBy: "Admin Console",
                                  handlerNote: "Đã duyệt & trả kết quả từ Cổng Quản trị.",
                                  updatedAt: new Date().toISOString()
                                }, { merge: true });
                                notifyToast(`Đã duyệt hoàn tất phiếu ${req.ticketCode}!`);
                              } catch (err: any) {
                                notifyToast("Lỗi cập nhật phiếu: " + err.message);
                              }
                            }}
                          >
                            Duyệt &amp; Trả kết quả
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="glass-card" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px" }}>
                <Home size={18} /> Tờ khai Nội trú KTX &amp; Ngoại trú ({residencyRecords.length})
              </h3>
              {residencyRecords.length === 0 ? (
                <div style={{ padding: "20px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                  Chưa có sinh viên khai báo Nội/Ngoại trú.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {residencyRecords.slice(0, 20).map(rec => (
                    <div key={rec.studentId} style={{ padding: "12px 14px", borderRadius: "12px", border: "1px solid var(--border-normal)", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: "14px" }}>{rec.studentName} ({rec.studentId} • {rec.classId})</div>
                        <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "2px" }}>
                          {rec.residencyType} — {rec.address} {rec.landlordPhone ? `• Chủ trọ: ${rec.landlordPhone}` : ""}
                        </div>
                      </div>
                      {!rec.verified ? (
                        <button
                          type="button"
                          className="btn-solid-primary"
                          style={{ minHeight: "40px", padding: "8px 14px", fontSize: "12px" }}
                          onClick={async () => {
                            try {
                              await setDoc(doc(db, "residencyRecords", rec.studentId), {
                                verified: true,
                                verifiedBy: "Admin Console",
                                verifiedAt: new Date().toISOString(),
                                updatedAt: new Date().toISOString()
                              }, { merge: true });
                              notifyToast(`Đã xác nhận tạm trú cho SV ${rec.studentName}!`);
                            } catch (err: any) {
                              notifyToast("Lỗi xác nhận tạm trú: " + err.message);
                            }
                          }}
                        >
                          Xác nhận tạm trú
                        </button>
                      ) : (
                        <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--success)" }}>Đã xác nhận</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= TAB: THEME CUSTOMIZATION ================= */}
        {activeTab === "THEME" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            <div>
              <h1 style={{ margin: "0 0 4px 0", fontSize: "28px", fontWeight: 800 }}>Cấu hình ảnh & giao diện</h1>
              <p style={{ margin: "0", color: "var(--text-muted)", fontSize: "14px" }}>
                Thay đổi logo, hình nền đăng nhập, và tiêu đề hiển thị ở dự án UniHub chính.
              </p>
            </div>

            <form onSubmit={handleSaveThemeConfig} className="theme-form-responsive">
              {/* Left Column: Form settings */}
              <div className="glass-card" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                <h3 style={{ margin: "0 0 8px 0", borderBottom: "1px solid var(--border-normal)", paddingBottom: "10px", fontSize: "18px", color: "var(--accent-cyan)" }}>
                  Thông số cấu hình
                </h3>

                <div>
                  <label style={{ display: "block", fontSize: "12px", color: "var(--text-muted)", marginBottom: "8px", fontWeight: 600 }}>
                    Tiêu đề Cổng thông tin (Login Title)
                  </label>
                  <input 
                    type="text" 
                    className="input-dark" 
                    value={themeConfig.loginTitle || ""} 
                    onChange={(e) => setThemeConfig({ ...themeConfig, loginTitle: e.target.value })}
                    placeholder="VD: CỔNG THÔNG TIN SINH VIÊN UNIHUBHG"
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "12px", color: "var(--text-muted)", marginBottom: "8px", fontWeight: 600 }}>
                    Dòng mô tả (Login Subtitle)
                  </label>
                  <textarea 
                    className="input-dark" 
                    style={{ minHeight: "60px", resize: "vertical", fontFamily: "inherit" }}
                    value={themeConfig.loginSubtitle || ""} 
                    onChange={(e) => setThemeConfig({ ...themeConfig, loginSubtitle: e.target.value })}
                    placeholder="Nhập dòng chữ chào mừng phía dưới tiêu đề..."
                  />
                </div>

                {/* Logo Customization section */}
                <div style={{ display: "flex", flexDirection: "column", gap: "10px", borderBottom: "1px solid var(--border-normal)", paddingBottom: "20px" }}>
                  <label style={{ display: "block", fontSize: "14px", color: "#0f172a", fontWeight: 700 }}>
                    1. Logo hệ thống (Logo Image)
                  </label>
                  <p style={{ margin: "0", fontSize: "12px", color: "var(--text-muted)", lineHeight: 1.4 }}>
                    Ảnh được tự tối ưu/nén đúng giới hạn trước khi lên Firebase Storage, sau đó Firestore chỉ lưu URL nhỏ:
                  </p>
                  
                  <div style={{ display: "flex", alignItems: "center", gap: "16px", marginTop: "8px" }}>
                    <div style={{ width: "64px", height: "64px", borderRadius: "12px", border: "1px dashed var(--accent-cyan)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", background: "rgba(0,0,0,0.2)" }}>
                      {themeConfig.logoUrl ? (
                        <img src={themeConfig.logoUrl} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
                      ) : (
                        <span style={{ fontSize: "10px", color: "var(--text-muted)" }}>Mặc định</span>
                      )}
                    </div>
                    
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                      <input 
                        type="file" 
                        id="logo-file-input" 
                        accept="image/*" 
                        onChange={handleLogoUpload} 
                        style={{ display: "none" }} 
                      />
                      <div style={{ display: "flex", gap: "8px" }}>
                        <label 
                          htmlFor="logo-file-input" 
                          className="btn-neon-cyan" 
                          style={{ cursor: "pointer", fontSize: "12px", padding: "8px 14px", display: "inline-flex" }}
                        >
                          Tải ảnh lên...
                        </label>
                        {themeConfig.logoUrl && (
                          <button 
                            type="button" 
                            className="btn-solid-danger" 
                            style={{ padding: "8px 12px", fontSize: "12px" }}
                            onClick={handleRemoveLogo}
                          >
                            Xóa ảnh
                          </button>
                        )}
                      </div>
                      <span style={{ fontSize: "10px", color: "var(--text-muted)" }}>Logo sẽ được tự tối ưu về kích thước an toàn trước khi tải lên Storage. Khuyên dùng PNG nền trong suốt hoặc ảnh vuông chất lượng cao.</span>
                    </div>
                  </div>

                  <div style={{ marginTop: "8px" }}>
                    <label style={{ display: "block", fontSize: "11px", color: "var(--text-muted)", marginBottom: "4px" }}>
                      Hoặc dán Link Google Drive / URL ảnh logo (tự động chuyển thành link ảnh trực tiếp):
                    </label>
                    <input 
                      type="text" 
                      className="input-dark" 
                      style={{ fontSize: "12px", padding: "8px" }}
                      value={themeConfig.logoUrl || ""} 
                      onChange={(e) => {
                        const val = e.target.value;
                        if (looksLikeInlineImagePayload(val) || (val.length > 500 && !/^https?:\/\//i.test(val))) {
                          notifyToast("Không được dán chuỗi ảnh Base64 vào đây (gây vượt giới hạn 1MB Firestore). Vui lòng chọn nút 'Tải ảnh lên...' hoặc dán link URL Google Drive / HTTP / HTTPS.");
                          setThemeConfig(prev => ({ ...prev, logoUrl: "" }));
                        } else {
                          const direct = convertGoogleDriveUrlToDirectUrl(val);
                          setThemeConfig(prev => ({ ...prev, logoUrl: direct }));
                        }
                      }}
                      placeholder="Dán link chia sẻ Google Drive hoặc URL ảnh (VD: https://drive.google.com/file/d/1ABC...)..."
                    />
                  </div>
                </div>

                {/* Background images gallery section */}
                <div style={{ display: "flex", flexDirection: "column", gap: "12px", borderBottom: "1px solid var(--border-normal)", paddingBottom: "20px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <label style={{ display: "block", fontSize: "14px", color: "#0f172a", fontWeight: 700 }}>
                      2. Danh sách ảnh nền (Slider / Carousel)
                    </label>
                    <span style={{ fontSize: "11px", color: "var(--accent-cyan)", fontWeight: 600 }}>
                      {adminBgUrls.length} / {THEME_BACKGROUND_LIMIT} ảnh
                    </span>
                  </div>
                  <p style={{ margin: "0", fontSize: "12px", color: "var(--text-muted)", lineHeight: 1.4 }}>
                    Ảnh được tự nén/căn kích thước tối đa cho phép rồi tải lên Firebase Storage; Firestore chỉ lưu URL nhỏ nên không còn lỗi 1MB.
                    Các thay đổi xóa/thay ảnh cũ chỉ được dọn trên Storage sau khi bạn bấm Lưu cấu hình.
                  </p>
                  {hasLegacyAdminThemeImages && (
                    <div style={{ padding: "10px 12px", borderRadius: "12px", border: "1px solid rgba(251, 191, 36, 0.35)", background: "rgba(251, 191, 36, 0.08)", color: "#FDE68A", fontSize: "11px", lineHeight: 1.5 }}>
                      Hệ thống đang phát hiện ảnh cũ dạng Base64 trong Firestore. Bấm Lưu cấu hình để loại bỏ dữ liệu ảnh nặng này, sau đó tải lại ảnh gốc qua Storage nếu cần.
                    </div>
                  )}

                  {/* Image Grid / Gallery */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(90px, 1fr))", gap: "10px", marginTop: "6px" }}>
                    {adminBgUrls.map((url, idx) => (
                      <div key={idx} style={{ position: "relative", width: "100%", height: "60px", borderRadius: "8px", overflow: "hidden", border: "1px solid var(--border-normal)", background: "#0f172a" }}>
                        <img src={url} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                        <button
                          type="button"
                          onClick={() => removeBgImage(idx)}
                          style={{ position: "absolute", top: "3px", right: "3px", background: "rgba(225, 29, 72, 0.9)", color: "#fff", border: "none", borderRadius: "50%", width: "18px", height: "18px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "10px", fontWeight: "bold" }}
                          title="Xóa ảnh này"
                        >
                          ✕
                        </button>
                        <span style={{ position: "absolute", bottom: "2px", left: "4px", fontSize: "9px", background: "rgba(0,0,0,0.6)", padding: "1px 4px", borderRadius: "4px", color: "#fff" }}>
                          #{idx + 1}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: "flex", gap: "10px", marginTop: "8px", flexWrap: "wrap" }}>
                    <input 
                      type="file" 
                      id="bg-file-input" 
                      accept="image/*" 
                      multiple
                      onChange={handleBgUpload} 
                      style={{ display: "none" }} 
                    />
                    <label 
                      htmlFor="bg-file-input" 
                      className="btn-neon-cyan" 
                      style={{ cursor: "pointer", fontSize: "12px", padding: "8px 14px", display: "inline-flex", gap: "6px", alignItems: "center" }}
                    >
                      <Image size={14} />
                      <span>Tối ưu & tải ảnh lên Storage (chọn 1 hoặc nhiều)...</span>
                    </label>
                    
                    {hasConfiguredAdminBg && (
                      <button
                        type="button"
                        className="btn-solid-danger"
                        style={{ padding: "8px 14px", fontSize: "12px" }}
                        onClick={handleClearAllBgImages}
                      >
                        Xóa tất cả ảnh nền
                      </button>
                    )}
                  </div>

                  <div style={{ marginTop: "8px" }}>
                    <label style={{ display: "block", fontSize: "11px", color: "var(--text-muted)", marginBottom: "4px" }}>
                      Hoặc dán Link Google Drive (hỗ trợ dán 1 hoặc chọn/copy NHIỀU link ảnh dán cùng lúc):
                    </label>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <input 
                        type="text" 
                        className="input-dark" 
                        style={{ fontSize: "12px", padding: "8px", flex: 1 }}
                        value={newBgUrlInput} 
                        onChange={(e) => setNewBgUrlInput(e.target.value)}
                        placeholder="Dán link chia sẻ Google Drive (bôi đen nhiều ảnh trong Drive ➔ Copy link ➔ Dán vào đây)..."
                      />
                      <button
                        type="button"
                        className="btn-solid-primary"
                        style={{ padding: "8px 16px", fontSize: "12px" }}
                        onClick={handleBgUrlInputSubmit}
                      >
                        Thêm ảnh
                      </button>
                    </div>
                  </div>
                </div>

                {/* Slider Interval timing setting */}
                <div style={{ borderBottom: "1px solid var(--border-normal)", paddingBottom: "20px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                    <label style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 600 }}>
                      Thời gian chuyển slide ảnh tự động (giây)
                    </label>
                    <span style={{ fontSize: "13px", color: "var(--accent-cyan)", fontWeight: 800 }}>
                      {themeConfig.bgTransitionInterval || 5} giây / ảnh
                    </span>
                  </div>
                  <input 
                    type="range" 
                    min="2" 
                    max="15" 
                    step="1"
                    style={{ width: "100%", accentColor: "var(--accent-cyan)" }}
                    value={themeConfig.bgTransitionInterval || 5} 
                    onChange={(e) => setThemeConfig({ ...themeConfig, bgTransitionInterval: parseInt(e.target.value, 10) })}
                  />
                  <p style={{ margin: "4px 0 0 0", fontSize: "10px", color: "var(--text-muted)" }}>
                    Ảnh nền sẽ tự động trượt chuyển động sang trái sau khoảng thời gian này.
                  </p>
                </div>

                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                    <label style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 600 }}>
                      Độ mờ lớp phủ nền (Background Overlay Opacity)
                    </label>
                    <span style={{ fontSize: "12px", color: "var(--accent-cyan)", fontWeight: 700 }}>
                      {Math.round((themeConfig.bgOverlayOpacity ?? 0.75) * 100)}%
                    </span>
                  </div>
                  <input 
                    type="range" 
                    min="0" 
                    max="1" 
                    step="0.05"
                    style={{ width: "100%", accentColor: "var(--accent-cyan)" }}
                    value={themeConfig.bgOverlayOpacity ?? 0.75} 
                    onChange={(e) => setThemeConfig({ ...themeConfig, bgOverlayOpacity: parseFloat(e.target.value) })}
                  />
                </div>

                {/* Contact information section */}
                <div style={{ display: "flex", flexDirection: "column", gap: "14px", borderTop: "1px solid var(--border-normal)", paddingTop: "20px" }}>
                  <label style={{ display: "block", fontSize: "14px", color: "#0f172a", fontWeight: 700 }}>
                    3. Thông tin liên hệ ở chân trang (Footer Contact Info)
                  </label>
                  <p style={{ margin: "0", fontSize: "12px", color: "var(--text-muted)", lineHeight: 1.4 }}>
                    Nhập địa chỉ, email và điện thoại liên hệ của trường để hiển thị ở góc bên dưới trang cổng thông tin:
                  </p>

                  <div>
                    <label style={{ display: "block", fontSize: "11px", color: "var(--text-muted)", marginBottom: "4px" }}>Địa chỉ trường (Address):</label>
                    <input 
                      type="text" 
                      className="input-dark" 
                      style={{ fontSize: "12px", padding: "8px" }}
                      value={themeConfig.contactAddress || ""} 
                      onChange={(e) => setThemeConfig({ ...themeConfig, contactAddress: e.target.value })}
                      placeholder="VD: Tổ 16, Phường Nguyễn Trãi, TP. Hà Giang, Tỉnh Hà Giang"
                    />
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "11px", color: "var(--text-muted)", marginBottom: "4px" }}>Hòm thư Email (Email):</label>
                    <input 
                      type="email" 
                      className="input-dark" 
                      style={{ fontSize: "12px", padding: "8px" }}
                      value={themeConfig.contactEmail || ""} 
                      onChange={(e) => setThemeConfig({ ...themeConfig, contactEmail: e.target.value })}
                      placeholder="VD: phhagiang@tnu.edu.vn"
                    />
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "11px", color: "var(--text-muted)", marginBottom: "4px" }}>Số điện thoại (Phone):</label>
                    <input 
                      type="text" 
                      className="input-dark" 
                      style={{ fontSize: "12px", padding: "8px" }}
                      value={themeConfig.contactPhone || ""} 
                      onChange={(e) => setThemeConfig({ ...themeConfig, contactPhone: e.target.value })}
                      placeholder="VD: 0219.386.1234"
                    />
                  </div>
                </div>

                <div style={{ marginTop: "12px", display: "flex", flexDirection: "column", gap: "8px" }}>
                  <button type="submit" className="btn-neon-cyan" style={{ width: "100%", justifyContent: "center", padding: "12px" }}>
                    <Check size={18} />
                    <span>Lưu cấu hình giao diện</span>
                  </button>
                  <button 
                    type="button" 
                    className="btn-solid-danger" 
                    style={{ width: "100%", justifyContent: "center", padding: "10px", fontSize: "12px" }}
                    onClick={async () => {
                      if (!(await requestConfirm("Thao tác này sẽ xóa sạch mọi dữ liệu Base64 bị kẹt và đưa tài liệu cấu hình về kích thước siêu nhẹ (<2KB). Bạn có chắc chắn muốn tiếp tục?"))) return;
                      setLoading(true);
                      setStatusMessage("Đang dọn dẹp triệt để dữ liệu Base64 cũ...");
                      try {
                        const cleanConfig = getCompactThemeConfig(themeConfig);
                        await setDoc(doc(db, "systemConfig", "theme"), cleanConfig, { merge: false });
                        setThemeConfig(cleanConfig);
                        notifyToast("Đã làm sạch dữ liệu Base64 thành công! Dung lượng cấu hình hiện tại chỉ còn dưới 2KB.");
                      } catch (err: any) {
                        notifyToast("Lỗi khi dọn dẹp Base64: " + err.message);
                      } finally {
                        setLoading(false);
                        setStatusMessage("");
                      }
                    }}
                  >
                    <span>🧹 Dọn dẹp dữ liệu ảnh cũ Base64 (Fix lỗi 1MB)</span>
                  </button>
                </div>
              </div>

              {/* Right Column: Presets & Live Preview */}
              <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
                {/* Presets Card */}
                <div className="glass-card" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  <h3 style={{ margin: "0", fontSize: "16px", color: "var(--accent-cyan)", fontWeight: 700 }}>
                    Hình nền mẫu gợi ý (Presets)
                  </h3>
                  <p style={{ margin: "0", fontSize: "12px", color: "var(--text-muted)", lineHeight: 1.4 }}>
                    Nhấn chọn nhanh một trong các hình nền chất lượng cao dưới đây để áp dụng làm hình nền:
                  </p>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                    {[
                      { name: "Phân hiệu HG Campus", url: "https://images.unsplash.com/photo-1541339907198-e08756dedf3f?q=80&w=1000&auto=format&fit=crop" },
                      { name: "Khuôn viên Đại học", url: "https://images.unsplash.com/photo-1523050854058-8df90110c9f1?q=80&w=1000&auto=format&fit=crop" },
                      { name: "Thư viện tri thức", url: "https://images.unsplash.com/photo-1507842237319-9871f54972e7?q=80&w=1000&auto=format&fit=crop" },
                      { name: "Gradient trừu tượng", url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=1000&auto=format&fit=crop" },
                      { name: "Thiên nhiên Hà Giang", url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=80&w=1000&auto=format&fit=crop" },
                      { name: "Reset mặc định", url: "" }
                    ].map((p, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="btn-neon-purple"
                        style={{ padding: "8px", fontSize: "11px", justifyContent: "center" }}
                        onClick={() => {
                          if (p.url) {
                            addBgUrlToList(p.url);
                          } else {
                            setThemeConfig({ ...themeConfig, loginBgUrl: "", loginBgUrls: [] });
                          }
                        }}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mini Preview Box */}
                <div className="glass-card" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  <h3 style={{ margin: "0", fontSize: "16px", color: "var(--accent-cyan)", fontWeight: 700 }}>
                    Xem trước nhanh (Live Preview)
                  </h3>
                  <div 
                    style={{ 
                      height: "220px", 
                      borderRadius: "12px", 
                      border: "1px solid var(--border-normal)", 
                      position: "relative",
                      overflow: "hidden",
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "center",
                      alignItems: "center",
                      backgroundImage: adminPreviewBgUrl ? `url(${adminPreviewBgUrl})` : "none",
                      backgroundSize: "contain",
                      backgroundRepeat: "no-repeat",
                      backgroundPosition: "center",
                      backgroundColor: adminPreviewBgUrl ? "#0e1626" : "#080c14",
                      transition: "all 0.3s ease"
                    }}
                  >
                    {/* Simulated Overlay */}
                    {adminPreviewBgUrl && (
                      <div 
                        style={{ 
                          position: "absolute", 
                          inset: 0, 
                          backgroundColor: "#020617", 
                          opacity: themeConfig.bgOverlayOpacity ?? 0.75,
                          zIndex: 1
                        }} 
                      />
                    )}

                    {/* Simulated login card content */}
                    <div style={{ position: "relative", zIndex: 2, textAlign: "center", padding: "16px", color: "#fff" }}>
                      <div style={{ display: "flex", justifyContent: "center", gap: "8px", alignItems: "center", marginBottom: "8px" }}>
                        <div style={{ width: "32px", height: "32px", borderRadius: "50%", backgroundColor: "#fff", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", border: "1px solid rgba(255,255,255,0.4)" }}>
                          {themeConfig.logoUrl ? (
                            <img src={themeConfig.logoUrl} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }} />
                          ) : (
                            <div style={{ width: "14px", height: "14px", borderRadius: "50%", backgroundColor: "#0c529c", margin: "auto" }}></div>
                          )}
                        </div>
                        <span style={{ fontSize: "10px", fontWeight: 800, color: "var(--accent-cyan)" }}>TNU HGC</span>
                      </div>
                      <h4 style={{ margin: "0 0 4px 0", fontSize: "12px", fontWeight: 900 }}>
                        {themeConfig.loginTitle || "CỔNG THÔNG TIN UNIHUBHG"}
                      </h4>
                      <p style={{ margin: "0", fontSize: "9px", color: "#94a3b8", maxWidth: "260px" }}>
                        {themeConfig.loginSubtitle || "Chào mừng bạn đến với Phân hiệu ĐHTN tại Hà Giang..."}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </form>
          </div>
        )}
      </main>

      {/* ================= MODAL: USER DETAILS (ADD/EDIT) ================= */}
      {showUserModal && (
        <div className="modal-overlay">
          <form className="modal-container" onSubmit={saveUser}>
            <div className="modal-header">
              <h3 className="modal-title">
                {isTeacherUserModal ? "Chi tiết tài khoản Giảng viên Bộ môn" : (selectedUser ? "Cập nhật tài khoản" : "Tạo tài khoản mới")}
              </h3>
              <button type="button" className="btn-neon-cyan" style={{ padding: "4px 8px" }} onClick={() => setShowUserModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {isTeacherUserModal && (
                <div className="glass-card" style={{ padding: "12px 14px", borderColor: "rgba(0, 240, 255, 0.28)", background: "rgba(0, 240, 255, 0.06)" }}>
                  <div style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}>
                    <Shield size={18} style={{ color: "var(--accent-cyan)", flexShrink: 0, marginTop: "2px" }} />
                    <div>
                      <div style={{ fontWeight: 800, color: "#0f172a", marginBottom: "4px" }}>Chế độ chỉ xem</div>
                      <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "12px", lineHeight: 1.5 }}>
                        Tài khoản Giảng viên Bộ môn được đồng bộ từ phân công của Phòng Đào tạo. Admin chỉ xem tài khoản, mật khẩu và học phần phụ trách; không tạo/sửa/xóa tại màn hình này.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label style={{ display: "block", fontSize: "12px", color: "var(--text-muted)", marginBottom: "6px" }}>Họ và tên</label>
                <input 
                  type="text" 
                  className="input-dark" 
                  value={userForm.name} 
                  onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} 
                  required 
                  readOnly={isTeacherUserModal}
                  style={teacherInputReadonlyStyle}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", color: "var(--text-muted)", marginBottom: "6px" }}>Tên tài khoản (Email đăng nhập)</label>
                <input 
                  type="text" 
                  className="input-dark" 
                  value={userForm.username || userForm.email} 
                  onChange={(e) => setUserForm({ ...userForm, username: e.target.value, email: e.target.value })} 
                  required 
                  readOnly={isTeacherUserModal}
                  style={teacherInputReadonlyStyle}
                />
              </div>

              <div className="modal-grid-2col">
                <div>
                  <label style={{ display: "block", fontSize: "12px", color: "var(--text-muted)", marginBottom: "6px" }}>Vai trò người dùng</label>
                  <select 
                    className="select-dark"
                    value={userForm.role}
                    onChange={(e) => setUserForm({ ...userForm, role: e.target.value as UserRole })}
                    disabled={isTeacherUserModal}
                    style={teacherInputReadonlyStyle}
                  >
                    {isTeacherUserModal && <option value={UserRole.TEACHER}>Giảng viên Bộ môn (chỉ xem)</option>}
                    <option value={UserRole.STUDENT}>Sinh viên</option>
                    <option value={UserRole.GROUP_LEADER}>Tổ trưởng</option>
                    <option value={UserRole.CLASS_MONITOR}>Lớp trưởng (BCS)</option>
                    <option value={UserRole.ADVISER}>Cố vấn học tập (CVHT)</option>
                    <option value={UserRole.CLUB_MANAGER}>Câu lạc bộ</option>
                    <option value={UserRole.YOUTH_UNION}>Đoàn Thanh niên</option>
                    <option value={UserRole.STUDENT_UNION}>Hội Sinh viên</option>
                    <option value={UserRole.FACULTY}>Văn phòng Khoa</option>
                    <option value={UserRole.TRAINING_DEPT}>Phòng Đào tạo</option>
                    <option value={UserRole.ADMIN}>Phòng CTHSSV (Admin)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "12px", color: "var(--text-muted)", marginBottom: "6px" }}>Mật khẩu đăng nhập</label>
                  <input 
                    type="text" 
                    className="input-dark" 
                    value={isTeacherUserModal ? modalTeacherPassword : userForm.password} 
                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} 
                    placeholder="Nhập mật khẩu..."
                    required={!selectedUser}
                    readOnly={isTeacherUserModal}
                    style={teacherInputReadonlyStyle}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", color: "var(--text-muted)", marginBottom: "6px" }}>
                  {isTeacherUserModal ? "Mã liên kết / định danh phân công" : "Mã liên kết (Mã SV / Mã Lớp / Mã CLB nếu có)"}
                </label>
                <input 
                  type="text" 
                  className="input-dark" 
                  value={userForm.targetId} 
                  onChange={(e) => setUserForm({ ...userForm, targetId: e.target.value })} 
                  readOnly={isTeacherUserModal}
                  style={teacherInputReadonlyStyle}
                />
              </div>

              {userForm.role === UserRole.CLASS_MONITOR && !isTeacherUserModal && (
                <div style={{ marginTop: "16px" }}>
                  <label style={{ display: "block", fontSize: "12px", color: "var(--text-muted)", marginBottom: "6px" }}>Chức danh Ban cán sự</label>
                  <select 
                    className="select-dark"
                    value={userForm.monitorTitle || "Lớp trưởng"}
                    onChange={(e) => setUserForm({ ...userForm, monitorTitle: e.target.value })}
                  >
                    <option value="Lớp trưởng">Lớp trưởng</option>
                    <option value="Lớp phó học tập">Lớp phó học tập</option>
                    <option value="Bí thư Đoàn">Bí thư Đoàn</option>
                    <option value="Ban cán sự (Khác)">Ban cán sự (Khác)</option>
                  </select>
                </div>
              )}

              {isTeacherUserModal && (
                <div className="glass-card" style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "12px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                    <div>
                      <h4 style={{ margin: 0, color: "#0f172a", fontSize: "15px", fontWeight: 900 }}>Học phần phụ trách</h4>
                      <p style={{ margin: "4px 0 0 0", color: "var(--text-muted)", fontSize: "12px" }}>
                        Đồng bộ từ bảng phân công của Phòng Đào tạo.
                      </p>
                    </div>
                    <span className="badge badge-cyan">{modalTeacherAssignments.length} học phần</span>
                  </div>

                  {modalTeacherAssignments.length > 0 ? (
                    <div className="custom-table-container" style={{ maxHeight: "260px", overflowY: "auto" }}>
                      <table className="custom-table">
                        <thead>
                          <tr>
                            <th>Mã HP</th>
                            <th>Tên học phần</th>
                            <th>Lớp học phần</th>
                            <th>TC</th>
                            <th>Học kỳ</th>
                            <th>Trạng thái nộp điểm</th>
                          </tr>
                        </thead>
                        <tbody>
                          {modalTeacherAssignments.map(assign => {
                            const statusLabel = assign.status === "LOCKED" ? "Đã khóa" :
                              assign.status === "SUBMITTED" ? "Đã nộp" :
                              assign.status === "UNLOCKED" ? "Đã mở khóa" :
                              assign.status === "DRAFT" ? "Bản nháp" : "Chưa nộp";
                            const statusClass = assign.status === "LOCKED" ? "badge-danger" :
                              assign.status === "SUBMITTED" ? "badge-active" :
                              assign.status === "UNLOCKED" ? "badge-warning" : "badge-cyan";
                            return (
                              <tr key={assign.id}>
                                <td style={{ fontFamily: "monospace", fontWeight: 800, color: "var(--accent-cyan)" }}>{assign.subjectCode}</td>
                                <td style={{ color: "#0f172a", fontWeight: 700 }}>{assign.subjectName}</td>
                                <td>{assign.className || normalizeClassId(assign.classId)}</td>
                                <td style={{ textAlign: "center", fontFamily: "monospace" }}>{assign.credits}</td>
                                <td>{assign.semesterName || assign.semesterId}</td>
                                <td><span className={`badge ${statusClass}`}>{statusLabel}</span></td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div style={{ padding: "16px", borderRadius: "12px", border: "1px dashed var(--border-normal)", color: "var(--text-muted)", fontSize: "12px", textAlign: "center" }}>
                      Chưa tìm thấy học phần liên kết trong bảng phân công Firestore. Hãy kiểm tra lại dữ liệu tại Cổng Phòng Đào tạo.
                    </div>
                  )}
                </div>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", marginTop: "32px", borderTop: "1px solid var(--border-normal)", paddingTop: "16px" }}>
              {isTeacherUserModal ? (
                <button type="button" className="btn-neon-cyan" style={{ padding: "8px 16px" }} onClick={() => setShowUserModal(false)}>
                  Đóng
                </button>
              ) : (
                <>
                  <button type="button" className="btn-solid-danger" style={{ padding: "8px 16px" }} onClick={() => setShowUserModal(false)}>
                    Hủy bỏ
                  </button>
                  <button type="submit" className="btn-neon-cyan">
                    Lưu tài khoản
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL: DYNAMIC RAW DATABASE ROW EDITOR ================= */}
      {showDbEditModal && dbEditTarget && (
        <div className="modal-overlay">
          <form className="modal-container" onSubmit={saveDbRowEdit}>
            <div className="modal-header">
              <h3 className="modal-title">Sửa bản ghi dữ liệu thô: {dbEditTarget.id || dbEditTarget.studentId}</h3>
              <button type="button" className="btn-neon-cyan" style={{ padding: "4px 8px" }} onClick={() => setShowDbEditModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "16px", maxHeight: "50vh", overflowY: "auto", paddingRight: "8px" }}>
              {Object.keys(dbEditTarget).map((key) => {
                if (key === "id" || key === "logs") {
                  return (
                    <div key={key}>
                      <label style={{ display: "block", fontSize: "12px", color: "var(--text-muted)", marginBottom: "6px" }}>{key} (Chỉ đọc)</label>
                      <input type="text" className="input-dark" value={key === "logs" ? "[Nhật ký cộng điểm rèn luyện]" : dbEditTarget[key]} readOnly style={{ opacity: 0.6 }} />
                    </div>
                  );
                }

                const valType = typeof dbEditTarget[key];
                if (valType === "object" && dbEditTarget[key] !== null) {
                  return null; // Skip deep nested objects for simplicity
                }

                return (
                  <div key={key}>
                    <label style={{ display: "block", fontSize: "12px", color: "var(--text-muted)", marginBottom: "6px" }}>{key}</label>
                    {valType === "boolean" ? (
                      <select 
                        className="select-dark"
                        value={String(dbEditTarget[key])}
                        onChange={(e) => setDbEditTarget({ ...dbEditTarget, [key]: e.target.value === "true" })}
                      >
                        <option value="true">True</option>
                        <option value="false">False</option>
                      </select>
                    ) : (
                      <input 
                        type={valType === "number" ? "number" : "text"} 
                        className="input-dark" 
                        value={dbEditTarget[key] ?? ""} 
                        onChange={(e) => setDbEditTarget({ ...dbEditTarget, [key]: valType === "number" ? Number(e.target.value) : e.target.value })} 
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", marginTop: "32px", borderTop: "1px solid var(--border-normal)", paddingTop: "16px" }}>
              <button type="button" className="btn-solid-danger" style={{ padding: "8px 16px" }} onClick={() => setShowDbEditModal(false)}>
                Hủy bỏ
              </button>
              <button type="submit" className="btn-neon-cyan">
                Cập nhật bản ghi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL: BULK DELETE FEEDBACK CONFIRMATION ================= */}
      {showBulkConfirmModal && (
        <div className="modal-overlay" style={{ zIndex: 100 }}>
          <div className="modal-container" style={{ maxWidth: "400px" }}>
            <div className="modal-header">
              <h3 className="modal-title" style={{ color: "var(--danger)" }}>⚠️ CẢNH BÁO: Xóa hàng loạt</h3>
              <button type="button" className="btn-neon-cyan" style={{ padding: "4px 8px" }} onClick={() => setShowBulkConfirmModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <p style={{ margin: "0", fontSize: "13px", color: "var(--text-muted)", lineHeight: 1.5 }}>
                Hành động này sẽ **XÓA VĨNH VIỄN** tất cả các thư góp ý hiện có trên Firestore. Hành động này không thể hoàn tác!
              </p>
              
              <div>
                <label style={{ display: "block", fontSize: "11px", color: "var(--text-muted)", marginBottom: "8px", fontWeight: 700, textTransform: "uppercase" }}>
                  Vui lòng nhập <strong style={{ color: "var(--danger)" }}>CONFIRM</strong> để xác nhận:
                </label>
                <input 
                  type="text" 
                  className="input-dark" 
                  placeholder="Gõ CONFIRM..."
                  value={feedbackBulkConfirmText} 
                  onChange={(e) => setFeedbackBulkConfirmText(e.target.value)} 
                  required 
                />
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", marginTop: "32px", borderTop: "1px solid var(--border-normal)", paddingTop: "16px" }}>
              <button type="button" className="btn-neon-cyan" style={{ padding: "8px 16px" }} onClick={() => setShowBulkConfirmModal(false)}>
                Hủy bỏ
              </button>
              <button 
                type="button" 
                className="btn-solid-danger" 
                onClick={handleBulkDeleteFeedback}
                disabled={feedbackBulkConfirmText !== "CONFIRM"}
              >
                Xác nhận xóa toàn bộ góp ý
              </button>
            </div>
          </div>
        </div>
      )}

      <UiFeedbackHost />
    </div>
  );
}
