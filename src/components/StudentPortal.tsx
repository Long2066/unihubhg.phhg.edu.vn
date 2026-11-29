import React, { useState, useEffect, useMemo } from "react";
import { useUniHub, normalizeClassId, getCachedAvatar, rememberAvatar } from "../state";
import { STUDENT_FIELDS_META, Student, convertGoogleDriveUrlToDirectUrl, SEMESTER_LIST, parseWeekRange, isWeekInScheduleSlot, UserRole, getStudentStartYear, getSemesterStartYear } from "../types";
import { SEED_STUDENTS } from "../data";
import { 
  Award, 
  Calendar, 
  CheckCircle, 
  Clock, 
  FileText, 
  GraduationCap, 
  History, 
  Plus, 
  Upload, 
  Users, 
  X,
  PlusCircle,
  HelpCircle,
  Edit,
  User,
  Lock,
  ChevronRight,
  Sparkles,
  Layers,
  Image as ImageIcon,
  Home,
  Menu,
  MapPin,
  Megaphone,
  Printer,
  QrCode,
  AlertTriangle,
  Download,
  BookOpen,
  ShieldCheck,
  RefreshCw,
  Search,
  Building2,
  ExternalLink,
  Check,
  ArrowRight,
  Globe,
  Construction,
  FileSignature,
  XCircle,
  Send,
  Vote
} from "lucide-react";
import { uploadAvatarHybrid } from "../utils/imageCompressor";
import { formatFacultyName } from "../utils/studentCard";
import { CreditRegistrationStudentView } from "./CreditRegistrationStudentView";
import { SrcApplicationModal } from "./SrcApplicationModal";
import { StudentSelfEvaluationCard } from "./StudentSelfEvaluationCard";
import { notifyToast } from "./UiFeedback";

interface PdfMakeInstance {
  vfs?: Record<string, string>;
  fonts?: Record<string, Record<string, string>>;
  createPdf: (docDefinition: any) => {
    download: (fileName?: string) => void;
    open: () => void;
    print: () => void;
    getBase64: (cb: (data: string) => void) => void;
  };
}

const configurePdfMakeForStudent = async () => {
  const pdfMakeModule = await import("pdfmake/build/pdfmake");
  const vfsFontsModule = await import("pdfmake/build/vfs_fonts");
  const pdfMake = ((pdfMakeModule as any).default || pdfMakeModule) as PdfMakeInstance;
  const vfsSource = (vfsFontsModule as any).default || vfsFontsModule;
  pdfMake.vfs = vfsSource.pdfMake?.vfs || vfsSource.vfs || pdfMake.vfs;
  pdfMake.fonts = {
    Roboto: {
      normal: "Roboto-Regular.ttf",
      bold: "Roboto-Medium.ttf",
      italics: "Roboto-Italic.ttf",
      bolditalics: "Roboto-MediumItalic.ttf"
    }
  };
  return pdfMake;
};

const sanitizePdfFileName = (str: string) => str.replace(/[^a-zA-Z0-9_-]/g, "_");

const downloadStudentTranscriptPdf = async (
  student: Student | null,
  currentUser: any,
  subjectGradeSheets: any[],
  gpa10: string | number,
  gpa4: string | number,
  creditsCount: number,
  academicGrade: string,
  semesterLabel = "Học kỳ hiện tại"
) => {
  if (!student && !currentUser?.targetId) {
    notifyToast("Không tìm thấy thông tin sinh viên để xuất bảng điểm.");
    return;
  }
  const pdfMake = await configurePdfMakeForStudent();
  const studentId = student?.id || currentUser?.targetId || currentUser?.username || "";
  const studentName = student?.name || currentUser?.name || "Sinh viên";
  const classId = student?.classId || "Chưa phân lớp";
  const facultyName = formatFacultyName(student?.facultyInCharge || student?.facultyId) || "Đại học Thái Nguyên";
  const dob = student?.dob || "-";
  const gender = student?.gender || "-";
  const now = new Date();

  // Prepare table rows
  let gradeRows: any[] = [];
  const matchingSheets = (subjectGradeSheets || []).filter((s: any) =>
    s.grades?.some((g: any) => g.studentId === studentId)
  );
  if (matchingSheets.length > 0) {
    gradeRows = matchingSheets.map((sheet, idx) => {
      const match = sheet.grades?.find((g: any) => g.studentId === studentId);
      return [
        { text: String(idx + 1), alignment: "center", fontSize: 9 },
        { text: sheet.subjectCode || "", alignment: "center", bold: true, fontSize: 9 },
        { text: sheet.subjectName || "", bold: true, fontSize: 9 },
        { text: String(sheet.credits || 0), alignment: "center", fontSize: 9 },
        { text: match?.tb10 !== undefined && match?.tb10 !== null ? String(match.tb10) : "-", alignment: "center", bold: true, fontSize: 9 },
        { text: match?.tb4 !== undefined && match?.tb4 !== null ? String(match.tb4) : "-", alignment: "center", bold: true, fontSize: 9 },
        { text: match?.diemChu || "-", alignment: "center", bold: true, color: "#1d4ed8", fontSize: 9 },
        { text: match?.xepLoai || "Đạt", alignment: "center", bold: true, fontSize: 9 }
      ];
    });
  } else {
    gradeRows = [
      [
        { text: "Chưa có dữ liệu điểm học phần trong học kỳ này", colSpan: 8, alignment: "center", italics: true, color: "#64748b", fontSize: 9 },
        {}, {}, {}, {}, {}, {}, {}
      ]
    ];
  }

  const docDefinition: any = {
    pageSize: "A4",
    pageOrientation: "portrait",
    pageMargins: [35, 30, 35, 35],
    defaultStyle: {
      font: "Roboto",
      fontSize: 9,
      color: "#0f172a",
      lineHeight: 1.15
    },
    content: [
      // Letterhead
      { text: "ĐẠI HỌC THÁI NGUYÊN", fontSize: 10, bold: true, alignment: "center", color: "#475569" },
      { text: "PHÂN HIỆU ĐẠI HỌC THÁI NGUYÊN TẠI TỈNH HÀ GIANG", fontSize: 12, bold: true, alignment: "center", color: "#1e3a8a", margin: [0, 2, 0, 0] },
      { text: "PHÒNG ĐÀO TẠO, NCKH & HTQT", fontSize: 9, bold: true, alignment: "center", color: "#64748b", margin: [0, 1, 0, 8] },
      
      {
        canvas: [
          {
            type: "line",
            x1: 150,
            y1: 0,
            x2: 375,
            y2: 0,
            lineWidth: 1,
            lineColor: "#cbd5e1"
          }
        ],
        margin: [0, 0, 0, 10]
      },

      { text: "PHIẾU KẾT QUẢ HỌC TẬP HỌC KỲ", fontSize: 14, bold: true, alignment: "center", color: "#0f172a", margin: [0, 2, 0, 2] },
      { text: semesterLabel, italics: true, fontSize: 9, alignment: "center", color: "#64748b", margin: [0, 0, 0, 14] },

      // Student info grid
      {
        table: {
          widths: ["50%", "50%"],
          body: [
            [
              { text: [{ text: "Họ và tên: " }, { text: studentName.toUpperCase(), bold: true }], border: [false, false, false, false], margin: [0, 2, 0, 2] },
              { text: [{ text: "Mã sinh viên: " }, { text: studentId, bold: true }], border: [false, false, false, false], margin: [0, 2, 0, 2] }
            ],
            [
              { text: [{ text: "Ngày sinh: " }, { text: dob, bold: true }], border: [false, false, false, false], margin: [0, 2, 0, 2] },
              { text: [{ text: "Giới tính: " }, { text: gender, bold: true }], border: [false, false, false, false], margin: [0, 2, 0, 2] }
            ],
            [
              { text: [{ text: "Lớp hành chính: " }, { text: classId, bold: true }], border: [false, false, false, false], margin: [0, 2, 0, 2] },
              { text: [{ text: "Ngành đào tạo: " }, { text: facultyName, bold: true }], border: [false, false, false, false], margin: [0, 2, 0, 2] }
            ]
          ]
        },
        layout: "noBorders",
        margin: [0, 0, 0, 12]
      },

      // Subject table
      {
        table: {
          headerRows: 1,
          widths: [24, 55, "*", 36, 48, 44, 44, 55],
          body: [
            [
              { text: "STT", bold: true, alignment: "center", fillColor: "#f1f5f9", fontSize: 8.5 },
              { text: "MÃ HP", bold: true, alignment: "center", fillColor: "#f1f5f9", fontSize: 8.5 },
              { text: "TÊN HỌC PHẦN", bold: true, fillColor: "#f1f5f9", fontSize: 8.5 },
              { text: "SỐ TC", bold: true, alignment: "center", fillColor: "#f1f5f9", fontSize: 8.5 },
              { text: "TB (10)", bold: true, alignment: "center", fillColor: "#f1f5f9", fontSize: 8.5 },
              { text: "THANG 4", bold: true, alignment: "center", fillColor: "#f1f5f9", fontSize: 8.5 },
              { text: "ĐIỂM CHỮ", bold: true, alignment: "center", fillColor: "#f1f5f9", fontSize: 8.5 },
              { text: "XẾP LOẠI", bold: true, alignment: "center", fillColor: "#f1f5f9", fontSize: 8.5 }
            ],
            ...gradeRows
          ]
        },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => "#cbd5e1",
          vLineColor: () => "#cbd5e1",
          paddingLeft: () => 4,
          paddingRight: () => 4,
          paddingTop: () => 5,
          paddingBottom: () => 5
        },
        margin: [0, 0, 0, 12]
      },

      // Summary Box
      {
        table: {
          widths: ["50%", "50%"],
          body: [
            [
              { text: [{ text: "Điểm trung bình học kỳ (Thang 10): " }, { text: String(gpa10), bold: true }], border: [false, false, false, false] },
              { text: [{ text: "Điểm trung bình học kỳ (Thang 4): " }, { text: String(gpa4), bold: true, color: "#1d4ed8" }], border: [false, false, false, false] }
            ],
            [
              { text: [{ text: "Số tín chỉ đạt trong kỳ: " }, { text: `${creditsCount} TC`, bold: true }], border: [false, false, false, false], margin: [0, 4, 0, 0] },
              { text: [{ text: "Xếp loại học lực: " }, { text: academicGrade, bold: true, color: "#047857" }], border: [false, false, false, false], margin: [0, 4, 0, 0] }
            ]
          ]
        },
        fillColor: "#f8fafc",
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => "#e2e8f0",
          vLineColor: () => "#e2e8f0",
          paddingLeft: () => 8,
          paddingRight: () => 8,
          paddingTop: () => 6,
          paddingBottom: () => 6
        },
        margin: [0, 0, 0, 16]
      },

      // Verification & Signatures
      {
        columns: [
          {
            width: "50%",
            stack: [
              { text: `Mã xác thực: UNIHUB-PHHG-${studentId}`, fontSize: 7.5, color: "#64748b" },
              { text: "Trích xuất tự động từ Hệ thống Quản lý Điểm UniHub HG", fontSize: 7.5, color: "#94a3b8", margin: [0, 2, 0, 0] },
              { text: `Thời gian in: ${now.toLocaleDateString("vi-VN")} ${now.toLocaleTimeString("vi-VN")}`, fontSize: 7.5, color: "#94a3b8", margin: [0, 2, 0, 0] }
            ]
          },
          {
            width: "50%",
            stack: [
              { text: `Hà Giang, ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}`, italic: true, fontSize: 8.5, alignment: "center" },
              { text: "TL. GIÁM ĐỐC", bold: true, fontSize: 9, alignment: "center", margin: [0, 2, 0, 0] },
              { text: "TRƯỞNG PHÒNG ĐÀO TẠO", bold: true, fontSize: 8.5, color: "#475569", alignment: "center" },
              { text: "", margin: [0, 25, 0, 0] },
              { text: "Phòng Đào tạo UniHub HG", bold: true, fontSize: 9, color: "#1e3a8a", alignment: "center", decoration: "underline" }
            ]
          }
        ],
        margin: [0, 8, 0, 0]
      }
    ]
  };

  const fileName = `Phieu_ket_qua_hoc_tap_${sanitizePdfFileName(studentId)}.pdf`;
  pdfMake.createPdf(docDefinition).download(fileName);
};

// Predefined historical semesters
const SEMESTER_HISTORY = [
  {
    id: "HOCKY_1_2026_2027",
    name: "Học kỳ I - 2026-2027",
    status: "Đang diễn ra",
    isCurrent: true,
  },
  {
    id: "HOCKY_2_2025_2026",
    name: "Học kỳ II - 2025-2026",
    status: "Đã chốt sổ",
    isCurrent: false,
    gpa: 3.42,
    learningStatus: "Bình thường",
    creditsEarned: 18,
    totalPoints: 68,
    grade: "KHÁ",
    studyPoints: 18,
    violationPoints: 25,
    extracurricularPoints: 15,
    communityPoints: 10,
    achievementPoints: 0,
    logs: [
      { criteriaId: "TC1.2", points: 18, reason: "Phòng Đào tạo: GPA đạt 3.42", source: "ĐÀO TẠO", timestamp: "2026-05-19" },
      { criteriaId: "TC2.0", points: 25, reason: "Không ghi nhận vi phạm kỷ luật nội quy", source: "ĐÀO TẠO", timestamp: "2026-05-19" },
      { criteriaId: "TC3.3", points: 10, reason: "Là thành viên chính thức CLB Sáng tạo Công nghệ UniTech", source: "CLB_ATTENDANCE", timestamp: "2026-05-10" },
      { criteriaId: "TC3.1", points: 5, reason: "Đã tham gia Hackathon Sáng Tạo Trẻ UniHub 2026", source: "CLB_ATTENDANCE", timestamp: "2026-05-12" },
      { criteriaId: "TC4.1", points: 10, reason: "Tham gia Hiến máu tình nguyện Giọt hồng biên cương 2026", source: "CLB_ATTENDANCE", timestamp: "2026-04-18" }
    ]
  },
  {
    id: "HOCKY_1_2025_2026",
    name: "Học kỳ I - 2025-2026",
    status: "Đã chốt sổ",
    isCurrent: false,
    gpa: 3.55,
    learningStatus: "Bình thường",
    creditsEarned: 18,
    totalPoints: 82,
    grade: "TỐT",
    studyPoints: 18,
    violationPoints: 25,
    extracurricularPoints: 24,
    communityPoints: 10,
    achievementPoints: 5,
    logs: [
      { criteriaId: "TC1", points: 18, reason: "Phòng Đào tạo: Học lực giỏi GPA đạt 3.55", source: "ĐÀO TẠO", timestamp: "2026-01-10" },
      { criteriaId: "TC2", points: 25, reason: "Báo cáo nề nếp: Không vi phạm kỷ luật nội quy", source: "ĐÀO TẠO", timestamp: "2026-01-10" },
      { criteriaId: "TC3", points: 24, reason: "Ban chấp hành Đoàn: Tham gia đầy đủ các hoạt động chính trị xã hội", source: "CLB_ATTENDANCE", timestamp: "2025-12-15" },
      { criteriaId: "TC4", points: 10, reason: "Duyệt minh chứng ngoại lệ: Sự kiện Đông xuân tình nguyện Biên cương", source: "MINH_CHỨNG", timestamp: "2025-12-28" },
      { criteriaId: "TC5", points: 5, reason: "Ban cán sự lớp xác nhận: Đóng góp xuất sắc trong nề nếp lớp học kỳ", source: "BCS_DUYỆT", timestamp: "2026-01-05" }
    ]
  },
  {
    id: "HOCKY_2_2024_2025",
    name: "Học kỳ II - 2024-2025",
    status: "Đã chốt sổ",
    isCurrent: false,
    gpa: 3.24,
    learningStatus: "Bình thường",
    creditsEarned: 16,
    totalPoints: 77,
    grade: "KHÁ",
    studyPoints: 15,
    violationPoints: 25,
    extracurricularPoints: 22,
    communityPoints: 10,
    achievementPoints: 5,
    logs: [
      { criteriaId: "TC1", points: 15, reason: "Phòng Đào tạo: Học lực khá GPA đạt 3.24", source: "ĐÀO TẠO", timestamp: "2025-06-20" },
      { criteriaId: "TC2", points: 25, reason: "Báo cáo nề nếp: Nghiêm túc chấp hành nội quy giảng đường", source: "ĐÀO TẠO", timestamp: "2025-06-20" },
      { criteriaId: "TC3", points: 22, reason: "Ban chấp hành Đoàn: Tham gia Văn nghệ chào mừng 26/03", source: "CLB_ATTENDANCE", timestamp: "2025-05-18" },
      { criteriaId: "TC4", points: 10, reason: "Ban chấp hành Đoàn: Hoạt động Ngày Chủ nhật xanh bảo vệ dòng sông", source: "MINH_CHỨNG", timestamp: "2025-05-20" },
      { criteriaId: "TC5", points: 5, reason: "GVCN duyệt: Đạt gương sinh viên vượt khó giúp bạn học tập", source: "BCS_DUYỆT", timestamp: "2025-06-02" }
    ]
  },
  {
    id: "HOCKY_1_2024_2025",
    name: "Học kỳ I - 2024-2025",
    status: "Đã chốt sổ",
    isCurrent: false,
    gpa: 2.98,
    learningStatus: "Bình thường",
    creditsEarned: 19,
    totalPoints: 72,
    grade: "KHÁ",
    studyPoints: 15,
    violationPoints: 25,
    extracurricularPoints: 15,
    communityPoints: 12,
    achievementPoints: 5,
    logs: [
      { criteriaId: "TC1", points: 15, reason: "Phòng Đào tạo: Học lực khá GPA đạt 2.98", source: "ĐÀO TẠO", timestamp: "2025-01-15" },
      { criteriaId: "TC2", points: 25, reason: "Báo cáo nề nếp: Giữ gìn chuẩn mực phong cách sinh viên sư phạm", source: "ĐÀO TẠO", timestamp: "2025-01-15" },
      { criteriaId: "TC3", points: 15, reason: "Ban chủ nhiệm CLB: Hoạt động rèn luyện thể chất dã ngoại", source: "CLB_ATTENDANCE", timestamp: "2024-11-20" },
      { criteriaId: "TC4", points: 12, reason: "GVCN chốt: Quyên góp từ thiện ủng hộ gia đình bão lũ", source: "MINH_CHỨNG", timestamp: "2024-12-05" },
      { criteriaId: "TC5", points: 5, reason: "GVCN chốt: Có đóng góp tốt bảo vệ trật tự an toàn ký túc xá", source: "BCS_DUYỆT", timestamp: "2025-01-08" }
    ]
  },
  {
    id: "HOCKY_2_2023_2024",
    name: "Học kỳ II - 2023-2024",
    status: "Đã chốt sổ",
    isCurrent: false,
    gpa: 3.10,
    learningStatus: "Bình thường",
    creditsEarned: 17,
    totalPoints: 75,
    grade: "KHÁ",
    studyPoints: 15,
    violationPoints: 25,
    extracurricularPoints: 20,
    communityPoints: 10,
    achievementPoints: 5,
    logs: []
  },
  {
    id: "HOCKY_1_2023_2024",
    name: "Học kỳ I - 2023-2024",
    status: "Đã chốt sổ",
    isCurrent: false,
    gpa: 3.00,
    learningStatus: "Bình thường",
    creditsEarned: 18,
    totalPoints: 70,
    grade: "KHÁ",
    studyPoints: 15,
    violationPoints: 25,
    extracurricularPoints: 15,
    communityPoints: 10,
    achievementPoints: 5,
    logs: []
  }
];

export const StudentPortal: React.FC = () => {
  const { 
    currentUser, 
    period, 
    results, 
    activities, 
    attendance, 
    evidence, 
    registerForActivity, 
    submitEvidence, 
    organizations, 
    members, 
    joinOrganizationRequest,
    students,
    criteria,
    updateStudentProfile,
    announcements,
    updateMemberDetails,
    activePortletTab,
    setActivePortletTab,
    selectedSemesterId,
    setSelectedSemesterId,
    subjectGradeSheets,
    submitGradeAppeal,
    gradeAppeals,
    schedules,
    registrationPeriods,
    allSemesters,
    classCongresses,
    submitStudentSelfScore
  } = useUniHub();

  const [appealModalSubject, setAppealModalSubject] = useState<{ code: string; name: string; grade: string } | null>(null);
  const [appealReason, setAppealReason] = useState<string>("");
  const [appealSuccessMsg, setAppealSuccessMsg] = useState<string>("");
  const [showTranscriptModal, setShowTranscriptModal] = useState<boolean>(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);

  const activeTab = (activePortletTab as "TRANG_CHU" | "DIEM" | "DANG_KY_TIN_CHI" | "HOATDONG" | "CLB" | "MINHCHUNG" | "THOI_KHOA_BIEU") || "TRANG_CHU";
  const setActiveTab = (tab: "TRANG_CHU" | "DIEM" | "DANG_KY_TIN_CHI" | "HOATDONG" | "CLB" | "MINHCHUNG" | "THOI_KHOA_BIEU") => {
    setActivePortletTab(tab);
  };

  const openCreditPeriod = useMemo(() => {
    return registrationPeriods?.find(p => p.status === "OPEN") || null;
  }, [registrationPeriods]);

  const sObj = useMemo(() => {
    const seed = SEED_STUDENTS.find(s => 
      (currentUser?.targetId && s.id.toLowerCase() === currentUser.targetId.toLowerCase()) ||
      (currentUser?.username && (s.id.toLowerCase() === currentUser.username.toLowerCase() || (s as any).code?.toLowerCase() === currentUser.username.toLowerCase())) ||
      (currentUser?.email && s.email && s.email.toLowerCase() === currentUser.email.toLowerCase())
    );
    const found = students?.find(s => 
      (currentUser?.targetId && s.id.toLowerCase() === currentUser.targetId.toLowerCase()) ||
      (currentUser?.username && (s.id.toLowerCase() === currentUser.username.toLowerCase() || (s.email && s.email.toLowerCase() === currentUser.username.toLowerCase()))) ||
      (currentUser?.email && s.email && s.email.toLowerCase() === currentUser.email.toLowerCase())
    );
    if (!found && !seed) {
      if (currentUser?.role === UserRole.STUDENT || (currentUser?.role as any) === "STUDENT") {
        const fallbackTargetId = currentUser?.targetId || currentUser?.username || "";
        const localAvatar = getCachedAvatar(fallbackTargetId, currentUser?.targetId, currentUser?.username, currentUser?.id, currentUser?.email);
        return {
          id: fallbackTargetId,
          name: currentUser.name || "Sinh viên",
          email: currentUser.email || "",
          classId: (currentUser as any)?.classId || "Chưa phân lớp",
          facultyId: (currentUser as any)?.facultyId || "K-GDTH",
          avatar: currentUser.avatar || localAvatar || undefined,
          gpa: 0,
          creditsEarned: 0,
          learningWarning: false,
          learningStatus: "Bình thường"
        } as Student;
      }
      return undefined;
    }
    const base = {
      ...(seed || {}),
      ...(found || {})
    };
    const targetId = base.id || currentUser?.targetId || currentUser?.username || "";
    const localAvatar = getCachedAvatar(targetId, currentUser?.targetId, currentUser?.username, currentUser?.id, currentUser?.email);
    const avatar = base.avatar || currentUser?.avatar || localAvatar || undefined;
    if (avatar) rememberAvatar(avatar, targetId, currentUser?.targetId, currentUser?.username, currentUser?.id, currentUser?.email);
    return {
      ...base,
      avatar
    };
  }, [students, currentUser]);

  const studentId = sObj?.id || currentUser?.targetId || (currentUser?.role === "STUDENT" ? currentUser?.username : "") || "";

  const myClassCongress = useMemo(() => {
    if (!currentUser) return null;
    const studentClass = sObj?.classId || (currentUser as any)?.classId || currentUser?.classSecretaryForClassId || "";
    if (!studentClass) return null;
    const normClass = normalizeClassId(studentClass);
    return classCongresses?.find(c => normalizeClassId(c.classId) === normClass) || null;
  }, [currentUser, classCongresses, sObj]);

  const normalizeStudentKey = (value?: string | null) => (value || "").trim().toLowerCase();
  const studentIdentityKeys = useMemo(() => {
    const rawKeys = [
      studentId,
      sObj?.id,
      (sObj as any)?.code,
      sObj?.email,
      currentUser?.targetId,
      currentUser?.username,
      currentUser?.id,
      currentUser?.email,
    ];
    return new Set(rawKeys.map(normalizeStudentKey).filter(Boolean));
  }, [studentId, sObj, currentUser]);

  const isStudentClassSecretary = useMemo(() => {
    if (!currentUser) return false;
    const secClass = currentUser.classSecretaryForClassId ? normalizeClassId(currentUser.classSecretaryForClassId) : "";
    const normClass = myClassCongress ? normalizeClassId(myClassCongress.classId) : "";
    const secId = normalizeStudentKey(myClassCongress?.secretaryStudentId);
    const isDirectMatch = Boolean(
      (secClass && normClass && secClass === normClass) ||
      (secId && studentIdentityKeys.has(secId))
    );
    if (isDirectMatch) return true;

    // Kiểm tra trên toàn bộ danh sách đại hội nếu sinh viên được phân công làm Bí thư
    return (classCongresses || []).some(cc => {
      const s = normalizeStudentKey(cc.secretaryStudentId);
      return Boolean(s && studentIdentityKeys.has(s));
    });
  }, [currentUser, myClassCongress, studentIdentityKeys, classCongresses]);
  const isCurrentStudentMember = (m: { studentId?: string }) => {
    const key = normalizeStudentKey(m.studentId);
    return Boolean(key && studentIdentityKeys.has(key));
  };

  const isDoanBCH = members.some(m => 
    isCurrentStudentMember(m) && 
    m.orgId === "DOANTN" && 
    m.status === "ACTIVE" && 
    ["BAN CHẤP HÀNH", "ỦY VIÊN", "CHỦ NHIỆM"].includes(m.role)
  );
  const isHoiBCH = members.some(m => 
    isCurrentStudentMember(m) && 
    m.orgId === "HOISV" && 
    m.status === "ACTIVE" && 
    ["BAN CHẤP HÀNH", "ỦY VIÊN", "CHỦ NHIỆM"].includes(m.role)
  );

  const statusColors = (status: string) => {
    switch (status) {
      case "APPROVED": return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "REJECTED": return "bg-rose-50 text-rose-700 border-rose-200";
      default: return "bg-amber-50 text-amber-700 border-amber-200";
    }
  };
  
  // States
  const [isNavCollapsed, setIsNavCollapsed] = useState(true);
  const [expandedCriteria, setExpandedCriteria] = useState<string | null>(null);
  const [activityMilestone, setActivityMilestone] = useState<"ALL" | "WEEK" | "MONTH" | "TERM">("ALL");
  
  // Club detailed popup states
  const [selectedClubIdDetail, setSelectedClubIdDetail] = useState<string | null>(null);
  const [profileAttachmentInput, setProfileAttachmentInput] = useState("");
  const [clubWorkspaceTab, setClubWorkspaceTab] = useState<"FEED" | "ACTIVITIES" | "MEMBERS" | "ATTACHMENT">("FEED");
  const [clubSearchTerm, setClubSearchTerm] = useState("");
  
  // Club registration Form States
  const [applyName, setApplyName] = useState("");
  const [applyGender, setApplyGender] = useState("Nam");
  const [applyDob, setApplyDob] = useState("");
  const [applyEthnicity, setApplyEthnicity] = useState("Kinh");
  const [applyPhone, setApplyPhone] = useState("");
  const [applyEmail, setApplyEmail] = useState("");
  const [applyPermanentAddress, setApplyPermanentAddress] = useState("");
  const [applyTemporaryAddress, setApplyTemporaryAddress] = useState("");
  const [applyMajor, setApplyMajor] = useState("Công nghệ thông tin");
  const [applyAttachmentUrl, setApplyAttachmentUrl] = useState("");
  const [isApplyingClub, setIsApplyingClub] = useState(false);
  const [showSrcModal, setShowSrcModal] = useState(false);
  const [srcModalMode, setSrcModalMode] = useState<"APPLY" | "VIEW_STUDENT">("APPLY");

  // Sync club registration defaults when active club details open
  useEffect(() => {
    if (selectedClubIdDetail) {
      setApplyName(currentUser?.name || sObj?.name || "");
      setApplyEmail(currentUser?.email || sObj?.email || "");
      // Defaults and resets
      setApplyGender("Nam");
      setApplyDob("2006-01-01");
      setApplyEthnicity("Kinh");
      setApplyPhone("");
      setApplyPermanentAddress("");
      setApplyTemporaryAddress("");
      setApplyMajor("Công nghệ thông tin");
      setApplyAttachmentUrl("");
      setIsApplyingClub(false);
    }
  }, [sObj, selectedClubIdDetail, currentUser]);

  const validateClubApplicationContact = (phone: string, email: string) => {
    const phoneRegex = /^[0-9+() -]{8,15}$/;
    if (!phoneRegex.test(phone.trim())) {
      notifyToast("Số điện thoại không hợp lệ (8 - 15 ký tự số)!");
      return false;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim()) || !emailRegex.test(applyEmail.trim())) {
      notifyToast("Email không đúng định dạng!");
      return false;
    }
    return true;
  };
  
  // Profiling Edit Dialog Modal
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [editName, setEditName] = useState("");
  const [editAvatar, setEditAvatar] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [profileSuccessMsg, setProfileSuccessMsg] = useState("");
  const [profileFields, setProfileFields] = useState<Partial<any>>({});
  const [activeProfileTab, setActiveProfileTab] = useState<"personal" | "family" | "education" | "account">("personal");
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  // Modal State for Evidence Upload
  const [showEvModal, setShowEvModal] = useState(false);
  const [evActivity, setEvActivity] = useState("");
  const [evCriteriaId, setEvCriteriaId] = useState("TC4.1");
  const [evPoints, setEvPoints] = useState(10);
  const [evDesc, setEvDesc] = useState("");
  const [evFile, setEvFile] = useState<File | null>(null);
  const [evFileMockUrl, setEvFileMockUrl] = useState("giay_xac_nhan.jpg");

  // Feed filters for CLB Announcements and Activities on Student Dashboard
  const [clubFeedTab, setClubFeedTab] = useState<"ALL" | "ANNOUNCEMENTS" | "ACTIVITIES">("ALL");
  const [onlyMyClubsFilter, setOnlyMyClubsFilter] = useState(false);
  const [selectedStudentScheduleClass, setSelectedStudentScheduleClass] = useState("");
  const [selectedStudentScheduleSemesterId, setSelectedStudentScheduleSemesterId] = useState(period?.id || "HOCKY_1_2026_2027");
  const [selectedStudentScheduleWeek, setSelectedStudentScheduleWeek] = useState(0);
  const [announcementKeyword, setAnnouncementKeyword] = useState("");

  // States for professional activity news board ticker & carousel
  const [currentSlide, setCurrentSlide] = useState(0);
  const [currentTicker, setCurrentTicker] = useState(0);

  // Sync profile editing states
  useEffect(() => {
    if (currentUser && !showProfileModal) {
      const persistentAvatar = sObj?.avatar || currentUser.avatar || getCachedAvatar(studentId, currentUser.targetId, currentUser.username, currentUser.id, currentUser.email) || `https://api.dicebear.com/7.x/avataaars/svg?seed=${currentUser.username}`;
      setEditName(currentUser.name || sObj?.name || "");
      setEditAvatar(persistentAvatar);
      setEditPassword("");
      
      const fields: Partial<any> = {};
      STUDENT_FIELDS_META.forEach(f => {
        let val = (sObj as any)?.[f.key];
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
  }, [currentUser, sObj, showProfileModal]);

  // Handle profile edit save
  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) {
      notifyToast("Họ và tên không được để trống!");
      return;
    }
    updateStudentProfile(studentId, editName, editAvatar, editPassword, profileFields);
    setProfileSuccessMsg("Đã cập nhật thông tin thành viên và mật khẩu thành công!");
    setTimeout(() => {
      setProfileSuccessMsg("");
      setShowProfileModal(false);
    }, 1500);
  };

  // Find dynamic criteria
  const getCriteriaDetail = (cid: string, defaultName: string, defaultDesc: string, defaultMax: number) => {
    const found = criteria.find(c => c.id === cid);
    return {
      categoryName: found ? found.category : defaultName,
      description: found ? found.description : defaultDesc,
      maxScore: found ? found.maxScore : defaultMax
    };
  };

  const tc1 = getCriteriaDetail("TC1", "1. Ý thức học tập", "GPA, đăng ký tín chỉ và cảnh báo từ phòng đào tạo", 20);
  const tc2 = getCriteriaDetail("TC2", "2. Ý thức chấp hành nội quy", "Chấp hành quy chế thi, tham gia Bảo hiểm y tế bắt buộc, kỷ luật giảng đường", 25);
  const tc3 = getCriteriaDetail("TC3", "3. Hoạt động chính trị, xã hội, CLB", "Sinh hoạt Đoàn-Hội, hiến máu, tham gia chiến dịch tình nguyện", 30);
  const tc4 = getCriteriaDetail("TC4", "4. Ý thức công dân, cộng đồng", "Phong trào tự quản, hiến máu, địa bàn dân cư hỗ trợ", 15);
  const tc5 = getCriteriaDetail("TC5", "5. Chức vụ, thành tích, khen thưởng đặc biệt", "Ban Cán sự lớp, BCH Đoàn - Hội, giấy khen cấp huyện, tỉnh trở lên", 10);

  const exceptionRules = criteria.flatMap(c => 
    c.rules.filter(r => r.type === "EXCEPTION").map(r => ({
      criteriaId: r.id,
      categoryName: c.category,
      name: r.name,
      points: r.points
    }))
  );

  const myAttendance = attendance.filter(a => a.studentId?.toLowerCase() === studentId?.toLowerCase());
  const myEvidence = evidence.filter(e => e.studentId === studentId);
  const myOrganizations = members.filter(isCurrentStudentMember);
  const getMembershipForOrg = (orgId: string) => {
    const statusRank = { ACTIVE: 0, PENDING: 1, INACTIVE: 2 } as const;
    return myOrganizations
      .filter(m => (m.orgId || "").trim().toUpperCase() === (orgId || "").trim().toUpperCase())
      .sort((a, b) => statusRank[a.status] - statusRank[b.status])[0];
  };

  const studentStartYear = useMemo(() => getStudentStartYear(sObj), [sObj]);
  const availableSemesters = useMemo(() => {
    return SEMESTER_HISTORY.filter(sem => getSemesterStartYear(sem.id) >= studentStartYear);
  }, [studentStartYear]);

  const availableScheduleSemesters = useMemo(() => {
    return allSemesters.filter(sem => getSemesterStartYear(sem.academicYear || sem.id) >= studentStartYear);
  }, [allSemesters, studentStartYear]);

  // Determine current or historic semester selection
  const isSelectedCurrent = selectedSemesterId === (period?.id || "HOCKY_1_2026_2027");
  const historicSem = SEMESTER_HISTORY.find(h => h.id === selectedSemesterId);

  // Auto-correct semester if currently selected semester is before admission year
  useEffect(() => {
    if (selectedSemesterId) {
      const semYear = getSemesterStartYear(selectedSemesterId);
      if (semYear < studentStartYear) {
        setSelectedSemesterId(period?.id || "HOCKY_1_2026_2027");
      }
    }
  }, [selectedSemesterId, studentStartYear, period?.id, setSelectedSemesterId]);

  // Compute live academic data
  const liveGpa = sObj?.gpa ?? 0;
  const currentGpa = isSelectedCurrent ? liveGpa : (historicSem?.gpa ?? 0);
  const currentLearningStatus = isSelectedCurrent ? (sObj?.learningStatus || "Bình thường") : (historicSem?.learningStatus || "Bình thường");
  const currentCreditsEarned = isSelectedCurrent ? (sObj?.creditsEarned || 0) : (historicSem?.creditsEarned || 0);

  const getAcademicClassification = (gpa: number) => {
    if (gpa >= 3.6) return { label: "XUẤT SẮC", bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200" };
    if (gpa >= 3.2) return { label: "GIỎI", bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200" };
    if (gpa >= 2.5) return { label: "KHÁ", bg: "bg-purple-50", text: "text-purple-700", border: "border-purple-200" };
    if (gpa >= 2.0) return { label: "TRUNG BÌNH", bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200" };
    return { label: "YẾU / KÉM", bg: "bg-rose-50", text: "text-rose-700", border: "border-rose-200" };
  };

  const academicMeta = getAcademicClassification(currentGpa);

  const studentGradeRows = useMemo(() => {
    return subjectGradeSheets
      .map(sheet => {
        const match = sheet.grades?.find(g => g.studentId === studentId);
        if (!match) return null;
        return { sheet, match };
      })
      .filter((item): item is { sheet: typeof subjectGradeSheets[0]; match: any } => item !== null);
  }, [subjectGradeSheets, studentId]);

  const transcriptCredits = useMemo(() => {
    const sum = studentGradeRows.reduce((acc, curr) => acc + (Number(curr.sheet.credits) || 0), 0);
    return sum > 0 ? sum : (sObj?.creditsEarned || 0);
  }, [studentGradeRows, sObj?.creditsEarned]);

  const transcriptGpa10 = useMemo(() => {
    if (sObj?.gpa10 !== undefined && sObj?.gpa10 !== null) return sObj.gpa10.toFixed(2);
    if (sObj?.gpa !== undefined && sObj?.gpa !== null) return (sObj.gpa * 2.5).toFixed(2);
    return "0.00";
  }, [sObj?.gpa10, sObj?.gpa]);

  const transcriptGpa4 = useMemo(() => {
    if (sObj?.gpa !== undefined && sObj?.gpa !== null) return sObj.gpa.toFixed(2);
    return "0.00";
  }, [sObj?.gpa]);

  const transcriptClassification = sObj?.academicGrade || academicMeta.label || "Chưa xếp loại";

  // Compute live conduct data
  const liveResult = results.find(r => r.studentId === studentId && (r.periodId === (period?.id || "HOCKY_1_2026_2027") || !r.periodId)) || results.find(r => r.studentId === studentId);
  const currentConductPoints = isSelectedCurrent ? (liveResult?.totalPoints ?? 0) : (historicSem?.totalPoints ?? 0);
  const currentConductStatus = isSelectedCurrent ? (liveResult?.status || "AUTO") : "LOCKED";

  const getConductClassification = (points: number) => {
    if (points >= 90) return { text: "text-emerald-700", bg: "bg-emerald-50", border: "border-emerald-200", label: "XUẤT SẮC" };
    if (points >= 80) return { text: "text-blue-700", bg: "bg-blue-50", border: "border-blue-200", label: "TỐT" };
    if (points >= 65) return { text: "text-purple-700", bg: "bg-purple-50", border: "border-purple-200", label: "KHÁ" };
    if (points >= 50) return { text: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200", label: "TRUNG BÌNH" };
    if (points >= 35) return { text: "text-rose-700", bg: "bg-rose-50", border: "border-rose-200", label: "YẾU" };
    return { text: "text-rose-800", bg: "bg-rose-50", border: "border-rose-200", label: "KÉM" };
  };

  const conductMeta = getConductClassification(currentConductPoints);

  // Retrieve current or historic breakdown
  const studyPoints = isSelectedCurrent ? (liveResult?.studyPoints ?? 0) : (historicSem?.studyPoints ?? 0);
  const violationPoints = isSelectedCurrent ? (liveResult?.violationPoints ?? 0) : (historicSem?.violationPoints ?? 0);
  const extracurricularPoints = isSelectedCurrent ? (liveResult?.extracurricularPoints ?? 0) : (historicSem?.extracurricularPoints ?? 0);
  const communityPoints = isSelectedCurrent ? (liveResult?.communityPoints ?? 0) : (historicSem?.communityPoints ?? 0);
  const achievementPoints = isSelectedCurrent ? (liveResult?.achievementPoints ?? 0) : (historicSem?.achievementPoints ?? 0);

  const displayLogs = isSelectedCurrent ? (liveResult?.logs || []) : (historicSem?.logs || []);

  // Filter activities by weekly/monthly/semester milestones
  const filterByMilestone = (act: typeof activities[number]) => {
    if (activityMilestone === "ALL") return true;
    
    // Check if the date can be parsed
    const actDateObj = new Date(act.dateTime.substring(0, 10));
    const now = new Date();
    
    if (!isNaN(actDateObj.getTime())) {
      const diffTime = Math.abs(now.getTime() - actDateObj.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      if (activityMilestone === "WEEK") {
        return diffDays <= 7 || act.title.toLowerCase().includes("hội thảo") || act.title.toLowerCase().includes("tuần");
      }
      if (activityMilestone === "MONTH") {
        return diffDays <= 30 || act.title.toLowerCase().includes("nghị quyết") || act.title.toLowerCase().includes("tháng") || act.title.toLowerCase().includes("ngày hội");
      }
      if (activityMilestone === "TERM") {
        return diffDays <= 120;
      }
    } else {
      // Fallback if not valid ISO/Date structure
      if (activityMilestone === "WEEK") {
        return act.id === "ACT_03" || act.title.toLowerCase().includes("hội thảo") || act.title.toLowerCase().includes("tuần");
      }
      if (activityMilestone === "MONTH") {
        return act.id === "ACT_04" || act.title.toLowerCase().includes("nghị quyết") || act.title.toLowerCase().includes("tháng") || act.title.toLowerCase().includes("ngày hội");
      }
      if (activityMilestone === "TERM") {
        return act.id !== "ACT_03" && act.id !== "ACT_04" && !act.title.toLowerCase().includes("hội thảo") && !act.title.toLowerCase().includes("nghị quyết");
      }
    }
    return true;
  };

  // Hoạt động công khai toàn trường: Đoàn - Hội hoặc sự kiện có cộng điểm rèn luyện
  const publicActivities = useMemo(() => {
    return (activities || []).filter(act => {
      const isDoanHoiSpecial = act.orgId === "DOANTN" || act.orgId === "HOISV" || act.orgId === "DOAN_HOI" || act.orgId === "PHANHIEU" || act.orgId === "TRUONG";
      const org = organizations.find(o => (o.id || "").trim().toUpperCase() === (act.orgId || "").trim().toUpperCase());
      const isDoanHoi = isDoanHoiSpecial || org?.type === "DOAN" || org?.type === "HOI";
      return isDoanHoi || (act.points && act.points > 0);
    });
  }, [activities, organizations]);

  // Only display Clubs ("Mục 'CLB / Hội của tôi' chỉ để mỗi 'Câu lạc bộ'")
  const filteredClubs = organizations.filter(o => o.type === "CLB");

  // Handle evidence form submission
  const handleSubmission = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evActivity.trim() || !evDesc.trim()) {
      notifyToast("Vui lòng điền đầy đủ tên hoạt động và mô tả chính xác!");
      return;
    }
    
    submitEvidence({
      studentId,
      studentName: currentUser?.name || sObj?.name || "Sinh viên",
      classId: normalizeClassId(sObj?.classId || ""),
      criteriaId: evCriteriaId,
      activityName: evActivity,
      description: evDesc,
      pointsRequested: Number(evPoints),
      proofUrl: evFileMockUrl
    });

    // Reset forms
    setEvActivity("");
    setEvDesc("");
    setShowEvModal(false);
  };

  const renderProfileBanner = () => {
    return (
      <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm ring-1 ring-slate-900/5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-all">
        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
          {sObj?.avatar ? (
            <img 
              referrerPolicy="no-referrer"
              src={sObj.avatar} 
              alt={currentUser?.name} 
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover ring-1 ring-slate-900/10 shadow-2xs shrink-0" 
            />
          ) : (
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-indigo-500 to-indigo-600 flex items-center justify-center text-white text-base font-bold shadow-2xs uppercase shrink-0">
              {(currentUser?.name || "SV").substring(0, 2)}
            </div>
          )}
          
          <div className="space-y-1 min-w-0 text-left">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight tracking-tight truncate">
                {currentUser?.name}
              </h2>
              <span className="font-mono text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md shrink-0">
                MSSV: {studentId}
              </span>
              {isDoanBCH && (
                <span className="text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200/60 px-2.5 py-0.5 rounded-full shrink-0 flex items-center gap-1">
                  ★ BCH Đoàn Phân hiệu
                </span>
              )}
              {isHoiBCH && (
                <span className="text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/60 px-2.5 py-0.5 rounded-full shrink-0 flex items-center gap-1">
                  ★ BCH Hội Phân hiệu
                </span>
              )}
            </div>
            
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 font-medium">
              <span>Lớp quản lý: <strong className="font-semibold text-slate-800">{sObj?.classId || "Chưa phân lớp"}</strong></span>
              <input type="hidden" value={sObj?.classId || "Chưa phân lớp"} readOnly />
              <span className="text-slate-300">•</span>
              <span>Khoa đào tạo: <strong className="font-semibold text-slate-800">{formatFacultyName(sObj?.facultyInCharge || sObj?.facultyId) || "Chưa xác định"}</strong></span>
            </div>
          </div>
        </div>

        {/* Dynamic Semester Selector, Status and Actions */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-2 rounded-xl ring-1 ring-slate-900/5 hover:ring-slate-900/10 transition-all min-h-[44px]">
            <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="text-xs font-medium text-slate-500">Học kỳ:</span>
            <select
              value={selectedSemesterId}
              onChange={(e) => setSelectedSemesterId(e.target.value)}
              className="bg-transparent border-0 text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer pr-1"
            >
              {availableSemesters.map(sem => (
                <option key={sem.id} value={sem.id} className="text-slate-800 text-xs font-medium">
                  {sem.name} {sem.id === (period?.id || "HOCKY_1_2026_2027") ? " (Hiện tại)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className={`px-3 py-2 rounded-xl ring-1 text-xs font-medium flex items-center gap-1.5 min-h-[44px] ${
            currentConductStatus === "LOCKED" 
              ? "bg-rose-50 text-rose-700 ring-rose-600/15" 
              : "bg-emerald-50 text-emerald-700 ring-emerald-600/15"
          }`}>
            <span className={`w-2 h-2 rounded-full ${currentConductStatus === "LOCKED" ? "bg-rose-500" : "bg-emerald-500 animate-pulse"}`}></span>
            <span>{currentConductStatus === "LOCKED" ? "Đã Chốt Sổ Kỳ" : "Tạm tính tự động"}</span>
          </div>

          <button 
            type="button"
            onClick={() => setShowProfileModal(true)}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 active:scale-[0.98] shadow-2xs transition-all min-h-[44px] cursor-pointer"
          >
            <Edit className="w-3.5 h-3.5 text-slate-500" />
            <span>Sửa hồ sơ / Đổi MK</span>
          </button>
        </div>
      </div>
    );
  };

  const renderDashboardOverviewCards = () => {
    const pendingEvidenceCount = myEvidence.filter(e => e.status === "PENDING").length;
    const approvedEvidenceCount = myEvidence.filter(e => e.status === "APPROVED").length;

    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 text-left">
        {/* Card 1: Điểm Rèn Luyện */}
        <div className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-slate-900/5 hover:shadow-md transition-all flex flex-col justify-between group">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Rèn Luyện Học Kỳ
              </span>
              <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 group-hover:scale-105 transition-transform">
                <Award className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {currentConductPoints}
              </span>
              <span className={`inline-flex items-center text-xs font-semibold px-2 py-0.5 rounded-full ${conductMeta.bg} ${conductMeta.text}`}>
                {conductMeta.label}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-2 font-medium">
              {currentConductStatus === "LOCKED" ? "Sổ điểm đã chốt kỳ" : "Hệ thống tự động liên thông"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("DIEM")}
            className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer min-h-[44px]"
          >
            <span>Xem bảng đánh giá</span>
            <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>

        {/* Card 2: Điểm Học Tập & Tín Chỉ */}
        <div className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-slate-900/5 hover:shadow-md transition-all flex flex-col justify-between group">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Học Tập & Tín Chỉ
              </span>
              <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 group-hover:scale-105 transition-transform">
                <GraduationCap className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {transcriptGpa4}
              </span>
              <span className="inline-flex items-center text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
                {transcriptClassification}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-2 font-medium">
              Tích lũy: <strong className="text-slate-700 font-semibold">{transcriptCredits} TC</strong> (Thang 10: {transcriptGpa10})
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("DIEM")}
            className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer min-h-[44px]"
          >
            <span>Bảng điểm chi tiết</span>
            <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>

        {/* Card 3: Minh Chứng Điểm */}
        <div className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-slate-900/5 hover:shadow-md transition-all flex flex-col justify-between group">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Minh Chứng Rèn Luyện
              </span>
              <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 group-hover:scale-105 transition-transform">
                <FileText className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {myEvidence.length}
              </span>
              <span className={`inline-flex items-center text-xs font-semibold px-2 py-0.5 rounded-full ${
                pendingEvidenceCount > 0 ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"
              }`}>
                {pendingEvidenceCount > 0 ? `${pendingEvidenceCount} đang duyệt` : "Đã cập nhật"}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-2 font-medium">
              {approvedEvidenceCount} minh chứng đã được cộng điểm
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("MINHCHUNG")}
            className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-emerald-600 hover:text-emerald-700 cursor-pointer min-h-[44px]"
          >
            <span>Nộp & quản lý minh chứng</span>
            <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>

        {/* Card 4: Hoạt Động Ngoại Khóa */}
        <div className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-slate-900/5 hover:shadow-md transition-all flex flex-col justify-between group">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Hoạt Động & Sự Kiện
              </span>
              <div className="p-2.5 rounded-xl bg-purple-50 text-purple-600 group-hover:scale-105 transition-transform">
                <Calendar className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
                {myAttendance.length}
              </span>
              <span className="inline-flex items-center text-xs font-semibold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700">
                {unregisteredActivities.length > 0 ? `${unregisteredActivities.length} mở đăng ký` : "Đã tham gia"}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-2 font-medium">
              Đang sinh hoạt {myOrganizations.length} CLB & Đoàn Hội
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("HOATDONG")}
            className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-purple-600 hover:text-purple-700 cursor-pointer min-h-[44px]"
          >
            <span>Khám phá sự kiện</span>
            <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>
      </div>
    );
  };

  const newsTickerItems = useMemo(() => {
    const list: string[] = [];
    (announcements || []).forEach(ann => {
      const isDoanHoiSpecial = ann.orgId === "DOANTN" || ann.orgId === "HOISV" || ann.orgId === "DOAN_HOI" || ann.orgId === "PHANHIEU" || ann.orgId === "TRUONG";
      const matchedOrg = (organizations || []).find(o => o.id === ann.orgId);
      const isDoanHoi = isDoanHoiSpecial || matchedOrg?.type === "DOAN" || matchedOrg?.type === "HOI";
      const isRecruitment = ann.isRecruitment || (ann.title || "").toLowerCase().includes("tuyển thành viên");
      if (!isDoanHoi && !isRecruitment) return; // Bỏ qua thông báo nội bộ của CLB

      list.push(`📢 ${isRecruitment ? "TUYỂN THÀNH VIÊN" : "THÔNG BÁO"}: ${ann.title} — ${ann.orgName || "Hệ thống Phân hiệu"}`);
    });
    (activities || []).forEach(act => {
      const isDoanHoiSpecial = act.orgId === "DOANTN" || act.orgId === "HOISV" || act.orgId === "DOAN_HOI" || act.orgId === "PHANHIEU" || act.orgId === "TRUONG";
      const matchedOrg = (organizations || []).find(o => o.id === act.orgId);
      const isDoanHoi = isDoanHoiSpecial || matchedOrg?.type === "DOAN" || matchedOrg?.type === "HOI";
      if (!isDoanHoi && (!act.points || act.points <= 0)) return; // Bỏ qua sự kiện nội bộ CLB

      const orgName = matchedOrg?.name || act.orgName || "Tổ chức phong trào";
      list.push(`🔥 SỰ KIỆN: ${act.title} (+${act.points} điểm rèn luyện) — ${orgName}`);
    });
    if (list.length === 0) {
      list.push("📌 Hiện chưa có thông báo hoặc sự kiện phong trào mới nào trong tuần.");
    }
    return list;
  }, [announcements, activities, organizations]);

  const featuredEventSlides = useMemo(() => {
    const majorActivities = (activities || []).filter(act => {
      const isDoanHoiSpecial = act.orgId === "DOANTN" || act.orgId === "HOISV" || act.orgId === "DOAN_HOI" || act.orgId === "PHANHIEU" || act.orgId === "TRUONG";
      const matchedOrg = (organizations || []).find(o => o.id === act.orgId);
      const isDoanHoi = isDoanHoiSpecial || matchedOrg?.type === "DOAN" || matchedOrg?.type === "HOI";
      return isDoanHoi || (act.points && act.points > 0);
    });
    if (majorActivities.length === 0) return [];
    const colors = [
      "from-purple-600 via-pink-700 to-indigo-800",
      "from-blue-600 via-indigo-700 to-slate-900",
      "from-emerald-600 via-teal-700 to-indigo-800",
      "from-amber-600 via-orange-700 to-indigo-900"
    ];
    return majorActivities.slice(0, 5).map((act, sIdx) => {
      const matchedOrg = (organizations || []).find(o => o.id === act.orgId);
      const resolvedOrgName = matchedOrg?.name || act.orgName || (
        act.orgId === "DOANTN" ? "BCH Đoàn TNCS Phân hiệu Hà Giang" :
        act.orgId === "HOISV" ? "BCH Hội Sinh viên Phân hiệu Hà Giang" : "Tổ chức phong trào"
      );
      return {
        id: act.id,
        title: act.title,
        orgName: resolvedOrgName,
        points: act.points,
        dateTime: act.dateTime || "Đang mở đăng ký",
        location: act.location || "Phân hiệu Hà Giang",
        description: act.description || "Hoạt động rèn luyện sinh viên chính thức được công bố trên hệ thống UniHub.",
        badge: act.points >= 10 ? "ƯU TIÊN LỚN" : act.points >= 5 ? "KỸ NĂNG" : "HOẠT ĐỘNG",
        color: colors[sIdx % colors.length],
        tc: act.criteriaId ? `TC${act.criteriaId}` : "TC3.1",
        maxParticipants: act.maxParticipants
      };
    });
  }, [activities, organizations]);

  // Automated scroll for news ticker & carousel (placed after hooks declaration to avoid TS2448)
  useEffect(() => {
    const slideTimer = setInterval(() => {
      setCurrentSlide((prev) => featuredEventSlides.length > 0 ? (prev + 1) % featuredEventSlides.length : 0);
    }, 7000);
    
    const tickerTimer = setInterval(() => {
      setCurrentTicker((prev) => newsTickerItems.length > 0 ? (prev + 1) % newsTickerItems.length : 0);
    }, 5000);
    
    return () => {
      clearInterval(slideTimer);
      clearInterval(tickerTimer);
    };
  }, [featuredEventSlides.length, newsTickerItems.length]);

  const unregisteredActivities = useMemo(() => {
    if (!activities) return [];
    return activities.filter(act => !myAttendance.some(a => a.activityId === act.id));
  }, [activities, myAttendance]);

  const renderNewsBoard = () => {
    const activeTickerIndex = newsTickerItems.length > 0 ? currentTicker % newsTickerItems.length : 0;
    const totalSlides = featuredEventSlides.length;
    const activeSlideIndex = totalSlides > 0 ? currentSlide % totalSlides : 0;

    return (
      <div className="bg-white rounded-2xl shadow-sm ring-1 ring-slate-900/5 overflow-hidden flex flex-col transition-all" id="student-news-board">
        
        {/* Real-time Scrolling Ticker Banner */}
        <div className="bg-slate-50 text-slate-700 py-2.5 px-4 text-xs flex items-center justify-between gap-4 border-b border-slate-100">
          <div className="flex items-center gap-2 shrink-0 bg-rose-600 text-white font-bold text-xs uppercase tracking-wider px-2 py-0.5 rounded-md animate-pulse">
            <Sparkles size={11} />
            <span>TIN MỚI</span>
          </div>
          
          <div className="flex-1 overflow-hidden h-5 relative flex items-center">
            {newsTickerItems.map((text, idx) => (
              <div 
                key={idx} 
                className={`absolute w-full truncate transition-all duration-700 ease-out flex items-center gap-1.5 font-medium text-slate-600 text-xs ${
                  idx === activeTickerIndex 
                    ? "opacity-100 translate-y-0 text-slate-900 font-semibold" 
                    : "opacity-0 -translate-y-4 pointer-events-none"
                }`}
              >
                <span>{text}</span>
              </div>
            ))}
          </div>

          <div className="flex gap-1 shrink-0">
            <button 
              type="button"
              onClick={() => setCurrentTicker((prev) => (prev - 1 + newsTickerItems.length) % newsTickerItems.length)}
              className="p-1 hover:bg-slate-200 text-slate-400 hover:text-slate-700 rounded transition-colors cursor-pointer"
              title="Quay lại"
            >
              <ChevronRight size={13} className="rotate-180" />
            </button>
            <button 
              type="button"
              onClick={() => setCurrentTicker((prev) => (prev + 1) % newsTickerItems.length)}
              className="p-1 hover:bg-slate-200 text-slate-400 hover:text-slate-700 rounded transition-colors cursor-pointer"
              title="Tiếp theo"
            >
              <ChevronRight size={13} />
            </button>
          </div>
        </div>

        {/* Dynamic Interactive Event Banner Center split into 2 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
          
          <div className="lg:col-span-7 p-6 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs font-black uppercase tracking-wider text-indigo-500 bg-indigo-50 px-2 py-0.5 rounded-full">
                  🔥 Sự kiện nổi bật
                </span>
                {totalSlides > 0 && (
                  <span className="text-xs text-slate-400 font-medium">Slide {activeSlideIndex + 1} / {totalSlides}</span>
                )}
              </div>

              {totalSlides === 0 ? (
                <div className="p-8 flex flex-col items-center justify-center text-center text-slate-500 my-auto bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                  <div className="p-3 bg-indigo-50 text-indigo-600 rounded-2xl mb-3 border border-indigo-100">
                    <Calendar size={32} />
                  </div>
                  <h4 className="text-sm font-bold text-slate-800 mb-1">Chưa có sự kiện phong trào mới</h4>
                  <p className="text-xs text-slate-500 max-w-sm">Các sự kiện và hoạt động phong trào do Đoàn, Hội và các CLB tạo mới sẽ tự động hiển thị tại đây.</p>
                </div>
              ) : (
                featuredEventSlides.map((slide, sIdx) => {
                  const studentReg = myAttendance.find(a => a.activityId === slide.id);
                  const isRegistered = !!studentReg;
                  
                  return (
                    <div 
                      key={slide.id}
                      className={`transition-all duration-500 ease-in-out ${
                        sIdx === activeSlideIndex ? "block opacity-100 scale-100" : "hidden opacity-0 scale-95"
                      }`}
                    >
                      <div className={`p-4 rounded-xl bg-gradient-to-r ${slide.color} text-white mb-4 shadow-sm relative overflow-hidden group`}>
                        <div className="absolute right-0 bottom-0 opacity-10 transform translate-x-5 translate-y-5 select-none pointer-events-none transition-transform group-hover:scale-110 duration-700">
                          <Award size={150} />
                        </div>
                        
                        <div className="relative z-10 text-left">
                          <div className="flex gap-2 items-center mb-2">
                            <span className="text-xs font-black tracking-wider bg-white/25 px-2 py-0.5 rounded uppercase">
                              {slide.badge}
                            </span>
                            <span className="text-xs bg-emerald-500 text-white font-mono px-2 py-0.5 rounded font-bold">
                              +{slide.points} ĐIỂM RÈN LUYỆN
                            </span>
                          </div>
                          
                          <h4 className="text-sm font-black tracking-tight leading-snug">{slide.title}</h4>
                          <p className="text-xs text-white/80 mt-1 line-clamp-2 leading-relaxed shrink-0 font-light">{slide.description}</p>
                          
                          <div className="flex items-center gap-3 text-xs text-white/90 font-mono mt-3 border-t border-white/10 pt-2 flex-wrap">
                            <span className="flex items-center gap-1"><Clock size={11} /> {slide.dateTime}</span>
                            <span className="flex items-center gap-1">• Địa điểm: {slide.location}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex justify-between items-center text-left">
                        <div className="text-left">
                          <span className="text-xs text-slate-400 block font-bold">Đơn vị chủ trì</span>
                          <span className="text-xs font-black text-slate-700">{slide.orgName}</span>
                          {(() => {
                            const dbAct = (activities || []).find(act => act.id === slide.id);
                            if (dbAct && dbAct.maxParticipants !== undefined && dbAct.maxParticipants > 0) {
                              const count = attendance.filter(a => a.activityId === slide.id).length;
                              return (
                                <span className="block text-xs text-indigo-600 font-bold mt-0.5">
                                  Đã đăng ký: {count}/{dbAct.maxParticipants} suất
                                </span>
                              );
                            }
                            return null;
                          })()}
                        </div>
                        
                        <div>
                          {isRegistered ? (
                            <div className={`flex items-center gap-1 px-3 py-1.5 text-xs font-extrabold rounded-lg border ${
                              studentReg?.attended
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-blue-50 text-blue-700 border-blue-200"
                            }`}>
                              <CheckCircle size={12} className={studentReg?.attended ? "text-emerald-600" : "text-blue-600"} />
                              <span>{studentReg?.attended ? "Đã có mặt" : "Đã đăng ký"}</span>
                            </div>
                          ) : (() => {
                            const dbAct = (activities || []).find(act => act.id === slide.id);
                            const count = attendance.filter(a => a.activityId === slide.id).length;
                            const isFull = dbAct && dbAct.maxParticipants !== undefined && dbAct.maxParticipants > 0 && count >= dbAct.maxParticipants;
                            
                            if (isFull) {
                              return (
                                <button 
                                  type="button"
                                  disabled
                                  className="px-4 py-2 bg-slate-300 text-slate-500 text-xs font-extrabold rounded-lg flex items-center gap-1.5 border border-slate-200 select-none cursor-not-allowed"
                                >
                                  <X size={13} />
                                  <span>Hết suất đăng ký</span>
                                </button>
                              );
                            }

                            return (
                              <button 
                                type="button"
                                onClick={() => {
                                  const ok = registerForActivity(slide.id, studentId);
                                  if (!ok) notifyToast("Đăng ký thất bại! Vui lòng thử lại sau.");
                                }}
                                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white hover:cursor-pointer text-xs font-extrabold rounded-lg flex items-center gap-1.5 shadow-sm shadow-indigo-100 transition-all cursor-pointer"
                              >
                                <PlusCircle size={13} />
                                <span>Đăng ký tham gia</span>
                              </button>
                            );
                          })()}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {totalSlides > 1 && (
                <div className="flex justify-center gap-1.5 mt-4">
                  {featuredEventSlides.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setCurrentSlide(idx)}
                      className={`w-2.5 h-1 md:w-4 h-1 px-0 rounded-full transition-all cursor-pointer ${
                        idx === activeSlideIndex ? "bg-indigo-600" : "bg-slate-200"
                      }`}
                      title={`Slide ${idx + 1}`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
          
          {/* Smart Milestones Tracker Card */}
          <div className="lg:col-span-5 p-6 bg-slate-50/50 flex flex-col justify-between" id="smart-criteria-recommender">
            <div className="space-y-4 text-left">
              <div className="flex justify-between items-center">
                <span className="text-xs font-black uppercase tracking-wider text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-md">
                  💡 Gợi ý Rèn Luyện Cá Nhân
                </span>
                <span className="text-xs text-slate-400 font-semibold uppercase">Gợi ý thông minh</span>
              </div>

              <div className="space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed text-left">
                  Tài khoản <strong className="text-slate-800">{currentUser?.name}</strong> đạt <strong className="text-indigo-600 font-mono font-bold">{currentConductPoints} điểm rèn luyện</strong>, xếp loại <span className={`font-black px-1.5 py-0.5 rounded text-xs border ${conductMeta.bg} ${conductMeta.text} ${conductMeta.border}`}>{conductMeta.label}</span>.
                </p>

                {currentConductPoints < 90 ? (
                  <div className="bg-white border border-slate-100 p-3.5 rounded-xl space-y-2 text-left shadow-xs">
                    <span className="text-xs font-bold text-indigo-500 uppercase flex items-center gap-1">
                      <Sparkles size={11} className="text-amber-500" />
                      <span>Lộ trình lên mức Xuất sắc (90+ đRL)</span>
                    </span>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Bạn chỉ cần tích lũy thêm <strong className="text-emerald-600">{Math.max(1, 90 - currentConductPoints)} điểm</strong> nữa để thăng hạng xếp loại rèn luyện kỳ này:
                    </p>
                    <ul className="text-xs text-slate-600 space-y-1.5 font-medium">
                      {unregisteredActivities.slice(0, 2).map((act) => (
                        <li key={act.id} className="flex items-start gap-1.5">
                          <span className="text-emerald-500 mt-0.5">✓</span>
                          <span>Đăng ký <strong>{act.title}</strong> (+{act.points} điểm nhóm TC{act.criteriaId || "3.1"})</span>
                        </li>
                      ))}
                      <li className="flex items-start gap-1.5">
                        <span className="text-indigo-500 mt-0.5">→</span>
                        <button 
                          type="button"
                          onClick={() => setActiveTab("MINHCHUNG")}
                          className="text-indigo-600 underline hover:text-indigo-800 cursor-pointer font-bold inline-flex items-center gap-0.5 text-left text-xs bg-transparent border-0 p-0"
                        >
                          Tự đính kèm minh chứng ngoại lệ để xin cộng điểm
                        </button>
                      </li>
                    </ul>
                  </div>
                ) : (
                  <div className="bg-emerald-50/50 border border-emerald-100 p-3 rounded-xl space-y-1 text-left">
                    <span className="text-xs font-bold text-emerald-700 uppercase flex items-center gap-1">
                      <CheckCircle size={11} className="text-emerald-600" />
                      <span>Xếp loại Rèn luyện Xuất sắc</span>
                    </span>
                    <p className="text-xs text-emerald-800 leading-relaxed">
                      Chúc mừng bạn đã đạt xuất sắc! Thành tích rèn luyện của bạn sẽ được bảo vệ khi kỳ học chốt sổ. Hãy tiếp tục duy trì và giúp đỡ các sinh viên khác trong chi đoàn nhé!
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 mt-3 text-left">
              <div className="flex justify-between items-center text-xs text-slate-400">
                <span>Tham gia CLB & Đoàn:</span>
                <span className="font-bold text-indigo-600">Đã tham gia {filteredClubs.length} CLB chuyên môn</span>
              </div>
            </div>

          </div>

        </div>

      </div>
    );
  };

  const renderClubNotifications = () => {
    // Filter memberships for current student
    const studentMemberships = members.filter(isCurrentStudentMember);
    
    if (studentMemberships.length === 0) return null;

    return (
      <div className="p-5 space-y-3 border-b border-slate-100" id="club-notifications-center">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
          <div className="p-1 px-1.5 bg-indigo-50 text-indigo-700 rounded-lg text-xs font-bold font-mono">
            ✉
          </div>
          <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">
            Hộp Thư Thông Báo Trạng Thái Gia Nhập CLB ({studentMemberships.length})
          </h4>
        </div>

        <div className="space-y-2.5">
          {studentMemberships.map(m => {
            const club = organizations.find(o => (o.id || "").trim().toUpperCase() === (m.orgId || "").trim().toUpperCase());
            if (!club) return null;

            const isApproved = m.status === "ACTIVE";
            const isPending = m.status === "PENDING";

            return (
              <div 
                key={m.id} 
                className={`p-3.5 rounded-xl border text-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-3 transition-colors ${
                  isApproved 
                    ? "bg-emerald-50/45 border-emerald-200 text-emerald-950" 
                    : isPending 
                    ? "bg-amber-50/45 border-amber-200 text-amber-950" 
                    : "bg-slate-50 border-slate-200 text-slate-500"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className={`inline-block w-2.5 h-2.5 rounded-full ${isApproved ? "bg-emerald-500 animate-pulse" : "bg-amber-500 animate-pulse"}`} />
                    <span className="font-extrabold uppercase text-xs tracking-wide font-mono">
                      {isApproved ? "Phê duyệt thành công" : "Hồ sơ đang chờ duyệt"}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">• {m.joinedDate}</span>
                  </div>
                  <p className="text-xs leading-relaxed">
                    {isApproved ? (
                      <>
                        Chúc mừng sinh viên <strong className="font-bold text-emerald-900">{m.studentName || sObj?.name || "bạn"}</strong>! Đơn của bạn gia nhập <strong className="font-bold text-indigo-700">{club.name}</strong> đã được <strong className="font-bold text-slate-700">Chủ nhiệm {club.leaderName}</strong> xét duyệt đồng ý. Chức danh của bạn là <strong className="px-1.5 py-0.2 bg-emerald-100 border border-emerald-200 text-emerald-800 rounded font-black">{m.role}</strong>.
                      </>
                    ) : (
                      <>
                        Hồ sơ xin gia nhập <strong className="font-bold text-amber-900">{club.name}</strong> của bạn đã được nhận vào hệ thống thành công. Các thông tin khai báo (SĐT: <span className="font-mono">{m.phone}</span>, Học chuyên ngành: {m.major}) đang chờ <strong className="font-bold text-slate-700">Ban chủ nhiệm {club.leaderName}</strong> thẩm duyệt tài khoản chính thức.
                      </>
                    )}
                  </p>
                  {m.attachmentUrl && (
                    <div className="flex items-center gap-1.5 text-xs mt-1">
                      <span className="text-slate-400 font-sans">Đơn ứng tuyển đính kèm:</span>
                      <a 
                        href={m.attachmentUrl} 
                        target="_blank" 
                        referrerPolicy="no-referrer"
                        rel="noopener noreferrer" 
                        className="text-indigo-600 hover:underline font-mono truncate max-w-xs"
                      >
                        {m.attachmentUrl}
                      </a>
                    </div>
                  )}
                </div>

                <div className="shrink-0 flex items-center">
                  <button 
                    onClick={() => {
                      setSelectedClubIdDetail(club.id);
                      setProfileAttachmentInput(m.attachmentUrl || "");
                    }}
                    className={`px-3 py-1.5 rounded-lg font-black text-xs uppercase tracking-wider cursor-pointer border ${
                      isApproved 
                        ? "bg-white hover:bg-emerald-100/50 text-emerald-800 border-emerald-200 hover:border-emerald-300" 
                        : "bg-white hover:bg-amber-100/50 text-amber-800 border-amber-200 hover:border-amber-300"
                    }`}
                  >
                    Xem Chi tiết CLB →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderClubFeed = () => {
    const studentMemberships = members.filter(m => isCurrentStudentMember(m) && m.status === "ACTIVE");
    const joinedClubIds = studentMemberships.map(m => m.orgId);
    const todayStr = new Date().toISOString().split("T")[0];
    const normalizedAnnouncementKeyword = announcementKeyword.trim().toLowerCase();

    // Get active / upcoming / completed activities: Chỉ ĐOÀN - HỘI hoặc sự kiện lớn (có cộng ĐRL) mới ra bảng tin all sinh viên
    const activeClubActs = activities.filter(act => {
      const isDoanHoiSpecial = act.orgId === "DOANTN" || act.orgId === "HOISV" || act.orgId === "DOAN_HOI" || act.orgId === "PHANHIEU" || act.orgId === "TRUONG";
      const club = organizations.find(o => (o.id || "").trim().toUpperCase() === (act.orgId || "").trim().toUpperCase());
      const isDoanHoi = isDoanHoiSpecial || club?.type === "DOAN" || club?.type === "HOI";

      // Phân cấp phạm vi Toàn phân hiệu (PUBLIC) vs Nội bộ (INTERNAL):
      const isInternal = act.scope === "INTERNAL" || (!isDoanHoi && act.criteriaId === "CLB_NOIBO");
      if (isInternal && !joinedClubIds.includes(act.orgId)) {
        return false; // Hoạt động nội bộ CLB chỉ thành viên chính thức mới xem được
      }

      if (!isDoanHoi && (!act.points || act.points <= 0) && act.scope !== "PUBLIC") return false;
      
      const expiry = (act as any).expiryDate;
      if (expiry && todayStr > expiry) return false;

      if (normalizedAnnouncementKeyword) {
        const title = act.title.toLowerCase();
        const content = (act.description || "").toLowerCase();
        if (!title.includes(normalizedAnnouncementKeyword) && !content.includes(normalizedAnnouncementKeyword)) return false;
      }
      
      return true;
    });

    // Get active announcements (Đoàn - Hội và các CLB)
    const activeClubAnns = announcements.filter(ann => {
      if (ann.expiryDate && todayStr > ann.expiryDate) return false;

      const isDoanHoiSpecial = ann.orgId === "DOANTN" || ann.orgId === "HOISV" || ann.orgId === "DOAN_HOI" || ann.orgId === "PHANHIEU" || ann.orgId === "TRUONG";
      const club = organizations.find(o => (o.id || "").trim().toUpperCase() === (ann.orgId || "").trim().toUpperCase());
      const isDoanHoi = isDoanHoiSpecial || club?.type === "DOAN" || club?.type === "HOI";

      // Phân cấp phạm vi Toàn phân hiệu (PUBLIC) vs Nội bộ (INTERNAL):
      const isInternal = ann.scope === "INTERNAL";
      if (isInternal && !joinedClubIds.includes(ann.orgId)) {
        return false; // Thông báo nội bộ CLB chỉ thành viên chính thức mới xem được
      }

      if (normalizedAnnouncementKeyword) {
        const title = ann.title.toLowerCase();
        const content = (ann.content || "").toLowerCase();
        if (!title.includes(normalizedAnnouncementKeyword) && !content.includes(normalizedAnnouncementKeyword)) return false;
      }
      
      return true;
    });

    // Build unified feed items list
    const feedItems: (
      | { type: "ACTIVITY"; data: typeof activeClubActs[0]; dateSort: string }
      | { type: "ANNOUNCEMENT"; data: typeof activeClubAnns[0]; dateSort: string }
    )[] = [];

    if (clubFeedTab === "ALL" || clubFeedTab === "ACTIVITIES") {
      activeClubActs.forEach(act => {
        feedItems.push({ type: "ACTIVITY", data: act, dateSort: act.dateTime || "" });
      });
    }

    if (clubFeedTab === "ALL" || clubFeedTab === "ANNOUNCEMENTS") {
      activeClubAnns.forEach(ann => {
        feedItems.push({ type: "ANNOUNCEMENT", data: ann, dateSort: ann.createdAt || "" });
      });
    }

    // Sort descending by date
    feedItems.sort((a, b) => b.dateSort.localeCompare(a.dateSort));

    return (
      <div className="p-6 overflow-hidden space-y-5 border-t border-b border-slate-200" id="club-portal-integrated-feed">
        {/* Module Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1 text-left">
            <span className="text-xs font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md border border-indigo-100">
              🔥 BẢN TIN CHUYÊN BIỆT
            </span>
            <h4 className="text-xs font-black text-slate-800 uppercase tracking-tight flex items-center gap-1.5 text-slate-800">
              <Megaphone size={13} className="text-indigo-500 animate-pulse" />
              <span>Bản Tin Hoạt Động & Thông Báo Đoàn Hội, CLB</span>
            </h4>
            <p className="text-xs text-slate-500 leading-relaxed">
              Các thông cáo khẩn, lịch sinh hoạt thường kỳ, và sự kiện rèn luyện mới nhất từ Ban Chấp hành Đoàn Hội và các CLB.
            </p>
          </div>

          {/* Quick toggle filter */}
          <div className="flex items-center shrink-0">
            <label className="flex items-center gap-2 cursor-pointer bg-slate-50 p-2 rounded-xl border border-slate-200/80 hover:border-indigo-200 transition-all select-none">
              <input 
                type="checkbox" 
                checked={onlyMyClubsFilter}
                onChange={(e) => setOnlyMyClubsFilter(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-50 focus:ring-opacity-25 h-3.5 w-3.5 cursor-pointer"
              />
              <span className="text-xs font-bold text-slate-700">Chỉ hiện Đoàn Hội/CLB của tôi ({studentMemberships.length})</span>
            </label>
          </div>
        </div>

        {/* Tab Selector */}
        <div className="flex flex-wrap gap-2 border-b border-slate-100 pb-2">
          <button
            type="button"
            onClick={() => setClubFeedTab("ALL")}
            className={`px-3 py-1.5 text-xs font-black rounded-lg transition-all cursor-pointer ${
              clubFeedTab === "ALL"
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-slate-50 text-slate-600 border border-slate-200/80 hover:bg-slate-100"
            }`}
          >
            Tất cả ({activeClubActs.length + activeClubAnns.length})
          </button>
          <button
            type="button"
            onClick={() => setClubFeedTab("ANNOUNCEMENTS")}
            className={`px-3 py-1.5 text-xs font-black rounded-lg transition-all cursor-pointer ${
              clubFeedTab === "ANNOUNCEMENTS"
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-slate-50 text-slate-600 border border-slate-200/80 hover:bg-slate-100"
            }`}
          >
            Thông báo mới ({activeClubAnns.length})
          </button>
          <button
            type="button"
            onClick={() => setClubFeedTab("ACTIVITIES")}
            className={`px-3 py-1.5 text-xs font-black rounded-lg transition-all cursor-pointer ${
              clubFeedTab === "ACTIVITIES"
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-slate-50 text-slate-600 border border-slate-200/80 hover:bg-slate-100"
            }`}
          >
            Lịch & Hoạt động ({activeClubActs.length})
          </button>
        </div>

        {/* Interactive List Containers */}
        <div className="space-y-4">
          {feedItems.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 border border-slate-200/60 rounded-2xl text-xs font-bold text-slate-500">
              Không có bài đăng hay sự kiện nào phù hợp bộ lọc!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {feedItems.map(item => {
                if (item.type === "ACTIVITY") {
                  const act = item.data;
                  const isMyClub = joinedClubIds.includes(act.orgId);
                  const registered = myAttendance.some(r => r.activityId === act.id);
                  const isActCompleted = act.status === "COMPLETED";

                  return (
                    <div 
                      key={act.id} 
                      className="p-4 bg-white hover:bg-slate-50/50 border border-slate-155 rounded-2xl relative transition-all flex flex-col justify-between group h-full space-y-3 shadow-xs hover:shadow-xs text-left"
                    >
                      {act.imageUrl && (
                        <div className="w-full aspect-[16/9] rounded-xl overflow-hidden shrink-0 border border-slate-200/90 relative bg-slate-100 shadow-2xs group/img">
                          <img 
                            src={convertGoogleDriveUrlToDirectUrl(act.imageUrl)} 
                            alt={act.title} 
                            loading="lazy"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover/img:scale-[1.01]" 
                          />
                        </div>
                      )}
                      <div className="space-y-2 text-left">
                        <div className="flex justify-between items-start gap-2 flex-wrap">
                          <span className="text-xs font-black px-2 py-0.5 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded uppercase font-mono tracking-tight shrink-0">
                            📅 {act.orgName}
                          </span>
                          <div className="flex gap-1.5 shrink-0">
                            {isMyClub && (
                              <span className="text-xs font-black px-1.5 py-0.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded uppercase tracking-tight flex items-center gap-1">
                                <Sparkles size={9} /> Thành viên
                              </span>
                            )}
                            <span className={`text-xs font-black px-1.5 py-0.5 rounded uppercase font-mono ${
                              act.scope === "PUBLIC"
                                ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                                : "bg-purple-50 text-purple-700 border border-purple-200"
                            }`}>
                              {act.scope === "PUBLIC" ? "🌐 Toàn trường" : "🔒 Nội bộ"}
                            </span>
                            <span className="text-xs font-black px-1.5 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded uppercase font-mono">
                              +{act.points}đ TC{act.criteriaId.substring(2)}
                            </span>
                            {act.maxParticipants !== undefined && act.maxParticipants > 0 && (
                              <span className="text-xs font-black px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded uppercase font-mono">
                                Đăng ký: {attendance.filter(a => a.activityId === act.id).length}/{act.maxParticipants}
                              </span>
                            )}
                          </div>
                        </div>

                        <h5 className="text-[12px] font-extrabold text-slate-900 group-hover:text-indigo-600 transition-colors line-clamp-2">
                          {act.title}
                        </h5>
                        
                        {act.description && (
                          <p className="text-xs text-slate-500 leading-normal line-clamp-2 italic font-sans">{act.description}</p>
                        )}

                        <div className="space-y-1 pt-1 text-xs text-slate-500 font-sans border-t border-slate-50">
                          <div className="flex items-center gap-1.5"><Clock size={11} className="text-indigo-500 shrink-0" /> {act.dateTime}</div>
                          <div className="flex items-center gap-1.5"><MapPin size={11} className="text-indigo-500 shrink-0" /> {act.location}</div>
                        </div>
                      </div>

                      <div className="pt-2 !mt-auto border-t border-slate-100 flex justify-end items-center">
                        {registered ? (() => {
                          const myAtt = myAttendance.find(r => r.activityId === act.id);
                          if (myAtt?.attended) {
                            return (
                              <span className="inline-flex items-center gap-1 px-3 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-black rounded-lg uppercase select-none font-sans">
                                <Check size={11} className="text-emerald-600" />
                                <span>{isActCompleted ? "ĐÃ CHỐT CÓ MẶT (CLB)" : "ĐÃ ĐIỂM DANH CÓ MẶT"}</span>
                              </span>
                            );
                          }
                          if (isActCompleted) {
                            return (
                              <span className="inline-flex items-center gap-1 px-3 py-1 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-black rounded-lg uppercase select-none font-sans">
                                ✗ GHI NHẬN VẮNG MẶT
                              </span>
                            );
                          }
                          return (
                            <span className="inline-flex items-center gap-1 px-3 py-1 bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-black rounded-lg uppercase select-none font-sans">
                              ⏳ ĐÃ ĐĂNG KÝ (CHỜ CLB ĐIỂM DANH)
                            </span>
                          );
                        })() : isActCompleted ? (
                          <span className="inline-flex px-3 py-1 bg-slate-100 text-slate-400 border border-slate-200 text-xs font-black rounded-lg uppercase select-none font-sans">
                            ĐÃ KẾT THÚC ĐĂNG KÝ
                          </span>
                        ) : (() => {
                          const count = attendance.filter(a => a.activityId === act.id).length;
                          const isFull = act.maxParticipants !== undefined && act.maxParticipants > 0 && count >= act.maxParticipants;
                          
                          if (isFull) {
                            return (
                              <span className="inline-flex px-3 py-1 bg-slate-100 text-slate-400 border border-slate-200 text-xs font-black rounded-lg uppercase select-none font-sans cursor-not-allowed">
                                HẾT SUẤT ĐĂNG KÝ
                              </span>
                            );
                          }

                          return (
                            <button 
                              type="button"
                              onClick={() => {
                                const ok = registerForActivity(act.id, studentId);
                                if (ok) notifyToast(`Đăng ký thành công hoạt động "${act.title}"! Ban chủ nhiệm sẽ tiến hành kiểm diện điểm danh trực tiếp tại sự kiện.`);
                                else notifyToast("Đăng ký thất bại! Vui lòng thử lại sau.");
                              }}
                              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-lg cursor-pointer shadow-xs transition-colors shrink-0 animate-pulse"
                            >
                              Đăng ký tham gia
                            </button>
                          );
                        })()}
                      </div>
                    </div>
                  );
                } else {
                  // Rendering ANNOUNCEMENT
                  const ann = item.data;
                  const isMyClub = joinedClubIds.includes(ann.orgId);

                  return (
                    <div 
                      key={ann.id} 
                      className="p-4 bg-amber-50/20 hover:bg-amber-50/30 border border-amber-100 rounded-2xl relative transition-all flex flex-col justify-between group h-full space-y-3 shadow-xs hover:shadow-xs text-left"
                    >
                      {ann.imageUrl && (
                        <div className="w-full aspect-[16/9] rounded-xl overflow-hidden shrink-0 border border-amber-200/80 relative bg-amber-50/50 shadow-2xs group/img">
                          <img 
                            src={convertGoogleDriveUrlToDirectUrl(ann.imageUrl)} 
                            alt={ann.title} 
                            loading="lazy"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover/img:scale-[1.01]" 
                          />
                        </div>
                      )}
                      <div className="space-y-2 text-left">
                        <div className="flex justify-between items-start gap-2 flex-wrap">
                          <span className="text-xs font-black px-2 py-0.5 bg-amber-50 border border-amber-200 text-amber-700 rounded uppercase font-mono tracking-tight shrink-0 flex items-center gap-1">
                            <Megaphone size={9} /> {ann.orgName}
                          </span>
                          <div className="flex gap-1.5 shrink-0 flex-wrap">
                            {ann.isRecruitment && (
                              <span className="text-xs font-black px-1.5 py-0.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded uppercase tracking-tight flex items-center gap-1 font-mono">
                                <Sparkles size={9} className="text-emerald-500 animate-pulse" /> Tuyển quân
                              </span>
                            )}
                            {isMyClub && (
                              <span className="text-xs font-black px-1.5 py-0.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded uppercase tracking-tight flex items-center gap-1">
                                <Sparkles size={9} /> Thành viên
                              </span>
                            )}
                            <span className={`text-xs font-black px-1.5 py-0.5 rounded uppercase font-mono ${
                              ann.scope === "PUBLIC"
                                ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                                : "bg-purple-50 text-purple-700 border border-purple-200"
                            }`}>
                              {ann.scope === "PUBLIC" ? "🌐 Toàn trường" : "🔒 Nội bộ"}
                            </span>
                          </div>
                        </div>

                        <h5 className="text-[12px] font-extrabold text-slate-900 group-hover:text-indigo-600 transition-colors line-clamp-2">
                          {ann.title}
                        </h5>
                        
                        {ann.content && (
                          <p className="text-xs text-slate-500 leading-normal line-clamp-3 italic font-sans">{ann.content}</p>
                        )}

                        <div className="space-y-1 pt-2 text-xs text-slate-500 border-t border-slate-100 flex items-center justify-between gap-1.5 flex-wrap">
                          <div className="flex items-center gap-1.5 text-slate-400">
                            <Clock size={11} className="text-amber-500 shrink-0" />
                            <span>Đăng ngày: {ann.createdAt}</span>
                          </div>
                          {ann.isRecruitment && !isMyClub && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedClubIdDetail(ann.orgId);
                                setActivePortletTab("CLB");
                              }}
                              className="px-2.5 py-1 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 active:scale-95 text-white font-bold text-xs rounded-lg cursor-pointer shadow-xs transition-all flex items-center gap-1"
                            >
                              <FileSignature size={11} />
                              <span>Đăng ký gia nhập</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                }
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderScoreAndConductView = () => {
    // Extract all subject grades for current student
    const studentTargetId = sObj?.id || currentUser?.targetId || currentUser?.username || "";
    const foundGrades: Array<{
      code: string;
      name: string;
      credits: number;
      cc: string;
      exam: string;
      tb10: string;
      diemChu: string;
      xepLoai: string;
    }> = [];

    subjectGradeSheets.forEach(sheet => {
      const matchGrade = sheet.grades?.find(g => g.studentId === studentTargetId);
      if (matchGrade) {
        foundGrades.push({
          code: sheet.subjectCode,
          name: sheet.subjectName,
          credits: sheet.credits,
          cc: String(matchGrade.cc || "-"),
          exam: String(matchGrade.exam || "-"),
          tb10: String(matchGrade.tb10 || "-"),
          diemChu: String(matchGrade.diemChu || "-"),
          xepLoai: String(matchGrade.xepLoai || (Number(matchGrade.tb10) >= 9 ? "Xuất sắc" : Number(matchGrade.tb10) >= 8 ? "Giỏi" : Number(matchGrade.tb10) >= 6.5 ? "Khá" : Number(matchGrade.tb10) >= 5 ? "Trung bình" : "Đạt"))
        });
      }
    });

    const totalCreditsInTable = foundGrades.reduce((sum, g) => sum + (Number(g.credits) || 0), 0);
    const myAppeals = gradeAppeals.filter(a => studentIdentityKeys.has(normalizeStudentKey(a.studentId)));
    // Regression anchor: const myAppeals = gradeAppeals.filter(a => a.studentId === sObj?.id);

    // 5 criteria definitions
    const criteriaList = [
      {
        id: "TC1",
        data: tc1,
        score: studyPoints,
        color: "blue",
        accentBg: "bg-blue-500",
        progressColor: "bg-blue-500",
        tagColor: "bg-blue-50 text-blue-700 border-blue-200",
        emptyMsg: "Chưa có dữ liệu học tập ghi nhận kì này"
      },
      {
        id: "TC2",
        data: tc2,
        score: violationPoints,
        color: "rose",
        accentBg: "bg-rose-500",
        progressColor: "bg-rose-500",
        tagColor: "bg-rose-50 text-rose-700 border-rose-200",
        emptyMsg: "Không có vi phạm nề nếp kỷ luật giảng đường"
      },
      {
        id: "TC3",
        data: tc3,
        score: extracurricularPoints,
        color: "purple",
        accentBg: "bg-purple-500",
        progressColor: "bg-purple-500",
        tagColor: "bg-purple-50 text-purple-700 border-purple-200",
        emptyMsg: "Chưa ghi nhận tham gia hoạt động Đoàn - Hội hoặc Câu lạc bộ"
      },
      {
        id: "TC4",
        data: tc4,
        score: communityPoints,
        color: "emerald",
        accentBg: "bg-emerald-500",
        progressColor: "bg-emerald-500",
        tagColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
        emptyMsg: "Chưa tích lũy điểm phục vụ cộng đồng và phong trào"
      },
      {
        id: "TC5",
        data: tc5,
        score: achievementPoints,
        color: "amber",
        accentBg: "bg-amber-500",
        progressColor: "bg-amber-500",
        tagColor: "bg-amber-50 text-amber-700 border-amber-200",
        emptyMsg: "Chưa có giấy khen thành tích đặc biệt nào được ghi nhận"
      }
    ];

    return (
      <div className="space-y-6">
        {/* 1. Header Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shadow-blue-500/20">
                <GraduationCap size={20} />
              </div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                Kết Quả Học Tập & Rèn Luyện
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 pl-11">
              Học kỳ II (2025 - 2026) • Tổng hợp tiến độ tích lũy học phần và xếp loại rèn luyện chính thức
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-center shrink-0">
            <button
              type="button"
              onClick={() => setShowTranscriptModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 active:scale-[0.98] shadow-sm shadow-blue-500/20 transition-all cursor-pointer min-h-[44px]"
            >
              <Printer size={16} />
              <span>Xuất Phiếu Điểm PDF / In A4</span>
            </button>
          </div>
        </div>

        {/* 2. Quick Student Bio Pill */}
        <div className="bg-slate-50/90 rounded-2xl p-4 ring-1 ring-slate-900/5 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white ring-1 ring-slate-200/80 flex items-center justify-center font-bold text-slate-700 text-sm shadow-2xs">
              {sObj?.name?.charAt(0) || "S"}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-sm">{sObj?.name || currentUser?.displayName || "Sinh viên"}</span>
                <span className="font-mono text-slate-500 bg-white px-2 py-0.5 rounded-md border border-slate-200 text-xs font-semibold">
                  {sObj?.id || studentTargetId}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-500 text-xs mt-0.5">
                <span>Lớp: <strong className="text-slate-700 font-mono">{sObj?.classId || (currentUser as any)?.classId || "Chưa cập nhật"}</strong></span>
                <span>•</span>
                <span>Khoa: <strong className="text-slate-700">{formatFacultyName(sObj?.facultyInCharge || sObj?.facultyId || (currentUser as any)?.facultyId) || "Chưa cập nhật"}</strong></span>
                {sObj?.dob && (
                  <>
                    <span>•</span>
                    <span>Ngày sinh: <strong className="text-slate-700">{sObj.dob}</strong></span>
                  </>
                )}
                {sObj?.pob && (
                  <>
                    <span>•</span>
                    <span>Quê quán: <strong className="text-slate-700">{sObj.pob}</strong></span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => setShowProfileModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-white border border-transparent hover:border-slate-200 transition-all cursor-pointer"
            >
              <User size={13} className="text-slate-400" />
              <span>Hồ sơ chi tiết</span>
              <ChevronRight size={13} className="text-slate-400" />
            </button>
          </div>
        </div>

        {/* 3. Bento Hero: Balanced 2-Card Top Gauges */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Card: Điểm Học Tập */}
          <div className="bg-white rounded-2xl p-6 shadow-sm ring-1 ring-slate-900/5 hover:shadow-md transition-all flex flex-col justify-between relative overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                  <GraduationCap size={16} />
                </div>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Điểm Học Tập</h3>
                  <p className="text-sm font-semibold text-slate-800">Thang điểm 4.00 & 10.0</p>
                </div>
              </div>
              <span className="text-xs font-semibold text-blue-600 bg-blue-50/80 px-2.5 py-1 rounded-full border border-blue-100">
                Hệ tín chỉ
              </span>
            </div>

            {/* Circular Gauge */}
            <div className="py-6 flex flex-col items-center justify-center text-center">
              <div className="relative w-36 h-36 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="40" stroke="#f1f5f9" strokeWidth="8" fill="transparent" />
                  <circle cx="50" cy="50" r="40" stroke="#2563eb" strokeWidth="8" fill="transparent"
                    strokeDasharray={251.2}
                    strokeDashoffset={251.2 - (251.2 * (Math.min(currentGpa, 4.0) / 4.0))}
                    strokeLinecap="round"
                    className="transition-all duration-1000 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl sm:text-4xl font-black text-slate-900 font-mono tracking-tight">
                    {currentGpa.toFixed(2)}
                  </span>
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mt-0.5">
                    / 4.00 GPA
                  </span>
                </div>
              </div>

              <div className="mt-4">
                <span className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold tracking-wide border shadow-2xs ${academicMeta.bg} ${academicMeta.text} ${academicMeta.border}`}>
                  <Award size={13} />
                  <span>XẾP LOẠI: {academicMeta.label}</span>
                </span>
              </div>
            </div>

            {/* Bottom 3 Stats */}
            <div className="grid grid-cols-3 gap-3 pt-4 border-t border-slate-100 mt-2 bg-slate-50/60 -mx-6 -mb-6 p-4 rounded-b-2xl">
              <div className="text-center">
                <span className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Tín chỉ tích lũy</span>
                <span className="text-sm sm:text-base font-bold text-slate-900 font-mono mt-0.5 block">
                  {currentCreditsEarned} TC
                </span>
              </div>
              <div className="text-center border-x border-slate-200/60">
                <span className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Thang điểm 10</span>
                <span className="text-sm sm:text-base font-bold text-blue-700 font-mono mt-0.5 block">
                  {transcriptGpa10}
                </span>
              </div>
              <div className="text-center">
                <span className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Trạng thái</span>
                <span className={`text-xs sm:text-sm font-bold uppercase mt-0.5 block truncate ${
                  currentLearningStatus.toLowerCase().includes("cảnh báo") ? "text-rose-600" : "text-emerald-600"
                }`}>
                  {currentLearningStatus}
                </span>
              </div>
            </div>
          </div>

          {/* Right Card: Điểm Rèn Luyện */}
          <div className="bg-white rounded-2xl p-6 shadow-sm ring-1 ring-slate-900/5 hover:shadow-md transition-all flex flex-col justify-between relative overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                  <Award size={16} />
                </div>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Điểm Rèn Luyện</h3>
                  <p className="text-sm font-semibold text-slate-800">Quy chế đánh giá toàn diện</p>
                </div>
              </div>
              <span className="text-xs font-semibold text-indigo-600 bg-indigo-50/80 px-2.5 py-1 rounded-full border border-indigo-100">
                Thang 100đ
              </span>
            </div>

            {/* Circular Gauge */}
            <div className="py-6 flex flex-col items-center justify-center text-center">
              <div className="relative w-36 h-36 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="40" stroke="#f1f5f9" strokeWidth="8" fill="transparent" />
                  <circle cx="50" cy="50" r="40" stroke="#4f46e5" strokeWidth="8" fill="transparent"
                    strokeDasharray={251.2}
                    strokeDashoffset={251.2 - (251.2 * (Math.min(currentConductPoints, 100) / 100))}
                    strokeLinecap="round"
                    className="transition-all duration-1000 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl sm:text-4xl font-black text-slate-900 font-mono tracking-tight">
                    {currentConductPoints}
                  </span>
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mt-0.5">
                    / 100 điểm
                  </span>
                </div>
              </div>

              <div className="mt-4">
                <span className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold tracking-wide border shadow-2xs ${conductMeta.bg} ${conductMeta.text} ${conductMeta.border}`}>
                  <CheckCircle size={13} />
                  <span>XẾP LOẠI: {conductMeta.label}</span>
                </span>
              </div>
            </div>

            {/* Bottom 3 Stats */}
            <div className="grid grid-cols-3 gap-3 pt-4 border-t border-slate-100 mt-2 bg-slate-50/60 -mx-6 -mb-6 p-4 rounded-b-2xl">
              <div className="text-center">
                <span className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Ý thức học tập</span>
                <span className="text-sm sm:text-base font-bold text-slate-900 font-mono mt-0.5 block">
                  {studyPoints} / 20đ
                </span>
              </div>
              <div className="text-center border-x border-slate-200/60">
                <span className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Kỷ luật nội quy</span>
                <span className={`text-sm sm:text-base font-bold font-mono mt-0.5 block ${violationPoints < 25 ? "text-rose-600" : "text-emerald-600"}`}>
                  {violationPoints} / 25đ
                </span>
              </div>
              <div className="text-center">
                <span className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">CLB & Hoạt động</span>
                <span className="text-sm sm:text-base font-bold text-purple-700 font-mono mt-0.5 block">
                  {extracurricularPoints} / 30đ
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 4. Full-Width Subject Grades Table */}
        <div className="bg-white rounded-2xl shadow-sm ring-1 ring-slate-900/5 overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <BookOpen size={16} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Bảng Điểm Học Phần Chi Tiết</h3>
                <p className="text-xs text-slate-500 mt-0.5">Danh sách môn học đăng ký trong học kỳ hiện tại</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1 rounded-full">
                {foundGrades.length} môn học • {totalCreditsInTable} tín chỉ
              </span>
            </div>
          </div>

          {foundGrades.length === 0 ? (
            <div className="p-12 text-center flex flex-col items-center justify-center">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 text-slate-400 flex items-center justify-center mb-3 ring-1 ring-slate-200/60">
                <GraduationCap size={24} />
              </div>
              <p className="text-sm font-semibold text-slate-800">Chưa có dữ liệu điểm học phần</p>
              <p className="text-xs text-slate-400 max-w-sm mt-1">
                Bảng điểm chi tiết cho học kỳ này chưa được phòng đào tạo công bố hoặc đang trong quá trình cập nhật.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[650px]">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-100 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4 text-center w-12">STT</th>
                    <th className="py-3 px-4">Học phần</th>
                    <th className="py-3 px-4 text-center w-16">Tín chỉ</th>
                    <th className="py-3 px-4 text-center font-mono w-20">Điểm thi</th>
                    <th className="py-3 px-4 text-center font-mono w-24">Tổng kết 10</th>
                    <th className="py-3 px-4 text-center font-mono w-20">Điểm chữ</th>
                    <th className="py-3 px-4 text-center w-28">Xếp loại</th>
                    <th className="py-3 px-4 text-center w-24">Phúc khảo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {foundGrades.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70 transition-colors group">
                      <td className="py-3 px-4 text-center text-slate-400 font-mono tabular-nums">{idx + 1}</td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900 block leading-snug">{item.name}</span>
                        <span className="font-mono text-xs text-slate-500 font-normal">{item.code}</span>
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-medium text-slate-700 tabular-nums">{item.credits}</td>
                      <td className="py-3 px-4 text-center font-mono font-bold text-slate-800 tabular-nums">{item.exam}</td>
                      <td className="py-3 px-4 text-center">
                        <span className="font-mono font-bold text-blue-700 bg-blue-50/80 px-2.5 py-0.5 rounded-md inline-block tabular-nums">
                          {item.tb10}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-bold text-indigo-600 tabular-nums">{item.diemChu}</td>
                      <td className="py-3 px-4 text-center">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold tracking-wide border ${
                          item.xepLoai === "Xuất sắc" ? "bg-purple-50 text-purple-700 border-purple-200"
                          : item.xepLoai === "Giỏi" ? "bg-blue-50 text-blue-700 border-blue-200"
                          : item.xepLoai === "Khá" ? "bg-cyan-50 text-cyan-700 border-cyan-200"
                          : item.xepLoai === "Trung bình" ? "bg-amber-50 text-amber-700 border-amber-200"
                          : item.xepLoai === "Đạt" ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-rose-50 text-rose-700 border-rose-200"
                        }`}>
                          {item.xepLoai}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => setAppealModalSubject({ code: item.code, name: item.name, grade: item.tb10 })}
                          className="inline-flex items-center justify-center px-3 py-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-all active:scale-95 cursor-pointer min-h-[36px]"
                        >
                          Phúc khảo
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Table Summary Footer */}
          <div className="bg-slate-50/70 p-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-6">
              <div>
                <span className="text-slate-500">Điểm hệ 10: </span>
                <strong className="font-mono text-slate-900 font-bold tabular-nums">{transcriptGpa10}</strong>
              </div>
              <div>
                <span className="text-slate-500">Điểm hệ 4: </span>
                <strong className="font-mono text-blue-600 font-bold tabular-nums">{transcriptGpa4}</strong>
              </div>
              <div>
                <span className="text-slate-500">Xếp loại: </span>
                <strong className="text-slate-900 font-bold">{transcriptClassification}</strong>
              </div>
            </div>
            {sObj?.updatedAt && (
              <span className="text-xs text-slate-400 font-mono tabular-nums">
                Cập nhật: {sObj.updatedAt}
              </span>
            )}
          </div>
        </div>

        {/* 5. Appeals History (if any) */}
        {myAppeals.length > 0 && (
          <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm ring-1 ring-slate-900/5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-blue-600 flex items-center gap-2">
                <HelpCircle size={15} />
                <span>Lịch Sử Đơn Phúc Khảo Đã Gửi ({myAppeals.length})</span>
              </h4>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {myAppeals.map(appeal => (
                <div key={appeal.id} className="p-4 bg-slate-50/70 rounded-xl ring-1 ring-slate-900/5 text-xs space-y-2.5">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <span className="font-semibold text-slate-900 block">{appeal.subjectName}</span>
                      <span className="text-xs font-mono text-slate-500">Mã HP: {appeal.subjectCode}</span>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase shrink-0 ${
                      appeal.status === "UPDATED" ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-500/20"
                      : appeal.status === "REJECTED" ? "bg-rose-50 text-rose-700 ring-1 ring-rose-500/20"
                      : "bg-amber-50 text-amber-700 ring-1 ring-amber-500/20"
                    }`}>
                      {appeal.status === "UPDATED" ? "✓ Đã cập nhật" : appeal.status === "REJECTED" ? "✗ Từ chối" : "⏳ Chờ xử lý"}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 flex items-center gap-3">
                    <span>Điểm gốc: <strong className="text-slate-900 font-mono font-semibold tabular-nums">{appeal.originalGrade}</strong></span>
                    {appeal.newGrade && (
                      <span className="text-emerald-600 font-semibold">➔ Điểm mới: <strong className="font-mono tabular-nums">{appeal.newGrade}</strong></span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 bg-white p-2.5 rounded-lg ring-1 ring-slate-900/5">
                    <span className="font-semibold text-slate-700">Lý do:</span> {appeal.reason}
                  </p>
                  {appeal.response && (
                    <p className="text-xs text-blue-900 font-medium bg-blue-50/70 p-2.5 rounded-lg ring-1 ring-blue-500/10">
                      <span className="font-semibold text-blue-700">Phản hồi:</span> {appeal.response}
                    </p>
                  )}
                  <span className="text-xs text-slate-400 font-mono tabular-nums block">Gửi lúc: {appeal.requestedAt}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5b. Student Self-Evaluation Form (Thông tư 16/2015 — 5-Stage Parallel Approval) */}
        {isSelectedCurrent && (
          <StudentSelfEvaluationCard
            studentId={studentId}
            liveResult={liveResult}
            isLocked={Boolean(period?.status === "LOCKED" || liveResult?.status === "LOCKED" || liveResult?.status === "APPROVED_ADMIN")}
            onSubmitSelfScore={submitStudentSelfScore}
          />
        )}

        {/* 6. Conduct Breakdown Accordion (5 Criteria) */}
        <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm ring-1 ring-slate-900/5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                <ShieldCheck size={16} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Chi tiết Điểm rèn luyện theo Tiêu chí</h3>
                <p className="text-xs text-slate-500 mt-0.5">5 tiêu chuẩn đánh giá chính thức • Bấm từng mục để xem chi tiết lịch sử cộng/trừ điểm</p>
              </div>
            </div>
            <span className="text-xs text-slate-400 font-medium bg-slate-50 px-2.5 py-1 rounded-full self-start sm:self-center border border-slate-100">
              Tổng tối đa: 100 điểm
            </span>
          </div>

          <div className="space-y-3">
            {criteriaList.map((crit) => {
              const isExpanded = expandedCriteria === crit.id;
              const logs = displayLogs.filter(l => l.criteriaId.startsWith(crit.id));
              const percentage = Math.min(100, Math.round((crit.score / crit.data.maxScore) * 100));

              return (
                <div 
                  key={crit.id}
                  className="rounded-xl border border-slate-200/80 overflow-hidden transition-all duration-200 hover:border-slate-300"
                >
                  <div 
                    onClick={() => setExpandedCriteria(isExpanded ? null : crit.id)}
                    className="p-4 bg-white hover:bg-slate-50/60 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors"
                  >
                    <div className="flex items-center gap-3.5">
                      <span className={`w-1.5 h-10 rounded-full shrink-0 ${crit.accentBg}`}></span>
                      <div>
                        <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                          <span>{crit.data.categoryName}</span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">{crit.data.description}</div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-5 pl-5 sm:pl-0">
                      {/* Progress bar */}
                      <div className="hidden sm:flex flex-col items-end gap-1">
                        <div className="w-28 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div 
                            className={`h-full rounded-full ${crit.progressColor} transition-all duration-500`}
                            style={{ width: `${percentage}%` }}
                          ></div>
                        </div>
                        <span className="text-xs text-slate-400 font-mono font-medium">{percentage}% hoàn thành</span>
                      </div>

                      {/* Score and toggle */}
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <span className="text-sm font-extrabold text-slate-900 font-mono">{crit.score}</span>
                          <span className="text-xs text-slate-400 font-mono"> / {crit.data.maxScore}đ</span>
                        </div>
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                          isExpanded ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}>
                          {isExpanded ? "Thu gọn" : "Xem nguồn"}
                          <ChevronRight size={12} className={`transform transition-transform ${isExpanded ? "rotate-90" : ""}`} />
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Expanded logs */}
                  {isExpanded && (
                    <div className="p-4 bg-slate-50/80 border-t border-slate-100 text-xs space-y-2.5 font-mono">
                      {logs.length > 0 ? (
                        logs.map((log, i) => (
                          <div key={i} className="flex justify-between items-start gap-4 p-2.5 rounded-lg bg-white border border-slate-100 shadow-2xs">
                            <div className="space-y-0.5">
                              <span className="text-slate-800 font-sans font-medium text-xs block">• {log.reason}</span>
                              <span className="text-xs text-slate-400 font-mono">{log.timestamp || "Đã ghi nhận"}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className={`font-bold ${log.points >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                                {log.points >= 0 ? "+" : ""}{log.points}đ
                              </span>
                              <span className={`text-xs px-2 py-0.5 rounded font-bold uppercase select-none border ${crit.tagColor}`}>
                                {log.source || "Hệ thống"}
                              </span>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="p-3 bg-white rounded-lg border border-slate-100 text-slate-400 text-center font-sans italic text-xs">
                          • {crit.emptyMsg}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  if (!currentUser || (currentUser.role !== UserRole.STUDENT && currentUser.role !== UserRole.CLASS_MONITOR && currentUser.role !== UserRole.ADMIN)) {
    return (
      <div className="p-8 max-w-4xl mx-auto font-sans">
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 bg-rose-100 rounded-full flex items-center justify-center mx-auto text-rose-700">
            <AlertTriangle size={24} />
          </div>
          <h3 className="text-base font-bold text-rose-900">Không có quyền truy cập Cổng Sinh viên</h3>
          <p className="text-xs text-rose-800 leading-relaxed max-w-md mx-auto">
            Cổng thông tin này dành riêng cho Sinh viên, Ban cán sự lớp và Quản trị viên hệ thống.
          </p>
        </div>
      </div>
    );
  }

  if (!studentId) {
    return (
      <div className="p-8 max-w-4xl mx-auto font-sans">
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 bg-amber-100 rounded-full flex items-center justify-center mx-auto text-amber-700">
            <AlertTriangle size={24} />
          </div>
          <h3 className="text-base font-bold text-amber-900">Tài khoản chưa được liên kết hồ sơ sinh viên</h3>
          <p className="text-xs text-amber-800 leading-relaxed max-w-md mx-auto">
            Tài khoản của bạn ({currentUser?.username || "Chưa xác định"}) hiện chưa được gắn với mã sinh viên cụ thể trong hệ thống. Vui lòng liên hệ Phòng Đào tạo hoặc Quản trị viên để được cập nhật mã định danh.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in-up" id="student-portal-container">
      
      {/* Student Global Profile & Semester Header Banner */}
      {renderProfileBanner()}

      {/* RIGHT CONTENT CONTAINER - GIAO DIÊN CHÍNH ĐƯỢC THAY THEO TABS */}
      <div className="space-y-6 w-full min-w-0">

          {/* TAB 1: TRANG CHỦ - CHỈ CHỨA HỒ SƠ SINH VIÊN VÀ BẢNG TIN QUAN TRỌNG */}
          {activeTab === "TRANG_CHU" && (
            <div className="space-y-6 animate-fade-in text-slate-800">

              {/* BANNER THÔNG BÁO CỔNG ĐĂNG KÝ TÍN CHỈ ĐANG MỞ */}
              {openCreditPeriod && (
                <div className="bg-gradient-to-r from-indigo-600 via-indigo-700 to-blue-700 text-white rounded-2xl p-5 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in slide-in-from-top-3 duration-300">
                  <div className="flex items-start gap-3.5">
                    <div className="p-2.5 rounded-xl bg-white/20 backdrop-blur-xs text-white shrink-0">
                      <BookOpen className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 border border-emerald-400/30 text-xs font-black uppercase tracking-wider">
                          🟢 ĐANG MỞ ĐĂNG KÝ
                        </span>
                        <h4 className="font-bold text-white text-base">{openCreditPeriod.name}</h4>
                      </div>
                      <p className="text-xs text-indigo-100 mt-1">
                        Thời hạn đăng ký: Đến hết ngày <strong className="text-white font-semibold">{openCreditPeriod.endDate}</strong> • Giới hạn: <strong className="text-amber-300 font-semibold">{openCreditPeriod.minCreditsPerStudent} - {openCreditPeriod.maxCreditsPerStudent} TC</strong> / sinh viên
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (openCreditPeriod.semesterId) {
                        setSelectedSemesterId(openCreditPeriod.semesterId);
                      }
                      setActiveTab("DANG_KY_TIN_CHI");
                    }}
                    className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shadow-md transition-all cursor-pointer whitespace-nowrap active:scale-95 flex items-center justify-center gap-2 self-start sm:self-auto min-h-[44px]"
                  >
                    <span>VÀO ĐĂNG KÝ TÍN CHỈ NGAY</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* KHỐI QUYỀN BÍ THƯ CHI ĐOÀN: ĐỀ XUẤT NHÂN SỰ BẦU CỬ */}
              {isStudentClassSecretary && myClassCongress && (
                <div className="bg-gradient-to-r from-indigo-900 via-blue-900 to-indigo-950 text-white rounded-3xl p-6 sm:p-7 shadow-xl border border-indigo-500/20 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-5 animate-in slide-in-from-top-3 duration-300">
                  <div className="space-y-1.5 max-w-2xl text-left">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-amber-400 text-amber-950 flex items-center gap-1.5 shadow-xs">
                        <ShieldCheck size={13} />
                        QUYỀN BÍ THƯ CHI ĐOÀN
                      </span>
                      <span className="text-xs font-semibold text-indigo-200">Chi đoàn {myClassCongress.classId}</span>
                      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-white/15 text-indigo-100">
                        Trạng thái: {myClassCongress.status}
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-white leading-tight">
                      Không Gian Điều Hành Bầu Cử & Quản Trị Đại Hội Chi Đoàn
                    </h3>
                    <p className="text-xs text-indigo-200 leading-relaxed">
                      Với tư cách Bí thư Chi đoàn, bạn có quyền: Lập danh sách ứng cử viên 3 hòm phiếu, gửi Cố vấn học tập (CVHT) phê duyệt và toàn quyền KHÓA & MỞ HÒM PHIẾU BẦU CỬ cho cử tri.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActivePortletTab("DAI_HOI_CHI_DOAN")}
                    className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-amber-950 text-xs font-black shadow-md transition-all cursor-pointer whitespace-nowrap active:scale-95 flex items-center justify-center gap-2 self-start sm:self-auto min-h-[44px] shrink-0"
                  >
                    <Vote className="w-4 h-4" />
                    <span>ĐIỀU HÀNH BẦU CỬ NGAY</span>
                  </button>
                </div>
              )}

              {/* BANNER THÔNG BÁO ĐẠI HỘI CHI ĐOÀN (CHO CỬ TRI) */}
              {myClassCongress && !isStudentClassSecretary && (
                <div className="bg-gradient-to-r from-rose-600 via-indigo-700 to-indigo-800 text-white rounded-2xl p-5 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in slide-in-from-top-3 duration-300">
                  <div className="flex items-start gap-3.5">
                    <div className="p-2.5 rounded-xl bg-white/20 backdrop-blur-xs text-white shrink-0">
                      <Vote className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-black uppercase tracking-wider ${
                          myClassCongress.isYouthUnionClosed
                            ? "bg-rose-400/20 text-rose-200 border border-rose-400/30"
                            : !myClassCongress.isYouthUnionApproved
                            ? "bg-amber-400/20 text-amber-200 border border-amber-400/30"
                            : myClassCongress.status === "VOTING" 
                            ? "bg-emerald-400/20 text-emerald-300 border border-emerald-400/30"
                            : "bg-white/20 text-white border border-white/30"
                        }`}>
                          {myClassCongress.isYouthUnionClosed 
                            ? "🔒 ĐÃ ĐÓNG BỞI ĐOÀN PHÂN HIỆU" 
                            : !myClassCongress.isYouthUnionApproved 
                            ? "⏳ CHỜ ĐTN CẤP PHÉP" 
                            : myClassCongress.status === "VOTING" 
                            ? "🗳️ ĐANG MỞ BỎ PHIẾU" 
                            : `🏛️ ${myClassCongress.status}`}
                        </span>
                        <h4 className="font-bold text-white text-base">{myClassCongress.title}</h4>
                      </div>
                      <p className="text-xs text-indigo-100 mt-1">
                        Bầu cử 3 hòm phiếu: BCH Chi đoàn, BCH Chi hội Sinh viên & Ban cán sự lớp • Cử tri đã tham gia: <strong className="text-amber-300 font-semibold">{myClassCongress.voterIds?.length || 0} cử tri</strong>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActivePortletTab("DAI_HOI_CHI_DOAN")}
                    className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-indigo-900 text-xs font-black shadow-md transition-all cursor-pointer whitespace-nowrap active:scale-95 flex items-center justify-center gap-2 self-start sm:self-auto min-h-[44px]"
                  >
                    <span>THAM GIA ĐẠI HỘI NGAY</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* 4-Card Bento Grid Dashboard Overview */}
              {renderDashboardOverviewCards()}

              {/* News Board container */}
              <div className="overflow-hidden space-y-4">
                {renderNewsBoard()}
              </div>

              {/* Integrated portal feed for CLB announcements & activities (Requirement 4 output) */}
              {renderClubFeed()}
            </div>
          )}

          {/* TAB 2: ĐIỂM SỐ TIẾN TRÌNH - CHỨA ĐỒNG HỒ ĐỐI XỨNG CÂN BẰNG TÍCH LŨY */}
          {/* TAB 2: ĐIỂM SỐ TIẾN TRÌNH - GIAO DIỆN HIỆN ĐẠI BENTO GRID ĐỐI XỨNG CÂN BẰNG */}
          {activeTab === "DIEM" && (
            <div className="p-4 sm:p-6 animate-fade-in">
              {renderScoreAndConductView()}
            </div>
          )}

          {/* TAB: ĐĂNG KÝ TÍN CHỈ HỌC PHẦN */}
          {activeTab === "DANG_KY_TIN_CHI" && (
            <div className="p-4 sm:p-6 animate-fade-in">
              <CreditRegistrationStudentView />
            </div>
          )}

          {/* DYNAMIC CONTENT CONTAINER WRAPPER FOR BACKEND DETAILED TABS */}
          {activeTab !== "TRANG_CHU" && activeTab !== "DIEM" && activeTab !== "DANG_KY_TIN_CHI" && (
            <div className="flex flex-col justify-between min-h-[460px] overflow-hidden">
              {/* Tab contents */}
              <div className="p-6 flex-1 overflow-y-auto max-h-[640px] custom-scrollbar">

          {/* TAB: PROGRESS TRACKING & REGISTRATIONS WITH MILESTONES (Requirement #4) */}
          {/* TAB: PROGRESS TRACKING & REGISTRATIONS WITH MILESTONES (Requirement #4) */}
          {activeTab === "HOATDONG" && (
            <div className="space-y-5 animate-fade-in">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-slate-100">
                <div>
                  <h4 className="text-sm font-semibold uppercase tracking-wider text-slate-900">Danh mục hoạt động mở năm học</h4>
                  <p className="text-xs text-slate-500 mt-0.5">Khám phá và đăng ký nhanh hoạt động ngoại khóa, tình nguyện</p>
                </div>
                
                {/* Milestone Filtering tool */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  <button 
                    onClick={() => setActivityMilestone("ALL")}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer min-h-[36px] ${activityMilestone === "ALL" ? "bg-white text-blue-700 shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
                  >
                    Tất cả ({publicActivities.length})
                  </button>
                  <button 
                    onClick={() => setActivityMilestone("WEEK")}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer min-h-[36px] ${activityMilestone === "WEEK" ? "bg-white text-blue-700 shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
                  >
                    Mốc Tuần
                  </button>
                  <button 
                    onClick={() => setActivityMilestone("MONTH")}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer min-h-[36px] ${activityMilestone === "MONTH" ? "bg-white text-blue-700 shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
                  >
                    Mốc Tháng
                  </button>
                  <button 
                    onClick={() => setActivityMilestone("TERM")}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer min-h-[36px] ${activityMilestone === "TERM" ? "bg-white text-blue-700 shadow-xs" : "text-slate-600 hover:text-slate-900"}`}
                  >
                    Mốc Kỳ
                  </button>
                </div>
              </div>

              {/* Activities rendering based on timeline milestone */}
              <div className="space-y-4">
                {publicActivities.filter(filterByMilestone).length === 0 ? (
                  <div className="p-12 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 flex flex-col items-center justify-center space-y-2">
                    <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                      <Calendar size={22} />
                    </div>
                    <p className="text-sm font-semibold text-slate-800">Không có hoạt động nào trong mốc này</p>
                    <p className="text-xs text-slate-500 max-w-sm">Hiện tại chưa có sự kiện mới được phân loại vào mốc thời gian đã chọn.</p>
                  </div>
                ) : (
                  publicActivities.filter(filterByMilestone).map(act => {
                    const studentReg = myAttendance.find(a => a.activityId === act.id);
                    const isRegistered = !!studentReg;
                    
                    const matchRule = criteria.flatMap(c => c.rules).find(r => r.id === act.criteriaId);
                    const actLivePoints = matchRule ? matchRule.points : act.points;
                    
                    // Display Milestone Category tag
                    let milestoneTag = "Mốc Học Kỳ";
                    if (act.id === "ACT_03" || act.title.toLowerCase().includes("hội thảo")) milestoneTag = "Mốc Tuần Này";
                    else if (act.id === "ACT_04" || act.title.toLowerCase().includes("nghị quyết")) milestoneTag = "Mốc Tháng Này";

                    return (
                      <div key={act.id} className="p-5 bg-white rounded-2xl ring-1 ring-slate-900/5 shadow-sm hover:shadow-md transition-all space-y-4">
                        {act.imageUrl && (
                          <div className="w-full aspect-[16/9] rounded-2xl overflow-hidden border border-slate-200/80 relative shrink-0 bg-slate-100 shadow-2xs group/img">
                            <img 
                              src={convertGoogleDriveUrlToDirectUrl(act.imageUrl)} 
                              alt={act.title} 
                              loading="lazy"
                              className="w-full h-full object-cover transition-transform duration-300 group-hover/img:scale-[1.01]" 
                            />
                          </div>
                        )}
                        <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                          <div className="space-y-2 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h5 className="text-sm sm:text-base font-semibold text-slate-900 leading-snug">{act.title}</h5>
                              <span className="text-xs font-semibold px-2.5 py-0.5 bg-blue-50 text-blue-700 ring-1 ring-blue-500/20 rounded-md">
                                {milestoneTag}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500">
                              Đơn vị chủ trì: <span className="font-semibold text-slate-800">{act.orgName}</span>
                            </p>
                            <p className="text-xs text-slate-600 leading-relaxed">{act.description}</p>
                            
                            <div className="flex items-center gap-4 text-xs text-slate-500 pt-1 flex-wrap">
                              <span className="flex items-center gap-1.5 font-mono">
                                <Calendar size={13} className="text-blue-600" />
                                <span>{act.dateTime}</span>
                              </span>
                              <span>
                                Điểm rèn luyện: <strong className="text-emerald-600 font-bold font-mono tabular-nums">+{actLivePoints}đ</strong> (Mục TC{act.criteriaId.substring(2)})
                              </span>
                              {act.maxParticipants !== undefined && act.maxParticipants > 0 && (
                                <span>
                                  Đã đăng ký: <strong className="text-blue-700 font-bold font-mono tabular-nums">{attendance.filter(a => a.activityId === act.id).length}/{act.maxParticipants}</strong>
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="shrink-0 flex flex-col sm:items-end justify-between gap-3 self-stretch sm:self-auto">
                            {/* Registration state */}
                            <div>
                              {isRegistered ? (
                                <span className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold min-h-[44px] ${
                                  studentReg?.attended 
                                    ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-500/20" 
                                    : act.status === "COMPLETED"
                                    ? "bg-slate-100 text-slate-500 ring-1 ring-slate-200"
                                    : "bg-blue-50 text-blue-700 ring-1 ring-blue-500/20"
                                }`}>
                                  {studentReg?.attended ? <CheckCircle size={15} /> : act.status === "COMPLETED" ? <X size={15} /> : <CheckCircle size={15} />}
                                  <span>{studentReg?.attended ? "Đã Điểm Danh Có Mặt" : act.status === "COMPLETED" ? "Đã Kết Thúc Sự Kiện" : "Đã Đăng Ký"}</span>
                                </span>
                              ) : (() => {
                                const count = attendance.filter(a => a.activityId === act.id).length;
                                const isFull = act.maxParticipants !== undefined && act.maxParticipants > 0 && count >= act.maxParticipants;
                                if (isFull) {
                                  return (
                                    <button 
                                      disabled
                                      className="px-4 py-2.5 bg-slate-100 text-slate-400 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-not-allowed min-h-[44px]"
                                    >
                                      <X size={14} />
                                      <span>Hết suất</span>
                                    </button>
                                  );
                                }
                                return (
                                  <button 
                                    onClick={() => { const ok = registerForActivity(act.id, studentId); if (!ok) notifyToast("Đăng ký thất bại! Vui lòng thử lại sau."); }}
                                    className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white text-xs font-semibold rounded-xl shadow-sm shadow-blue-500/20 transition-all flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px]"
                                    disabled={act.status === "COMPLETED"}
                                  >
                                    <Plus size={14} />
                                    <span>Đăng ký tham gia</span>
                                  </button>
                                );
                              })()}
                            </div>

                            {/* Confirmation state indicator */}
                            <div className="text-xs font-mono">
                              {studentReg ? (
                                studentReg.attended ? (
                                  <span className="text-emerald-600 font-semibold flex items-center gap-1">
                                    <CheckCircle size={12} /> {act.status === "COMPLETED" ? "Đã Chốt Có Mặt (CLB)" : "Đã Điểm Danh Có Mặt"}
                                  </span>
                                ) : act.status === "COMPLETED" ? (
                                  <span className="text-rose-500 font-medium flex items-center gap-1">
                                    <X size={12} /> CLB ghi nhận vắng mặt
                                  </span>
                                ) : (
                                  <span className="text-amber-600 font-medium">
                                    ⏳ Đã đăng ký (Chờ CLB điểm danh)
                                  </span>
                                )
                              ) : (
                                <span className="text-slate-400">Chưa đăng ký</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB: CLUB PARTICIPATION - UPGRADED TO MY CLUBS & EXPLORE DIRECTORY */}
          {activeTab === "CLB" && (() => {
            const myJoinedClubs = filteredClubs.filter(org => getMembershipForOrg(org.id)?.status === "ACTIVE");
            const myPendingClubs = filteredClubs.filter(org => getMembershipForOrg(org.id)?.status === "PENDING");
            const otherClubs = filteredClubs.filter(org => !getMembershipForOrg(org.id) || getMembershipForOrg(org.id)?.status === "INACTIVE");
            const recruitingClubs = filteredClubs.filter(org => org.recruitmentOpen && getMembershipForOrg(org.id)?.status !== "ACTIVE");
            const searchedOtherClubs = otherClubs.filter(org => 
              !clubSearchTerm.trim() || 
              org.name.toLowerCase().includes(clubSearchTerm.toLowerCase()) || 
              org.field.toLowerCase().includes(clubSearchTerm.toLowerCase()) ||
              org.leaderName.toLowerCase().includes(clubSearchTerm.toLowerCase())
            );

            return (
              <div className="space-y-6 animate-fade-in">
                {/* 0. SECTION: ĐỢT TUYỂN THÀNH VIÊN ĐANG MỞ */}
                {recruitingClubs.length > 0 && (
                  <div className="p-5 bg-gradient-to-br from-emerald-500/10 via-indigo-500/5 to-blue-500/10 rounded-2xl ring-1 ring-emerald-500/30 space-y-4 shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-500/20 flex items-center justify-center shrink-0">
                          <Sparkles size={16} className="text-emerald-600 animate-pulse" />
                        </span>
                        <div>
                          <h4 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                            <span>Đợt Tuyển Thành Viên Đang Mở</span>
                            <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-mono">
                              {recruitingClubs.length} CLB đang nhận hồ sơ
                            </span>
                          </h4>
                          <p className="text-xs text-slate-600">Cơ hội tham gia sinh hoạt chi hội, rèn luyện kỹ năng và cộng điểm rèn luyện tiêu chí 3 (TC3.3)</p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {recruitingClubs.map(org => {
                        const membership = getMembershipForOrg(org.id);
                        const isPending = membership?.status === "PENDING";
                        return (
                          <div 
                            key={`rec_${org.id}`} 
                            className="p-4 bg-white rounded-xl ring-1 ring-emerald-500/20 shadow-xs hover:shadow-md transition-all flex flex-col justify-between space-y-3"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 ring-1 ring-indigo-500/20">
                                  {org.field}
                                </span>
                                {org.recruitmentDeadline ? (
                                  <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full ring-1 ring-amber-500/20 font-mono">
                                    Hạn chót: {org.recruitmentDeadline}
                                  </span>
                                ) : (
                                  <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full ring-1 ring-emerald-500/20">
                                    Đang nhận hồ sơ
                                  </span>
                                )}
                              </div>
                              <h5 className="text-sm font-extrabold text-slate-900 leading-snug">
                                {org.recruitmentTitle || `Tuyển thành viên ${org.name}`}
                              </h5>
                              {org.recruitmentContent && (
                                <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                                  {org.recruitmentContent}
                                </p>
                              )}
                            </div>

                            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                              <span className="text-xs text-slate-500">
                                CLB: <strong className="text-slate-800">{org.name}</strong>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedClubIdDetail(org.id);
                                  if (!isPending) {
                                    setSrcModalMode("APPLY");
                                    setShowSrcModal(true);
                                  }
                                }}
                                className={`px-3.5 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-all flex items-center gap-1.5 shrink-0 min-h-[38px] ${
                                  isPending 
                                    ? "bg-amber-50 text-amber-800 ring-1 ring-amber-300"
                                    : "bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white shadow-xs"
                                }`}
                              >
                                <FileSignature size={12} />
                                <span>{isPending ? "Hồ sơ đang chờ duyệt" : "Nộp đơn gia nhập ngay"}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 1. SECTION: CÂU LẠC BỘ CỦA TÔI */}
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <Building2 size={16} />
                      </span>
                      <div>
                        <h4 className="text-sm sm:text-base font-semibold text-slate-900 tracking-tight flex items-center gap-2">
                          <span>Câu lạc bộ của tôi</span>
                          {myJoinedClubs.length > 0 && (
                            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-500/20">
                              {myJoinedClubs.length} Đang sinh hoạt
                            </span>
                          )}
                        </h4>
                        <p className="text-xs text-slate-500">Các chi hội, câu lạc bộ bạn đã là thành viên chính thức và đang tham gia hoạt động</p>
                      </div>
                    </div>
                  </div>

                  {myJoinedClubs.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {myJoinedClubs.map(org => {
                        const membership = getMembershipForOrg(org.id)!;
                        const clubActivitiesCount = activities.filter(a => a.orgId === org.id && a.status !== "COMPLETED").length;
                        const clubAnnouncementsCount = announcements.filter(a => a.orgId === org.id).length;

                        return (
                          <div 
                            key={org.id} 
                            className="bg-white rounded-2xl ring-1 ring-slate-900/5 shadow-sm hover:shadow-md transition-all p-5 flex flex-col justify-between group relative overflow-hidden"
                          >
                            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-500" />
                            
                            <div>
                              <div className="flex justify-between items-start gap-2 mb-2.5">
                                <span className="text-xs font-semibold px-2.5 py-0.5 bg-blue-50 text-blue-700 ring-1 ring-blue-500/20 rounded-full">
                                  {org.field}
                                </span>
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-500/20">
                                  <span className="relative flex h-2 w-2">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                                  </span>
                                  <span>{membership.role}</span>
                                </span>
                              </div>

                              <h5 className="text-base font-semibold text-slate-900 group-hover:text-blue-600 transition-colors leading-snug">
                                {org.name}
                              </h5>
                              <p className="text-xs text-slate-500 mt-1">
                                Đại diện Ban chủ nhiệm: <span className="font-semibold text-slate-700">{org.leaderName}</span>
                              </p>

                              <div className="grid grid-cols-2 gap-3 mt-4 pt-3 border-t border-slate-100 text-xs">
                                <div className="bg-slate-50/80 rounded-xl p-3 ring-1 ring-slate-900/5">
                                  <span className="text-xs text-slate-500 block">Sự kiện đang mở</span>
                                  <span className="font-bold text-slate-900 text-sm font-mono tabular-nums mt-0.5 block">{clubActivitiesCount} sự kiện</span>
                                </div>
                                <div className="bg-slate-50/80 rounded-xl p-3 ring-1 ring-slate-900/5">
                                  <span className="text-xs text-slate-500 block">Bảng tin nội bộ</span>
                                  <span className="font-bold text-slate-900 text-sm font-mono tabular-nums mt-0.5 block">{clubAnnouncementsCount} thông báo</span>
                                </div>
                              </div>
                            </div>

                            <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                              <span className="text-xs text-slate-400">
                                Nhiệm kỳ: <strong className="text-slate-700 font-semibold">{membership.term || period.academicYear}</strong>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedClubIdDetail(org.id);
                                  setClubWorkspaceTab("FEED");
                                  setProfileAttachmentInput(membership.attachmentUrl || "");
                                }}
                                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-semibold text-xs sm:text-sm rounded-xl shadow-sm shadow-blue-500/20 transition-all flex items-center gap-1.5 cursor-pointer min-h-[44px]"
                              >
                                <span>Vào không gian CLB</span>
                                <ArrowRight size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-8 bg-slate-50/60 rounded-2xl ring-1 ring-slate-900/5 text-center space-y-2">
                      <div className="w-10 h-10 mx-auto rounded-full bg-blue-50 flex items-center justify-center text-blue-600">
                        <Building2 size={20} />
                      </div>
                      <h5 className="text-sm font-semibold text-slate-800">Bạn chưa tham gia sinh hoạt Câu lạc bộ nào</h5>
                      <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                        Tham gia câu lạc bộ giúp bạn kết nối bạn bè, phát triển kỹ năng và tích lũy điểm rèn luyện tiêu chí 3 (TC3.3). Hãy chọn câu lạc bộ ở danh bạ bên dưới để nộp hồ sơ gia nhập!
                      </p>
                    </div>
                  )}
                </div>

                {/* 2. SECTION: ĐƠN ĐANG CHỜ DUYỆT (NẾU CÓ) */}
                {myPendingClubs.length > 0 && (
                  <div className="p-5 bg-amber-50/60 ring-1 ring-amber-500/20 rounded-2xl space-y-3">
                    <div className="flex items-center gap-2 text-amber-900 font-semibold text-xs sm:text-sm">
                      <Clock size={16} className="text-amber-600 shrink-0" />
                      <span>Bạn có {myPendingClubs.length} đơn đăng ký gia nhập CLB đang chờ Ban chủ nhiệm duyệt:</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {myPendingClubs.map(org => (
                        <div key={org.id} className="p-3.5 bg-white rounded-xl ring-1 ring-amber-500/20 shadow-xs flex items-center justify-between gap-3 text-xs">
                          <div>
                            <span className="font-semibold text-slate-900 block">{org.name}</span>
                            <span className="text-xs text-amber-700 font-medium block mt-0.5">
                              Trạng thái: Đang thẩm định tờ khai gia nhập
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedClubIdDetail(org.id);
                              setIsApplyingClub(false);
                            }}
                            className="px-3.5 py-2 text-xs font-semibold text-amber-800 bg-amber-100 hover:bg-amber-200 active:scale-95 rounded-lg transition-colors cursor-pointer shrink-0 min-h-[38px]"
                          >
                            Xem đơn
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3. SECTION: DANH BẠ KHÁM PHÁ CÁC CLB KHÁC */}
                <div className="space-y-4 pt-3 border-t border-slate-100">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div>
                      <h4 className="text-sm sm:text-base font-semibold text-slate-900">Danh bạ Khám phá Câu lạc bộ</h4>
                      <p className="text-xs text-slate-500">Khám phá và đăng ký tham gia các tổ chức chi hội và câu lạc bộ sinh viên Phân hiệu</p>
                    </div>
                    <div className="relative w-full sm:w-64">
                      <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Tìm theo tên CLB, lĩnh vực..."
                        value={clubSearchTerm}
                        onChange={(e) => setClubSearchTerm(e.target.value)}
                        className="w-full pl-9 pr-3.5 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 focus:outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {searchedOtherClubs.map(org => {
                      const membership = getMembershipForOrg(org.id);
                      const isPending = membership?.status === "PENDING";
                      const isRecruiting = Boolean(org.recruitmentOpen);
                      
                      return (
                        <div 
                          key={org.id} 
                          onClick={() => {
                            setSelectedClubIdDetail(org.id);
                            setIsApplyingClub(false);
                          }}
                          className={`p-5 rounded-2xl shadow-xs hover:shadow-md transition-all flex flex-col justify-between cursor-pointer group ${
                            isRecruiting 
                              ? "ring-1 ring-emerald-500/30 hover:ring-emerald-500/60 bg-gradient-to-br from-white via-emerald-50/15 to-white" 
                              : "ring-1 ring-slate-900/5 hover:ring-blue-500/30 bg-white"
                          }`}
                        >
                          <div>
                            <div className="flex justify-between items-start gap-2 flex-wrap">
                              <span className="text-xs font-semibold px-2.5 py-0.5 bg-blue-50 text-blue-700 ring-1 ring-blue-500/20 rounded-full">
                                {org.field}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {isRecruiting && (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-500/20 font-bold text-xs uppercase">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    Đang mở tuyển
                                  </span>
                                )}
                                <span className="text-xs font-semibold text-blue-600 group-hover:translate-x-0.5 transition-transform flex items-center gap-1">
                                  {isPending ? "Đang chờ duyệt →" : isRecruiting ? "Đăng ký gia nhập →" : "Tìm hiểu & Đăng ký →"}
                                </span>
                              </div>
                            </div>
                            <h5 className="text-sm font-semibold text-slate-900 mt-2.5 group-hover:text-blue-600 transition-colors leading-snug">{org.name}</h5>
                            <p className="text-xs text-slate-500 mt-1">Chủ nhiệm: <span className="font-semibold text-slate-700">{org.leaderName}</span></p>
                            {isRecruiting && org.recruitmentTitle && (
                              <p className="text-xs text-emerald-800 bg-emerald-50/70 px-2.5 py-1 rounded-lg mt-2 font-medium line-clamp-1 border border-emerald-200">
                                📢 {org.recruitmentTitle}
                              </p>
                            )}
                          </div>

                          <div className="pt-3 border-t border-slate-100 mt-3 flex justify-between items-center text-xs">
                            <span className="text-xs text-slate-400 font-mono uppercase">Trực thuộc Phân hiệu</span>
                            {isPending ? (
                              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-500/20">
                                ĐANG CHỜ DUYỆT
                              </span>
                            ) : isRecruiting ? (
                              <span className="text-xs font-bold text-emerald-700 font-mono">
                                {org.recruitmentDeadline ? `Hạn chót: ${org.recruitmentDeadline}` : "Đang nhận hồ sơ"}
                              </span>
                            ) : (
                              <span className="text-xs font-medium text-slate-500 bg-slate-50 px-2.5 py-0.5 rounded-full ring-1 ring-slate-900/5">
                                Chưa tham gia
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

              {/* 4. MODAL: KHÔNG GIAN SINH HOẠT CLB (ACTIVE) HOẶC CHI TIẾT & ĐĂNG KÝ (NON-ACTIVE) */}
                {selectedClubIdDetail && (() => {
                  const club = organizations.find(o => (o.id || "").trim().toUpperCase() === (selectedClubIdDetail || "").trim().toUpperCase());
                  if (!club) return null;

                  const membership = getMembershipForOrg(club.id);
                  const isMemberActive = membership?.status === "ACTIVE";
                  
                  const todayStr = new Date().toISOString().split("T")[0];
                  const activeClubAnns = announcements.filter(ann => {
                    if (ann.orgId !== club.id) return false;
                    // Thông báo nội bộ chỉ dành cho thành viên chính thức
                    if (ann.scope === "INTERNAL" && !isMemberActive) return false;
                    if (!ann.expiryDate) return true;
                    return todayStr <= ann.expiryDate;
                  });

                  const activeClubActs = activities.filter(act => {
                    if (act.orgId !== club.id) return false;
                    const registered = myAttendance.some(r => r.activityId === act.id);
                    if (act.status === "COMPLETED" && !registered) return false;
                    const expiry = (act as any).expiryDate;
                    if (expiry) return todayStr <= expiry;
                    return true;
                  });

                  const clubMembers = members.filter(m => m.orgId === club.id && m.status === "ACTIVE");
                  const isSrcClub = (club.id || "").trim().toUpperCase() === "CLBNCKH" || 
                    (club.id || "").trim().toUpperCase() === "CLB_NCKH" || 
                    (club.name || "").toLowerCase().includes("nghiên cứu khoa học") || 
                    (club.name || "").toLowerCase().includes("src");

                  return (
                    <div className="fixed inset-0 bg-white z-50 flex flex-col overflow-hidden" id="club-workspace-modal">
                      <div className="flex-1 overflow-y-auto flex flex-col">
                        
                        {/* Modal Header */}
                        <div className="bg-gradient-to-r from-indigo-900 via-indigo-800 to-slate-900 px-6 py-5 text-white shrink-0 relative overflow-hidden">
                          <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />
                          <div className="flex flex-wrap sm:flex-nowrap justify-between items-start gap-4 relative z-10">
                            <div className="space-y-1 max-w-xl">
                              <div className="flex items-center gap-2">
                                <span className={`text-xs font-black px-2.5 py-0.5 rounded-full font-mono uppercase tracking-wider ${isMemberActive ? 'bg-emerald-500 text-white' : 'bg-indigo-700 text-indigo-100'}`}>
                                  {isMemberActive ? '⭐ KHÔNG GIAN SINH HOẠT CLB' : 'CHI TIẾT PHÂN HỆ CLB'}
                                </span>
                                <span className="text-xs text-indigo-200 font-medium">
                                  {club.field}
                                </span>
                              </div>
                              <h3 className="text-lg font-black text-white">{club.name}</h3>
                              <p className="text-xs text-indigo-200">
                                Ban chủ nhiệm: <strong className="text-white">{club.leaderName}</strong> • Trực thuộc Phân hiệu Hà Giang
                              </p>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0 self-start">
                              {isSrcClub && (
                                <a
                                  href="https://src-phhg.vercel.app/"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:from-blue-500 hover:to-indigo-500 text-white font-extrabold text-xs shadow-md shadow-indigo-950/40 hover:shadow-indigo-900/60 ring-1 ring-white/20 transition-all cursor-pointer active:scale-95"
                                  title="Chuyển hướng tới Web CLB SRC"
                                >
                                  <Globe size={15} className="shrink-0" />
                                  <span>Truy cập web CLB SRC</span>
                                  <ExternalLink size={13} className="opacity-80 shrink-0" />
                                </a>
                              )}
                              <button 
                                onClick={() => setSelectedClubIdDetail(null)} 
                                className="p-2 text-slate-300 hover:text-white cursor-pointer rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
                                title="Đóng cửa sổ"
                              >
                                <X size={18} />
                              </button>
                            </div>
                          </div>

                          {/* Member Digital Identity Card (If ACTIVE member) */}
                          {isMemberActive && membership && (
                            <div className="mt-4 p-3.5 bg-white/10 backdrop-blur-sm rounded-2xl border border-white/15 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 font-bold">
                                  <Users size={20} />
                                </div>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-extrabold text-white text-sm">{sObj?.name || currentUser?.name}</span>
                                    <span className="text-xs font-black px-2 py-0.5 rounded-md bg-emerald-400 text-slate-950 font-mono">
                                      {membership.role}
                                    </span>
                                  </div>
                                  <p className="text-xs text-indigo-200 font-mono">
                                    MSSV: {studentId} • Lớp: {sObj?.classId || "Chưa phân lớp"}
                                  </p>
                                </div>
                              </div>
                              <div className="text-left sm:text-right">
                                <span className="text-xs text-indigo-200 uppercase block font-mono">Trạng thái sinh hoạt</span>
                                <span className="text-xs font-extrabold text-emerald-300 flex items-center gap-1 sm:justify-end">
                                  <CheckCircle size={12} /> ĐANG SINH HOẠT CHÍNH THỨC
                                </span>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* If ACTIVE: Show 4 workspace tabs. If NOT: show registration / overview */}
                        {isMemberActive ? (
                          <>
                            {/* Tab Bar */}
                            <div className="flex border-b border-slate-200 bg-slate-50/80 px-4 shrink-0 overflow-x-auto text-xs">
                              <button
                                type="button"
                                onClick={() => setClubWorkspaceTab("FEED")}
                                className={`px-4 py-3 font-extrabold flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer shrink-0 ${clubWorkspaceTab === "FEED" ? "border-indigo-600 text-indigo-600 bg-white" : "border-transparent text-slate-500 hover:text-slate-800"}`}
                              >
                                <Megaphone size={14} />
                                <span>Bảng tin & Thông báo ({activeClubAnns.length})</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setClubWorkspaceTab("ACTIVITIES")}
                                className={`px-4 py-3 font-extrabold flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer shrink-0 ${clubWorkspaceTab === "ACTIVITIES" ? "border-indigo-600 text-indigo-600 bg-white" : "border-transparent text-slate-500 hover:text-slate-800"}`}
                              >
                                <Calendar size={14} />
                                <span>Hoạt động CLB ({activeClubActs.length})</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setClubWorkspaceTab("MEMBERS")}
                                className={`px-4 py-3 font-extrabold flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer shrink-0 ${clubWorkspaceTab === "MEMBERS" ? "border-indigo-600 text-indigo-600 bg-white" : "border-transparent text-slate-500 hover:text-slate-800"}`}
                              >
                                <Users size={14} />
                                <span>Danh sách thành viên ({clubMembers.length})</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setClubWorkspaceTab("ATTACHMENT")}
                                className={`px-4 py-3 font-extrabold flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer shrink-0 ${clubWorkspaceTab === "ATTACHMENT" ? "border-indigo-600 text-indigo-600 bg-white" : "border-transparent text-slate-500 hover:text-slate-800"}`}
                              >
                                <FileText size={14} />
                                <span>Hồ sơ & Minh chứng</span>
                              </button>
                            </div>

                            {/* Tab Body Scroll */}
                            <div className="p-6 overflow-y-auto space-y-4 flex-1">
                              {/* 1. BẢNG TIN */}
                              {clubWorkspaceTab === "FEED" && (
                                <div className="space-y-3">
                                  {activeClubAnns.length > 0 ? (
                                    activeClubAnns.map(ann => (
                                      <div key={ann.id} className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-2">
                                        <div className="flex justify-between items-start gap-2">
                                          <div className="flex items-center gap-2 flex-wrap">
                                            <h5 className="font-extrabold text-slate-900 text-xs">{ann.title}</h5>
                                            <span className={`text-xs font-bold px-1.5 py-0.5 rounded-md ${
                                              ann.scope === "PUBLIC"
                                                ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                                                : "bg-purple-50 text-purple-700 border border-purple-200"
                                            }`}>
                                              {ann.scope === "PUBLIC" ? "🌐 Toàn phân hiệu" : "🔒 Nội bộ CLB"}
                                            </span>
                                          </div>
                                          <span className="text-xs font-mono text-slate-400 shrink-0">{ann.createdAt}</span>
                                        </div>
                                        <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">{ann.content}</p>
                                        {ann.attachmentUrl && (
                                          <a 
                                            href={ann.attachmentUrl} 
                                            target="_blank" 
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:underline pt-1"
                                          >
                                            <ExternalLink size={12} />
                                            <span>Xem tệp đính kèm văn bản</span>
                                          </a>
                                        )}
                                      </div>
                                    ))
                                  ) : (
                                    <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                                      <Megaphone size={24} className="mx-auto text-slate-300 mb-2" />
                                      <h6 className="text-xs font-bold text-slate-700">Chưa có thông báo nội bộ mới</h6>
                                      <p className="text-xs text-slate-400">Các thông báo triệu tập, lịch họp định kỳ của Ban chủ nhiệm sẽ được cập nhật tại đây.</p>
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* 2. HOẠT ĐỘNG */}
                              {clubWorkspaceTab === "ACTIVITIES" && (
                                <div className="space-y-3">
                                  {activeClubActs.length > 0 ? (
                                    activeClubActs.map(act => {
                                      const isRegistered = myAttendance.some(r => r.activityId === act.id);
                                      const isInternal = act.scope === "INTERNAL" || act.criteriaId === "CLB_NOIBO";
                                      const canRegister = !isInternal || isMemberActive;

                                      return (
                                        <div key={act.id} className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                                          <div className="space-y-1">
                                            <div className="flex items-center gap-2 flex-wrap">
                                              <span className="text-xs font-black px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded font-mono">
                                                {act.criteriaId} (+{act.points}đ)
                                              </span>
                                              <span className={`text-xs font-bold px-1.5 py-0.5 rounded-md ${
                                                act.scope === "PUBLIC"
                                                  ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                                                  : "bg-purple-50 text-purple-700 border border-purple-200"
                                              }`}>
                                                {act.scope === "PUBLIC" ? "🌐 Toàn phân hiệu" : "🔒 Nội bộ CLB"}
                                              </span>
                                              <span className="text-xs text-slate-400 font-mono">
                                                {act.dateTime || (act as any).date} • {act.location || (act as any).venue}
                                              </span>
                                            </div>
                                            <h5 className="font-extrabold text-slate-900 text-xs">{act.title}</h5>
                                            <p className="text-xs text-slate-500">{act.description}</p>
                                          </div>
                                          {isRegistered ? (() => {
                                            const myAtt = myAttendance.find(r => r.activityId === act.id);
                                            return (
                                              <span className={`px-3 py-1.5 text-xs font-extrabold rounded-xl border flex items-center gap-1 shrink-0 ${
                                                myAtt?.attended 
                                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200" 
                                                  : act.status === "COMPLETED"
                                                  ? "bg-rose-50 text-rose-700 border-rose-200"
                                                  : "bg-blue-50 text-blue-700 border-blue-200"
                                              }`}>
                                                <Check size={12} />
                                                <span>{myAtt?.attended ? "Đã có mặt (CLB)" : act.status === "COMPLETED" ? "Vắng mặt" : "Đã đăng ký tham dự"}</span>
                                              </span>
                                            );
                                          })() : !canRegister ? (
                                            <span 
                                              className="px-3 py-1.5 bg-slate-100 border border-slate-200 text-slate-500 font-bold text-xs rounded-xl select-none shrink-0" 
                                              title="Chỉ thành viên chính thức CLB mới được đăng ký hoạt động này"
                                            >
                                              🔒 Chỉ dành cho thành viên CLB
                                            </span>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const ok = registerForActivity(act.id, studentId);
                                                if (ok) notifyToast(`Đăng ký tham gia "${act.title}" thành công!`);
                                                else notifyToast("Đăng ký thất bại! Vui lòng thử lại sau.");
                                              }}
                                              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-extrabold text-xs rounded-xl shadow-xs cursor-pointer shrink-0"
                                            >
                                              Đăng ký tham gia
                                            </button>
                                          )}
                                        </div>
                                      );
                                    })
                                  ) : (
                                    <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                                      <Calendar size={24} className="mx-auto text-slate-300 mb-2" />
                                      <h6 className="text-xs font-bold text-slate-700">Chưa có hoạt động mới trong kỳ</h6>
                                      <p className="text-xs text-slate-400">Ban chủ nhiệm đang lên kế hoạch hoạt động phong trào tiếp theo cho chi hội.</p>
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* 3. HỘI ĐỒNG THÀNH VIÊN */}
                              {clubWorkspaceTab === "MEMBERS" && (
                                <div className="space-y-3">
                                  <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                                    <span className="text-xs font-bold text-slate-600">
                                      Danh sách thành viên đang sinh hoạt ({clubMembers.length})
                                    </span>
                                    <span className="text-xs text-slate-400">Nhiệm kỳ {membership?.term || period.academicYear}</span>
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {clubMembers.map(m => (
                                      <div key={m.id} className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-3 text-xs">
                                        <div className="flex items-center gap-2.5">
                                          <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 font-extrabold flex items-center justify-center text-xs">
                                            {(m.studentName || m.studentId).charAt(0).toUpperCase()}
                                          </div>
                                          <div>
                                            <span className="font-extrabold text-slate-900 block">{m.studentName || m.studentId}</span>
                                            <span className="text-xs text-slate-400 font-mono">{m.studentId} • Lớp: {m.classId || "K2-GDTH A"}</span>
                                          </div>
                                        </div>
                                        <span className={`text-xs font-black px-2 py-0.5 rounded ${m.role === 'CHỦ NHIỆM' ? 'bg-purple-100 text-purple-800' : m.role === 'BAN CHẤP HÀNH' ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-100 text-slate-700'}`}>
                                          {m.role}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* 4. HỒ SƠ & MINH CHỨNG HỘI VIÊN */}
                              {clubWorkspaceTab === "ATTACHMENT" && (
                                <div className="space-y-4">
                                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                                    <h6 className="font-extrabold text-slate-900 text-xs">Hồ sơ hội viên cá nhân</h6>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                                      <div>
                                        <span className="text-slate-400 block text-xs">Họ và tên:</span>
                                        <span className="font-bold text-slate-800">{membership?.studentName || sObj?.name}</span>
                                      </div>
                                      <div>
                                        <span className="text-slate-400 block text-xs">Mã sinh viên:</span>
                                        <span className="font-bold text-slate-800 font-mono">{membership?.studentId || sObj?.id}</span>
                                      </div>
                                      <div>
                                        <span className="text-slate-400 block text-xs">Lớp:</span>
                                        <span className="font-bold text-slate-800">{membership?.classId || sObj?.classId}</span>
                                      </div>
                                      <div>
                                        <span className="text-slate-400 block text-xs">Chức vụ:</span>
                                        <span className="font-bold text-indigo-600">{membership?.role || "Chưa tham gia"}</span>
                                      </div>
                                      <div>
                                        <span className="text-slate-400 block text-xs">Số điện thoại:</span>
                                        <span className="font-bold text-slate-800">{membership?.phone || sObj?.phone || "Chưa cập nhật"}</span>
                                      </div>
                                      <div>
                                        <span className="text-slate-400 block text-xs">Email:</span>
                                        <span className="font-bold text-slate-800">{membership?.email || sObj?.email || "Chưa cập nhật"}</span>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-2xl space-y-2">
                                    <label className="block text-xs font-bold text-indigo-950">
                                      Đường dẫn Tệp đính kèm cá nhân hội viên (CV, Hồ sơ rèn luyện, Chứng minh thư):
                                    </label>
                                    <div className="flex gap-2">
                                      <input 
                                        type="text"
                                        placeholder="e.g. https://drive.google.com/file/d/abcdefgh_cv.pdf"
                                        value={profileAttachmentInput}
                                        onChange={(e) => setProfileAttachmentInput(e.target.value)}
                                        className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-indigo-500"
                                      />
                                      <button 
                                        onClick={() => {
                                          if (!membership?.id) {
                                            notifyToast("Bạn chưa là thành viên chính thức của CLB này.");
                                            return;
                                          }
                                          updateMemberDetails(membership.id, {
                                            attachmentUrl: profileAttachmentInput
                                          });
                                          notifyToast("Cập nhật tệp đính kèm hội viên thành công! Ban chủ nhiệm CLB đã có thể xem từ hệ quản trị.");
                                        }}
                                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-xl text-xs cursor-pointer shadow-xs active:scale-95"
                                      >
                                        Lưu tệp
                                      </button>
                                    </div>
                                    <span className="text-xs text-slate-500 block">
                                      Ghi chú: Bản đính kèm này sẽ hiển thị trực tiếp cho Ban chủ nhiệm CLB để kiểm duyệt hồ sơ cống hiến thi đua.
                                    </span>
                                  </div>
                                </div>
                              )}
                            </div>
                          </>
                        ) : (
                          /* NON-ACTIVE: CLUB OVERVIEW & JOIN REGISTRATION FORM */
                          <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs">
                              <div>
                                <span className="font-semibold block text-slate-400 text-xs">Đại diện chủ nhiệm:</span>
                                <span className="font-bold text-slate-800">{club.leaderName}</span>
                              </div>
                              <div>
                                <span className="font-semibold block text-slate-400 text-xs">Lĩnh vực phong trào:</span>
                                <span className="font-bold text-slate-800">{club.field}</span>
                              </div>
                              <div>
                                <span className="font-semibold block text-slate-400 text-xs">Cấp tổ chức:</span>
                                <span className="font-bold text-slate-800">Phân hiệu Hà Giang</span>
                              </div>
                              <div>
                                <span className="font-semibold block text-slate-400 text-xs">Trạng thái đăng ký:</span>
                                {club.recruitmentOpen ? (
                                  <span className="inline-flex items-center gap-1.5 font-black text-emerald-600 text-xs">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                    Đang mở tuyển thành viên
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 font-bold text-slate-500 text-xs">
                                    <Lock size={12} className="text-slate-400" />
                                    Đang đóng tuyển
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Recruitment Announcement Notice if open */}
                            {club.recruitmentOpen && (club.recruitmentTitle || club.recruitmentContent) && (
                              <div className="p-4 bg-gradient-to-br from-indigo-50/80 via-blue-50/50 to-slate-50 rounded-2xl border border-indigo-100 shadow-xs space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 text-indigo-900 font-extrabold text-xs">
                                    <Sparkles size={14} className="text-indigo-600" />
                                    <span>{club.recruitmentTitle || `Thông báo tuyển thành viên ${club.name}`}</span>
                                  </div>
                                  {club.recruitmentDeadline && (
                                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-xs font-bold font-mono">
                                      Hạn chót: {club.recruitmentDeadline}
                                    </span>
                                  )}
                                </div>
                                {club.recruitmentContent && (
                                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                                    {club.recruitmentContent}
                                  </p>
                                )}
                              </div>
                            )}

                            {/* STATUS FEEDBACK: PENDING OR REJECTED OR NOT REGISTERED */}
                            {membership?.status === "PENDING" ? (
                              <div className="p-5 bg-amber-50 border border-amber-200 rounded-2xl space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div className="flex items-center gap-2 text-amber-900 font-extrabold text-sm">
                                    <Clock size={16} className="text-amber-600" />
                                    <span>Đơn đăng ký đang chờ Ban chủ nhiệm duyệt</span>
                                  </div>
                                  {membership.applicationData && (
                                    <button
                                      onClick={() => {
                                        setSrcModalMode("VIEW_STUDENT");
                                        setShowSrcModal(true);
                                      }}
                                      className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 active:scale-95 text-white rounded-xl font-bold text-xs cursor-pointer shadow-xs transition-all flex items-center gap-1.5"
                                    >
                                      <FileSignature size={13} />
                                      <span>Xem lại hồ sơ đã nộp</span>
                                    </button>
                                  )}
                                </div>
                                <p className="text-xs text-amber-800 leading-relaxed">
                                  Bạn đã nộp đơn đăng ký gia nhập <strong>{club.name}</strong>. Hồ sơ của bạn đang được Ban chủ nhiệm thẩm định. Bạn sẽ nhận được thông báo phản hồi và kết quả ngay tại đây khi có quyết định!
                                </p>
                              </div>
                            ) : membership?.status === "REJECTED" ? (
                              <div className="p-5 bg-rose-50 border border-rose-200 rounded-2xl space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div className="flex items-center gap-2 text-rose-900 font-extrabold text-sm">
                                    <XCircle size={18} className="text-rose-600" />
                                    <span>Kết quả xét duyệt: Đơn đăng ký không được phê duyệt</span>
                                  </div>
                                  {membership.applicationData && (
                                    <button
                                      onClick={() => {
                                        setSrcModalMode("VIEW_STUDENT");
                                        setShowSrcModal(true);
                                      }}
                                      className="px-3 py-1.5 bg-white text-rose-700 border border-rose-200 hover:bg-rose-100 active:scale-95 rounded-xl font-bold text-xs cursor-pointer transition-all flex items-center gap-1.5"
                                    >
                                      <FileSignature size={13} />
                                      <span>Xem hồ sơ đã nộp</span>
                                    </button>
                                  )}
                                </div>
                                <div className="text-xs text-slate-700 space-y-1.5">
                                  <p className="text-xs text-slate-500">
                                    Người xét duyệt: <strong className="text-slate-800">{membership.reviewedBy || "Ban Chủ nhiệm CLB"}</strong>
                                    {membership.reviewedAt && ` • Ngày: ${new Date(membership.reviewedAt).toLocaleDateString("vi-VN")}`}
                                  </p>
                                  <div className="p-3 bg-white/90 rounded-xl border border-rose-200 text-rose-950 font-medium leading-relaxed">
                                    <strong>Lý do từ chối:</strong> {membership.rejectReason || "Chưa đạt tiêu chí xét duyệt đợt này."}
                                  </div>
                                </div>
                                {club.recruitmentOpen && (
                                  <div className="pt-2 flex justify-end">
                                    <button
                                      onClick={() => {
                                        setSrcModalMode("APPLY");
                                        setShowSrcModal(true);
                                      }}
                                      className="px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-extrabold text-xs rounded-xl shadow-xs cursor-pointer active:scale-95 transition-all flex items-center gap-1.5"
                                    >
                                      <Send size={13} />
                                      <span>Nộp lại đơn đăng ký mới</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-4">
                                <div className={`p-5 rounded-2xl border flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs ${
                                  club.recruitmentOpen ? "bg-indigo-50/60 border-indigo-100" : "bg-slate-50 border-slate-200"
                                }`}>
                                  <div className="space-y-1">
                                    <span className="font-extrabold text-slate-900 block text-sm">
                                      {club.recruitmentOpen ? "Chào bạn sinh viên! Bạn chưa tham gia sinh hoạt chi hội này." : "Cổng tuyển thành viên đang đóng."}
                                    </span>
                                    <p className="text-xs text-slate-500">
                                      {club.recruitmentOpen 
                                        ? "Đợt tuyển sinh hoạt chính thức đang mở. Sinh viên đáp ứng tiêu chí có thể đăng ký gia nhập trực tuyến." 
                                        : "Câu lạc bộ hiện chưa mở cổng hoặc đã kết thúc thời hạn nhận hồ sơ. Vui lòng theo dõi Bảng tin toàn trường để biết thời gian mở đợt tiếp theo."}
                                    </p>
                                  </div>

                                  {club.recruitmentOpen ? (
                                    <button 
                                      onClick={() => {
                                        setSrcModalMode("APPLY");
                                        setShowSrcModal(true);
                                      }}
                                      className="px-5 py-2.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:from-blue-500 hover:to-indigo-500 text-white font-extrabold text-xs rounded-xl cursor-pointer shadow-md hover:shadow-indigo-600/30 active:scale-95 transition-all text-center shrink-0 flex items-center gap-2"
                                    >
                                      <FileSignature size={14} />
                                      <span>Đăng ký gia nhập trực tuyến</span>
                                    </button>
                                  ) : (
                                    <div className="px-4 py-2 bg-slate-200 text-slate-500 font-bold text-xs rounded-xl cursor-not-allowed shrink-0 flex items-center gap-1.5">
                                      <Lock size={13} />
                                      <span>Cổng đăng ký đang đóng</span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Modal Footer */}
                        <div className="bg-slate-50 px-6 py-3.5 border-t border-slate-200 flex justify-end shrink-0">
                          <button 
                            onClick={() => setSelectedClubIdDetail(null)}
                            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 active:scale-95 text-slate-700 rounded-xl font-bold text-xs cursor-pointer transition-colors"
                          >
                            Đóng cửa sổ
                          </button>
                        </div>

                        {/* Club Application Modal */}
                        <SrcApplicationModal
                          isOpen={showSrcModal}
                          onClose={() => setShowSrcModal(false)}
                          mode={srcModalMode}
                          clubName={club.name}
                          initialData={membership?.applicationData}
                          studentDefaults={{
                            name: currentUser?.name || sObj?.name || "",
                            studentId: studentId,
                            classId: sObj?.classId || "",
                            email: currentUser?.email || sObj?.email || "",
                            phone: sObj?.phone || "",
                            dob: sObj?.dob || "2006-01-01",
                            gender: sObj?.gender || "Nam",
                            major: sObj?.major || "Giáo dục Tiểu học",
                            faculty: sObj?.faculty || "Khoa Giáo dục Tiểu học & Mầm non"
                          }}
                          onSubmit={(data) => {
                            joinOrganizationRequest(studentId, club.id, {
                              studentName: data.fullName,
                              gender: data.gender,
                              dob: data.dob,
                              phone: data.phone,
                              email: data.email,
                              major: data.major,
                              applicationData: data
                            });
                            setShowSrcModal(false);
                            notifyToast(`Nộp đơn xin gia nhập CLB "${club.name}" thành công! Ban Chủ nhiệm sẽ thẩm định hồ sơ và phản hồi kết quả.`);
                          }}
                          status={membership?.status}
                          rejectReason={membership?.rejectReason}
                          reviewNote={membership?.reviewNote}
                          reviewedAt={membership?.reviewedAt}
                          reviewedBy={membership?.reviewedBy}
                        />

                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })()}

          {/* TAB: CUSTOM EVIDENCE SUBMISSIONS */}

          {activeTab === "MINHCHUNG" && (
            <div className="space-y-5 text-left">
              <div className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-slate-900/5 flex flex-col sm:flex-row justify-between sm:items-center gap-4">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">Hồ Sơ Minh Chứng Ngoại Lệ</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Nộp hồ sơ minh chứng đóng góp cấp ngoài hệ thống để xét duyệt cộng điểm rèn luyện</p>
                </div>
                <button 
                  onClick={() => setShowEvModal(true)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold rounded-xl shadow-sm shadow-blue-500/20 cursor-pointer transition-all min-h-[44px] shrink-0"
                >
                  <PlusCircle size={15} />
                  <span>Nộp tờ khai ngoại lệ</span>
                </button>
              </div>

              {myEvidence.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-12 text-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50">
                  <div className="w-12 h-12 rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5 flex items-center justify-center text-slate-400 mb-3">
                    <FileText className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm sm:text-base font-semibold text-slate-800">
                    Chưa có minh chứng ngoại lệ nào
                  </h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-md leading-relaxed">
                    Bạn chưa nộp tờ khai minh chứng ngoại hệ thống cho học kỳ này. Nếu bạn có tham gia chiến dịch tình nguyện, hoạt động xã hội hoặc đạt giải khen thưởng bên ngoài, hãy gửi hồ sơ để Ban cán sự và Cố vấn xét duyệt.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowEvModal(true)}
                    className="mt-5 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer min-h-[44px]"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>Nộp minh chứng đầu tiên</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5">
                  {myEvidence.map(ev => (
                    <div key={ev.id} className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-slate-900/5 hover:shadow-md transition-all space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md">
                            Mục TC{ev.criteriaId.substring(2)}
                          </span>
                          <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${
                            ev.status === "APPROVED" 
                              ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20" 
                              : ev.status === "REJECTED" 
                              ? "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20" 
                              : "bg-amber-50 text-amber-700 ring-1 ring-amber-600/20"
                          }`}>
                            {ev.status === "APPROVED" ? "✓ Đã chấp nhận" : ev.status === "REJECTED" ? "✗ Bị từ chối" : "⏳ Chờ BCS duyệt"}
                          </span>
                        </div>
                        <span className="text-sm font-bold text-slate-900 font-mono">
                          +{ev.pointsRequested} điểm
                        </span>
                      </div>

                      <div className="space-y-1">
                        <h5 className="text-sm font-bold text-slate-900">{ev.activityName}</h5>
                        <p className="text-xs text-slate-600 leading-relaxed">{ev.description}</p>
                      </div>

                      <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="flex items-center gap-1.5 font-medium">
                          <span>Tệp minh chứng:</span>
                          <span className="font-mono text-blue-600 underline font-semibold">{ev.proofUrl}</span>
                        </span>
                        <span className="font-mono text-xs text-slate-400">Ngày nộp: {ev.submittedAt}</span>
                      </div>

                      {ev.reviewComment && (
                        <div className="p-3 bg-slate-50 rounded-xl text-xs text-slate-700 border-l-4 border-indigo-400 space-y-0.5">
                          <strong className="text-indigo-900 block font-semibold">Ý kiến phản hồi từ người duyệt:</strong>
                          <p>{ev.reviewComment}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB: THOI_KHOA_BIEU */}
          {activeTab === "THOI_KHOA_BIEU" && (() => {
            const getVNDayOfWeek = () => {
              const day = new Date().getDay();
              if (day === 0) return 8; // Chủ Nhật
              return day + 1;
            };
            const todayVN = getVNDayOfWeek();
            
            // Get all unique classes available in schedules
            const availableClasses = Array.from(new Set([
              ...(sObj?.classId ? [sObj.classId] : []),
              ...schedules.map(s => s.classId)
            ])).filter(Boolean).sort();

            const currentClassToView = selectedStudentScheduleClass || sObj?.classId || availableClasses[0] || "";

            const norm = (str: string) => str.toLowerCase().replace(/[-_\s]/g, "");
            const mySchedules = schedules.filter(s => {
              const matchClass = s.classId === currentClassToView || (currentClassToView && norm(s.classId) === norm(currentClassToView));
              const matchSemester = !selectedStudentScheduleSemesterId || s.semesterId === selectedStudentScheduleSemesterId || !s.semesterId;
              const matchWeek = selectedStudentScheduleWeek === 0 || isWeekInScheduleSlot(s, selectedStudentScheduleWeek);
              return matchClass && matchSemester && matchWeek;
            });

            const todayClasses = mySchedules
              .filter(s => s.dayOfWeek === todayVN)
              .sort((a, b) => a.periodStart - b.periodStart);

            const dayLabels = [
              { day: 2, label: "Thứ Hai", short: "T2" },
              { day: 3, label: "Thứ Ba", short: "T3" },
              { day: 4, label: "Thứ Tư", short: "T4" },
              { day: 5, label: "Thứ Năm", short: "T5" },
              { day: 6, label: "Thứ Sáu", short: "T6" },
              { day: 7, label: "Thứ Bảy", short: "T7" },
              { day: 8, label: "Chủ Nhật", short: "CN" }
            ];

            return (
              <div className="space-y-6 text-left animate-fade-in">
                {/* 1. Today's Highlight widget */}
                <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
                  <div className="border-b border-slate-100 pb-3 mb-4 flex items-center justify-between">
                    <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5 text-slate-800">
                      <Clock size={14} className="text-indigo-600 animate-spin" style={{ animationDuration: '12s' }} />
                      <span>Lịch học hôm nay ({todayVN === 8 ? "Chủ Nhật" : `Thứ ${todayVN}`})</span>
                    </h4>
                    <span className="text-xs text-slate-400 font-mono">Hôm nay</span>
                  </div>

                  {todayClasses.length === 0 ? (
                    <div className="p-8 text-center bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                      <Sparkles className="mx-auto text-indigo-500 mb-2 animate-bounce" size={24} />
                      <strong className="text-slate-700 text-xs block">Không có lịch học nào cho lớp {currentClassToView} hôm nay!</strong>
                      <p className="text-xs text-slate-400 mt-1">Hãy chọn lớp học khác từ ô tìm kiếm bên dưới nếu bạn muốn tra cứu lịch học của các lớp khác.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                      {todayClasses.map(cls => (
                        <div 
                          key={cls.id} 
                          className="p-4 rounded-xl border border-slate-100 bg-indigo-50/10 relative overflow-hidden flex flex-col justify-between"
                          style={{ borderLeft: `4px solid ${cls.colorHex || '#4F46E5'}` }}
                        >
                          <div className="space-y-1">
                            <div className="flex justify-between items-center">
                              <span className="text-xs font-black text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded uppercase tracking-wider">
                                Tiết {cls.periodStart} - {cls.periodEnd} {cls.session ? `(${cls.session})` : ""}
                              </span>
                              {cls.studyMode && (
                                <span className={`text-xs font-bold px-1.5 py-0.2 rounded-sm ${cls.studyMode === "Online" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                                  {cls.studyMode}
                                </span>
                              )}
                            </div>
                            <h5 className="text-xs font-black text-slate-800 mt-1.5">{cls.subjectName}</h5>
                            {cls.subjectCode && (
                              <p className="text-xs font-mono text-slate-400 font-semibold">{cls.subjectCode} {cls.credits ? `• ${cls.credits} Tín chỉ` : ""}</p>
                            )}
                            <p className="text-xs text-slate-500 font-medium mt-1">{cls.teacherName}</p>
                          </div>
                          <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-600 font-mono bg-white border rounded-lg px-2.5 py-1 w-fit shadow-2xs">
                            <MapPin size={11} className="text-rose-500 shrink-0" />
                            <span className="font-bold">{cls.room}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 2. Full Weekly Grid layout */}
                <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
                  <div className="border-b border-slate-100 pb-3 mb-5 flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                    <div>
                      <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5 text-slate-800">
                        <Calendar size={14} className="text-indigo-600" />
                        <span>Bảng thời khóa biểu tuần chi tiết ({currentClassToView})</span>
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">Lịch học chính thức được cập nhật trực tiếp bởi Phòng Đào tạo phân hiệu.</p>
                    </div>

                    <div className="flex items-center gap-3 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-500">Học kỳ:</span>
                        <select 
                          value={selectedStudentScheduleSemesterId}
                          onChange={(e) => setSelectedStudentScheduleSemesterId(e.target.value)}
                          className="text-xs p-1 px-2 border rounded-lg bg-white outline-none cursor-pointer focus:ring-1 focus:ring-indigo-500 font-medium text-slate-700"
                        >
                          {availableScheduleSemesters.map(sem => (
                            <option key={sem.id} value={sem.id}>
                              {sem.name} {sem.id === (period?.id || "HOCKY_1_2026_2027") ? " (Hiện tại)" : ""}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-500">Tuần:</span>
                        <select 
                          value={selectedStudentScheduleWeek}
                          onChange={(e) => setSelectedStudentScheduleWeek(Number(e.target.value))}
                          className="text-xs p-1 px-2 border rounded-lg bg-white outline-none cursor-pointer focus:ring-1 focus:ring-indigo-500 font-medium text-slate-700"
                        >
                          <option value={0}>Tất cả tuần (1-20)</option>
                          {Array.from({ length: 20 }, (_, i) => i + 1).map(w => (
                            <option key={w} value={w}>Tuần {w}</option>
                          ))}
                        </select>
                      </div>

                      {availableClasses.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-500">Lớp:</span>
                          <select 
                            value={currentClassToView}
                            onChange={(e) => setSelectedStudentScheduleClass(e.target.value)}
                            className="text-xs p-1 px-2 border rounded-lg bg-white outline-none cursor-pointer focus:ring-1 focus:ring-indigo-500 font-bold text-indigo-700"
                          >
                            {availableClasses.map(c => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
                    {dayLabels.map(({ day, label }) => {
                      const dayClasses = mySchedules
                        .filter(s => s.dayOfWeek === day)
                        .sort((a, b) => a.periodStart - b.periodStart);
                      const isToday = day === todayVN;

                      return (
                        <div 
                          key={day} 
                          className={`rounded-xl p-3 border flex flex-col space-y-3 min-h-[180px] transition-all ${
                            isToday 
                              ? "bg-indigo-50/20 border-indigo-200 ring-1 ring-indigo-200/50 shadow-xs" 
                              : "bg-slate-50/40 border-slate-200"
                          }`}
                        >
                          <div className="border-b border-slate-200/80 pb-1.5 flex justify-between items-center">
                            <span className={`text-xs font-black tracking-wider uppercase ${isToday ? "text-indigo-700 font-extrabold" : "text-slate-500"}`}>
                              {label}
                            </span>
                            {isToday && (
                              <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 animate-ping"></span>
                            )}
                          </div>

                          <div className="flex-1 flex flex-col space-y-3">
                            {dayClasses.length === 0 ? (
                              <span className="text-xs text-slate-400 italic block py-4 text-center my-auto">Không học</span>
                            ) : (
                              (() => {
                                const morningClasses = dayClasses.filter(s => !s.session || s.session.trim().toLowerCase() === "sáng");
                                const afternoonClasses = dayClasses.filter(s => s.session && s.session.trim().toLowerCase() === "chiều");
                                return (
                                  <>
                                    {/* Sáng */}
                                    <div className="space-y-1.5 flex-1">
                                      <div className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1 border-b border-slate-100 pb-0.5 mb-1.5">
                                        <span>🌅 Sáng</span>
                                      </div>
                                      {morningClasses.length === 0 ? (
                                        <span className="text-xs text-slate-300 italic block py-1 text-center">Không học</span>
                                      ) : (
                                        morningClasses.map(cls => (
                                          <div 
                                            key={cls.id} 
                                            className="p-2 rounded-lg border border-slate-100 bg-white hover:shadow-xs transition-shadow flex flex-col space-y-1 text-xs text-left"
                                            style={{ borderLeft: `3px solid ${cls.colorHex || '#4F46E5'}` }}
                                          >
                                            <div>
                                              <strong className="text-slate-800 font-bold block leading-tight truncate" title={cls.subjectName}>{cls.subjectName}</strong>
                                              {cls.subjectCode && (
                                                <span className="text-xs font-mono text-slate-400 block font-semibold leading-none mt-0.5">{cls.subjectCode} {cls.credits ? `(${cls.credits}TC)` : ""}</span>
                                              )}
                                              <span className="text-xs text-slate-500 block italic mt-0.5 truncate" title={cls.teacherName}>{cls.teacherName}</span>
                                            </div>
                                            <div className="flex justify-between items-center text-xs font-mono text-slate-500 mt-1 bg-slate-50 px-1 rounded">
                                              <span>T{cls.periodStart}-{cls.periodEnd}</span>
                                              <span className="font-bold text-slate-700">{cls.room}</span>
                                            </div>
                                            {cls.studyMode && (
                                              <span className={`text-xs self-start px-1 rounded-xs font-semibold ${cls.studyMode === "Online" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                                                {cls.studyMode}
                                              </span>
                                            )}
                                          </div>
                                        ))
                                      )}
                                    </div>

                                    {/* Chiều */}
                                    <div className="space-y-1.5 flex-1">
                                      <div className="text-xs font-bold text-indigo-500/80 uppercase tracking-wider flex items-center gap-1 border-b border-indigo-50/50 pb-0.5 mb-1.5 mt-2">
                                        <span>🌇 Chiều</span>
                                      </div>
                                      {afternoonClasses.length === 0 ? (
                                        <span className="text-xs text-slate-300 italic block py-1 text-center">Không học</span>
                                      ) : (
                                        afternoonClasses.map(cls => (
                                          <div 
                                            key={cls.id} 
                                            className="p-2 rounded-lg border border-slate-100 bg-white hover:shadow-xs transition-shadow flex flex-col space-y-1 text-xs text-left"
                                            style={{ borderLeft: `3px solid ${cls.colorHex || '#4F46E5'}` }}
                                          >
                                            <div>
                                              <strong className="text-slate-800 font-bold block leading-tight truncate" title={cls.subjectName}>{cls.subjectName}</strong>
                                              {cls.subjectCode && (
                                                <span className="text-xs font-mono text-slate-400 block font-semibold leading-none mt-0.5">{cls.subjectCode} {cls.credits ? `(${cls.credits}TC)` : ""}</span>
                                              )}
                                              <span className="text-xs text-slate-500 block italic mt-0.5 truncate" title={cls.teacherName}>{cls.teacherName}</span>
                                            </div>
                                            <div className="flex justify-between items-center text-xs font-mono text-slate-500 mt-1 bg-slate-50 px-1 rounded">
                                              <span>T{cls.periodStart}-{cls.periodEnd}</span>
                                              <span className="font-bold text-slate-700">{cls.room}</span>
                                            </div>
                                            {cls.studyMode && (
                                              <span className={`text-xs self-start px-1 rounded-xs font-semibold ${cls.studyMode === "Online" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                                                {cls.studyMode}
                                              </span>
                                            )}
                                          </div>
                                        ))
                                      )}
                                    </div>
                                  </>
                                );
                              })()
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}

              </div>
            </div>
          )}
        </div>

      {/* GRAND UNIHUB FOOTER */}
      <footer className="bg-slate-100 p-5 rounded-3xl border border-slate-200 mt-8 text-center flex flex-col sm:flex-row justify-between items-center text-xs text-slate-400 font-medium">
        <span>Cổng thông tin UniHub</span>
        <span className="font-mono mt-1.5 sm:mt-0 flex items-center gap-1.5 text-slate-500 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-2xs">
          <Clock size={11} className="text-indigo-500 animate-spin" style={{ animationDuration: '8s' }} />
          <span>Học kỳ: {period?.semester || "Học kỳ I"} - {period?.academicYear || "2026-2027"}</span>
        </span>
      </footer>

      {/* MODAL EDIT STUDENT PROFILE (Requirement #8) */}
      {showProfileModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-xl ring-1 ring-slate-900/10 max-w-2xl w-full overflow-hidden flex flex-col max-h-[90vh] animate-scale-up">
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 bg-white shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <User size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 leading-tight">
                    Hồ Sơ Cá Nhân & Thiết Lập Tài Khoản
                  </h3>
                  <p className="text-xs text-slate-500">Cập nhật thông tin lý lịch sinh viên và đổi mật khẩu đăng nhập</p>
                </div>
              </div>
              <button 
                onClick={() => setShowProfileModal(false)} 
                className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Profile Tab Navigation */}
            <div className="flex border-b border-slate-100 bg-slate-50/70 p-2 gap-1.5 overflow-x-auto shrink-0 select-none">
              <button
                type="button"
                onClick={() => setActiveProfileTab("personal")}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap min-h-[38px] ${
                  activeProfileTab === "personal"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                }`}
              >
                Cá nhân & Liên lạc
              </button>
              <button
                type="button"
                onClick={() => setActiveProfileTab("family")}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap min-h-[38px] ${
                  activeProfileTab === "family"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                }`}
              >
                Gia đình
              </button>
              <button
                type="button"
                onClick={() => setActiveProfileTab("education")}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap min-h-[38px] ${
                  activeProfileTab === "education"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                }`}
              >
                Học tập & Tài chính
              </button>
              <button
                type="button"
                onClick={() => setActiveProfileTab("account")}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap min-h-[38px] ${
                  activeProfileTab === "account"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                }`}
              >
                Tài khoản & Ảnh
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="flex-1 flex flex-col overflow-hidden">
              <div className="p-6 overflow-y-auto space-y-4 flex-1">
                {profileSuccessMsg && (
                  <div className="p-3 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-500/20 text-xs font-semibold rounded-xl text-center">
                    {profileSuccessMsg}
                  </div>
                )}

                {activeProfileTab === "account" && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Họ tên sinh viên</label>
                      <input 
                        type="text"
                        required
                        value={editName}
                        onChange={(e) => {
                          setEditName(e.target.value);
                          setProfileFields(prev => ({ ...prev, name: e.target.value }));
                        }}
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 text-slate-800 transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ảnh đại diện (URL)</label>
                      <div className="flex flex-col gap-2">
                        <div className="flex gap-2">
                          <input 
                            type="text"
                            placeholder="https://images.unsplash.com/..."
                            value={editAvatar}
                            onChange={(e) => {
                              setEditAvatar(e.target.value);
                              setProfileFields(prev => ({ ...prev, avatar: e.target.value }));
                            }}
                            className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 text-slate-800 font-mono transition-all"
                          />
                          <button 
                            type="button"
                            onClick={() => {
                              const seedUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${studentId}`;
                              setEditAvatar(seedUrl);
                              setProfileFields(prev => ({ ...prev, avatar: seedUrl }));
                            }}
                            className="px-4 bg-slate-100 hover:bg-slate-200 rounded-xl text-slate-700 text-xs font-semibold shrink-0 cursor-pointer min-h-[44px] transition-all"
                          >
                            Mẫu
                          </button>
                        </div>

                        <div className="flex items-center gap-3 bg-slate-50/80 p-3 rounded-xl ring-1 ring-slate-900/5">
                          {editAvatar ? (
                            <img 
                              referrerPolicy="no-referrer"
                              src={editAvatar} 
                              alt="Preview Avatar" 
                              className="w-10 h-10 rounded-full object-cover ring-1 ring-slate-900/10 shrink-0"
                              onError={(e) => {
                                e.currentTarget.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${studentId}`;
                              }}
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                              <ImageIcon size={16} />
                            </div>
                          )}
                          <label className="flex-1 cursor-pointer">
                            <div className="px-3.5 py-2 bg-blue-50 hover:bg-blue-100 rounded-xl text-blue-700 text-xs text-center font-semibold transition-all flex items-center justify-center gap-1.5 min-h-[40px]">
                              {isUploadingAvatar ? (
                                <>
                                  <RefreshCw size={14} className="animate-spin text-blue-600" />
                                  <span>Đang nén...</span>
                                </>
                              ) : (
                                <>
                                  <Upload size={14} />
                                  <span>Tải ảnh từ máy</span>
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
                                    const targetId = sObj?.id || currentUser?.targetId || currentUser?.username || "student";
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
                      <p className="text-xs text-slate-400 mt-1">Ấn nút "Mẫu" để tự động tạo avatar ngẫu nhiên, hoặc tải ảnh từ máy tính của bạn.</p>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Mật khẩu mới</label>
                      <div className="relative">
                        <input 
                          type="text"
                          placeholder="Chưa đổi mật khẩu mới"
                          value={editPassword}
                          onChange={(e) => setEditPassword(e.target.value)}
                          className="w-full pl-9 pr-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 text-slate-800 font-mono transition-all"
                        />
                        <Lock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      </div>
                      <p className="text-xs text-slate-400 mt-1">Mật khẩu này sẽ được lưu để đăng nhập cho các lần sau.</p>
                    </div>
                  </div>
                )}

                {activeProfileTab === "personal" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {STUDENT_FIELDS_META.filter(meta => meta.category === "personal").map(meta => {
                      const isReadOnly = meta.readOnly;
                      const value = (profileFields as any)[meta.key] ?? "";
                      
                      return (
                        <div key={meta.key} className={meta.key === "permanentAddress" || meta.key === "temporaryAddress" ? "sm:col-span-2" : ""}>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">{meta.label}</label>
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
                              className={`w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border focus:outline-none text-slate-800 bg-white transition-all ${
                                isReadOnly ? "bg-slate-50 cursor-not-allowed border-slate-200 text-slate-400 font-medium" : "border-slate-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 cursor-pointer"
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
                              className={`w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border focus:outline-none text-slate-800 transition-all ${
                                isReadOnly ? "bg-slate-50 border-slate-200 text-slate-500 cursor-not-allowed font-medium" : "border-slate-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                              }`}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {activeProfileTab === "family" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {STUDENT_FIELDS_META.filter(meta => meta.category === "family").map(meta => {
                      const value = (profileFields as any)[meta.key] ?? "";
                      return (
                        <div key={meta.key}>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">{meta.label}</label>
                          <input
                            type="text"
                            value={value}
                            onChange={(e) => setProfileFields(prev => ({ ...prev, [meta.key]: e.target.value }))}
                            className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 text-slate-800 transition-all"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}

                {activeProfileTab === "education" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {STUDENT_FIELDS_META.filter(meta => meta.category === "education" || meta.category === "finance").map(meta => {
                      const isReadOnly = meta.readOnly;
                      const value = (profileFields as any)[meta.key] ?? "";
                      return (
                        <div key={meta.key} className={meta.key === "creditClassesList" || meta.key === "enrollmentNotes" ? "sm:col-span-2" : ""}>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">{meta.label}</label>
                          <input
                            type={meta.type === "number" ? "number" : "text"}
                            value={value}
                            disabled={isReadOnly}
                            onChange={(e) => setProfileFields(prev => ({ ...prev, [meta.key]: meta.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value }))}
                            className={`w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border focus:outline-none text-slate-800 transition-all ${
                              isReadOnly ? "bg-slate-50 border-slate-200 text-slate-500 cursor-not-allowed font-medium" : "border-slate-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 p-4 border-t border-slate-100 bg-white shrink-0">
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
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SUBMIT EXCEPTION EVIDENCE FORM */}
      {showEvModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-xl ring-1 ring-slate-900/10 max-w-lg w-full overflow-hidden animate-scale-up">
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 bg-white">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Upload size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 leading-tight">
                    Nộp Tờ Khai Minh Chứng Ngoại Lệ
                  </h3>
                  <p className="text-xs text-slate-500">Đóng góp hoạt động xã hội hoặc thành tích ngoài hệ thống</p>
                </div>
              </div>
              <button 
                onClick={() => setShowEvModal(false)} 
                className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmission} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tên hoạt động xã hội / tình nguyện đóng góp <span className="text-rose-500">*</span>
                </label>
                <input 
                  type="text"
                  required
                  placeholder="VD: Tham gia chiến dịch Mùa hè xanh Hà Giang hoặc giải thể thao..."
                  value={evActivity}
                  onChange={(e) => setEvActivity(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 text-slate-800 transition-all"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tiêu chí áp dụng cộng điểm</label>
                  <select 
                    value={evCriteriaId}
                    onChange={(e) => {
                      const cid = e.target.value;
                      setEvCriteriaId(cid);
                      const matched = exceptionRules.find(r => r.criteriaId === cid);
                      if (matched) {
                        setEvPoints(matched.points);
                      }
                    }}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 bg-white text-slate-800 transition-all cursor-pointer"
                  >
                    {exceptionRules.length > 0 ? (
                      exceptionRules.map(rule => (
                        <option key={rule.criteriaId} value={rule.criteriaId}>
                          {rule.categoryName || `Mục ${rule.criteriaId.substring(2, 3)}`}: {rule.name} (+{rule.points}đ)
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="TC4.1">Mục 4: Hoạt động cộng đồng/xã hội (+10đ)</option>
                        <option value="TC5.3">Mục 5: Khen thưởng biểu dương (+10đ)</option>
                      </>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Điểm tự đề xuất</label>
                  <select 
                    value={evPoints}
                    onChange={(e) => setEvPoints(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 bg-white text-slate-800 transition-all cursor-pointer"
                  >
                    <option value={evPoints}>+{evPoints} Điểm (Theo quy chế)</option>
                    <option value={5}>+5 Điểm</option>
                    <option value={10}>+10 Điểm</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mô tả đóng góp & Chứng cứ tóm tắt <span className="text-rose-500">*</span>
                </label>
                <textarea 
                  required
                  rows={3}
                  placeholder="Mô tả cụ thể thời gian, địa điểm, vai trò, thành tích đạt được để Cố vấn học tập (CVHT) / Bộ phận quản lý xác minh..."
                  value={evDesc}
                  onChange={(e) => setEvDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 text-slate-800 transition-all"
                />
              </div>

              {/* Drag and Drop Box with manual selection capability */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tệp minh chứng đính kèm (Ảnh/PDF)</label>
                <div 
                  className="border-2 border-dashed border-slate-200 hover:border-blue-500 bg-slate-50/60 hover:bg-blue-50/30 p-5 rounded-2xl text-center cursor-pointer transition-all group"
                  onClick={() => document.getElementById("evidence-file-input")?.click()}
                >
                  <div className="w-10 h-10 rounded-full bg-slate-100 group-hover:bg-blue-100 text-slate-500 group-hover:text-blue-600 flex items-center justify-center mx-auto mb-2 transition-all">
                    <Upload size={18} />
                  </div>
                  <p className="text-xs font-semibold text-slate-700 mb-0.5">Kéo thả minh chứng vào đây hoặc click để chọn tệp</p>
                  <p className="text-xs text-slate-400">Hỗ trợ PNG, JPG, PDF tối đa 10MB</p>
                  
                  {evFileMockUrl && (
                    <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 bg-blue-50 text-blue-700 rounded-lg ring-1 ring-blue-500/20 text-xs font-mono font-medium">
                      <span>Đã chọn: {evFileMockUrl}</span>
                    </div>
                  )}
                  <input 
                    type="file" 
                    id="evidence-file-input" 
                    className="hidden" 
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        setEvFile(e.target.files[0]);
                        setEvFileMockUrl(e.target.files[0].name);
                      }
                    }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button 
                  type="button" 
                  onClick={() => setShowEvModal(false)}
                  className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-all cursor-pointer min-h-[44px]"
                >
                  Hủy bỏ
                </button>
                <button 
                  type="submit"
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold rounded-xl shadow-sm shadow-blue-500/20 transition-all cursor-pointer min-h-[44px]"
                >
                  Gửi phê duyệt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SUBMIT GRADE APPEAL FORM */}
      {appealModalSubject && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-xl ring-1 ring-slate-900/10 max-w-md w-full overflow-hidden animate-scale-up">
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 bg-white">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <HelpCircle size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 leading-tight">
                    Nộp Đơn Phúc Khảo Điểm Môn Học
                  </h3>
                  <p className="text-xs text-slate-500">Rà soát và chấm phúc khảo bài thi kết thúc học phần</p>
                </div>
              </div>
              <button 
                onClick={() => setAppealModalSubject(null)} 
                className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {appealSuccessMsg ? (
              <div className="p-6 text-center space-y-3">
                <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto shadow-xs">
                  <CheckCircle size={24} />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">{appealSuccessMsg}</h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                    Giảng viên bộ môn và Phòng Đào tạo sẽ kiểm tra bài thi và phản hồi kết quả sớm nhất.
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => {
                e.preventDefault();
                if (!appealReason.trim() || !appealModalSubject) return;

                submitGradeAppeal({
                  studentId: sObj?.id || currentUser?.targetId || currentUser?.username || "",
                  studentName: sObj?.name || currentUser?.name || "Sinh viên",
                  classId: normalizeClassId(sObj?.classId || ""),
                  semesterId: selectedSemesterId || period?.id || "HOCKY_1_2026_2027",
                  subjectCode: appealModalSubject.code,
                  subjectName: appealModalSubject.name,
                  originalGrade: appealModalSubject.grade,
                  reason: appealReason
                });

                setAppealSuccessMsg("Đã gửi đơn phúc khảo thành công!");
                setTimeout(() => {
                  setAppealModalSubject(null);
                  setAppealReason("");
                  setAppealSuccessMsg("");
                }, 2500);
              }} className="p-6 space-y-4">
                <div className="p-3.5 bg-slate-50/80 rounded-xl ring-1 ring-slate-900/5 text-xs space-y-1.5">
                  <div className="text-slate-600">
                    Học phần: <strong className="text-slate-900 font-semibold">{appealModalSubject.name}</strong> <span className="font-mono text-slate-500">({appealModalSubject.code})</span>
                  </div>
                  <div className="text-slate-600 flex items-center gap-1.5">
                    <span>Điểm tổng kết hiện tại:</span>
                    <strong className="text-blue-700 font-mono font-bold tabular-nums bg-blue-50 px-2 py-0.5 rounded-md">
                      {appealModalSubject.grade}
                    </strong>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Lý do / Nội dung đề nghị phúc khảo <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    required
                    rows={3}
                    placeholder="VD: Điểm thi ghi trong bảng điểm chưa khớp với bài thi kết thúc môn..."
                    value={appealReason}
                    onChange={(e) => setAppealReason(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 text-slate-800 transition-all"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setAppealModalSubject(null)}
                    className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-all cursor-pointer min-h-[44px]"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold rounded-xl shadow-sm shadow-blue-500/20 transition-all cursor-pointer min-h-[44px]"
                  >
                    Nộp đơn phúc khảo
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Printable Transcript Modal (A4 Standard) */}
      {showTranscriptModal && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs z-50 overflow-y-auto p-4 flex items-center justify-center print:p-0 print:bg-white print:static print:z-auto print:inset-auto">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-8 shadow-2xl space-y-6 border border-slate-200 my-8 print:shadow-none print:border-none print:p-0 print:m-0 print:w-full print:max-w-none print:rounded-none">
            <div className="flex justify-between items-center border-b border-slate-200 pb-4 print:hidden">
              <div className="flex items-center gap-2">
                <Printer className="text-blue-600" size={20} />
                <h3 className="text-base font-bold text-slate-800">Phiếu Kết Quả Học Tập Cá Nhân (Bản In / PDF)</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={async () => {
                    setIsGeneratingPdf(true);
                    try {
                      await downloadStudentTranscriptPdf(
                        sObj || null,
                        currentUser,
                        studentGradeRows.map(r => r.sheet),
                        transcriptGpa10,
                        transcriptGpa4,
                        transcriptCredits,
                        transcriptClassification,
                        SEMESTER_LIST.find(s => s.id === selectedSemesterId)?.name || `${period?.semester || "Học kỳ I"} - Năm học ${period?.academicYear || "2026-2027"}`
                      );
                    } catch (err) {
                      console.error("PDF generation failed:", err);
                      notifyToast("Không thể tạo file PDF tự động. Vui lòng thử lại hoặc sử dụng nút In bản A4.");
                    } finally {
                      setIsGeneratingPdf(false);
                    }
                  }}
                  disabled={isGeneratingPdf}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50 transition-all"
                  title="Tải trực tiếp file PDF về máy (Khổ dọc A4 chuẩn)"
                >
                  <Download size={14} />
                  <span>{isGeneratingPdf ? "Đang tạo PDF..." : "Tải file PDF (.pdf)"}</span>
                </button>
                <button
                  onClick={() => window.print()}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
                  title="Mở giao diện in bản A4 hoặc Lưu dạng PDF của trình duyệt"
                >
                  <Printer size={14} />
                  <span>In bản A4</span>
                </button>
                <button
                  onClick={() => setShowTranscriptModal(false)}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>

            {/* Printable Document Sheet */}
            <div id="printable-student-transcript" className="printable-document-container p-6 bg-white border border-slate-300 rounded-xl space-y-6 font-serif text-slate-900 shadow-xs print:p-0 print:border-none print:shadow-none print:rounded-none">
              {/* Header */}
              <div className="text-center space-y-1 border-b border-slate-200 pb-4">
                <div className="text-xs font-bold uppercase tracking-wide text-slate-600">ĐẠI HỌC THÁI NGUYÊN</div>
                <div className="text-sm font-bold uppercase text-blue-900">PHÂN HIỆU ĐẠI HỌC THÁI NGUYÊN TẠI TỈNH HÀ GIANG</div>
                <div className="text-xs font-bold text-slate-500">PHÒNG ĐÀO TẠO, NCKH & HTQT</div>
                <div className="pt-2 text-base font-bold text-slate-900">PHIẾU KẾT QUẢ HỌC TẬP HỌC KỲ</div>
                <div className="text-xs font-sans text-slate-600 italic">
                  {SEMESTER_LIST.find(s => s.id === selectedSemesterId)?.name || `${period?.semester || "Học kỳ I"} - Năm học ${period?.academicYear || "2026-2027"}`}
                </div>
              </div>

              {/* Student Personal Summary */}
              <div className="grid grid-cols-2 gap-4 text-xs font-sans">
                <div>Họ và tên: <strong className="text-slate-900 font-bold uppercase">{sObj?.name || currentUser?.name || "-"}</strong></div>
                <div>Mã sinh viên: <strong className="text-slate-900 font-mono font-bold">{sObj?.id || currentUser?.targetId || currentUser?.username || "-"}</strong></div>
                <div>Ngày sinh: <strong>{sObj?.dob || "-"}</strong></div>
                <div>Giới tính: <strong>{sObj?.gender || "-"}</strong></div>
                <div>Lớp hành chính: <strong>{sObj?.classId || "-"}</strong></div>
                <div>Ngành đào tạo: <strong>{formatFacultyName(sObj?.facultyInCharge || sObj?.facultyId) || "Đại học Thái Nguyên"}</strong></div>
              </div>

              {/* Subject Grades Table */}
              <div className="overflow-x-auto font-sans">
                <table className="w-full text-left text-xs border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 font-bold uppercase text-xs border-b border-slate-300">
                      <th className="p-2 border-r border-slate-300 text-center w-10">STT</th>
                      <th className="p-2 border-r border-slate-300 w-24">Mã HP</th>
                      <th className="p-2 border-r border-slate-300">Tên Học Phần</th>
                      <th className="p-2 border-r border-slate-300 text-center w-12">Số TC</th>
                      <th className="p-2 border-r border-slate-300 text-center w-16">TB Thang 10</th>
                      <th className="p-2 border-r border-slate-300 text-center w-16">Thang 4</th>
                      <th className="p-2 border-r border-slate-300 text-center w-16">Điểm chữ</th>
                      <th className="p-2 text-center w-24">Xếp loại</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {studentGradeRows.length > 0 ? (
                      studentGradeRows.map(({ sheet, match }, idx) => {
                        return (
                          <tr key={sheet.id}>
                            <td className="p-2 border-r border-slate-200 text-center font-mono">{idx + 1}</td>
                            <td className="p-2 border-r border-slate-200 font-mono font-bold">{sheet.subjectCode}</td>
                            <td className="p-2 border-r border-slate-200 font-bold">{sheet.subjectName}</td>
                            <td className="p-2 border-r border-slate-200 text-center font-mono">{sheet.credits}</td>
                            <td className="p-2 border-r border-slate-200 text-center font-mono font-bold">{match?.tb10 ?? "-"}</td>
                            <td className="p-2 border-r border-slate-200 text-center font-mono font-bold">{match?.tb4 ?? "-"}</td>
                            <td className="p-2 border-r border-slate-200 text-center font-mono font-bold text-blue-700">{match?.diemChu ?? "-"}</td>
                            <td className="p-2 text-center font-bold">{match?.xepLoai || "Đạt"}</td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={8} className="p-4 text-center text-slate-500 italic">
                          Chưa có dữ liệu điểm học phần trong học kỳ này
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Semester Summary Box */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-2 gap-4 text-xs font-sans">
                <div>Điểm trung bình học kỳ (Thang 10): <strong className="font-mono text-slate-900">{transcriptGpa10}</strong></div>
                <div>Điểm trung bình học kỳ (Thang 4): <strong className="font-mono text-blue-700">{transcriptGpa4}</strong></div>
                <div>Số tín chỉ đạt trong kỳ: <strong className="font-mono text-slate-900">{transcriptCredits} TC</strong></div>
                <div>Xếp loại học lực: <strong className="text-emerald-700 font-bold">{transcriptClassification}</strong></div>
              </div>

              {/* Verification & Signatures Footer */}
              <div className="pt-4 border-t border-slate-200 flex justify-between items-center text-xs font-sans">
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 bg-slate-100 border border-slate-300 rounded p-1 flex flex-col items-center justify-center text-xs font-mono text-slate-500">
                    <QrCode size={32} className="text-slate-800" />
                    <span>Xác thực</span>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 font-mono">Mã xác thực QR: UNIHUB-PHHG-{sObj?.id || "2026"}</div>
                    <div className="text-xs text-slate-400">Trích xuất tự động từ Hệ thống Quản lý Điểm UniHub HG</div>
                  </div>
                </div>

                <div className="text-center space-y-1 font-serif">
                  <div className="italic text-xs">Hà Giang, ngày {new Date().getDate()} tháng {new Date().getMonth() + 1} năm {new Date().getFullYear()}</div>
                  <div className="font-bold uppercase">TL. GIÁM ĐỐC</div>
                  <div className="font-bold uppercase text-slate-700">TRƯỞNG PHÒNG ĐÀO TẠO</div>
                  <div className="h-12"></div>
                  <div className="font-bold underline text-blue-900">Phòng Đào tạo UniHub HG</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


