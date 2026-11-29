/**
 * Types & Interfaces for UniHub Rèn Luyện
 */

export enum UserRole {
  STUDENT = "STUDENT",                 // Sinh viên
  GROUP_LEADER = "GROUP_LEADER",       // Tổ trưởng
  ORGANIZER = "ORGANIZER",             // CLB / Đoàn / Hội (legacy – tương thích dữ liệu cũ)
  CLUB_MANAGER = "CLUB_MANAGER",       // Câu lạc bộ
  YOUTH_UNION = "YOUTH_UNION",         // Đoàn Thanh niên
  STUDENT_UNION = "STUDENT_UNION",     // Hội Sinh viên
  TRAINING_DEPT = "TRAINING_DEPT",     // Phòng Đào tạo
  CLASS_MONITOR = "CLASS_MONITOR",     // Ban cán sự Lớp (BCS)
  ADVISER = "ADVISER",                 // Cố vấn học tập (CVHT)
  FACULTY = "FACULTY",                 // Văn phòng Khoa
  TEACHER = "TEACHER",                 // Giáo viên / Giảng viên Bộ môn
  ADMIN = "ADMIN"                      // CTHSSV / Admin Hệ thống
}

/** Helper: kiểm tra role có thuộc nhóm hoạt động phong trào (CLB/Đoàn/Hội) */
export const isOrgRole = (role: UserRole | string): boolean =>
  role === UserRole.ORGANIZER ||
  role === UserRole.CLUB_MANAGER ||
  role === UserRole.YOUTH_UNION ||
  role === UserRole.STUDENT_UNION;

/** Helper: Tự động chuyển link Google Drive sang link xem ảnh trực tiếp (lh3.googleusercontent.com) */
export const convertGoogleDriveUrlToDirectUrl = (url?: string): string => {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (/^(javascript|vbscript):/i.test(trimmed) || trimmed.startsWith("//")) {
    return "";
  }

  const driveRegex = /(?:drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?export=view&id=|uc\?id=)|lh3\.googleusercontent\.com\/d\/)([a-zA-Z0-9_-]{25,})/;
  const match = trimmed.match(driveRegex);
  if (match && match[1]) {
    return `https://lh3.googleusercontent.com/d/${match[1]}`;
  }
  return trimmed;
};

export interface UserAccount {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  email: string;
  avatar?: string;
  targetId?: string; // Links to Student ID, Organization ID, Class ID, or Faculty ID if applicable
  isGroupLeader?: boolean;
  groupInCharge?: string;
  monitorTitle?: string;
  classSecretaryForClassId?: string;
}

export interface EvaluationPeriod {
  id: string;
  academicYear: string; // e.g., "2025-2026"
  semester: string;     // e.g., "Học kỳ II"
  startDate: string;
  endDate: string;
  status: "ACTIVE" | "LOCKED";
}

export interface PointCriteria {
  id: string;
  category: string; // e.g. "Ý thức học tập", "Hoạt động Đoàn CLB"
  maxScore: number;
  description: string;
  rules: {
    id: string;
    name: string;
    points: number;
    description: string;
    type: "GPA" | "WARNING" | "ACTIVITY_MEMBER" | "ACTIVITY_LEADER" | "EXCEPTION" | "MANUAL" | "CLASS_MEETING";
  }[];
}

export interface StudentPeriodAcademicData {
  gpa?: number;
  gpa10?: number;
  creditsEarned?: number;
  learningWarning?: boolean;
  learningStatus?: string;
  subjectGrades?: string;
  academicGrade?: string;
  notes?: string;
  updatedAt?: string;
}

export interface SemesterItem {
  id: string;
  name: string;
  isCustom?: boolean;
  term?: string;
  academicYear?: string;
}

export const getStudentStartYear = (student?: { id?: string; classId?: string } | null): number => {
  if (!student) return 2024;
  const classMatch = (student.classId || "").match(/^K(\d+)/i);
  if (classMatch) {
    const kNum = parseInt(classMatch[1], 10);
    return 2022 + kNum;
  }
  const idMatch = (student.id || "").match(/^DTG(\d{2})/i);
  if (idMatch) {
    return 2000 + parseInt(idMatch[1], 10);
  }
  return 2024;
};

export const getSemesterStartYear = (semIdOrYear: string): number => {
  const match = String(semIdOrYear || "").match(/(?:HOCKY_\d_)?(\d{4})/i);
  return match ? parseInt(match[1], 10) : 2024;
};

export const SEMESTER_LIST: SemesterItem[] = [
  { id: "HOCKY_1_2026_2027", name: "Học kỳ I - 2026-2027", academicYear: "2026-2027", term: "Học kỳ I" },
  { id: "HOCKY_2_2025_2026", name: "Học kỳ II - 2025-2026", academicYear: "2025-2026", term: "Học kỳ II" },
  { id: "HOCKY_1_2025_2026", name: "Học kỳ I - 2025-2026", academicYear: "2025-2026", term: "Học kỳ I" },
  { id: "HOCKY_2_2024_2025", name: "Học kỳ II - 2024-2025", academicYear: "2024-2025", term: "Học kỳ II" },
  { id: "HOCKY_1_2024_2025", name: "Học kỳ I - 2024-2025", academicYear: "2024-2025", term: "Học kỳ I" },
  { id: "HOCKY_2_2023_2024", name: "Học kỳ II - 2023-2024", academicYear: "2023-2024", term: "Học kỳ II" },
  { id: "HOCKY_1_2023_2024", name: "Học kỳ I - 2023-2024", academicYear: "2023-2024", term: "Học kỳ I" }
];

export interface Student {
  id: string;           // Mã sinh viên - e.g. "SV20CN01"
  name: string;
  classId: string;      // e.g. "K20-CNTT"
  facultyId: string;    // e.g. "K-CNTT"
  email: string;
  avatar?: string;
  gpa?: number;
  creditsEarned?: number;
  learningWarning?: boolean;
  learningStatus?: string; // "Bình thường", "Bị cảnh báo", "Đình chỉ"
  learningDataLocked?: boolean; // Tín chỉ GPA đã khóa từ phòng đào tạo
  groupName?: string;   // e.g. "Tổ 1"
  academicDataByPeriod?: { [periodId: string]: StudentPeriodAcademicData };
  
  // New fields from training excel template
  gender?: string;         // Giới tính
  dob?: string;            // Ngày sinh
  pob?: string;            // Nơi sinh
  ethnicity?: string;      // Dân tộc
  idCard?: string;         // Số CCCD/CMND
  idCardDate?: string;     // Ngày cấp
  idCardPlace?: string;    // Nơi cấp
  subjects?: string;       // Học phần
  subjectGrades?: string;  // Điểm học phần
  gpa10?: number;          // Điểm hệ 10
  academicGrade?: string;  // Xếp loại học tập
  notes?: string;          // Ghi chú
  updatedAt?: string;      // Ngày cập nhật

  // 44 columns extension
  religion?: string;           // Tôn giáo
  nationality?: string;        // Quốc tịch
  bhyt?: string;               // Mã BHYT
  priorityObject?: string;     // Đối tượng ưu tiên
  priorityArea?: string;       // Khu vực ưu tiên
  phone?: string;              // Số điện thoại
  permanentAddress?: string;   // Địa chỉ thường trú
  permanentProvince?: string;  // Tỉnh/TP thường trú
  permanentWard?: string;      // Xã/Phường thường trú
  temporaryAddress?: string;   // Địa chỉ tạm trú
  
  // Gia đình
  fatherName?: string;         // Họ tên cha
  fatherJob?: string;          // Nghề nghiệp cha
  fatherPhone?: string;        // SĐT cha
  motherName?: string;         // Họ tên mẹ
  motherJob?: string;          // Nghề nghiệp mẹ
  motherPhone?: string;        // SĐT mẹ

  // Học tập & Quản lý vụ
  trainingSystem?: string;     // Hệ đào tạo
  trainingCourse?: string;     // Khóa đào tạo
  trainingMajor?: string;      // Ngành đào tạo
  specialization?: string;     // Chuyên ngành
  facultyInCharge?: string;    // Khoa/Đơn vị quản lý
  academicYears?: string;      // Niên khóa
  adviser?: string;            // Cố vấn học tập
  registeredSubjectsCount?: number; // Số học phần đã đăng ký
  creditClassesList?: string;  // Danh sách lớp tín chỉ
  enrollmentNotes?: string;    // Ghi chú đăng ký học
  accumulatedCredits?: number; // Tín chỉ đã tích lũy
  
  // Tài chính
  totalTuition?: number;       // Tổng học phí phải nộp
  paidTuition?: number;        // Học phí đã nộp
  debtTuition?: number;        // Học phí còn nợ
  paymentStatus?: string;      // Trạng thái thanh toán
}

export interface FieldMeta {
  key: keyof Student;
  label: string;
  category: "personal" | "family" | "education" | "finance" | "other";
  type: "text" | "number" | "select" | "date";
  options?: string[];
  readOnly?: boolean;
}

export const STUDENT_FIELDS_META: FieldMeta[] = [
  { key: "id", label: "Mã sinh viên", category: "personal", type: "text", readOnly: true },
  { key: "name", label: "Họ và tên", category: "personal", type: "text" },
  { key: "gender", label: "Giới tính", category: "personal", type: "select", options: ["Nam", "Nữ", "Khác"] },
  { key: "dob", label: "Ngày sinh", category: "personal", type: "date" },
  { key: "pob", label: "Nơi sinh", category: "personal", type: "text" },
  { key: "ethnicity", label: "Dân tộc", category: "personal", type: "text" },
  { key: "religion", label: "Tôn giáo", category: "personal", type: "text" },
  { key: "nationality", label: "Quốc tịch", category: "personal", type: "text" },
  { key: "idCard", label: "Số CCCD/CMND", category: "personal", type: "text" },
  { key: "idCardDate", label: "Ngày cấp CCCD/CMND", category: "personal", type: "date" },
  { key: "idCardPlace", label: "Nơi cấp CCCD/CMND", category: "personal", type: "text" },
  { key: "bhyt", label: "Mã BHYT", category: "personal", type: "text" },
  { key: "priorityObject", label: "Đối tượng ưu tiên", category: "personal", type: "text" },
  { key: "priorityArea", label: "Khu vực ưu tiên", category: "personal", type: "text" },
  { key: "email", label: "Email", category: "personal", type: "text" },
  { key: "phone", label: "Số điện thoại", category: "personal", type: "text" },
  { key: "permanentAddress", label: "Địa chỉ thường trú", category: "personal", type: "text" },
  { key: "permanentProvince", label: "Tỉnh/TP thường trú", category: "personal", type: "text" },
  { key: "permanentWard", label: "Xã/Phường thường trú", category: "personal", type: "text" },
  { key: "temporaryAddress", label: "Địa chỉ tạm trú", category: "personal", type: "text" },
  
  // Gia đình
  { key: "fatherName", label: "Họ tên cha", category: "family", type: "text" },
  { key: "fatherJob", label: "Nghề nghiệp cha", category: "family", type: "text" },
  { key: "fatherPhone", label: "SĐT cha", category: "family", type: "text" },
  { key: "motherName", label: "Họ tên mẹ", category: "family", type: "text" },
  { key: "motherJob", label: "Nghề nghiệp mẹ", category: "family", type: "text" },
  { key: "motherPhone", label: "SĐT mẹ", category: "family", type: "text" },
  
  // Đào tạo / Học vụ (Chỉ đọc đối với Sinh viên - do Phòng Đào tạo quản lý)
  { key: "classId", label: "Lớp hành chính", category: "education", type: "text", readOnly: true },
  { key: "trainingSystem", label: "Hệ đào tạo", category: "education", type: "text", readOnly: true },
  { key: "trainingCourse", label: "Khóa đào tạo", category: "education", type: "text", readOnly: true },
  { key: "trainingMajor", label: "Ngành đào tạo", category: "education", type: "text", readOnly: true },
  { key: "specialization", label: "Chuyên ngành", category: "education", type: "text", readOnly: true },
  { key: "facultyInCharge", label: "Khoa/Đơn vị quản lý", category: "education", type: "text", readOnly: true },
  { key: "academicYears", label: "Niên khóa", category: "education", type: "text", readOnly: true },
  { key: "adviser", label: "Cố vấn học tập", category: "education", type: "text", readOnly: true },
  { key: "registeredSubjectsCount", label: "Số học phần đã đăng ký", category: "education", type: "number", readOnly: true },
  { key: "creditClassesList", label: "Danh sách lớp học phần", category: "education", type: "text", readOnly: true },
  { key: "enrollmentNotes", label: "Ghi chú đăng ký học", category: "education", type: "text", readOnly: true },
  { key: "accumulatedCredits", label: "Tín chỉ đã tích lũy", category: "education", type: "number", readOnly: true },
  
  // Tài chính (Chỉ đọc đối với Sinh viên - do Phòng Kế hoạch - Tài chính quản lý)
  { key: "totalTuition", label: "Tổng học phí phải nộp", category: "finance", type: "number", readOnly: true },
  { key: "paidTuition", label: "Học phí đã nộp", category: "finance", type: "number", readOnly: true },
  { key: "debtTuition", label: "Học phí còn nợ", category: "finance", type: "number", readOnly: true },
  { key: "paymentStatus", label: "Trạng thái thanh toán", category: "finance", type: "text", readOnly: true },
  
  // Khác
  { key: "notes", label: "Ghi chú", category: "other", type: "text" },
  { key: "updatedAt", label: "Ngày cập nhật", category: "other", type: "text", readOnly: true }
];

export const isStudentProfileComplete = (s: any): boolean => {
  if (!s) return false;

  // 1. Essential key fields required for a complete profile
  const essentialKeys: string[] = [
    "name", "gender", "dob", "pob", "ethnicity", "idCard", 
    "phone", "permanentAddress"
  ];

  const hasAllEssentials = essentialKeys.every(k => {
    const val = s[k];
    if (val === undefined || val === null) return false;
    const str = String(val).trim();
    return str !== "" && str !== "-";
  });

  if (!hasAllEssentials) return false;

  // 2. Count total filled fields out of 44
  let filled = 0;
  STUDENT_FIELDS_META.forEach(f => {
    const val = s[f.key];
    if (val !== undefined && val !== null) {
      const str = String(val).trim();
      if (str !== "" && str !== "-") {
        filled++;
      }
    }
  });

  return filled >= 20;
};

export interface SrcClubApplication {
  fullName: string;
  dob: string;
  gender: string;
  studentId: string;
  academicYear: string; // Khóa
  classId: string;
  major: string;
  faculty: string;
  phone: string;
  email: string;
  zalo?: string;
  researchFields: string[];
  otherResearchField?: string;
  skills: string[];
  otherSkill?: string;
  academicExperience?: string;
  joinReason: string;
  desiredSubgroup: string[];
  firstYearGoal: string;
  agreedTerms: boolean;
  submittedAt: string;
}

export interface Organization {
  id: string;           // Code - e.g. "UNITECH"
  name: string;
  type: "CLB" | "DOAN" | "HOI";
  leaderName: string;
  field: string;        // Lĩnh vực hoạt động
  level: "TRUONG" | "KHOA";
  recruitmentOpen?: boolean;
  recruitmentTitle?: string;
  recruitmentContent?: string;
  recruitmentDeadline?: string;
  recruitmentTarget?: string;
  recruitmentUpdatedAt?: string;
}

export interface OrganizationMember {
  id: string;
  studentId: string;
  classId: string;
  orgId: string;
  role: "CHỦ NHIỆM" | "BAN CHẤP HÀNH" | "ỦY VIÊN" | "THÀNH VIÊN";
  joinedDate: string;
  term: string; // Nhiệm kỳ: e.g. "2025-2026"
  status: "PENDING" | "ACTIVE" | "INACTIVE" | "REJECTED";
  
  // Custom club membership attachment fields
  gender?: string;
  dob?: string;
  ethnicity?: string;
  email?: string;
  phone?: string;
  permanentAddress?: string;
  temporaryAddress?: string;
  major?: string;
  facultyInCharge?: string;
  studentName?: string;
  attachmentUrl?: string;

  // Detailed recruitment application data & review feedback
  applicationData?: SrcClubApplication;
  rejectReason?: string;
  reviewNote?: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export interface ExtracurricularActivity {
  id: string;
  title: string;
  orgId: string; // Đơn vị tổ chức
  orgName: string;
  criteriaId: string; // Tiêu chí cộng điểm: e.g. "TC3.1"
  points: number;
  dateTime: string;
  location: string;
  description: string;
  registrationOpen: boolean;
  status: "UPCOMING" | "ONGOING" | "COMPLETED"; // Completed means attendance list has been verified
  imageUrl?: string;
  expiryDate?: string; // Customizable display expiry date
  maxParticipants?: number;
  scope?: "PUBLIC" | "INTERNAL"; // PUBLIC: toàn phân hiệu, INTERNAL: chỉ nội bộ CLB
  completedAt?: string; // Thời điểm chốt danh sách sự kiện
  verifiedBy?: string; // Ban chủ nhiệm/người thực hiện chốt sổ
}

export interface ActivityAttendance {
  id: string;
  activityId: string;
  studentId: string;
  studentName: string;
  classId: string;
  registeredAt: string;
  role: "MEM" | "BTC" | "SUPPORTER"; // Thành viên, Ban tổ chức, Hỗ trợ
  attended: boolean;
  verified: boolean; // Chốt danh sách có mặt hay chưa
  verifiedAt?: string;
  verifiedBy?: string;
}

export interface EvidenceSubmission {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  criteriaId: string; // e.g. "TC4.1"
  activityName: string; // Hoạt động ngoài hệ thống
  description: string;
  pointsRequested: number;
  proofUrl: string; // For mock, a text or simulated image
  submittedAt: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedBy?: string;
  reviewComment?: string;
}

export interface ClassReviewState {
  classId: string;
  representativeApproved: boolean; // BCS Lớp đã duyệt
  adviserApproved: boolean;        // GVCN đã duyệt
  facultyApproved?: boolean;       // KHOA đã duyệt
  adminApproved?: boolean;         // PCTHSSV/Phân hiệu đã duyệt
  adviserComment?: string;
  facultyComment?: string;
  adminComment?: string;
  representativeApprovedAt?: string;
  adviserApprovedAt?: string;
  facultyApprovedAt?: string;
  adminApprovedAt?: string;
}

export interface DailyAttendanceReport {
  id: string;
  classId: string;
  date: string;
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  absentees: {
    studentId: string;
    studentName: string;
    type: "PHÉP" | "KHÔNG_PHÉP";
    reason?: string;
  }[];
  reportedBy: string;
  reportedAt: string;
}

export interface ScoreFeedback {
  id: string;
  fromRole: UserRole;
  fromName: string;
  toClassId: string;
  studentId?: string;
  comment: string;
  createdAt: string;
  resolved: boolean;
}

export interface GroupEvaluationCriteria {
  id: string;
  name: string;
  minExcellentPercent: number; // Tỉ lệ Xuất sắc/Tốt tối thiểu
  maxWeakPercent: number;      // Tỉ lệ Yếu/Kém tối đa
  description: string;
}

export interface FacultyReviewState {
  facultyId: string;
  locked: boolean;
  lockedAt?: string;
  lockedBy?: string;
}

export interface EvaluationResult {
  studentId: string;
  studentName: string;
  classId: string;
  facultyId: string;
  periodId: string;
  
  // Scores breakdowns
  studyPoints: number;        // TC1: Ý thức học tập (Max 20)
  violationPoints: number;    // TC2: Ý thức nội quy (Max 25 - starts at 25, subtract violations)
  extracurricularPoints: number; // TC3: Tham gia CLB/hoạt động (Max 30)
  communityPoints: number;    // TC4: Hoạt động xã hội, lớp (Max 15)
  achievementPoints: number;  // TC5: Chức vụ, khen thưởng (Max 10)
  
  totalPoints: number;        // Tổng điểm rèn luyện (Max 100)
  grade: "XUẤT SẮC" | "TỐT" | "KHÁ" | "TRUNG BÌNH" | "YẾU" | "KÉM";
  
  status: "AUTO" | "PENDING_CLASS" | "APPROVED_CLASS" | "APPROVED_ADVISER" | "APPROVED_FACULTY" | "APPROVED_ADMIN" | "LOCKED";
  adviserNotes?: string;
  
  // Traceability logs explaining how points are formulated
  logs: {
    criteriaId: string;
    points: number;
    reason: string;
    source: string; // "ĐÀO TẠO", "CLB_ATTENDANCE", "MINH_CHỨNG", "BCS_DUYỆT", "GV_ĐIỀU_CHỈNH"
    timestamp: string;
  }[];

  groupLeaderScore?: {
    studyPoints: number;
    violationPoints: number;
    extracurricularPoints: number;
    communityPoints: number;
    achievementPoints: number;
    totalPoints: number;
    comment?: string;
    approved: boolean;
    approvedAt?: string;
  };

  /** Phiếu Sinh viên tự đánh giá ĐRL 5 tiêu chí (Thông tư 16/2015/TT-BGDĐT) */
  studentSelfScore?: {
    studyPoints: number;
    violationPoints: number;
    extracurricularPoints: number;
    communityPoints: number;
    achievementPoints: number;
    totalPoints: number;
    selfComment?: string;
    submittedAt: string;
  };
}

export interface ClubAnnouncement {
  id: string;
  orgId: string;
  orgName: string;
  title: string;
  content: string;
  createdAt: string;
  expiryDate: string; // Customizable expiry date
  activityId?: string;
  imageUrl?: string;
  isRecruitment?: boolean; // When true, displays on all students feed
  scope?: "PUBLIC" | "INTERNAL"; // PUBLIC: toàn phân hiệu, INTERNAL: chỉ nội bộ CLB
}

export interface ScheduleSlot {
  id: string;            // Mã định danh duy nhất (UUID)
  classId: string;       // Lớp áp dụng (e.g. "K20-CNTT", "K2-GDTH-A")
  className?: string;    // Tên lớp (e.g. "K2 GDTH A")
  subjectName: string;   // Tên học phần (e.g. "CSTN&XH")
  subjectCode?: string;  // Mã học phần (e.g. "HKO4587520")
  credits?: number;      // Số tín chỉ (e.g. 2)
  teacherName: string;   // Tên giảng viên
  dayOfWeek: number;     // Thứ trong tuần (2: Thứ Hai, ..., 8: Chủ Nhật)
  session?: string;      // Buổi (Sáng/Chiều)
  periodStart: number;   // Tiết bắt đầu (e.g. 1)
  periodEnd: number;     // Tiết kết thúc (e.g. 3)
  room: string;          // Phòng học (e.g. "102B")
  semester: string;      // Học kỳ (e.g. "II")
  semesterId?: string;   // Mã học kỳ (e.g. "HOCKY_2_2025_2026")
  weekRange?: string;    // Chuỗi tuần học (e.g. "1-15", "1-9", "10-18")
  startWeek?: number;    // Tuần bắt đầu (e.g. 1)
  endWeek?: number;      // Tuần kết thúc (e.g. 15)
  academicYear?: string; // Năm học (e.g. "2025-2026")
  studyMode?: string;    // Hình thức học (e.g. "Trực tiếp", "Online")
  colorHex?: string;     // Màu sắc đại diện hiển thị trên lịch tuần
}

export const parseWeekRange = (weekRangeStr?: string): { startWeek: number; endWeek: number; activeWeeks: number[] } => {
  if (!weekRangeStr) return { startWeek: 1, endWeek: 15, activeWeeks: Array.from({ length: 15 }, (_, i) => i + 1) };
  
  const str = weekRangeStr.trim();
  const rangeMatch = str.match(/(\d+)\s*-\s*(\d+)/);
  if (rangeMatch) {
    const start = parseInt(rangeMatch[1]);
    const end = parseInt(rangeMatch[2]);
    const activeWeeks: number[] = [];
    for (let w = Math.min(start, end); w <= Math.max(start, end); w++) {
      activeWeeks.push(w);
    }
    return { startWeek: start, endWeek: end, activeWeeks };
  }

  const parts = str.split(/[,;\s]+/).map(p => parseInt(p)).filter(p => !isNaN(p));
  if (parts.length > 0) {
    const start = Math.min(...parts);
    const end = Math.max(...parts);
    return { startWeek: start, endWeek: end, activeWeeks: parts };
  }

  return { startWeek: 1, endWeek: 15, activeWeeks: Array.from({ length: 15 }, (_, i) => i + 1) };
};

export const isWeekInScheduleSlot = (slot: ScheduleSlot, targetWeek: number): boolean => {
  if (!targetWeek || targetWeek === 0) return true;
  const { activeWeeks } = parseWeekRange(slot.weekRange);
  return activeWeeks.includes(targetWeek);
};

export interface GroupAttendanceReport {
  id: string;
  classId: string;
  groupName: string; // e.g. "Tổ 1"
  date: string; // YYYY-MM-DD
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  absentees: {
    studentId: string;
    studentName: string;
    type: "PHÉP" | "KHÔNG_PHÉP";
    reason?: string;
  }[];
  reportedBy: string; // Tên Tổ trưởng
  reportedAt: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface SystemFeedback {
  id: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  category: string; // e.g. "Giao diện", "Tính năng", "Báo lỗi", "Khác"
  title: string;
  content: string;
  createdAt: string;
}

export interface ThemeConfig {
  loginBgUrl?: string;
  loginBgUrls?: string[];
  bgTransitionInterval?: number; // In seconds (default: 5)
  logoUrl?: string;
  loginTitle?: string;
  loginSubtitle?: string;
  bgOverlayOpacity?: number;
  contactAddress?: string;
  contactEmail?: string;
  contactPhone?: string;
}

/** Phân công giảng dạy theo Học kỳ (Do Phòng Đào tạo tạo hoặc Import) */
export interface CourseClassAssignment {
  id: string;             // UUID hoặc `HP_${semesterId}_${classId}_${subjectCode}`
  semesterId: string;     // e.g. "HOCKY_2_2025_2026"
  semesterName?: string;  // e.g. "Học kỳ II - 2025-2026"
  classId: string;        // e.g. "K20-CNTT", "K2-GDTH-A"
  className?: string;     // e.g. "K2 GDTH A"
  subjectCode: string;    // e.g. "VPS7251"
  subjectName: string;    // e.g. "Cơ sở Tự nhiên - xã hội", "Tiếng Việt..."
  credits: number;        // e.g. 4
  teacherId: string;      // Email hoặc Mã GV được phân công (e.g. "gv_nguyenvana")
  teacherName: string;    // Họ tên Giảng viên
  status: "PENDING" | "DRAFT" | "SUBMITTED" | "LOCKED" | "UNLOCKED";
  updatedAt?: string;
}

/** Điểm của 1 sinh viên trong 1 môn học phần */
export interface SubjectStudentGrade {
  studentId: string;
  studentName: string;
  gender?: string;
  dob?: string;
  classId: string;
  cc?: number | string;      // Điểm chuyên cần (0-10 hoặc "-")
  tx1?: number | string;     // Thường xuyên 1
  tx2?: number | string;     // Thường xuyên 2
  dk1?: number | string;     // Định kỳ 1
  dk2?: number | string;     // Định kỳ 2
  exam?: number | string;    // Điểm thi học kỳ
  tb10?: number | string;    // Điểm Trung bình Thang 10
  tb4?: number | string;     // Điểm Trung bình Thang 4
  diemChu?: string;          // Điểm chữ (A+, A, B+, B, C+, C, D+, D, F)
  xepLoai?: string;          // Xếp loại môn (Xuất sắc, Giỏi, Khá, Trung bình, Yếu, Kém, Đạt, Không đạt)
  notes?: string;
}

/** Bảng điểm đầy đủ của 1 môn học phần (Giáo viên bộ môn nạp) */
export interface SubjectGradeSheet {
  id: string;               // e.g. `GRADE_${semesterId}_${classId}_${subjectCode}`
  semesterId: string;       // e.g. "HOCKY_2_2025_2026"
  classId: string;          // e.g. "K2-GDTH-A"
  subjectCode: string;      // e.g. "VPS7251"
  subjectName: string;      // e.g. "Cơ sở Tự nhiên - xã hội"
  credits: number;          // e.g. 4
  teacherId: string;        // ID / Email giáo viên
  teacherName: string;      // Họ tên giáo viên
  status: "DRAFT" | "SUBMITTED" | "LOCKED" | "UNLOCKED";
  grades: SubjectStudentGrade[];
  updatedAt: string;
  submittedAt?: string;
}

/** Yêu cầu mở khóa nạp lại điểm từ Giảng viên gửi Phòng Đào tạo */
export interface GradeUnlockRequest {
  id: string;
  sheetId: string;
  semesterId: string;
  classId: string;
  subjectCode: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
  reason: string;
  requestedAt: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedAt?: string;
  reviewedBy?: string;
}

/** Đơn nộp phúc khảo điểm môn học từ Sinh viên */
export interface GradeAppeal {
  id: string;
  sheetId?: string;
  studentId: string;
  studentName: string;
  classId: string;
  semesterId: string;
  subjectCode: string;
  subjectName: string;
  originalGrade: string; // Điểm ban đầu
  oldGrade?: string; // Tương thích ngược alias cũ
  reason: string;
  requestedAt: string;
  status: "PENDING" | "REVIEWING" | "UPDATED" | "REJECTED";
  response?: string;
  newGrade?: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

/** Nhật ký thay đổi & lịch sử sửa điểm học phần */
export interface GradeAuditLog {
  id: string;
  semesterId: string;
  classId: string;
  subjectCode: string;
  subjectName: string;
  action: "NẠP_MỚI" | "SỬA_ĐIỂM" | "LƯU_NHÁP" | "CHỐT_NỘP" | "MỞ_KHÓA" | "PHÚC_KHẢO" | string;
  actor?: string;
  userEmail: string;
  userName: string;
  userRole: string;
  studentId?: string;
  studentName?: string;
  oldValue?: string;
  newValue?: string;
  reason?: string;
  timestamp: string;
}

/** Cấu hình Trọng số & Quy tắc làm tròn điểm */
export interface GradingRulesConfig {
  ccWeight: number;    // % Chuyên cần (vd: 10)
  processWeight: number; // % Điểm quá trình/thường xuyên (vd: 30)
  examWeight: number;   // % Điểm thi kết thúc HP (vd: 60)
  roundingDecimals: number; // Số chữ số thập phân làm tròn (vd: 1)
  passScoreMin10: number;   // Điểm tối thiểu đạt môn hệ 10 (vd: 4.0)
}

/** Dữ liệu đóng gói trong Thùng Rác (lưu ngầm 7 ngày) */
export interface RecycleBinItem {
  id: string; // e.g. "CLASS_K20-CNTT"
  type: "CLASS";
  name: string;
  deletedAt: string;
  expiresAt: string;
  deletedBy: string;
  itemCount: number;
  data: {
    students: Student[];
    users: UserAccount[];
    results: EvaluationResult[];
    schedules: ScheduleSlot[];
    teacherAssignments: CourseClassAssignment[];
    subjectGradeSheets?: SubjectGradeSheet[];
    classReviews?: ClassReviewState[];
    dailyAttendance?: DailyAttendanceReport[];
    groupAttendances?: GroupAttendanceReport[];
    feedbacks?: ScoreFeedback[];
    unlockRequests?: GradeUnlockRequest[];
    gradeAppeals?: GradeAppeal[];
    evidence?: EvidenceSubmission[];
    members?: OrganizationMember[];
    attendance?: ActivityAttendance[];
    isCustomClass?: boolean;
  };
}

/** Đợt đăng ký tín chỉ học kỳ */
export interface RegistrationPeriod {
  id: string;                    // e.g. "REGPERIOD_HOCKY_2_2025_2026"
  semesterId: string;            // FK: "HOCKY_2_2025_2026"
  semesterName?: string;         // e.g. "Học kỳ II - 2025-2026"
  name: string;                  // "Đăng ký tín chỉ HK II năm 2025-2026"
  startDate: string;             // ISO 8601
  endDate: string;               // ISO 8601
  status: "UPCOMING" | "OPEN" | "CLOSED";
  maxCreditsPerStudent: number;  // Giới hạn tín chỉ tối đa
  minCreditsPerStudent: number;  // Giới hạn tín chỉ tối thiểu
  instructions?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

/** Môn học mở đăng ký tín chỉ */
export interface CourseOffering {
  id: string;                    // e.g. "OFFERING_HOCKY_2_2025_VPS7251"
  periodId: string;              // FK: RegistrationPeriod.id
  semesterId: string;            // FK: "HOCKY_2_2025_2026"
  subjectCode: string;           // Mã HP: "VPS7251"
  subjectName: string;           // Tên học phần
  credits: number;               // Số tín chỉ
  teacherId?: string;            // Mã/Email GV
  teacherName: string;           // Họ tên GV
  targetClasses?: string[];      // Lớp áp dụng (rỗng = tất cả)
  targetYears?: number[];        // Năm học áp dụng (1, 2, 3, 4)
  maxCapacity?: number;          // Sĩ số tối đa của lớp học phần (mặc định 60)
  prerequisites?: string[];      // Danh sách mã học phần tiên quyết
  scheduleDayOfWeek?: number;    // Thứ (2-7) dùng kiểm tra trùng TKB
  scheduleStartPeriod?: number;  // Tiết bắt đầu (1-12)
  scheduleEndPeriod?: number;    // Tiết kết thúc (1-12)
  room?: string;                 // Phòng học dự kiến
  courseGroup?: "DAI_CUONG" | "CO_SO_NGANH" | "CHUYEN_NGANH" | "THUC_TAP";
  isActive: boolean;
  notes?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

/** Bản ghi sinh viên đăng ký môn tín chỉ */
export interface CreditEnrollment {
  id: string;                    // e.g. "ENROLL_DTG001_HOCKY_2_2025_VPS7251"
  periodId: string;              // FK: RegistrationPeriod.id
  semesterId: string;            // FK: "HOCKY_2_2025_2026"
  offeringId: string;            // FK: CourseOffering.id
  studentId: string;             // Mã SV
  studentName: string;
  classId: string;
  subjectCode: string;
  subjectName: string;
  credits: number;
  teacherName: string;
  enrollmentType?: "HOC_MOI" | "HOC_LAI" | "CAI_THIEN";
  registeredAt: string;
  registeredBy: "STUDENT" | "TRAINING_DEPT" | "ADMIN";
  isActive: boolean;
}
/** Bản ghi lượt truy cập hệ thống thời gian thực */
export interface SystemVisitLog {
  id: string;
  timestamp: number;
  isoString: string;
  date: string; // "YYYY-MM-DD"
  hour: number; // 0 - 23
  dayOfWeek: number; // 0 (CN) - 6 (T7)
  weekString: string; // "YYYY-Wxx"
  month: string; // "YYYY-MM"
  year: number; // YYYY
  role: string;
  username: string;
  name: string;
  clientType?: string;
}

/** =========================================================
 * KHÔNG GIAN ĐẠI HỘI CHI ĐOÀN THEO CHIẾN DỊCH CẤP PHÂN HIỆU (KẾ HOẠCH V4)
 * ========================================================= */

export type CongressRules = {
  twoThirdsQuorumWarning?: boolean;
  maxSeatsRatioWarning?: number; // Mặc định 0.5 (50% sĩ số)
  allowCustomSeats?: boolean;
};

export type CongressCampaignStatus =
  | "DRAFT"
  | "LOCKED"
  | "DISTRIBUTED"
  | "IN_PROGRESS"
  | "COLLECTING_RESULTS"
  | "FINALIZED";

export interface CongressCampaign {
  id: string;
  title: string;
  academicYear: string;
  semesterId: string;
  scope: "ALL_CLASSES" | "FACULTY" | "CLASS";
  status: CongressCampaignStatus;
  rules: CongressRules;
  startDate: string;
  endDate: string;
  createdBy: string;
  createdAt: string;
  lockedAt?: string;
  distributedAt?: string;
  finalizedAt?: string;
}

export type BallotBoxType = "BCH_CHI_DOAN" | "BCH_CHI_HOI" | "BAN_CAN_SU";

export type CongressCandidateStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";

export interface CongressCandidate {
  id: string;
  studentId: string;
  studentName?: string;
  classId: string;
  ballotType: BallotBoxType;
  manifesto?: string; // Lời ngỏ / Chương trình hành động
  status: CongressCandidateStatus;
  adviserNote?: string;
}

export interface CongressVote {
  id: string;
  ballotBoxId: string;
  voterHash: string; // Hash ẩn danh: campaignId + classId + ballotBoxId + voterHash
  selectedCandidateIds: string[];
  submittedAt: string;
}

export type BallotBoxStatus =
  | "DRAFT"
  | "WAITING_APPROVAL"
  | "APPROVED"
  | "OPEN"
  | "CLOSED"
  | "COUNTED"
  | "PUBLISHED";

export interface BallotBox {
  id: string;
  type: BallotBoxType;
  title: string;
  status: BallotBoxStatus;
  maxWinners: number;
  maxVotesPerBallot: number;
  candidates: CongressCandidate[];
  votes: CongressVote[];
  approvedAt?: string;
  openedAt?: string;
  closedAt?: string;
}

export type CongressAppointmentRole =
  | "BI_THU_CHI_DOAN"
  | "PHO_BI_THU_CHI_DOAN"
  | "UY_VIEN_BCH_CHI_DOAN"
  | "CHI_HOI_TRUONG"
  | "CHI_HOI_PHO"
  | "UY_VIEN_BCH_CHI_HOI"
  | "LOP_TRUONG"
  | "LOP_PHO_HOC_TAP"
  | "LOP_PHO_DOI_SONG_PHONG_TRAO"
  | "LOP_PHO_VAN_THE"
  | "TO_TRUONG"
  | "TO_PHO"
  | "THU_QUY";

export interface CongressAppointment {
  id: string;
  studentId: string;
  studentName?: string;
  role: CongressAppointmentRole;
  appointedBy: string;
  appointedAt: string;
  source: "ELECTION_RESULT";
  note?: string;
}

export type ClassCongressStatus =
  | "RECEIVED"
  | "CANDIDATE_DRAFT"
  | "WAITING_ADVISER_APPROVAL"
  | "CANDIDATE_APPROVED"
  | "VOTING"
  | "VOTING_CLOSED"
  | "COUNTED"
  | "APPOINTMENT_PENDING"
  | "APPOINTED"
  | "MINUTES_SIGNED"
  | "SUBMITTED"
  | "APPROVED";

export interface ClassCongress {
  id: string;
  campaignId: string;
  classId: string;
  adviserId?: string;
  secretaryStudentId?: string;
  title: string;
  status: ClassCongressStatus;
  voterIds: string[]; // Danh sách mã SV đã tham gia bỏ phiếu
  bchChiDoanSeats: number;
  bchChiHoiSeats: number;
  banCanSuSeats: number;
  ballotBoxes: BallotBox[];
  appointments: CongressAppointment[];
  minutesNote?: string;
  minutesSignedBy?: string;
  minutesSignedAt?: string;
  submittedAt?: string;
  submittedBySecretary?: boolean;
  submittedBy?: string;
  submittedNote?: string;
  adviserReceived?: boolean;
  adviserReceivedAt?: string;
  adviserReceivedBy?: string;
  youthUnionReceived?: boolean;
  youthUnionReceivedAt?: string;
  youthUnionReceivedBy?: string;
  approvedAt?: string;
  updatedAt?: string;
  isYouthUnionApproved?: boolean; // Được ĐTN Phân hiệu cấp phép mở Đại hội
  youthUnionApprovedAt?: string;
  youthUnionApprovedBy?: string;
  isYouthUnionClosed?: boolean;   // Bị ĐTN Phân hiệu đóng/khóa Đại hội
  youthUnionClosedAt?: string;
}

/** =========================================================
 * GIAI ĐOẠN 5: CÁC PHÂN HỆ ĐẠI HỌC SỐ CHUYÊN NGHIỆP (V5)
 * ========================================================= */

/** Buổi điểm danh lớp học phần của Giảng viên Bộ môn (liên thông điểm CC & điều kiện dự thi) */
export interface CourseAttendanceSession {
  id: string;
  assignmentId: string;
  semesterId: string;
  classId: string;
  subjectCode: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
  sessionDate: string; // YYYY-MM-DD
  periodsCount: number; // Số tiết của buổi học (VD: 3 tiết)
  topic?: string;
  records: {
    studentId: string;
    studentName: string;
    status: "PRESENT" | "LATE" | "EXCUSED" | "ABSENT";
    note?: string;
  }[];
  createdAt: string;
  updatedAt?: string;
}

/** Cổng Một cửa Hành chính Sinh viên trực tuyến (E-Forms & SLA) */
export type ServiceRequestType =
  | "XAC_NHAN_SINH_VIEN"
  | "VAY_VON_NHCSXH"
  | "UU_DAI_GIAO_DUC"
  | "NGHI_HOC_CO_PHEP"
  | "HOAN_THI_BO_SUNG"
  | "BAO_LUU_KET_QUA"
  | "CAP_LAI_THE_SV"
  | "CAP_BANG_DIEM";

export type ServiceRequestStatus = "SUBMITTED" | "PROCESSING" | "APPROVED" | "COMPLETED" | "REJECTED";

export interface StudentServiceRequest {
  id: string;
  ticketCode: string;
  type: ServiceRequestType;
  title: string;
  studentId: string;
  studentName: string;
  classId: string;
  facultyId?: string;
  semesterId?: string;
  reason: string;
  extraDetails?: Record<string, string>;
  status: ServiceRequestStatus;
  slaDays: number;
  dueDate: string;
  submittedAt: string;
  updatedAt: string;
  handledBy?: string;
  handlerNote?: string;
  verificationCode: string;
}

/** Hồ sơ Nội trú Ký túc xá / Ngoại trú theo Thông tư 27/2011/TT-BGDĐT */
export interface StudentResidencyRecord {
  id: string; // studentId
  studentId: string;
  studentName: string;
  classId: string;
  facultyId?: string;
  residencyType: "NOI_TRU_KTX" | "NGOAI_TRU" | "GIA_DINH";
  dormBuilding?: string;
  dormRoom?: string;
  address: string;
  ward?: string;
  landlordName?: string;
  landlordPhone?: string;
  emergencyPhone?: string;
  startDate: string;
  verified: boolean;
  verifiedBy?: string;
  verifiedAt?: string;
  note?: string;
  updatedAt: string;
}

/** Nhật ký tư vấn & can thiệp Cảnh báo sớm Học vụ (CVHT / Khoa / Phòng Đào tạo) */
export interface EarlyWarningIntervention {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  semesterId: string;
  riskScore: number;
  riskLevel: "HIGH" | "MEDIUM" | "LOW";
  actionTaken: string;
  contactedFamily: boolean;
  outcomeNote?: string;
  createdBy: string;
  createdRole: string;
  createdAt: string;
}

/** Checklist Chuẩn đầu ra Xét tốt nghiệp của Sinh viên */
export interface StudentGraduationChecklist {
  studentId: string;
  foreignLanguageCert: boolean;
  itCert: boolean;
  defenseEduCert: boolean;
  physicalEduCert: boolean;
  civicWeekDone: boolean;
  updatedAt?: string;
}


