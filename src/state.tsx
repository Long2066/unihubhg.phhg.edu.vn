import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { 
  doc, 
  getDoc,
  getDocFromServer, 
  setDoc, 
  collection, 
  getDocs,
  onSnapshot,
  deleteDoc,
  serverTimestamp,
  query,
  where,
  writeBatch
} from "firebase/firestore";
import { db, auth } from "./firebase";
import { 
  getAuth,
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged 
} from "firebase/auth";
import { initializeApp, deleteApp } from "firebase/app";
import firebaseConfig from "../firebase-applet-config.json";

import { 
  getPortalMode, 
  isRoleAllowedInStudentPortal, 
  isRoleAllowedInStaffPortal, 
  isRoleAllowedInAdminPortal,
  STAFF_PORTAL_URL, 
  STUDENT_PORTAL_URL,
  ADMIN_PORTAL_URL 
} from "./utils/portalMode";
import { STUDENT_VERIFICATION_PATH } from "./utils/studentCard";
import {
  classifyConductGrade,
  convertScore10ToCreditGrade,
  classifySemesterAcademicGrade,
  hashCongressVoter,
  getLegacyCongressVoterHashes
} from "./utils/academicRules";
import { notifyToast } from "./components/UiFeedback";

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
  ClassReviewState, 
  FacultyReviewState, 
  EvaluationResult, 
  EvaluationPeriod,
  PointCriteria,
  DailyAttendanceReport,
  ScoreFeedback,
  GroupEvaluationCriteria,
  ClubAnnouncement,
  ScheduleSlot,
  GroupAttendanceReport,
  SystemFeedback,
  ThemeConfig,
  CourseClassAssignment,
  SubjectGradeSheet,
  GradeUnlockRequest,
  GradeAppeal,
  GradeAuditLog,
  GradingRulesConfig,
  RecycleBinItem,
  RegistrationPeriod,
  CourseOffering,
  CreditEnrollment,
  SemesterItem,
  SEMESTER_LIST,
  CongressCampaign,
  ClassCongress,
  CongressAppointment,
  BallotBox,
  CongressCandidate,
  CongressVote,
  BallotBoxType,
  BallotBoxStatus,
  CourseAttendanceSession,
  StudentServiceRequest,
  ServiceRequestStatus,
  StudentResidencyRecord,
  EarlyWarningIntervention,
  StudentGraduationChecklist
} from "./types";
import { getRouteForTab, getTabFromPath, getPageTitle } from "./utils/routeUtils";
import { 
  SEED_PERIOD, 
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
  SEED_GROUP_ATTENDANCE,
  SEED_TEACHER_ASSIGNMENTS,
  SEED_SUBJECT_GRADES,
  SEED_CONGRESS_CAMPAIGNS,
  SEED_CLASS_CONGRESSES
} from "./data";
import { recordSystemVisit } from "./utils/visitTracker";

interface UniHubContextType {
  currentUser: UserAccount | null;
  period: EvaluationPeriod;
  users: UserAccount[];
  criteria: PointCriteria[];
  students: Student[];
  organizations: Organization[];
  members: OrganizationMember[];
  activities: ExtracurricularActivity[];
  attendance: ActivityAttendance[];
  evidence: EvidenceSubmission[];
  classReviews: ClassReviewState[];
  facultyReviews: FacultyReviewState[];
  results: EvaluationResult[];
  dailyAttendance: DailyAttendanceReport[];
  feedbacks: ScoreFeedback[];
  groupCriteria: GroupEvaluationCriteria[];
  announcements: ClubAnnouncement[];
  schedules: ScheduleSlot[];
  systemFeedbacks: SystemFeedback[];
  themeConfig?: ThemeConfig;
  
  // Actions
  login: (email: string, password?: string) => Promise<boolean>;
  sendSystemFeedback: (category: string, title: string, content: string) => Promise<void>;
  logout: () => void;
  updatePeriodStatus: (status: "ACTIVE" | "LOCKED") => void;
  
  // Schedule Actions
  importScheduleData: (slots: ScheduleSlot[]) => void;
  deleteScheduleSlot: (id: string) => void;
  clearSchedules: () => void;
  
  // Student Actions
  registerForActivity: (activityId: string, studentId: string) => boolean;
  submitEvidence: (data: Omit<EvidenceSubmission, "id" | "submittedAt" | "status">) => void;
  joinOrganizationRequest: (studentId: string, orgId: string, details?: Partial<OrganizationMember>) => void;
  updateStudentProfile: (studentId: string, name: string, avatar: string, password?: string, additionalFields?: Partial<Student>) => void;
  
  // Organizer Actions
  createActivity: (activity: Omit<ExtracurricularActivity, "id" | "status" | "orgName">) => Promise<string>;
  updateActivity: (activityId: string, data: Partial<ExtracurricularActivity>) => Promise<void>;
  deleteActivity: (activityId: string) => void;
  updateActivityStatus: (activityId: string, status: "UPCOMING" | "ONGOING" | "COMPLETED") => void;
  approveMemberRequest: (memberId: string, note?: string) => void;
  rejectMemberRequest: (memberId: string, reason?: string) => void;
  toggleClubRecruitment: (clubId: string, open: boolean, details?: { title?: string; content?: string; deadline?: string; target?: string }) => void;
  assignMemberRole: (memberId: string, role: "CHỦ NHIỆM" | "BAN CHẤP HÀNH" | "ỦY VIÊN" | "THÀNH VIÊN") => void;
  updateAttendance: (attendanceId: string, attended: boolean, role?: "MEM" | "BTC" | "SUPPORTER") => void;
  addBulkAttendance: (activityId: string, studentIds: string[]) => void;
  
  // New clb actions
  createAnnouncement: (announcement: Omit<ClubAnnouncement, "id" | "orgName" | "createdAt">) => Promise<string>;
  updateAnnouncement: (announcementId: string, data: Partial<ClubAnnouncement>) => Promise<void>;
  deleteAnnouncement: (id: string) => void;
  addMemberManual: (member: Omit<OrganizationMember, "id" | "joinedDate" | "term" | "status">) => boolean;
  deleteMember: (memberId: string) => void;
  updateMemberDetails: (memberId: string, details: Partial<OrganizationMember>) => void;
  importMembersExcel: (membersToImport: OrganizationMember[]) => void;
  
  // Training Dept Actions
  importAcademicData: (excelData: Partial<Student>[], targetSemesterId?: string) => void;
  toggleLearningDataLock: () => void;
  importNewClassesExcel: (studentsToImport: Student[], usersToImport: UserAccount[]) => void;
  customClasses: string[];
  addNewClass: (className: string) => void;
  renameClass: (oldClassId: string, newClassId: string) => void;
  deleteClass: (classId: string) => void;
  
  // BCS / Class Actions
  approveClassScores: (classId: string) => void;
  toggleClassMeetingDuty: (studentId: string, completed: boolean) => void;
  reportDailyAttendance: (classId: string, date: string, absentees: { studentId: string; studentName: string; type: "PHÉP" | "KHÔNG_PHÉP"; reason?: string }[], reportedBy: string) => void;
  bulkApproveScores: (classId: string, studentIds: string[], role: UserRole) => void;
  reviewEvidence: (subId: string, status: "APPROVED" | "REJECTED", comment?: string) => void;
  
  // GVCN Actions
  approveAdviserScores: (classId: string, comment: string) => void;
  submitAdviserAdjustment: (studentId: string, criteriaCategory: string, points: number, reason: string) => void;
  
  // Faculty Actions
  lockFacultyData: (facultyId: string, lockedBy: string) => void;
  approveFacultyScores: (classId: string, comment: string) => void;
  importGroupCriteria: (criteria: GroupEvaluationCriteria[]) => void;
  
  // Admin Actions
  approveAdminScores: (classId: string, comment: string) => void;
  sendFeedback: (fromRole: UserRole, fromName: string, toClassId: string, comment: string, studentId?: string) => void;
  resolveFeedback: (feedbackId: string) => void;
  adjustStudentScoreSpecific: (studentId: string, category: string, points: number, reason: string) => void;
  updateCriteriaScore: (criteriaId: string, ruleId: string, newPoints: number) => void;
  bulkUpdateCriteria: (newCriteria: PointCriteria[]) => void;
  resetToSeeds: () => void;
  createClubWithAccount: (club: Organization, account: UserAccount) => void;
  updateClubAndAccount: (clubId: string, updatedClub: Partial<Organization>, updatedAccount: Partial<UserAccount>) => void;
  deleteClubAndAccount: (clubId: string) => void;
  activePortletTab: string;
  setActivePortletTab: (tab: string) => void;
  selectedSemesterId: string;
  setSelectedSemesterId: (sem: string) => void;
  createUserAccount: (account: UserAccount) => void;
  updateUserAccount: (userId: string, updatedAccount: Partial<UserAccount>) => void;
  deleteUserAccount: (userId: string) => void;
  
  // Group & Subgroup Actions
  groupAttendances: GroupAttendanceReport[];
  saveGroupSettings: (classId: string, assignments: { [studentId: string]: string }, leaders: { [groupName: string]: { studentId: string; username?: string; password?: string } }) => void;
  reportGroupAttendance: (report: Omit<GroupAttendanceReport, "id" | "reportedAt">) => void;
  approveGroupAttendance: (reportId: string, reviewerName: string) => void;
  rejectGroupAttendance: (reportId: string, reviewerName: string) => void;
  submitGroupLeaderScore: (studentId: string, scores: { studyPoints: number; violationPoints: number; extracurricularPoints: number; communityPoints: number; achievementPoints: number; totalPoints: number; comment?: string }) => void;
  applyGroupLeaderScore: (studentId: string) => void;
  aggregateGroupAttendancesToDaily: (classId: string, date: string, reporterName: string) => void;
  sendGroupReminder: (classId: string, targetStudentIds: string[], message: string) => void;

  // Teacher & Subject Grade Actions
  teacherAssignments: CourseClassAssignment[];
  subjectGradeSheets: SubjectGradeSheet[];
  unlockRequests: GradeUnlockRequest[];
  gradeAppeals: GradeAppeal[];
  gradeAuditLogs: GradeAuditLog[];
  gradingRules: GradingRulesConfig;
  saveTeacherAssignments: (assignments: CourseClassAssignment[]) => void;
  deleteTeacherAssignment: (id: string) => void;
  importTeacherAssignmentsExcel: (assignments: CourseClassAssignment[]) => void;
  saveSubjectGradeSheet: (sheet: SubjectGradeSheet) => void;
  submitSubjectGradeSheet: (sheetId: string) => void;
  requestGradeUnlock: (request: Omit<GradeUnlockRequest, "id" | "requestedAt" | "status">) => void;
  approveUnlockRequest: (requestId: string) => void;
  rejectUnlockRequest: (requestId: string) => void;
  submitGradeAppeal: (appeal: Omit<GradeAppeal, "id" | "requestedAt" | "status">) => void;
  resolveGradeAppeal: (appealId: string, status: "UPDATED" | "REJECTED", newGrade?: string, response?: string) => void;
  addGradeAuditLog: (log: Omit<GradeAuditLog, "id" | "timestamp">) => void;
  updateGradingRules: (rules: GradingRulesConfig) => void;
  aggregateSubjectGradesToSemesterGpa: (semesterId: string) => { updatedCount: number; warningsCount: number };
  restoreAllDataBackup: (backupData: any) => Promise<void>;
  normalizeAllAccounts: () => void;
  recycleBin: RecycleBinItem[];
  restoreClassFromRecycleBin: (classId: string) => Promise<void>;
  purgeClassPermanently: (classId: string) => Promise<void>;
  syncFreshFromCloud: () => Promise<void>;

  // Credit Registration
  customSemesters: SemesterItem[];
  allSemesters: SemesterItem[];
  addCustomSemester: (name: string, id?: string, meta?: { term?: string; academicYear?: string }) => Promise<SemesterItem>;
  deleteCustomSemester: (id: string) => Promise<void>;
  registrationPeriods: RegistrationPeriod[];
  courseOfferings: CourseOffering[];
  creditEnrollments: CreditEnrollment[];
  saveRegistrationPeriod: (period: RegistrationPeriod) => Promise<void>;
  deleteRegistrationPeriod: (id: string) => Promise<void>;
  toggleRegistrationPeriodStatus: (id: string, newStatus: "UPCOMING" | "OPEN" | "CLOSED") => Promise<void>;
  saveCourseOffering: (offering: CourseOffering) => Promise<void>;
  deleteCourseOffering: (id: string) => Promise<void>;
  importCourseOfferingsExcel: (offerings: CourseOffering[]) => Promise<void>;
  enrollCreditCourses: (studentId: string, studentName: string, classId: string, offeringIds: string[]) => Promise<{ success: boolean; message: string }>;
  cancelCreditEnrollment: (enrollmentId: string) => Promise<void>;

  // Không gian Đại hội Chi đoàn cấp Phân hiệu (Kế hoạch v4)
  congressCampaigns: CongressCampaign[];
  classCongresses: ClassCongress[];
  saveCongressCampaign: (campaign: CongressCampaign) => Promise<void>;
  lockAndDistributeCampaign: (campaignId: string) => Promise<{ createdCount: number }>;
  finalizeCampaign: (campaignId: string) => Promise<void>;
  saveClassCongress: (congress: ClassCongress) => Promise<void>;
  assignClassSecretary: (studentId: string, classId: string) => Promise<void>;
  submitCandidatesForApproval: (congressId: string) => Promise<void>;
  reviewCandidates: (congressId: string, ballotType: BallotBoxType | "ALL", action: "APPROVE" | "REJECT", adviserNote?: string) => Promise<void>;
  openCongressBallotBox: (congressId: string, ballotBoxId?: string) => Promise<void>;
  closeCongressBallotBox: (congressId: string, ballotBoxId?: string) => Promise<void>;
  castCongressVote: (congressId: string, ballotBoxId: string, voterStudentId: string, selectedCandidateIds: string[]) => Promise<{ success: boolean; message: string }>;
  appointCongressRoles: (congressId: string, appointments: CongressAppointment[]) => Promise<void>;
  signCongressMinutes: (congressId: string, signerName: string, note?: string) => Promise<void>;
  submitCongressToAdmin: (congressId: string) => Promise<void>;
  submitCongressMinutes: (congressId: string, note?: string) => Promise<void>;
  receiveCongressMinutesByAdviser: (congressId: string, receiverName?: string) => Promise<void>;
  receiveCongressMinutesByYouthUnion: (congressId: string, receiverName?: string) => Promise<void>;
  approveCongressFinal: (congressId: string) => Promise<void>;
  setCongressYouthUnionPermission: (congressId: string | "ALL", action: "OPEN" | "CLOSE", actorName?: string) => Promise<void>;

  // Giai đoạn 5: Các phân hệ Đại học Số chuyên nghiệp (V5)
  submitStudentSelfScore: (studentId: string, scores: { studyPoints: number; violationPoints: number; extracurricularPoints: number; communityPoints: number; achievementPoints: number; selfComment?: string }) => Promise<void>;
  courseAttendanceSessions: CourseAttendanceSession[];
  saveCourseAttendanceSession: (session: CourseAttendanceSession) => Promise<void>;
  deleteCourseAttendanceSession: (sessionId: string) => Promise<void>;
  serviceRequests: StudentServiceRequest[];
  submitServiceRequest: (req: Omit<StudentServiceRequest, "id" | "ticketCode" | "status" | "submittedAt" | "updatedAt" | "verificationCode">) => Promise<StudentServiceRequest>;
  updateServiceRequestStatus: (requestId: string, status: ServiceRequestStatus, handlerNote?: string) => Promise<void>;
  cancelServiceRequest: (requestId: string) => Promise<void>;
  residencyRecords: StudentResidencyRecord[];
  saveResidencyRecord: (record: Omit<StudentResidencyRecord, "updatedAt">) => Promise<void>;
  verifyResidencyRecord: (studentId: string, verified: boolean, note?: string) => Promise<void>;
  earlyWarningLogs: EarlyWarningIntervention[];
  addEarlyWarningIntervention: (entry: Omit<EarlyWarningIntervention, "id" | "createdAt">) => Promise<void>;
  graduationChecklists: Record<string, StudentGraduationChecklist>;
  saveGraduationChecklist: (checklist: StudentGraduationChecklist) => Promise<void>;
}

export const normalizeClassId = (classId: string | undefined | null): string => {
  if (!classId) return "";
  let str = String(classId).trim();
  return str.replace(/^(K\d+)[-_ ]+GDTH[-_ ]+([A-Z0-9]+)$/i, "$1-GDTH $2");
};

export const normalizeLoginText = (value: unknown): string => String(value ?? "").trim();

const getLoginLocalPart = (value: unknown): string => {
  const text = normalizeLoginText(value).toLowerCase();
  return (text.includes("@") ? text.split("@")[0] : text).split("+")[0];
};

export const normalizeStudentCodeForLogin = (value: unknown): string => {
  const compactLocalPart = getLoginLocalPart(value).replace(/[^a-z0-9]/g, "");
  if (!compactLocalPart) return "";
  return /^[a-z]+\d{6,}$/.test(compactLocalPart) ? compactLocalPart.replace(/^[a-z]+(?=\d{6,}$)/, "") : compactLocalPart;
};

export const isStudentCodeLoginMatch = (candidate: unknown, input: unknown): boolean => {
  const candidateText = normalizeLoginText(candidate).toLowerCase();
  const inputText = normalizeLoginText(input).toLowerCase();
  if (!candidateText || !inputText) return false;
  if (candidateText === inputText) return true;
  return normalizeStudentCodeForLogin(candidateText) === normalizeStudentCodeForLogin(inputText);
};

export const normalizeEmailDomain = (value: unknown): string => {
  const text = String(value ?? "").trim().toLowerCase();
  return text.replace(/@(hg\.edu\.vn|hgc\.edu\.vn|unihub\.edu\.vn|tnu-hgc\.edu\.vn|tnu\.edu\.vn)/gi, "@phhg.edu.vn");
};

export const isEmailLoginMatch = (candidate: unknown, input: unknown): boolean => {
  const candidateRaw = normalizeLoginText(candidate).toLowerCase();
  const inputRaw = normalizeLoginText(input).toLowerCase();
  if (!candidateRaw || !inputRaw) return false;
  if (candidateRaw === inputRaw) return true;

  const candidateNorm = normalizeEmailDomain(candidateRaw);
  const inputNorm = normalizeEmailDomain(inputRaw);
  if (candidateNorm === inputNorm) return true;

  // Đối chiếu phần local-part (trước @) nếu 1 bên nhập không đuôi hoặc dùng tên đăng nhập ngắn
  const candLocal = getLoginLocalPart(candidateRaw);
  const inputLocal = getLoginLocalPart(inputRaw);
  if (candLocal && inputLocal && candLocal === inputLocal) {
    return true;
  }

  return false;
};

export const isIdCardLoginMatch = (candidate: unknown, input: unknown): boolean => {
  const candidateText = normalizeLoginText(candidate);
  const inputText = normalizeLoginText(input);
  if (!candidateText || !inputText) return false;
  if (candidateText === inputText) return true;
  const candidateDigits = candidateText.replace(/\D/g, "");
  const inputDigits = inputText.replace(/\D/g, "");
  if (!candidateDigits || !inputDigits) return false;
  return (candidateDigits.replace(/^0+/, "") || "0") === (inputDigits.replace(/^0+/, "") || "0");
};

const getStudentAuthAliasEmail = (studentId: string): string => {
  const cleanId = getLoginLocalPart(studentId).replace(/[^a-z0-9._-]/g, "");
  return cleanId ? `${cleanId}+student@phhg.edu.vn` : "";
};

/**
 * Nhận diện định danh tài khoản Sinh viên:
 * - Mã sinh viên: dạng DTG... (VD: DTG245140202053)
 * - Số CCCD 12 số (hoặc 9 số CMND cũ)
 * - Mọi tài khoản khác có đuôi .edu.vn (daotao@..., admin@..., khoa.*@..., gv.*@..., clb.*@...) đều là Cán bộ & Tổ chức
 */
export const isStudentIdentifier = (input: unknown): boolean => {
  const clean = String(input ?? "").trim().toLowerCase();
  if (!clean) return false;
  const local = clean.includes("@") ? clean.split("@")[0].trim() : clean;
  // Bắt đầu bằng DTG (mã sinh viên chính quy)
  if (/^dtg/i.test(local)) return true;
  // Số CCCD 12 số hoặc 9 số
  if (/^\d{9,12}$/.test(local)) return true;
  return false;
};

/**
 * Phân giải vai trò hệ thống chuẩn xác dựa trên tên đăng nhập / email công vụ:
 * - daotao / daotao@... -> TRAINING_DEPT
 * - admin / admin@... / cthssv@... -> ADMIN
 * - doantn / doantn@... -> YOUTH_UNION
 * - hoisv / hoisv@... -> STUDENT_UNION
 * - clb.* -> CLUB_MANAGER
 * - khoa.* -> FACULTY
 * - gvcn.* -> ADVISER
 * - bcs.* -> CLASS_MONITOR
 * - gv.* -> TEACHER
 * - Khớp SEED_USERS -> vai trò trong SEED_USERS
 * - Mã SV dạng DTG... hoặc CCCD 12 số -> STUDENT
 * - Mọi tài khoản có đuôi .edu.vn còn lại -> Cán bộ & Tổ chức (mặc định TRAINING_DEPT nếu chưa rõ)
 */
export const resolveRoleForAccount = (usernameOrEmail: unknown, currentRole?: UserRole | string): UserRole => {
  const clean = String(usernameOrEmail ?? "").trim().toLowerCase();
  if (!clean) return (currentRole as UserRole) || UserRole.STUDENT;
  const local = (clean.includes("@") ? clean.split("@")[0] : clean).trim();

  // 1. Phân loại theo tiền tố / từ khóa cán bộ & tổ chức
  if (local === "daotao" || local.startsWith("daotao")) return UserRole.TRAINING_DEPT;
  if (local === "admin" || local === "cthssv" || local === "pcthssv") return UserRole.ADMIN;
  if (local === "doantn" || local.startsWith("doantn")) return UserRole.YOUTH_UNION;
  if (local === "hoisv" || local.startsWith("hoisv")) return UserRole.STUDENT_UNION;
  if (local.startsWith("clb.") || local.startsWith("clb_")) return UserRole.CLUB_MANAGER;
  if (local.startsWith("khoa.") || local.startsWith("khoa_")) return UserRole.FACULTY;
  if (local.startsWith("gvcn.") || local.startsWith("gvcn_")) return UserRole.ADVISER;
  if (local.startsWith("bcs.") || local.startsWith("bcs_")) return UserRole.CLASS_MONITOR;
  if (local.startsWith("gv.") || local.startsWith("gv_")) return UserRole.TEACHER;

  // 2. Tra cứu trong SEED_USERS theo email / username / local part
  const seedMatch = SEED_USERS.find(u => 
    isEmailLoginMatch(u.email, clean) || 
    isEmailLoginMatch(u.username, clean) ||
    getLoginLocalPart(u.email) === local ||
    getLoginLocalPart(u.username) === local
  );
  if (seedMatch) return seedMatch.role;

  // 3. Nếu là mã sinh viên dạng DTG... hoặc số CCCD 12 số -> Sinh viên
  if (isStudentIdentifier(clean)) return UserRole.STUDENT;

  // 4. Tất cả các tài khoản còn lại có đuôi .edu.vn đều là bên Cổng Cán bộ & Tổ chức
  if (clean.includes("edu.vn")) {
    if (currentRole && isRoleAllowedInStaffPortal(currentRole as UserRole)) {
      return currentRole as UserRole;
    }
    return UserRole.TRAINING_DEPT;
  }

  // 5. Nếu có vai trò hợp lệ khác không phải STUDENT -> giữ nguyên vai trò cán bộ
  if (currentRole && Object.values(UserRole).includes(currentRole as UserRole) && currentRole !== UserRole.STUDENT) {
    return currentRole as UserRole;
  }

  return UserRole.STUDENT;
};

/**
 * Hàm chuẩn hóa tài khoản hệ thống sang đuôi @phhg.edu.vn
 * - Tài khoản hệ thống gốc trong SEED_USERS: cập nhật theo thông tin chuẩn
 * - Sinh viên: Tên đăng nhập là Mã SV, email đuôi @phhg.edu.vn
 * - Các tài khoản khác: bắt buộc chuẩn hóa đuôi @phhg.edu.vn
 */
export const normalizeUserAccount = (u: UserAccount): UserAccount => {
  if (!u) return u;

  // 1. Kiểm tra tài khoản mặc định của hệ thống trong SEED_USERS
  const defaultSeed = SEED_USERS.find(seed => 
    seed.id === u.id ||
    isEmailLoginMatch(seed.email, u.email) ||
    isEmailLoginMatch(seed.username, u.username) ||
    isEmailLoginMatch(seed.email, u.username) ||
    isEmailLoginMatch(seed.username, u.email) ||
    (u.email && getLoginLocalPart(seed.email) === getLoginLocalPart(u.email)) ||
    (u.username && getLoginLocalPart(seed.username) === getLoginLocalPart(u.username))
  );
  if (defaultSeed) {
    return {
      ...u,
      username: defaultSeed.username,
      email: defaultSeed.email,
      name: u.name || defaultSeed.name,
      role: defaultSeed.role,
      targetId: defaultSeed.targetId || u.targetId
    };
  }

  // 2. Tự động xác định vai trò chuẩn xác (không bao giờ nhầm tài khoản cán bộ sang STUDENT)
  const resolvedRole = resolveRoleForAccount(u.email || u.username || u.id, u.role);

  // 3. Sinh viên: username là Mã SV, email chuẩn hóa @phhg.edu.vn
  if (resolvedRole === UserRole.STUDENT) {
    const rawUsername = (u.username || u.id || "").trim();
    const cleanStudentId = rawUsername.includes("@") ? rawUsername.split("@")[0] : rawUsername;
    
    let cleanEmail = (u.email || "").trim();
    if (cleanEmail) {
      cleanEmail = cleanEmail.replace(/@(hg\.edu\.vn|hgc\.edu\.vn|unihub\.edu\.vn|tnu-hgc\.edu\.vn|tnu\.edu\.vn)/gi, "@phhg.edu.vn");
    } else {
      cleanEmail = `${cleanStudentId.toLowerCase()}@phhg.edu.vn`;
    }

    return {
      ...u,
      role: UserRole.STUDENT,
      username: cleanStudentId,
      email: cleanEmail
    };
  }

  // 4. Cán bộ, Giảng viên, Đơn vị, Ban cán sự: chuẩn hóa đuôi @phhg.edu.vn
  let cleanUsername = (u.username || "").trim();
  if (cleanUsername.includes("@")) {
    cleanUsername = cleanUsername.replace(/@(hg\.edu\.vn|hgc\.edu\.vn|unihub\.edu\.vn|tnu-hgc\.edu\.vn|tnu\.edu\.vn)/gi, "@phhg.edu.vn");
  } else if (cleanUsername) {
    cleanUsername = `${cleanUsername}@phhg.edu.vn`;
  }

  let cleanEmail = (u.email || "").trim();
  if (cleanEmail.includes("@")) {
    cleanEmail = cleanEmail.replace(/@(hg\.edu\.vn|hgc\.edu\.vn|unihub\.edu\.vn|tnu-hgc\.edu\.vn|tnu\.edu\.vn)/gi, "@phhg.edu.vn");
  } else if (cleanEmail) {
    cleanEmail = `${cleanEmail}@phhg.edu.vn`;
  } else {
    cleanEmail = cleanUsername;
  }

  return {
    ...u,
    role: resolvedRole,
    username: cleanUsername,
    email: cleanEmail
  };
};

const readAvatarCache = (): Record<string, string> => {
  try {
    const cached = localStorage.getItem("unihub_custom_avatars");
    return cached ? JSON.parse(cached) : {};
  } catch {
    return {};
  }
};

export const getCachedAvatar = (...ids: Array<string | undefined | null>): string => {
  const cache = readAvatarCache();
  for (const raw of ids) {
    const id = String(raw || "").trim();
    if (!id) continue;
    const lower = id.toLowerCase();
    const direct = cache[id] || cache[lower] || localStorage.getItem(`unihub_avatar_${id}`) || localStorage.getItem(`unihub_avatar_${lower}`);
    if (direct) return direct;
  }
  return "";
};

export const rememberAvatar = (avatar: string, ...ids: Array<string | undefined | null>) => {
  const cleanAvatar = (avatar || "").trim();
  if (!cleanAvatar) return;
  try {
    const cache = readAvatarCache();
    ids.forEach(raw => {
      const id = String(raw || "").trim();
      if (!id) return;
      cache[id] = cleanAvatar;
      cache[id.toLowerCase()] = cleanAvatar;
      localStorage.setItem(`unihub_avatar_${id}`, cleanAvatar);
      localStorage.setItem(`unihub_avatar_${id.toLowerCase()}`, cleanAvatar);
    });
    localStorage.setItem("unihub_custom_avatars", JSON.stringify(cache));
  } catch {}
};

const UniHubContext = createContext<UniHubContextType | undefined>(undefined);

export const UniHubProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
    try {
      const cached = localStorage.getItem("unihub_current_user");
      if (cached) {
        const u = JSON.parse(cached) as UserAccount;
        const portalMode = getPortalMode();
        if (portalMode === "STUDENT" && !isRoleAllowedInStudentPortal(u.role)) {
          localStorage.removeItem("unihub_current_user");
          return null;
        }
        if (portalMode === "STAFF" && !isRoleAllowedInStaffPortal(u.role)) {
          localStorage.removeItem("unihub_current_user");
          return null;
        }
        if (portalMode === "ADMIN" && !isRoleAllowedInAdminPortal(u.role)) {
          localStorage.removeItem("unihub_current_user");
          return null;
        }
        return u;
      }
    } catch {}
    return null;
  });

  const getDefaultTabForRole = (role?: UserRole | string): string => {
    switch (role) {
      case UserRole.STUDENT:
      case UserRole.GROUP_LEADER:
        return "TRANG_CHU";
      case UserRole.ORGANIZER:
      case UserRole.CLUB_MANAGER:
      case UserRole.YOUTH_UNION:
      case UserRole.STUDENT_UNION:
        return "DS_THANHVIEN";
      case UserRole.CLASS_MONITOR:
        return "BCS_DIEMDANH";
      case UserRole.ADMIN:
        return "CONFIG";
      case UserRole.TRAINING_DEPT:
        return "OVERVIEW";
      case UserRole.FACULTY:
        return "STAT";
      case UserRole.ADVISER:
        return "ADVISER_DUYETDEM";
      case UserRole.TEACHER:
        return "TEACHER_GRADES";
      default:
        return "TRANG_CHU";
    }
  };

  const [activePortletTab, setActivePortletTabState] = useState<string>(() => {
    try {
      const cachedUser = localStorage.getItem("unihub_current_user");
      const portalMode = getPortalMode();
      if (cachedUser) {
        const u = JSON.parse(cachedUser);
        if (typeof window !== "undefined") {
          const routeTab = getTabFromPath(u.role, window.location.pathname);
          if (routeTab) return routeTab;
        }
        const savedTab = sessionStorage.getItem(`unihub_active_tab_${u.role}`);
        if (savedTab) return savedTab;
        return getDefaultTabForRole(u.role);
      }
      if (portalMode === "STAFF") return "OVERVIEW";
    } catch {}
    return "TRANG_CHU";
  });

  const isVerificationPathname = (pathname: string) =>
    pathname.startsWith(STUDENT_VERIFICATION_PATH) || pathname.startsWith("/xac-thuc-the-sinh-vien");

  const setActivePortletTab = useCallback((tab: string) => {
    setActivePortletTabState(tab);
    try {
      const cached = localStorage.getItem("unihub_current_user");
      const role = currentUser?.role || (cached ? JSON.parse(cached)?.role : "");
      if (role) {
        sessionStorage.setItem(`unihub_active_tab_${role}`, tab);
        if (typeof window !== "undefined" && !isVerificationPathname(window.location.pathname)) {
          const targetPath = getRouteForTab(role, tab);
          if (window.location.pathname !== targetPath) {
            window.history.pushState({ role, tab }, "", targetPath);
          }
          document.title = getPageTitle(tab);
        }
      }
    } catch {}
  }, [currentUser?.role]);

  const [selectedSemesterId, setSelectedSemesterId] = useState<string>(SEED_PERIOD.id);

  const lastActiveUserKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (currentUser) {
      const userKey = `${currentUser.id}_${currentUser.role}`;
      // ONLY set default tab if user identity actually changed (e.g. initial login or role switch)
      if (lastActiveUserKeyRef.current !== userKey) {
        lastActiveUserKeyRef.current = userKey;
        let targetTab: string | null = null;
        if (typeof window !== "undefined") {
          targetTab = getTabFromPath(currentUser.role, window.location.pathname);
        }
        if (!targetTab) {
          const savedTab = sessionStorage.getItem(`unihub_active_tab_${currentUser.role}`);
          targetTab = savedTab || getDefaultTabForRole(currentUser.role);
        }
        setActivePortletTabState(targetTab);
        if (typeof window !== "undefined" && !isVerificationPathname(window.location.pathname)) {
          const targetPath = getRouteForTab(currentUser.role, targetTab);
          if (window.location.pathname !== targetPath) {
            window.history.replaceState({ role: currentUser.role, tab: targetTab }, "", targetPath);
          }
          document.title = getPageTitle(targetTab);
        }
      }
    } else {
      lastActiveUserKeyRef.current = null;
    }
  }, [currentUser?.id, currentUser?.role]);

  // Listen to browser Back/Forward (popstate)
  useEffect(() => {
    const handlePopState = () => {
      if (!currentUser?.role) return;
      if (typeof window !== "undefined" && !isVerificationPathname(window.location.pathname)) {
        const matchingTab = getTabFromPath(currentUser.role, window.location.pathname);
        if (matchingTab) {
          setActivePortletTabState(matchingTab);
          sessionStorage.setItem(`unihub_active_tab_${currentUser.role}`, matchingTab);
          document.title = getPageTitle(matchingTab);
        }
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [currentUser?.role]);
  
  // Firestore-first databases. Seed data is only used by the bootstrapping routine
  // when the matching Firestore collection is empty; runtime state is hydrated by
  // Firestore snapshots below.
  const [period, setPeriod] = useState<EvaluationPeriod>(SEED_PERIOD);
  const [users, setUsers] = useState<UserAccount[]>(() => {
    const cached = localStorage.getItem("unihub_users");
    let list: UserAccount[] = SEED_USERS;
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) list = parsed;
      } catch {}
    }
    let customAvatars: Record<string, string> = {};
    try {
      const ca = localStorage.getItem("unihub_custom_avatars");
      if (ca) customAvatars = JSON.parse(ca);
    } catch {}
    const normalized = list.map(u => {
      const norm = normalizeUserAccount(u);
      const targetId = norm.targetId || norm.username || norm.id;
      const preservedAvatar = norm.avatar || customAvatars[norm.id] || customAvatars[targetId] || (targetId ? customAvatars[targetId.toLowerCase()] : "") || (targetId ? localStorage.getItem(`unihub_avatar_${targetId}`) : "") || "";
      return preservedAvatar ? { ...norm, avatar: preservedAvatar } : norm;
    });
    try {
      localStorage.setItem("unihub_users", JSON.stringify(normalized));
    } catch {}
    return normalized;
  });

  const [criteria, setCriteria] = useState<PointCriteria[]>([]);
  const [students, setStudents] = useState<Student[]>(() => {
    const formatStudentId = (id: any) => {
      const str = String(id || "").trim();
      if (!str) return str;
      if (!str.toUpperCase().startsWith("DTG") && /^\d+$/.test(str)) {
        return `DTG${str}`;
      }
      return str;
    };

    const cachedDeleted = localStorage.getItem("unihub_deleted_classes");
    let deletedClassList: string[] = [];
    if (cachedDeleted) {
      try {
        const parsed = JSON.parse(cachedDeleted);
        if (Array.isArray(parsed)) deletedClassList = parsed.map(c => normalizeClassId(c));
      } catch {}
    }

    const studentMap = new Map<string, Student>();
    SEED_STUDENTS.filter(s => !deletedClassList.includes(normalizeClassId(s.classId))).forEach(s => {
      studentMap.set(s.id.toLowerCase().trim(), s);
    });

    const cached = localStorage.getItem("unihub_students");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          parsed.filter(s => !deletedClassList.includes(normalizeClassId(s.classId))).forEach((s: Student) => {
            if (s && s.id) {
              const idKey = s.id.toLowerCase().trim();
              const existing = studentMap.get(idKey);
              if (!existing) {
                studentMap.set(idKey, s);
              } else {
                const cleanItem: any = {};
                Object.entries(s).forEach(([k, v]) => {
                  if (v !== undefined && v !== null) {
                    cleanItem[k] = v;
                  }
                });
                const avatar = existing.avatar || cleanItem.avatar || getCachedAvatar(existing.id, (existing as any).code, cleanItem.id, cleanItem.code);
                studentMap.set(idKey, { ...existing, ...cleanItem, ...(avatar ? { avatar } : {}) });
              }
            }
          });
        }
      } catch {}
    }
    let customAvatars: Record<string, string> = {};
    try {
      const ca = localStorage.getItem("unihub_custom_avatars");
      if (ca) customAvatars = JSON.parse(ca);
    } catch {}

    const list = Array.from(studentMap.values());
    return list.map((s: Student) => {
      const stdId = formatStudentId(s.id);
      let classId = normalizeClassId(s.classId);
      let facultyId = s.facultyId;
      let subjects = s.subjects;
      
      // Auto-correct Ma Văn Long (DTG245140202053) to K2-GDTH A & K-GDTH
      if (stdId === "DTG245140202053" && (classId === "K20-CNTT" || !classId || facultyId === "K-CNTT")) {
        classId = "K2-GDTH A";
        facultyId = "K-GDTH";
        subjects = "Phương pháp dạy học Toán, Phương pháp dạy học Tiếng Việt, Tâm lý học tiểu học";
      }

      const preservedAvatar = s.avatar || customAvatars[s.id] || customAvatars[stdId] || customAvatars[stdId.toLowerCase()] || localStorage.getItem(`unihub_avatar_${stdId}`) || "";

      return {
        ...s,
        id: stdId,
        classId,
        facultyId,
        subjects: subjects || s.subjects,
        ...(preservedAvatar ? { avatar: preservedAvatar } : {})
      };
    });
  });
  const [organizations, setOrganizations] = useState<Organization[]>(() => {
    const cached = localStorage.getItem("unihub_organizations");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {}
    }
    return SEED_ORGANIZATIONS;
  });
  const [members, setMembers] = useState<OrganizationMember[]>(() => {
    const cached = localStorage.getItem("unihub_members");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });
  const [activities, setActivities] = useState<ExtracurricularActivity[]>(() => {
    const cached = localStorage.getItem("unihub_activities");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });
  const [attendance, setAttendance] = useState<ActivityAttendance[]>([]);
  const [evidence, setEvidence] = useState<EvidenceSubmission[]>([]);
  const [classReviews, setClassReviews] = useState<ClassReviewState[]>([]);
  const [facultyReviews, setFacultyReviews] = useState<FacultyReviewState[]>([]);
  const [results, setResults] = useState<EvaluationResult[]>([]);

  // Feature databases
  const [dailyAttendance, setDailyAttendance] = useState<DailyAttendanceReport[]>([]);
  const [schedules, setSchedules] = useState<ScheduleSlot[]>(() => {
    const cached = localStorage.getItem("unihub_schedules");
    let list: ScheduleSlot[] = SEED_SCHEDULES;
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) list = parsed;
      } catch {}
    }
    return list.map(item => ({
      ...item,
      classId: normalizeClassId(item.classId),
      className: normalizeClassId(item.className || item.classId)
    }));
  });
  const [groupAttendances, setGroupAttendances] = useState<GroupAttendanceReport[]>([]);
  const [recycleBin, setRecycleBin] = useState<RecycleBinItem[]>(() => {
    const cached = localStorage.getItem("unihub_recycle_bin");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });
  const [customClasses, setCustomClasses] = useState<string[]>(() => {
    const cachedDeleted = localStorage.getItem("unihub_deleted_classes");
    let deletedClassList: string[] = [];
    if (cachedDeleted) {
      try {
        const parsed = JSON.parse(cachedDeleted);
        if (Array.isArray(parsed)) deletedClassList = parsed.map(c => normalizeClassId(c));
      } catch {}
    }
    const cached = localStorage.getItem("unihub_custom_classes");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed.map(c => normalizeClassId(c)).filter(c => !deletedClassList.includes(c));
      } catch {}
    }
    return [];
  });
  const [feedbacks, setFeedbacks] = useState<ScoreFeedback[]>([]);
  const [groupCriteria, setGroupCriteria] = useState<GroupEvaluationCriteria[]>([]);
  const [announcements, setAnnouncements] = useState<ClubAnnouncement[]>([]);
  const [systemFeedbacks, setSystemFeedbacks] = useState<SystemFeedback[]>([]);
  const [systemNotifications, setSystemNotifications] = useState<{id: string; title: string; message: string; type: "info" | "warning" | "alert"; createdAt: string; createdBy: string;}[]>([]);
  const [themeConfig, setThemeConfig] = useState<ThemeConfig>(() => {
    const cached = localStorage.getItem("unihub_theme_config");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === "object") return parsed;
      } catch {}
    }
    return {};
  });

  const [teacherAssignments, setTeacherAssignments] = useState<CourseClassAssignment[]>(() => {
    const cached = localStorage.getItem("unihub_teacher_assignments");
    let list: CourseClassAssignment[] = SEED_TEACHER_ASSIGNMENTS;
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) list = parsed;
      } catch {}
    }
    return list.map(item => ({
      ...item,
      classId: normalizeClassId(item.classId),
      className: normalizeClassId(item.className || item.classId)
    }));
  });

  const [subjectGradeSheets, setSubjectGradeSheets] = useState<SubjectGradeSheet[]>(() => {
    const cached = localStorage.getItem("unihub_subject_grade_sheets");
    let list: SubjectGradeSheet[] = SEED_SUBJECT_GRADES;
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) list = parsed;
      } catch {}
    }
    return list.map(item => ({
      ...item,
      classId: normalizeClassId(item.classId)
    }));
  });

  const [unlockRequests, setUnlockRequests] = useState<GradeUnlockRequest[]>(() => {
    const cached = localStorage.getItem("unihub_unlock_requests");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  const [gradeAppeals, setGradeAppeals] = useState<GradeAppeal[]>(() => {
    const cached = localStorage.getItem("unihub_grade_appeals");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  const [gradeAuditLogs, setGradeAuditLogs] = useState<GradeAuditLog[]>(() => {
    const cached = localStorage.getItem("unihub_grade_audit_logs");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  const [gradingRules, setGradingRules] = useState<GradingRulesConfig>(() => {
    const cached = localStorage.getItem("unihub_grading_rules");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === "object") return parsed;
      } catch {}
    }
    return {
      ccWeight: 10,
      processWeight: 30,
      examWeight: 60,
      roundingDecimals: 1,
      passScoreMin10: 4.0
    };
  });

  const [customSemesters, setCustomSemesters] = useState<SemesterItem[]>(() => {
    const cached = localStorage.getItem("unihub_custom_semesters");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  const [registrationPeriods, setRegistrationPeriods] = useState<RegistrationPeriod[]>(() => {
    const cached = localStorage.getItem("unihub_registration_periods");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  const [courseOfferings, setCourseOfferings] = useState<CourseOffering[]>(() => {
    const cached = localStorage.getItem("unihub_course_offerings");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  const [creditEnrollments, setCreditEnrollments] = useState<CreditEnrollment[]>(() => {
    const cached = localStorage.getItem("unihub_credit_enrollments");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  const [congressCampaigns, setCongressCampaigns] = useState<CongressCampaign[]>(() => {
    const cached = localStorage.getItem("unihub_congressCampaigns") || localStorage.getItem("unihub_congress_campaigns");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {}
    }
    return SEED_CONGRESS_CAMPAIGNS;
  });

  const [classCongresses, setClassCongresses] = useState<ClassCongress[]>(() => {
    const cached = localStorage.getItem("unihub_classCongresses") || localStorage.getItem("unihub_class_congresses");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {}
    }
    return SEED_CLASS_CONGRESSES;
  });

  // Giai đoạn 5 states
  const [courseAttendanceSessions, setCourseAttendanceSessions] = useState<CourseAttendanceSession[]>(() => {
    try {
      const c = localStorage.getItem("unihub_courseAttendanceSessions");
      if (c) return JSON.parse(c);
    } catch {}
    return [];
  });
  const [serviceRequests, setServiceRequests] = useState<StudentServiceRequest[]>(() => {
    try {
      const c = localStorage.getItem("unihub_serviceRequests");
      if (c) return JSON.parse(c);
    } catch {}
    return [];
  });
  const [residencyRecords, setResidencyRecords] = useState<StudentResidencyRecord[]>(() => {
    try {
      const c = localStorage.getItem("unihub_residencyRecords");
      if (c) return JSON.parse(c);
    } catch {}
    return [];
  });
  const [earlyWarningLogs, setEarlyWarningLogs] = useState<EarlyWarningIntervention[]>(() => {
    try {
      const c = localStorage.getItem("unihub_earlyWarningLogs");
      if (c) return JSON.parse(c);
    } catch {}
    return [];
  });
  const [graduationChecklists, setGraduationChecklists] = useState<Record<string, StudentGraduationChecklist>>(() => {
    try {
      const c = localStorage.getItem("unihub_graduationChecklists");
      if (c) return JSON.parse(c);
    } catch {}
    return {};
  });

  const allSemesters = React.useMemo<SemesterItem[]>(() => {
    const map = new Map<string, SemesterItem>();
    for (const sem of SEMESTER_LIST) {
      map.set(sem.id, sem);
    }
    for (const sem of customSemesters) {
      if (sem?.id) {
        map.set(sem.id, { ...sem, isCustom: true });
      }
    }
    for (const p of registrationPeriods) {
      if (p.semesterId && !map.has(p.semesterId)) {
        map.set(p.semesterId, {
          id: p.semesterId,
          name: p.semesterName || p.name || p.semesterId,
          isCustom: true
        });
      }
    }
    return Array.from(map.values());
  }, [customSemesters, registrationPeriods]);


  const persistTeacherAssignmentsToFirestore = (assignments: (CourseClassAssignment & { teacherPassword?: string })[]) => {
    assignments.forEach(assign => {
      if (!assign?.id) return;
      const { teacherPassword, ...cleanAssignment } = assign as any;
      const payload = {
        ...cleanAssignment,
        updatedAt: assign.updatedAt || new Date().toISOString()
      };
      setDoc(doc(db, "teacherAssignments", assign.id), payload, { merge: true })
        .catch(e => console.warn("Lỗi lưu phân công giảng dạy Firestore:", e));
    });
  };

  const provisionTeacherAccounts = (assignments: (CourseClassAssignment & { teacherPassword?: string })[]) => {
    setUsers(prevUsers => {
      let updated = false;
      const nextUsers = [...prevUsers];

      assignments.forEach(assign => {
        if (!assign.teacherName) return;
        const teacherEmail = (assign.teacherId || assign.teacherName.toLowerCase().replace(/[^a-z0-9]/g, "") + "@phhg.edu.vn").trim();

        // Check if account already exists
        const existingIdx = nextUsers.findIndex(u => 
          (u.email && u.email.toLowerCase() === teacherEmail.toLowerCase()) ||
          (u.username && u.username.toLowerCase() === teacherEmail.toLowerCase()) ||
          (u.name && u.name.trim().toLowerCase() === assign.teacherName.trim().toLowerCase() && u.role === UserRole.TEACHER)
        );

        if (existingIdx >= 0) {
          const curr = nextUsers[existingIdx];
          let userChanged = false;
          const updatedUser = { ...curr };

          // Enforce UserRole.TEACHER for non-admin/non-training accounts
          if (curr.role === UserRole.ADMIN || curr.role === UserRole.TRAINING_DEPT) {
            // Keep administrative privileges intact
          } else if (curr.role === UserRole.FACULTY) {
            // Keep faculty privileges intact
          } else if (curr.role === UserRole.ADVISER) {
            // Keep adviser privileges intact
          } else if (curr.role === UserRole.STUDENT || curr.role === UserRole.CLASS_MONITOR) {
            // Protect student accounts from role alteration
          } else if (curr.role !== UserRole.TEACHER) {
            updatedUser.role = UserRole.TEACHER;
            userChanged = true;
          }

          if (userChanged) {
            nextUsers[existingIdx] = updatedUser;
            updated = true;
          }
        } else {
          const deterministicId = teacherEmail.toLowerCase();
          const newAccount: UserAccount = {
            id: deterministicId,
            username: teacherEmail,
            name: assign.teacherName,
            role: UserRole.TEACHER,
            email: teacherEmail,
            targetId: assign.subjectCode
          };
          nextUsers.push(newAccount);
          updated = true;
        }
      });

      if (updated) {
        localStorage.setItem("unihub_users", JSON.stringify(nextUsers));
        try {
          nextUsers.forEach(u => {
            if (u.role === UserRole.TEACHER) {
              setDoc(doc(db, "users", u.id), sanitizeForFirestore(u), { merge: true }).catch(() => {});
            }
          });
        } catch {}
      }
      return nextUsers;
    });
  };

  useEffect(() => {
    const listToSync = teacherAssignments && teacherAssignments.length > 0 ? teacherAssignments : SEED_TEACHER_ASSIGNMENTS;
    if (!teacherAssignments || teacherAssignments.length === 0) {
      setTeacherAssignments(SEED_TEACHER_ASSIGNMENTS);
    }
    provisionTeacherAccounts(listToSync);
    persistTeacherAssignmentsToFirestore(listToSync);
  }, []);

  const saveTeacherAssignments = (assignments: CourseClassAssignment[]) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to save teacher assignments");
      return;
    }
    const seen = new Set<string>();
    const sanitized = (assignments || []).filter(a => {
      if (!a || !a.classId || !a.subjectCode || !a.semesterId) return false;
      const key = `${a.semesterId}::${normalizeClassId(a.classId)}::${a.subjectCode.trim().toUpperCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).map(a => ({
      ...a,
      classId: normalizeClassId(a.classId),
      subjectCode: a.subjectCode.trim(),
      credits: Math.max(1, Math.min(20, Math.round(Number(a.credits) || 3)))
    }));

    setTeacherAssignments(sanitized);
    localStorage.setItem("unihub_teacher_assignments", JSON.stringify(sanitized));
    persistTeacherAssignmentsToFirestore(sanitized);
    provisionTeacherAccounts(sanitized);
  };

  const deleteTeacherAssignment = (id: string) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to delete teacher assignment");
      return;
    }
    const cleanId = (id || "").trim();
    if (!cleanId) return;
    const updated = teacherAssignments.filter(a => a.id !== cleanId);
    setTeacherAssignments(updated);
    localStorage.setItem("unihub_teacher_assignments", JSON.stringify(updated));
    if (db) {
      deleteDoc(doc(db, "teacherAssignments", cleanId)).catch(e => console.error("Error deleting teacher assignment from firestore:", e));
    }
  };

  const importTeacherAssignmentsExcel = (newAssignments: (CourseClassAssignment & { teacherPassword?: string })[]) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to import teacher assignments");
      return;
    }
    const validItems = (newAssignments || []).filter(a => a && a.classId && a.subjectCode && a.semesterId).map(a => ({
      ...a,
      classId: normalizeClassId(a.classId),
      subjectCode: a.subjectCode.trim(),
      credits: Math.max(1, Math.min(20, Math.round(Number(a.credits) || 3)))
    }));

    setTeacherAssignments(prev => {
      const merged = [...prev];
      validItems.forEach(item => {
        const idx = merged.findIndex(a => a.semesterId === item.semesterId && normalizeClassId(a.classId) === item.classId && a.subjectCode.trim().toUpperCase() === item.subjectCode.toUpperCase());
        if (idx >= 0) {
          merged[idx] = item;
        } else {
          merged.push(item);
        }
      });
      localStorage.setItem("unihub_teacher_assignments", JSON.stringify(merged));
      persistTeacherAssignmentsToFirestore(validItems);
      return merged;
    });
    provisionTeacherAccounts(validItems);
  };

  const addGradeAuditLog = async (log: Omit<GradeAuditLog, "id" | "timestamp">) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT && currentUser.role !== UserRole.TEACHER)) {
      console.warn("Unauthorized attempt to add grade audit log");
      return;
    }
    const cleanAction = (log.action || "").trim();
    if (!cleanAction) return;
    const isSuperRole = currentUser.role === UserRole.ADMIN || currentUser.role === UserRole.TRAINING_DEPT;
    const actorName = isSuperRole ? (log.actor || currentUser.name || currentUser.username) : (currentUser.name || currentUser.username);

    const item: GradeAuditLog = {
      ...log,
      action: cleanAction as GradeAuditLog["action"],
      actor: actorName,
      id: `LOG_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString().replace("T", " ").substring(0, 19)
    };
    
    // Save to Firestore first
    try {
      await setDoc(doc(db, "gradeAuditLogs", item.id), item, { merge: true });
    } catch (err) {
      console.warn("Failed to save audit log to Firestore:", err);
    }
    
    // State update (listener will auto-sync)
    setGradeAuditLogs(prev => [item, ...prev]);
  };

  const updateGradingRules = (rules: GradingRulesConfig) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to update grading rules");
      return;
    }
    if (isNaN(rules.ccWeight) || isNaN(rules.processWeight) || isNaN(rules.examWeight)) {
      console.warn("Invalid grading rule weights");
      return;
    }
    const safeRules: GradingRulesConfig = {
      ...rules,
      ccWeight: Math.max(0, Math.min(100, Math.round(Number(rules.ccWeight) || 10))),
      processWeight: Math.max(0, Math.min(100, Math.round(Number(rules.processWeight) || 30))),
      examWeight: Math.max(0, Math.min(100, Math.round(Number(rules.examWeight) || 60))),
      roundingDecimals: Math.max(0, Math.min(4, Math.round(Number(rules.roundingDecimals) || 1))),
      passScoreMin10: Math.max(0, Math.min(10, Math.round((Number(rules.passScoreMin10) || 4.0) * 10) / 10))
    };
    if (safeRules.ccWeight + safeRules.processWeight + safeRules.examWeight === 0) {
      console.warn("Total grading rule weight cannot be 0");
      return;
    }
    setGradingRules(safeRules);
    localStorage.setItem("unihub_grading_rules", JSON.stringify(safeRules));
    saveToFirestore("unihub_grading_rules", safeRules);
  };

  const aggregateSubjectGradesToSemesterGpa = (semesterId: string) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT && currentUser.role !== UserRole.TEACHER)) {
      console.warn("Unauthorized attempt to aggregate grades");
      return { updatedCount: 0, warningsCount: 0 };
    }
    const cleanSemesterId = (semesterId || "").trim();
    if (!cleanSemesterId) return { updatedCount: 0, warningsCount: 0 };

    let sheetsToUse = subjectGradeSheets;
    try {
      const stored = localStorage.getItem("unihub_subject_grade_sheets");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) sheetsToUse = parsed;
      }
    } catch {}

    const validSheets = sheetsToUse.filter(s => s.semesterId === cleanSemesterId && (s.status === "SUBMITTED" || s.status === "LOCKED"));

    let updatedCount = 0;
    let warningsCount = 0;

    setStudents(prevStudents => {
      const nextStudents = prevStudents.map(student => {
        const studentGradesInSemester: { credits: number; tb10: number; tb4: number; isPass: boolean }[] = [];

        validSheets.forEach(sheet => {
          const match = sheet.grades.find(g => g.studentId === student.id);
          if (match && (!sheet.classId || normalizeClassId(student.classId) === normalizeClassId(sheet.classId)) && match.tb10 !== undefined && match.tb10 !== "" && match.tb10 !== "-") {
            const tb10 = parseFloat(String(match.tb10));
            const tb4 = parseFloat(String(match.tb4)) || 0;
            if (!isNaN(tb10)) {
              studentGradesInSemester.push({
                credits: sheet.credits || 2,
                tb10,
                tb4,
                isPass: tb10 >= gradingRules.passScoreMin10
              });
            }
          }
        });

        if (studentGradesInSemester.length === 0) {
          return student;
        }

        updatedCount++;

        let totalCredits = 0;
        let earnedCredits = 0;
        let weightedScore10Sum = 0;
        let weightedScore4Sum = 0;

        studentGradesInSemester.forEach(g => {
          totalCredits += g.credits;
          weightedScore10Sum += g.tb10 * g.credits;
          weightedScore4Sum += g.tb4 * g.credits;
          if (g.isPass) {
            earnedCredits += g.credits;
          }
        });

        const semGpa10 = Math.round((weightedScore10Sum / (totalCredits || 1)) * 100) / 100;
        const semGpa4 = Math.round((weightedScore4Sum / (totalCredits || 1)) * 100) / 100;

        // Xếp loại học lực học kỳ theo chuẩn GPA thang điểm 4 (TT 08/2021/TT-BGDĐT)
        const academicGrade = classifySemesterAcademicGrade(semGpa4);

        const failedCredits = totalCredits - earnedCredits;
        const failedRatio = totalCredits > 0 ? failedCredits / totalCredits : 0;

        let learningWarning = false;
        let learningStatus = "Bình thường";

        if (semGpa4 < 0.8 || failedRatio > 0.6) {
          learningWarning = true;
          learningStatus = "Bị cảnh báo (Mức 2)";
          warningsCount++;
        } else if (semGpa4 < 1.0 || failedRatio > 0.5) {
          learningWarning = true;
          learningStatus = "Bị cảnh báo (Mức 1)";
          warningsCount++;
        }

        const existingPeriodData = student.academicDataByPeriod || {};
        const prevEarnedForSemester = student.academicDataByPeriod?.[cleanSemesterId]?.creditsEarned || 0;
        const baseAccumulated = Math.max(0, (student.accumulatedCredits || 0) - prevEarnedForSemester);

        const periodData = {
          gpa: semGpa4,
          gpa10: semGpa10,
          creditsEarned: earnedCredits,
          learningWarning,
          learningStatus,
          academicGrade,
          updatedAt: new Date().toISOString().split("T")[0]
        };

        return {
          ...student,
          gpa: semGpa4,
          gpa10: semGpa10,
          accumulatedCredits: baseAccumulated + earnedCredits,
          learningWarning,
          learningStatus,
          academicGrade,
          academicDataByPeriod: {
            ...existingPeriodData,
            [cleanSemesterId]: periodData
          }
        };
      });
      saveToStorage("unihub_students", nextStudents);
      return nextStudents;
    });

    return { updatedCount, warningsCount };
  };

  const saveSubjectGradeSheet = (sheet: SubjectGradeSheet) => {
    if (!currentUser || !sheet?.id || !sheet.id.trim()) return;
    const cleanSheetId = sheet.id.trim();
    const isAcademicAdmin = currentUser.role === UserRole.ADMIN || currentUser.role === UserRole.TRAINING_DEPT;
    const isTeacher = currentUser.role === UserRole.TEACHER;
    if (!isAcademicAdmin && !isTeacher) {
      console.warn("Unauthorized attempt to save subject grade sheet");
      return;
    }

    const existingSheet = subjectGradeSheets.find(s => s.id === cleanSheetId);
    if (isTeacher) {
      const targetTid = (existingSheet?.teacherId || sheet.teacherId || "").toLowerCase();
      if (!targetTid) {
        console.warn("Missing teacherId on grade sheet");
        return;
      }
      const match = (currentUser.email && targetTid === currentUser.email.toLowerCase()) ||
                    (currentUser.id && targetTid === currentUser.id.toLowerCase()) ||
                    (currentUser.username && targetTid === currentUser.username.toLowerCase()) ||
                    (currentUser.targetId && targetTid === currentUser.targetId.toLowerCase());
      if (!match) {
        console.warn("Unauthorized attempt to save another teacher's grade sheet");
        return;
      }
      if (existingSheet && (existingSheet.status === "LOCKED" || existingSheet.status === "SUBMITTED")) {
        console.warn("Cannot edit submitted or locked grade sheet without unlock approval");
        return;
      }
    }

    const sanitizeGradeNum = (val: any) => {
      if (val === undefined || val === null || val === "" || val === "-") return val;
      const num = typeof val === "number" ? val : parseFloat(String(val));
      return !isNaN(num) ? Math.max(0, Math.min(10, Math.round(num * 10) / 10)) : val;
    };

    const sanitizedGrades = (sheet.grades || []).filter(g => g && g.studentId && g.studentId.trim()).map(g => {
      const safeTb4 = typeof g.tb4 === "number" ? Math.max(0, Math.min(4, Math.round(g.tb4 * 100) / 100)) : g.tb4;
      return {
        ...g,
        studentId: g.studentId.trim(),
        studentName: (g.studentName || "").trim(),
        classId: normalizeClassId(g.classId || sheet.classId),
        cc: sanitizeGradeNum(g.cc),
        tx1: sanitizeGradeNum(g.tx1),
        tx2: sanitizeGradeNum(g.tx2),
        dk1: sanitizeGradeNum(g.dk1),
        dk2: sanitizeGradeNum(g.dk2),
        exam: sanitizeGradeNum((g as any).exam),
        thi: sanitizeGradeNum((g as any).thi),
        tb10: sanitizeGradeNum(g.tb10),
        tb4: safeTb4
      };
    });

    const safeSheet: SubjectGradeSheet = {
      ...sheet,
      id: cleanSheetId,
      classId: normalizeClassId(sheet.classId),
      teacherId: (isTeacher && !isAcademicAdmin && existingSheet) ? existingSheet.teacherId : sheet.teacherId,
      status: (isAcademicAdmin || !existingSheet) ? sheet.status : existingSheet.status,
      grades: sanitizedGrades,
      updatedAt: new Date().toISOString().replace("T", " ").substring(0, 19)
    };

    setSubjectGradeSheets(prev => {
      const idx = prev.findIndex(s => s.id === cleanSheetId);
      let next: SubjectGradeSheet[];
      if (idx >= 0) {
        next = [...prev];
        next[idx] = safeSheet;
      } else {
        next = [safeSheet, ...prev];
      }
      localStorage.setItem("unihub_subject_grade_sheets", JSON.stringify(next));
      saveToFirestore("unihub_subject_grade_sheets", next);
      return next;
    });
  };

  const submitSubjectGradeSheet = (sheetId: string) => {
    if (!currentUser || !sheetId || !sheetId.trim()) return;
    const isAcademicAdmin = currentUser.role === UserRole.ADMIN || currentUser.role === UserRole.TRAINING_DEPT;
    const isTeacher = currentUser.role === UserRole.TEACHER;
    if (!isAcademicAdmin && !isTeacher) {
      console.warn("Unauthorized attempt to submit subject grade sheet");
      return;
    }
    const sheet = subjectGradeSheets.find(s => s.id === sheetId);
    if (!sheet) return;

    if (isTeacher) {
      const tid = (sheet.teacherId || "").toLowerCase();
      const match = (currentUser.email && tid === currentUser.email.toLowerCase()) ||
                    (currentUser.id && tid === currentUser.id.toLowerCase()) ||
                    (currentUser.username && tid === currentUser.username.toLowerCase()) ||
                    (currentUser.targetId && tid === currentUser.targetId.toLowerCase());
      if (!match) {
        console.warn("Unauthorized attempt to submit another teacher's grade sheet");
        return;
      }
      if (sheet.status === "LOCKED") {
        console.warn("Grade sheet is already locked");
        return;
      }
    }

    setSubjectGradeSheets(prev => {
      const next = prev.map(s => {
        if (s.id === sheetId) {
          return {
            ...s,
            status: "SUBMITTED" as const,
            submittedAt: new Date().toISOString().replace("T", " ").substring(0, 19)
          };
        }
        return s;
      });
      localStorage.setItem("unihub_subject_grade_sheets", JSON.stringify(next));
      saveToFirestore("unihub_subject_grade_sheets", next);
      return next;
    });

    if (sheet.semesterId) {
      aggregateSubjectGradesToSemesterGpa(sheet.semesterId);
    }

    addGradeAuditLog({
      semesterId: sheet.semesterId || period?.id || SEED_PERIOD.id,
      classId: sheet.classId,
      subjectCode: sheet.subjectCode,
      subjectName: sheet.subjectName,
      action: "CHỐT_NỘP",
      userEmail: currentUser.email || currentUser.username || "",
      userName: currentUser.name || currentUser.username || "Giảng viên",
      userRole: currentUser.role,
      reason: "Chốt nộp bảng điểm học phần chính thức"
    });
  };

  const requestGradeUnlock = (req: Omit<GradeUnlockRequest, "id" | "requestedAt" | "status">) => {
    if (!currentUser || !req?.sheetId || !req.sheetId.trim()) return;
    const isAuthorized = currentUser.role === UserRole.ADMIN || currentUser.role === UserRole.TRAINING_DEPT || currentUser.role === UserRole.TEACHER;
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to request grade unlock");
      return;
    }
    const cleanReason = (req.reason || "").trim();
    if (!cleanReason) {
      console.warn("Unlock request reason cannot be empty");
      return;
    }
    const pendingExists = unlockRequests.some(ur => ur.sheetId === req.sheetId && ur.status === "PENDING");
    if (pendingExists) {
      console.warn("A pending unlock request already exists for this grade sheet");
      return;
    }
    const sheet = subjectGradeSheets.find(s => s.id === req.sheetId);
    if (!sheet) {
      console.warn("Cannot request grade unlock: grade sheet not found");
      return;
    }
    if (currentUser.role === UserRole.TEACHER) {
      const tid = (sheet.teacherId || req.teacherId || "").toLowerCase();
      const match = (currentUser.email && tid === currentUser.email.toLowerCase()) ||
                    (currentUser.id && tid === currentUser.id.toLowerCase()) ||
                    (currentUser.username && tid === currentUser.username.toLowerCase()) ||
                    (currentUser.targetId && tid === currentUser.targetId.toLowerCase());
      if (!match) {
        console.warn("Unauthorized attempt to request unlock for another teacher's grade sheet");
        return;
      }
    }

    const newReq: GradeUnlockRequest = {
      ...req,
      reason: cleanReason,
      id: `REQ_${Date.now()}`,
      requestedAt: new Date().toISOString().replace("T", " ").substring(0, 19),
      status: "PENDING"
    };
    setUnlockRequests(prev => {
      const next = [newReq, ...prev];
      localStorage.setItem("unihub_unlock_requests", JSON.stringify(next));
      saveToFirestore("unihub_unlock_requests", next);
      return next;
    });
  };

  const approveUnlockRequest = (requestId: string) => {
    if (!currentUser) return;
    const isAuthorized = currentUser.role === UserRole.ADMIN || currentUser.role === UserRole.TRAINING_DEPT || currentUser.role === UserRole.FACULTY;
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to approve unlock request");
      return;
    }

    const req = unlockRequests.find(r => r.id === requestId);
    if (!req) return;
    if (req.status !== "PENDING") {
      console.warn("Unlock request has already been processed");
      return;
    }
    if (currentUser.role === UserRole.FACULTY) {
      if (!currentUser.targetId) {
        console.warn("Unauthorized attempt by unassigned faculty to approve unlock request");
        return;
      }
      const isFacultyClass = students.some(s => s.classId === req.classId && s.facultyId === currentUser.targetId) ||
        students.some(s => normalizeClassId(s.classId) === normalizeClassId(req.classId) && s.facultyId === currentUser.targetId);
      if (!isFacultyClass) {
        console.warn("Unauthorized attempt by faculty to approve unlock request for another faculty");
        return;
      }
    }

    setSubjectGradeSheets(prev => {
      const next = prev.map(s => s.id === req.sheetId ? { ...s, status: "UNLOCKED" as const } : s);
      localStorage.setItem("unihub_subject_grade_sheets", JSON.stringify(next));
      saveToFirestore("unihub_subject_grade_sheets", next);
      return next;
    });
    setUnlockRequests(prev => {
      const next = prev.map(r => r.id === requestId ? { ...r, status: "APPROVED" as const, reviewedAt: new Date().toISOString().replace("T", " ").substring(0, 19) } : r);
      localStorage.setItem("unihub_unlock_requests", JSON.stringify(next));
      saveToFirestore("unihub_unlock_requests", next);
      return next;
    });
    addGradeAuditLog({
      semesterId: req.semesterId || period?.id || SEED_PERIOD.id,
      classId: req.classId,
      subjectCode: req.subjectCode,
      subjectName: req.subjectName,
      action: "MỞ_KHÓA",
      userEmail: currentUser.email || currentUser.username || "",
      userName: currentUser.name || currentUser.username || "Phòng Đào tạo",
      userRole: currentUser.role,
      reason: req.reason || "Phê duyệt yêu cầu mở khóa bảng điểm"
    });
  };

  const rejectUnlockRequest = (requestId: string) => {
    if (!currentUser) return;
    const isAuthorized = currentUser.role === UserRole.ADMIN || currentUser.role === UserRole.TRAINING_DEPT || currentUser.role === UserRole.FACULTY;
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to reject unlock request");
      return;
    }

    const req = unlockRequests.find(r => r.id === requestId);
    if (!req) return;
    if (req.status !== "PENDING") {
      console.warn("Unlock request has already been processed");
      return;
    }
    if (currentUser.role === UserRole.FACULTY) {
      if (!currentUser.targetId) {
        console.warn("Unauthorized attempt by unassigned faculty to reject unlock request");
        return;
      }
      const isFacultyClass = students.some(s => s.classId === req.classId && s.facultyId === currentUser.targetId) ||
        students.some(s => normalizeClassId(s.classId) === normalizeClassId(req.classId) && s.facultyId === currentUser.targetId);
      if (!isFacultyClass) {
        console.warn("Unauthorized attempt by faculty to reject unlock request for another faculty");
        return;
      }
    }

    setUnlockRequests(prev => {
      const next = prev.map(r => r.id === requestId ? { ...r, status: "REJECTED" as const, reviewedAt: new Date().toISOString().replace("T", " ").substring(0, 19) } : r);
      localStorage.setItem("unihub_unlock_requests", JSON.stringify(next));
      saveToFirestore("unihub_unlock_requests", next);
      return next;
    });
  };

  const submitGradeAppeal = (appeal: Omit<GradeAppeal, "id" | "requestedAt" | "status">) => {
    if (!currentUser) return;
    if (currentUser.role !== UserRole.STUDENT && currentUser.role !== UserRole.ADMIN) {
      console.warn("Only students or administrators can submit grade appeals");
      return;
    }

    const cleanReason = (appeal.reason || "").trim();
    if (!cleanReason) {
      notifyToast("Vui lòng nhập lý do đề nghị phúc khảo điểm môn học!");
      return;
    }
    const cleanSubjectCode = (appeal.subjectCode || "").trim();
    if (!cleanSubjectCode) {
      notifyToast("Vui lòng chọn môn học cần đề nghị phúc khảo!");
      return;
    }

    const effectiveStudentId = currentUser.role === UserRole.STUDENT
      ? (currentUser.targetId || currentUser.username)
      : appeal.studentId;

    if (currentUser.role === UserRole.STUDENT && currentUser.targetId && currentUser.targetId !== appeal.studentId) {
      console.warn("Unauthorized grade appeal submission for another student");
      return;
    }

    const hasPendingAppeal = gradeAppeals.some(a => a.studentId === effectiveStudentId && a.subjectCode === appeal.subjectCode && a.status === "PENDING");
    if (hasPendingAppeal) {
      notifyToast("Bạn đã có đơn phúc khảo đang chờ xử lý cho môn học này!");
      return;
    }

    const targetStudent = students.find(s => s.id === effectiveStudentId);
    const resolvedClassId = targetStudent?.classId || appeal.classId || "";
    const resolvedStudentName = targetStudent?.name || appeal.studentName || "Sinh viên";
    const matchedSheet = subjectGradeSheets.find(s => 
      s.semesterId === (appeal.semesterId || selectedSemesterId) && 
      normalizeClassId(s.classId) === normalizeClassId(resolvedClassId) && 
      s.subjectCode.toUpperCase() === cleanSubjectCode.toUpperCase()
    );

    const newAppeal: GradeAppeal = {
      ...appeal,
      studentId: effectiveStudentId,
      studentName: resolvedStudentName,
      classId: resolvedClassId,
      sheetId: matchedSheet?.id || appeal.sheetId,
      reason: cleanReason,
      id: `APPL_${Date.now()}`,
      requestedAt: new Date().toISOString().replace("T", " ").substring(0, 19),
      status: "PENDING"
    };
    setGradeAppeals(prev => {
      const next = [newAppeal, ...prev];
      localStorage.setItem("unihub_grade_appeals", JSON.stringify(next));
      saveToFirestore("unihub_grade_appeals", next);
      return next;
    });
  };

  const resolveGradeAppeal = (appealId: string, status: "UPDATED" | "REJECTED", newGrade?: string, response?: string) => {
    if (!currentUser) return;
    const isAuthorized = currentUser.role === UserRole.ADMIN || currentUser.role === UserRole.TRAINING_DEPT || currentUser.role === UserRole.TEACHER;
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to resolve grade appeal");
      return;
    }
    const appeal = gradeAppeals.find(a => a.id === appealId);
    if (!appeal) return;
    if (appeal.status !== "PENDING") {
      console.warn("Grade appeal has already been resolved");
      return;
    }

    if (currentUser.role === UserRole.TEACHER) {
      const sheet = subjectGradeSheets.find(s => 
        (appeal.sheetId && s.id === appeal.sheetId) ||
        (normalizeClassId(s.classId) === normalizeClassId(appeal.classId) && s.subjectCode.toUpperCase() === appeal.subjectCode.toUpperCase())
      );
      if (!sheet || !sheet.teacherId) {
        console.warn("Cannot resolve appeal: associated subject grade sheet or teacher not found");
        return;
      }
      const tid = sheet.teacherId.toLowerCase();
      const match = (currentUser.email && tid === currentUser.email.toLowerCase()) ||
                    (currentUser.id && tid === currentUser.id.toLowerCase()) ||
                    (currentUser.username && tid === currentUser.username.toLowerCase()) ||
                    (currentUser.targetId && tid === currentUser.targetId.toLowerCase());
      if (!match) {
        console.warn("Unauthorized attempt to resolve another teacher's grade appeal");
        return;
      }
    }

    let targetSemesterId = period?.id || selectedSemesterId || SEED_PERIOD.id;
    let targetStudentId = "";
    let targetSubjectCode = "";

    setGradeAppeals(prev => {
      const next = prev.map(a => {
        if (a.id === appealId) {
          targetSemesterId = a.semesterId || targetSemesterId;
          targetStudentId = a.studentId;
          targetSubjectCode = a.subjectCode;
          return {
            ...a,
            status,
            newGrade: newGrade || a.newGrade,
            response: response || a.response,
            resolvedAt: new Date().toISOString().replace("T", " ").substring(0, 19)
          };
        }
        return a;
      });
      localStorage.setItem("unihub_grade_appeals", JSON.stringify(next));
      saveToFirestore("unihub_grade_appeals", next);
      return next;
    });

    if (status === "UPDATED" && newGrade) {
      const parsedNum = parseFloat(newGrade.trim());
      if (!isNaN(parsedNum) && parsedNum >= 0 && parsedNum <= 10) {
        let resolvedSheetsList: SubjectGradeSheet[] = [];
        setSubjectGradeSheets(prevSheets => {
          const nextSheets = prevSheets.map(sheet => {
            const isTargetSheet = appeal.sheetId 
              ? sheet.id === appeal.sheetId 
              : (sheet.subjectCode.toUpperCase() === targetSubjectCode.toUpperCase() &&
                 (!appeal.classId || normalizeClassId(sheet.classId) === normalizeClassId(appeal.classId)));
            if (isTargetSheet) {
              const updatedGrades = sheet.grades.map(g => {
                if (g.studentId === targetStudentId) {
                  const passMin = gradingRules?.passScoreMin10 ?? 4.0;
                  const converted = convertScore10ToCreditGrade(parsedNum, passMin, gradingRules?.roundingDecimals ?? 1);

                  return {
                    ...g,
                    tb10: converted.tb10,
                    tb4: converted.tb4,
                    diemChu: converted.diemChu,
                    xepLoai: converted.xepLoai
                  };
                }
                return g;
              });
              return { ...sheet, grades: updatedGrades };
            }
            return sheet;
          });
          resolvedSheetsList = nextSheets;
          localStorage.setItem("unihub_subject_grade_sheets", JSON.stringify(nextSheets));
          saveToFirestore("unihub_subject_grade_sheets", nextSheets);
          return nextSheets;
        });

        // Auto-recalculate semester GPA & Academic Standing
        aggregateSubjectGradesToSemesterGpa(targetSemesterId);

        addGradeAuditLog({
          semesterId: targetSemesterId,
          classId: appeal.classId,
          subjectCode: targetSubjectCode,
          subjectName: appeal.subjectName || targetSubjectCode,
          action: "PHÚC_KHẢO",
          userEmail: currentUser.email || currentUser.username || "",
          userName: currentUser.name || currentUser.username || "Giảng viên",
          userRole: currentUser.role,
          studentId: targetStudentId,
          studentName: appeal.studentName,
          oldValue: appeal.originalGrade || appeal.oldGrade || "",
          newValue: newGrade || "",
          reason: response || appeal.reason || "Cập nhật điểm sau phúc khảo"
        });
      }
    }
  };

  // Keep only lightweight session/UI preferences in localStorage. Business data is
  // loaded from Firestore to avoid stale browser cache overriding the database.
  useEffect(() => {
    const cachedCustomClasses = localStorage.getItem("unihub_custom_classes");
    if (cachedCustomClasses) {
      try {
        const parsed = JSON.parse(cachedCustomClasses);
        if (Array.isArray(parsed)) setCustomClasses(parsed);
      } catch {}
    }
  }, []);

  // Clean up any insecure impersonate query parameter from URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("impersonate")) {
      const url = new URL(window.location.href);
      url.searchParams.delete("impersonate");
      window.history.replaceState({}, document.title, url.pathname + url.search);
    }
  }, []);

  const cacheCollection = <T,>(
    key: string,
    setter: React.Dispatch<React.SetStateAction<T[]>>,
    sorter?: (items: T[]) => T[],
    customSource?: any
  ) => {
    return onSnapshot(
      customSource || collection(db, key),
      (snap) => {
        let deletedClasses: string[] = [];
        try {
          const c = localStorage.getItem("unihub_deleted_classes");
          if (c) deletedClasses = (JSON.parse(c) as string[]).map(x => normalizeClassId(x));
        } catch {}

        const removedIds = new Set<string>();
        snap.docChanges().forEach(change => {
          if (change.type === "removed") {
            removedIds.add(change.doc.id);
          }
        });

        let list = snap.docs.map(d => ({ ...d.data(), id: d.id } as T));
        if (key === "users") {
          const userMap = new Map<string, any>();
          for (const item of (list as any[])) {
            const emailKey = ((item.email || item.username || item.id) as string).toLowerCase().trim();
            if (!emailKey) continue;
            const existing = userMap.get(emailKey);
            if (!existing) {
              userMap.set(emailKey, item);
            } else {
              const existingHasPass = Boolean(existing.password && existing.password.trim());
              const itemHasPass = Boolean(item.password && item.password.trim());
              const preservedAvatar = existing.avatar || item.avatar || getCachedAvatar(existing.targetId, item.targetId, existing.username, item.username, existing.id, item.id);
              if (!existingHasPass && itemHasPass) {
                userMap.set(emailKey, { ...item, ...(preservedAvatar ? { avatar: preservedAvatar } : {}) });
              } else if (item.name && !existing.name) {
                userMap.set(emailKey, { ...existing, ...item, ...(preservedAvatar ? { avatar: preservedAvatar } : {}) });
              } else if (preservedAvatar && !existing.avatar) {
                userMap.set(emailKey, { ...existing, avatar: preservedAvatar });
              }
            }
          }
          list = Array.from(userMap.values()).map((u: any) => {
            const avatar = u.avatar || getCachedAvatar(u.targetId, u.username, u.id, u.email);
            if (avatar) {
              rememberAvatar(avatar, u.targetId, u.username, u.id, u.email);
              return { ...u, avatar };
            }
            return u;
          }) as T[];
        }
        if (key === "students") {
          const studentMap = new Map<string, Student>();
          // 1. Base seed data
          SEED_STUDENTS.forEach(s => {
            studentMap.set(s.id.toLowerCase().trim(), s);
          });
          // 2. Local storage cache
          try {
            const cached = localStorage.getItem("unihub_students");
            if (cached) {
              const parsed = JSON.parse(cached);
              if (Array.isArray(parsed)) {
                parsed.forEach((s: Student) => {
                  if (s.id) {
                    const idKey = s.id.toLowerCase().trim();
                    const existing = studentMap.get(idKey);
                    if (!existing) {
                      studentMap.set(idKey, s);
                    } else {
                      const cleanItem: any = {};
                      Object.entries(s).forEach(([k, v]) => {
                        if (v !== undefined && v !== null) {
                          cleanItem[k] = v;
                        }
                      });
                      const avatar = existing.avatar || cleanItem.avatar || getCachedAvatar(existing.id, (existing as any).code, cleanItem.id, cleanItem.code);
                      studentMap.set(idKey, { ...existing, ...cleanItem, ...(avatar ? { avatar } : {}) });
                    }
                  }
                });
              }
            }
          } catch {}
          // 3. Firestore snapshot items override, except empty/missing avatar never wins
          for (const item of (list as any[])) {
            const idKey = ((item.id || item.code) as string)?.toLowerCase()?.trim();
            if (!idKey) continue;
            const existing = studentMap.get(idKey);
            if (!existing) {
              const avatar = item.avatar || getCachedAvatar(item.id, item.code);
              studentMap.set(idKey, { ...item, ...(avatar ? { avatar } : {}) });
            } else {
              const cleanItem: any = {};
              Object.entries(item).forEach(([k, v]) => {
                if (v !== undefined && v !== null) {
                  cleanItem[k] = v;
                }
              });
              const avatar = existing.avatar || cleanItem.avatar || getCachedAvatar(existing.id, (existing as any).code, cleanItem.id, cleanItem.code);
              studentMap.set(idKey, { ...existing, ...cleanItem, ...(avatar ? { avatar } : {}) });
            }
          }
          list = Array.from(studentMap.values()).map((s: any) => {
            const avatar = s.avatar || getCachedAvatar(s.id, s.code);
            if (avatar) {
              rememberAvatar(avatar, s.id, s.code);
              return { ...s, avatar };
            }
            return s;
          }) as T[];
        }
        if (key === "organizations") {
          const orgMap = new Map<string, Organization>();
          // 1. Base seed data
          SEED_ORGANIZATIONS.forEach(o => {
            orgMap.set(o.id.toUpperCase(), o);
          });
          // 2. Local storage cache
          try {
            const cached = localStorage.getItem("unihub_organizations");
            if (cached) {
              const parsed = JSON.parse(cached);
              if (Array.isArray(parsed)) {
                parsed.forEach((o: Organization) => {
                  if (o && o.id) {
                    const idKey = o.id.toUpperCase();
                    const existing = orgMap.get(idKey);
                    orgMap.set(idKey, { ...(existing || {}), ...o });
                  }
                });
              }
            }
          } catch {}
          // 3. Firestore snapshot items override and merge (cloud is source of truth for recruitment)
          for (const item of (list as Organization[])) {
            const idKey = (item.id || "").toUpperCase();
            if (!idKey) continue;
            const existing = orgMap.get(idKey);
            orgMap.set(idKey, { ...(existing || {}), ...item });
          }
          list = Array.from(orgMap.values()) as T[];
        }
        const normalized = sorter ? sorter(list) : list;
        if (normalized.length > 0 || removedIds.size > 0) {
          setter(() => {
            // ponytail: deletedClasses filter only applies to students/users — never strip members/attendance/evidence by classId
            const shouldFilterByDeletedClass = key === "students" || key === "users";
            const finalResult = shouldFilterByDeletedClass
              ? normalized.filter(item => {
                  const itemClass = (item as any).classId || (item as any).targetId;
                  if (itemClass && deletedClasses.includes(normalizeClassId(itemClass))) return false;
                  return true;
                })
              : normalized;
            localStorage.setItem(`unihub_${key}`, JSON.stringify(finalResult));
            return finalResult;
          });
        } else {
          // If snapshot returns empty, preserve existing state to protect local data from getting wiped
          setter(prev => {
            if (prev.length > 0) {
              console.warn(`Firestore snapshot returned empty for ${key}, preserving ${prev.length} existing items in state.`);
              return prev;
            }
            return prev;
          });
        }
      },
      (error) => console.warn(`Firestore listener failed for ${key}:`, error)
    );
  };

  const [authUid, setAuthUid] = useState<string | null>(() => auth.currentUser?.uid || null);

  // 1. Public Realtime Firestore hydration (an toàn trước đăng nhập — không gây permission-denied trên LoginScreen)
  useEffect(() => {
    const unsubscribers = [
      cacheCollection<Organization>("organizations", setOrganizations),
      cacheCollection<ExtracurricularActivity>("activities", setActivities),
      cacheCollection<ClubAnnouncement>("announcements", setAnnouncements),
      cacheCollection<RegistrationPeriod>("registrationPeriods", setRegistrationPeriods, items => items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())),
      cacheCollection<CourseOffering>("courseOfferings", setCourseOfferings, items => items.sort((a, b) => a.subjectCode.localeCompare(b.subjectCode))),
      onSnapshot(
        doc(db, "settings", "period"),
        (snap) => {
          if (snap.exists()) {
            const value = snap.data() as EvaluationPeriod;
            setPeriod(value);
            localStorage.setItem("unihub_period", JSON.stringify(value));
          }
        },
        (error) => console.warn("Firestore listener failed for settings/period:", error)
      ),
      onSnapshot(
        doc(db, "systemConfig", "theme"),
        (snap) => {
          if (snap.exists()) {
            const value = snap.data() as ThemeConfig;
            setThemeConfig(value);
            localStorage.setItem("unihub_theme_config", JSON.stringify(value));
          }
        },
        (error) => console.warn("Firestore listener failed for systemConfig/theme:", error)
      ),
      onSnapshot(
        doc(db, "settings", "deletedClasses"),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            const serverDeleted: string[] = Array.isArray(data?.classes) ? data.classes.map((c: string) => normalizeClassId(c)) : [];
            if (serverDeleted.length > 0) {
              let localDeleted: string[] = [];
              try {
                const c = localStorage.getItem("unihub_deleted_classes");
                if (c) localDeleted = JSON.parse(c);
              } catch {}
              const mergedDeleted = Array.from(new Set([...localDeleted, ...serverDeleted]));
              localStorage.setItem("unihub_deleted_classes", JSON.stringify(mergedDeleted));

              setStudents(prev => {
                const next = prev.filter(s => !mergedDeleted.includes(normalizeClassId(s.classId)));
                localStorage.setItem("unihub_students", JSON.stringify(next));
                return next;
              });
              setCustomClasses(prev => {
                const next = prev.filter(c => !mergedDeleted.includes(normalizeClassId(c)));
                localStorage.setItem("unihub_custom_classes", JSON.stringify(next));
                return next;
              });
              setSchedules(prev => {
                const next = prev.filter(s => !mergedDeleted.includes(normalizeClassId(s.classId)));
                localStorage.setItem("unihub_schedules", JSON.stringify(next));
                return next;
              });
              setTeacherAssignments(prev => {
                const next = prev.filter(ta => !mergedDeleted.includes(normalizeClassId(ta.classId)));
                localStorage.setItem("unihub_teacher_assignments", JSON.stringify(next));
                return next;
              });
            }
          }
        },
        (error) => console.warn("Firestore listener failed for settings/deletedClasses:", error)
      ),
      onSnapshot(
        doc(db, "settings", "semesters"),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            const list: SemesterItem[] = Array.isArray(data?.list) ? data.list : [];
            setCustomSemesters(list);
            localStorage.setItem("unihub_custom_semesters", JSON.stringify(list));
          }
        },
        (error) => console.warn("Firestore listener failed for settings/semesters:", error)
      )
    ];

    return () => unsubscribers.forEach(unsubscribe => unsubscribe());
  }, []);

  // 2. Authenticated Realtime Firestore hydration: tự động gắn ngay khi phiên Firebase Auth sẵn sàng & lọc đúng phạm vi Sinh viên
  useEffect(() => {
    if (!authUid) return;

    const isStudentRole = currentUser?.role === UserRole.STUDENT && !currentUser?.isGroupLeader;
    const studentTargetId = currentUser?.targetId || currentUser?.username || "";
    const isAdminOrTraining = currentUser?.role === UserRole.ADMIN || currentUser?.role === UserRole.TRAINING_DEPT;

    const evidenceSource = isStudentRole && studentTargetId
      ? query(collection(db, "evidence"), where("studentId", "==", studentTargetId))
      : collection(db, "evidence");
    const resultsSource = isStudentRole && studentTargetId
      ? query(collection(db, "results"), where("studentId", "==", studentTargetId))
      : collection(db, "results");

    const unsubscribers = [
      cacheCollection<UserAccount>("users", setUsers),
      cacheCollection<Student>("students", setStudents),
      cacheCollection<CourseClassAssignment>("teacherAssignments", setTeacherAssignments),
      cacheCollection<SubjectGradeSheet>("subjectGradeSheets", setSubjectGradeSheets),
      cacheCollection<OrganizationMember>("members", setMembers),
      cacheCollection<ActivityAttendance>("attendance", setAttendance),
      cacheCollection<EvidenceSubmission>("evidence", setEvidence, undefined, evidenceSource),
      cacheCollection<EvaluationResult>("results", setResults, undefined, resultsSource),
      cacheCollection<DailyAttendanceReport>("dailyAttendance", setDailyAttendance),
      cacheCollection<ScheduleSlot>("schedules", setSchedules),
      cacheCollection<ScoreFeedback>("feedbacks", setFeedbacks, items => items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())),
      cacheCollection<GroupEvaluationCriteria>("groupCriteria", setGroupCriteria),
      cacheCollection<GroupAttendanceReport>("groupAttendances", setGroupAttendances, items => items.sort((a, b) => new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime())),
      cacheCollection<any>("systemNotifications", setSystemNotifications, items => items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())),
      cacheCollection<PointCriteria>("criteria", setCriteria, items => items.sort((a, b) => a.id.localeCompare(b.id))),
      cacheCollection<ClassReviewState>("classReviews", setClassReviews),
      cacheCollection<FacultyReviewState>("facultyReviews", setFacultyReviews),
      cacheCollection<CreditEnrollment>("creditEnrollments", setCreditEnrollments, items => items.sort((a, b) => new Date(b.registeredAt).getTime() - new Date(a.registeredAt).getTime())),
      cacheCollection<CongressCampaign>("congressCampaigns", setCongressCampaigns),
      cacheCollection<ClassCongress>("classCongresses", setClassCongresses),
      cacheCollection<CourseAttendanceSession>("courseAttendanceSessions", setCourseAttendanceSessions, items => items.sort((a, b) => b.sessionDate.localeCompare(a.sessionDate))),
      cacheCollection<StudentServiceRequest>("serviceRequests", setServiceRequests, items => items.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())),
      cacheCollection<StudentResidencyRecord>("residencyRecords", setResidencyRecords),
      onSnapshot(
        collection(db, "graduationChecklists"),
        (snap) => {
          const map: Record<string, StudentGraduationChecklist> = {};
          snap.docs.forEach(d => {
            const val = d.data() as StudentGraduationChecklist;
            map[val.studentId || d.id] = { ...val, studentId: val.studentId || d.id };
          });
          setGraduationChecklists(map);
          try { localStorage.setItem("unihub_graduationChecklists", JSON.stringify(map)); } catch {}
        },
        (error) => console.warn("Firestore listener failed for graduationChecklists:", error)
      )
    ];

    if (
      currentUser?.role === UserRole.ADMIN ||
      currentUser?.role === UserRole.TRAINING_DEPT ||
      currentUser?.role === UserRole.FACULTY ||
      currentUser?.role === UserRole.ADVISER
    ) {
      unsubscribers.push(
        cacheCollection<EarlyWarningIntervention>("earlyWarningLogs", setEarlyWarningLogs, items => items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()))
      );
    }

    if (currentUser?.role === UserRole.ADMIN) {
      unsubscribers.push(
        cacheCollection<SystemFeedback>("systemFeedbacks", setSystemFeedbacks, items => items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()))
      );
    }

    if (isAdminOrTraining || currentUser?.role === UserRole.TEACHER) {
      unsubscribers.push(
        cacheCollection<GradeAuditLog>("gradeAuditLogs", setGradeAuditLogs, items => items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()))
      );
    }

    if (isAdminOrTraining) {
      unsubscribers.push(
        onSnapshot(
          collection(db, "recycleBin"),
          (snap) => {
            const now = Date.now();
            const items: RecycleBinItem[] = [];
            snap.docs.forEach(docSnap => {
              const item = docSnap.data() as RecycleBinItem;
              // Tự động xóa vĩnh viễn sau 7 ngày
              if (item.expiresAt && new Date(item.expiresAt).getTime() <= now) {
                deleteDoc(doc(db, "recycleBin", docSnap.id)).catch(() => {});
              } else {
                items.push({ ...item, id: docSnap.id });
              }
            });
            setRecycleBin(items);
            localStorage.setItem("unihub_recycle_bin", JSON.stringify(items));
          },
          (error) => console.warn("Firestore listener failed for recycleBin:", error)
        )
      );
    }

    return () => unsubscribers.forEach(unsubscribe => unsubscribe());
  }, [authUid, currentUser?.role, currentUser?.targetId, currentUser?.isGroupLeader]);

  // Listen to Firebase Auth state change to sync currentUser
  const usersRef = useRef(users);
  usersRef.current = users;
  const studentsRef = useRef(students);
  studentsRef.current = students;

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (authUser) => {
      setAuthUid(authUser?.uid || null);
      if (authUser) {
        let found = usersRef.current.find(u => 
          (u.email && authUser.email && u.email.toLowerCase() === authUser.email.toLowerCase()) || 
          u.id === authUser.uid
        );
        if (!found && authUser.uid) {
          try {
            const userDocSnap = await getDoc(doc(db, "users", authUser.uid));
            if (userDocSnap.exists()) {
              found = userDocSnap.data() as UserAccount;
            }
          } catch {}
        }
        if (!found && authUser.email) {
          try {
            const emailDocSnap = await getDoc(doc(db, "users", authUser.email.toLowerCase()));
            if (emailDocSnap.exists()) {
              found = emailDocSnap.data() as UserAccount;
            }
          } catch {}
        }
        if (found) {
          found = normalizeUserAccount(found);
        }
        if (!found && authUser.email && isStudentIdentifier(authUser.email)) {
          const emailLower = authUser.email.toLowerCase();
          let foundStudent = studentsRef.current.find(s => 
            (s.email && s.email.toLowerCase() === emailLower) ||
            `${s.id.toLowerCase()}@phhg.edu.vn` === emailLower ||
            `${s.id.toLowerCase()}@unihub.edu.vn` === emailLower ||
            `${s.id.toLowerCase()}@hg.edu.vn` === emailLower
          );
          if (!foundStudent) {
            const localMssv = emailLower.split("@")[0].toUpperCase();
            if (localMssv) {
              try {
                const studSnap = await getDoc(doc(db, "students", localMssv));
                if (studSnap.exists()) {
                  foundStudent = { ...studSnap.data(), id: (studSnap.data() as Student).id || studSnap.id } as Student;
                }
              } catch {}
            }
          }
          if (foundStudent) {
            found = {
              id: `U_STUD_${foundStudent.id}`,
              username: foundStudent.id,
              name: foundStudent.name,
              role: UserRole.STUDENT,
              targetId: foundStudent.id,
              email: authUser.email,
              avatar: foundStudent.avatar
            };
          }
        }
        if (found) {
          const portalMode = getPortalMode();
          if (portalMode === "STUDENT" && !isRoleAllowedInStudentPortal(found.role)) {
            console.warn(`User with role ${found.role} is not permitted on Student Portal. Signing out.`);
            signOut(auth).catch(() => {});
            setCurrentUser(null);
            localStorage.removeItem("unihub_current_user");
            return;
          }
          if (portalMode === "STAFF" && !isRoleAllowedInStaffPortal(found.role)) {
            console.warn(`User with role ${found.role} is not permitted on Staff Portal. Signing out.`);
            signOut(auth).catch(() => {});
            setCurrentUser(null);
            localStorage.removeItem("unihub_current_user");
            return;
          }
          if (portalMode === "ADMIN" && !isRoleAllowedInAdminPortal(found.role)) {
            console.warn(`User with role ${found.role} is not permitted on Admin Portal. Signing out.`);
            signOut(auth).catch(() => {});
            setCurrentUser(null);
            localStorage.removeItem("unihub_current_user");
            return;
          }

          const targetId = found.targetId || found.username || found.id;
          let customAvatars: Record<string, string> = {};
          try {
            const ca = localStorage.getItem("unihub_custom_avatars");
            if (ca) customAvatars = JSON.parse(ca);
          } catch {}
          const preservedAvatar = found.avatar || 
            (targetId ? customAvatars[targetId] : "") || 
            (targetId ? customAvatars[targetId.toLowerCase()] : "") || 
            (targetId ? localStorage.getItem(`unihub_avatar_${targetId}`) : "") || 
            "";

          const { password, ...safeUser } = found as any;
          if (preservedAvatar) {
            safeUser.avatar = preservedAvatar;
          }
          setCurrentUser(prev => {
            if (
              prev &&
              prev.id === safeUser.id &&
              prev.role === safeUser.role &&
              prev.username === safeUser.username &&
              prev.name === safeUser.name &&
              prev.avatar === safeUser.avatar &&
              prev.targetId === safeUser.targetId &&
              prev.classSecretaryForClassId === safeUser.classSecretaryForClassId
            ) {
              return prev;
            }
            return safeUser as UserAccount;
          });
          localStorage.setItem("unihub_current_user", JSON.stringify(safeUser));
        } else {
          // A6 FIX: Không tự tạo fallback user nếu user không có danh tính trong hệ thống
          // User chưa được cấp phép → sign out
          console.warn("Firebase Auth user không có profile trong hệ thống, đăng xuất:", authUser.email);
          signOut(auth).catch(() => {});
          setCurrentUser(null);
          localStorage.removeItem("unihub_current_user");
        }
      } else {
        setCurrentUser(null);
        localStorage.removeItem("unihub_current_user");
      }
    });
    return () => unsubscribe();
  }, []);

  // Tự động đồng bộ quyền Bí thư Chi đoàn vào currentUser từ Firestore classCongresses trong thời gian thực
  useEffect(() => {
    if (!currentUser || currentUser.role !== UserRole.STUDENT) return;
    const userKeys = [
      currentUser.targetId,
      currentUser.username,
      currentUser.id,
      currentUser.email
    ].map(k => (k || "").trim().toLowerCase()).filter(Boolean);

    const matchedCongress = classCongresses.find(cc => {
      const secId = (cc.secretaryStudentId || "").trim().toLowerCase();
      return Boolean(secId && userKeys.includes(secId));
    });

    if (matchedCongress) {
      const normClass = normalizeClassId(matchedCongress.classId);
      if (currentUser.classSecretaryForClassId !== normClass) {
        const updatedUser = { ...currentUser, classSecretaryForClassId: normClass };
        setCurrentUser(updatedUser);
        try {
          localStorage.setItem("unihub_current_user", JSON.stringify(updatedUser));
        } catch {}
      }
    }
  }, [classCongresses, currentUser]);

  // Validate Connection to Firestore on startup
  const testConnection = async () => {
    try {
      const testDoc = doc(db, "test", "connection");
      await getDocFromServer(testDoc);
      console.log("Firebase Connection verified successfully.");
    } catch (error) {
      if (error instanceof Error && error.message.includes("offline")) {
        console.error("Please check your Firebase configuration. Client is offline.");
      } else {
        console.log("Firebase connection established or verified with server response.");
      }
    }
  };

  // Load data from Firebase Firestore with Smart Non-Destructive Merge (Never wipe local data)
  const loadFromFirestore = async () => {
    try {
      // Helper: Smart merge list with local storage items
      const smartMerge = <T,>(cloudList: T[], storageKey: string, idResolver: (item: T) => string): T[] => {
        let localList: T[] = [];
        try {
          const cached = localStorage.getItem(storageKey);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (Array.isArray(parsed)) localList = parsed;
          }
        } catch {}

        if (cloudList.length === 0) {
          return localList;
        }

        const localById = new Map<string, T>();
        localList.forEach(item => {
          const id = (idResolver(item) || "").toString().trim().toLowerCase();
          if (id) localById.set(id, item);
        });

        const cloudIds = new Set(cloudList.map(item => {
          const id = (idResolver(item) || "").toString().trim().toLowerCase();
          return id;
        }).filter(Boolean));

        const mergedList = cloudList.map(item => {
          const id = (idResolver(item) || "").toString().trim().toLowerCase();
          const localItem = id ? localById.get(id) : undefined;
          if (!localItem || typeof localItem !== "object" || !item || typeof item !== "object") return item;

          const cleanCloud: Record<string, any> = {};
          Object.entries(item as Record<string, any>).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
              cleanCloud[key] = value;
            }
          });
          return { ...(localItem as Record<string, any>), ...cleanCloud } as T;
        });

        // ponytail: Firestore deletions are authoritative for users;
        // for students and other collections, preserve local-only items not yet synced to Firestore
        const localOnlyItems = storageKey === "unihub_users"
          ? [] // Firestore deletions/imports are authoritative for users — never resurrect stale local login records
          : storageKey === "unihub_students"
          ? localList.filter(item => {
              const id = (idResolver(item) || "").toString().trim().toLowerCase();
              const normClass = normalizeClassId((item as any)?.classId);
              return id && !cloudIds.has(id) && !deletedClassList.includes(normClass) && !id.includes("@");
            })
          : storageKey === "unihub_members"
          ? localList.filter(item => {
              const id = (idResolver(item) || "").toString().trim().toLowerCase();
              return id && !cloudIds.has(id) && (item as any)?.status === "PENDING";
            })
          : storageKey === "unihub_attendance"
          ? localList.filter(item => {
              const id = (idResolver(item) || "").toString().trim().toLowerCase();
              return id && !cloudIds.has(id) && id.startsWith("at_new_");
            })
          : (storageKey === "unihub_activities" || storageKey === "unihub_announcements")
          ? localList.filter(item => {
              const id = (idResolver(item) || "").toString().trim().toLowerCase();
              const expiry = (item as any)?.expiryDate;
              const today = new Date().toISOString().split("T")[0];
              if (expiry && today > expiry) return false;
              return id && !cloudIds.has(id);
            })
          : localList.filter(item => {
              const id = (idResolver(item) || "").toString().trim().toLowerCase();
              return id && !cloudIds.has(id);
            });
        const finalList = [...mergedList, ...localOnlyItems];

        localStorage.setItem(storageKey, JSON.stringify(finalList));
        return finalList;
      };

      // 0. Sync deleted classes first from Firestore (Cloud is single source of truth)
      let deletedClassList: string[] = [];
      try {
        const delSnap = await getDoc(doc(db, "settings", "deletedClasses"));
        if (delSnap.exists()) {
          const data = delSnap.data();
          if (Array.isArray(data?.classes)) {
            const serverDeleted = data.classes.map((c: string) => normalizeClassId(c));
            deletedClassList = serverDeleted;
            localStorage.setItem("unihub_deleted_classes", JSON.stringify(deletedClassList));
          }
        }
      } catch {}
      if (deletedClassList.length === 0) {
        try {
          const cachedDeleted = localStorage.getItem("unihub_deleted_classes");
          if (cachedDeleted) {
            const parsed = JSON.parse(cachedDeleted);
            if (Array.isArray(parsed)) deletedClassList = parsed.map(c => normalizeClassId(c));
          }
        } catch {}
      }

      // 1. Get Users
      let normalizedMergedUsers: UserAccount[] = [];
      const usersSnap = await getDocs(collection(db, "users"));
      if (!usersSnap.empty) {
        const list: UserAccount[] = [];
        usersSnap.forEach(d => {
          const raw = d.data() as UserAccount;
          const uEmail = (raw.email || "").trim().toLowerCase();
          const uUser = (raw.username || "").trim().toLowerCase();
          // Tự động dọn dẹp tài khoản thừa / rác của Đoàn Thanh niên hoặc không có targetId
          if (
            uEmail === "doantnphhg@phhg.edu.vn" || 
            uUser === "doantnphhg@phhg.edu.vn" || 
            (raw.role === UserRole.YOUTH_UNION && raw.id !== "U_ORG02" && uEmail !== "doantn@phhg.edu.vn" && (!raw.targetId || raw.targetId !== "DOANTN"))
          ) {
            console.warn("Tự động dọn tài khoản Đoàn TN thừa khỏi Firestore:", d.id);
            deleteDoc(doc(db, "users", d.id)).catch(() => {});
            return;
          }
          list.push(normalizeUserAccount(raw));
        });
        const merged = smartMerge(list, "unihub_users", u => u.id || u.username || u.email);

        let customAvatars: Record<string, string> = {};
        try {
          const cachedAvatarsStr = localStorage.getItem("unihub_custom_avatars");
          if (cachedAvatarsStr) customAvatars = JSON.parse(cachedAvatarsStr);
        } catch {}

        normalizedMergedUsers = merged.map(u => {
          const norm = normalizeUserAccount(u);
          const targetId = norm.targetId || norm.username || norm.id;
          const preservedAvatar = norm.avatar || customAvatars[norm.id] || customAvatars[targetId] || (targetId ? customAvatars[targetId.toLowerCase()] : "") || (targetId ? localStorage.getItem(`unihub_avatar_${targetId}`) : "") || "";
          return preservedAvatar ? { ...norm, avatar: preservedAvatar } : norm;
        });
        setUsers(normalizedMergedUsers);
        localStorage.setItem("unihub_users_backup", JSON.stringify(normalizedMergedUsers));
        localStorage.setItem("unihub_users", JSON.stringify(normalizedMergedUsers));
      }
      
      // 2. Get Students
      const studsSnap = await getDocs(collection(db, "students"));
      if (!studsSnap.empty) {
        const list: Student[] = [];
        studsSnap.forEach(d => {
          const s = { ...d.data(), id: (d.data() as Student).id || d.id } as Student;
          // Loại bỏ các document rác hoặc tài khoản cán bộ bị ghi nhầm vào collection students
          if (s.id && s.id.includes("@") && !s.classId) return;
          if (!deletedClassList.includes(normalizeClassId(s.classId))) {
            list.push(s);
          }
        });
        const merged = smartMerge(list, "unihub_students", s => s.id);
        const filteredMerged = merged.filter(s => {
          if (s.id && s.id.includes("@") && !s.classId) return false;
          return !deletedClassList.includes(normalizeClassId(s.classId));
        });

        // Đọc customAvatars đã lưu từ local storage để bảo vệ avatar vĩnh viễn
        let customAvatars: Record<string, string> = {};
        try {
          const cachedAvatarsStr = localStorage.getItem("unihub_custom_avatars");
          if (cachedAvatarsStr) customAvatars = JSON.parse(cachedAvatarsStr);
        } catch {}

        // Đọc danh sách avatar hiện có trong local storage/state
        const currentAvatarsMap = new Map<string, string>();
        students.forEach(s => {
          if (s.id && s.avatar) currentAvatarsMap.set(s.id.toLowerCase().trim(), s.avatar);
        });

        const protectedMerged = filteredMerged.map(s => {
          const sId = (s.id || "").toLowerCase().trim();
          const preservedAvatar = s.avatar || customAvatars[s.id] || customAvatars[sId] || currentAvatarsMap.get(sId) || localStorage.getItem(`unihub_avatar_${s.id}`) || "";
          if (preservedAvatar) {
            return { ...s, avatar: preservedAvatar };
          }
          return s;
        });

        setStudents(protectedMerged);
        localStorage.setItem("unihub_students", JSON.stringify(protectedMerged));
        localStorage.setItem("unihub_students_backup", JSON.stringify(protectedMerged));

        // Tự động đồng bộ avatar và thông tin mới nhất từ Cloud vào currentUser nhưng KHÔNG BAO GIỜ xóa avatar
        try {
          const cachedCur = localStorage.getItem("unihub_current_user");
          if (cachedCur) {
            const cur = JSON.parse(cachedCur);
            if (cur?.id) {
              const freshStudent = protectedMerged.find(s => s.id === cur.id || s.id === cur.targetId || (s.email && s.email === cur.email));
              const freshUser = (normalizedMergedUsers || []).find(u => u.id === cur.id || u.username === cur.username || (cur.targetId && u.targetId === cur.targetId));
              const cloudAvatar = freshStudent?.avatar || freshUser?.avatar || customAvatars[cur.targetId] || customAvatars[cur.username] || customAvatars[cur.id];
              const cloudName = freshStudent?.name || freshUser?.name;
              
              const finalAvatar = cloudAvatar || cur.avatar || "";
              const finalName = cloudName || cur.name;
              if (finalAvatar !== cur.avatar || finalName !== cur.name) {
                const updatedCur = {
                  ...cur,
                  name: finalName,
                  ...(finalAvatar ? { avatar: finalAvatar } : {})
                };
                setCurrentUser(updatedCur);
                localStorage.setItem("unihub_current_user", JSON.stringify(updatedCur));
              }
            }
          }
        } catch {}
      }

      // 3. Get Organizations
      const orgsSnap = await getDocs(collection(db, "organizations"));
      if (!orgsSnap.empty) {
        const list: Organization[] = [];
        orgsSnap.forEach(d => list.push({ ...d.data(), id: d.id } as Organization));
        const merged = smartMerge(list, "unihub_organizations", o => o.id);
        setOrganizations(merged);
      }

      // 4. Get Activities (DATA PRESERVATION: NEVER auto-delete historical activities from Firestore)
      const actsSnap = await getDocs(collection(db, "activities"));
      if (!actsSnap.empty) {
        const list: ExtracurricularActivity[] = [];
        actsSnap.forEach(d => list.push(d.data() as ExtracurricularActivity));
        const merged = smartMerge(list, "unihub_activities", a => a.id);
        setActivities(merged);
        localStorage.setItem("unihub_activities", JSON.stringify(merged));
      }

      // 5. Get Attendance
      const attsSnap = await getDocs(collection(db, "attendance"));
      if (!attsSnap.empty) {
        const list: ActivityAttendance[] = [];
        attsSnap.forEach(d => list.push(d.data() as ActivityAttendance));
        const merged = smartMerge(list, "unihub_attendance", a => a.id);
        setAttendance(merged);
      }

      // 6. Get Evidence
      const evsSnap = await getDocs(collection(db, "evidence"));
      if (!evsSnap.empty) {
        const list: EvidenceSubmission[] = [];
        evsSnap.forEach(d => list.push(d.data() as EvidenceSubmission));
        const merged = smartMerge(list, "unihub_evidence", e => e.id);
        setEvidence(merged);
      }

      // 7. Get Results
      const resSnap = await getDocs(collection(db, "results"));
      if (!resSnap.empty) {
        const list: EvaluationResult[] = [];
        resSnap.forEach(d => list.push(d.data() as EvaluationResult));
        const merged = smartMerge(list, "unihub_results", r => `${r.studentId}_${r.periodId}`);
        setResults(merged);
      }

      // 8. Get Daily Attendance
      const daSnap = await getDocs(collection(db, "dailyAttendance"));
      if (!daSnap.empty) {
        const list: DailyAttendanceReport[] = [];
        daSnap.forEach(d => list.push(d.data() as DailyAttendanceReport));
        const merged = smartMerge(list, "unihub_daily_attendance", d => d.id);
        setDailyAttendance(merged);
      }

      // 9. Get Members
      const membersSnap = await getDocs(collection(db, "members"));
      if (!membersSnap.empty) {
        const list: OrganizationMember[] = [];
        membersSnap.forEach(d => list.push(d.data() as OrganizationMember));
        const merged = smartMerge(list, "unihub_members", m => m.id);
        setMembers(merged);
      }

      // 10. Get Announcements (DATA PRESERVATION: NEVER auto-delete historical announcements from Firestore)
      const annSnap = await getDocs(collection(db, "announcements"));
      if (!annSnap.empty) {
        const list: ClubAnnouncement[] = [];
        annSnap.forEach(d => list.push(d.data() as ClubAnnouncement));
        const merged = smartMerge(list, "unihub_announcements", a => a.id);
        setAnnouncements(merged);
        localStorage.setItem("unihub_announcements", JSON.stringify(merged));
      }

      // 11. Get System Feedbacks
      const sysFeedSnap = await getDocs(collection(db, "systemFeedbacks"));
      if (!sysFeedSnap.empty) {
        const list: SystemFeedback[] = [];
        sysFeedSnap.forEach(d => list.push(d.data() as SystemFeedback));
        const merged = smartMerge(list, "unihub_system_feedbacks", f => f.id);
        setSystemFeedbacks(merged);
      }

      // 12. Get Criteria
      const critSnap = await getDocs(collection(db, "criteria"));
      if (!critSnap.empty) {
        const list: PointCriteria[] = [];
        critSnap.forEach(d => list.push(d.data() as PointCriteria));
        list.sort((a, b) => a.id.localeCompare(b.id));
        const merged = smartMerge(list, "unihub_criteria", c => c.id);
        setCriteria(merged);
      }

      // 13. Get Class Reviews
      const crSnap = await getDocs(collection(db, "classReviews"));
      if (!crSnap.empty) {
        const list: ClassReviewState[] = [];
        crSnap.forEach(d => list.push(d.data() as ClassReviewState));
        const merged = smartMerge(list, "unihub_class_reviews", c => c.classId);
        setClassReviews(merged);
      }

      // 14. Get Faculty Reviews
      const frSnap = await getDocs(collection(db, "facultyReviews"));
      if (!frSnap.empty) {
        const list: FacultyReviewState[] = [];
        frSnap.forEach(d => list.push(d.data() as FacultyReviewState));
        const merged = smartMerge(list, "unihub_faculty_reviews", f => f.facultyId);
        setFacultyReviews(merged);
      }
    } catch (error) {
      console.warn("Could not sync from Firestore (possibly schema rules or empty DB):", error);
    }
  };


  // Helper to remove undefined/null and secret properties before writing to Firestore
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

  // Diff cache to avoid redundant Firestore write storms when collections haven't changed
  const lastSavedDocSignatureRef = useRef<Map<string, string>>(new Map());

  const writeCollectionDiffBatch = async (
    collectionName: string,
    items: any[],
    getDocId: (item: any) => string | null,
    filterItem?: (item: any) => boolean
  ) => {
    const changed: Array<{ id: string; payload: any }> = [];
    for (const item of items) {
      if (filterItem && !filterItem(item)) continue;
      const docId = getDocId(item);
      if (!docId) continue;
      const payload = sanitizeForFirestore(item);
      const cacheKey = `${collectionName}::${docId}`;
      const sig = JSON.stringify(payload);
      if (lastSavedDocSignatureRef.current.get(cacheKey) === sig) continue;
      lastSavedDocSignatureRef.current.set(cacheKey, sig);
      changed.push({ id: docId, payload });
    }
    if (changed.length === 0) return;

    const BATCH_SIZE = 400;
    for (let i = 0; i < changed.length; i += BATCH_SIZE) {
      const chunk = changed.slice(i, i + BATCH_SIZE);
      try {
        const batch = writeBatch(db);
        for (const entry of chunk) {
          batch.set(doc(db, collectionName, entry.id), entry.payload, { merge: true });
        }
        await batch.commit();
      } catch {
        // Fallback per-item so one permission-denied doc never cancels valid writes in the chunk
        for (const entry of chunk) {
          try {
            await setDoc(doc(db, collectionName, entry.id), entry.payload, { merge: true });
          } catch {
            lastSavedDocSignatureRef.current.delete(`${collectionName}::${entry.id}`);
          }
        }
      }
    }
  };

  // Save changes to Firebase Firestore (Safe upsert with merge: true, chunked diff batch writes)
  const saveToFirestore = async (key: string, data: any) => {
    try {
      if (key === "unihub_users" && Array.isArray(data)) {
        await writeCollectionDiffBatch("users", data, item => item?.id || null);
      } else if (key === "unihub_students" && Array.isArray(data)) {
        await writeCollectionDiffBatch(
          "students",
          data,
          item => item?.id || null,
          item => Boolean(item?.id && (!item.id.includes("@") || item.classId))
        );
        // Sync minimal non-PII card info to publicStudentCards for QR verification
        if (currentUser?.role === UserRole.ADMIN || currentUser?.role === UserRole.TRAINING_DEPT) {
          const publicCards = data
            .filter(s => s?.id && (!s.id.includes("@") || s.classId))
            .map(s => ({
              id: s.id,
              name: s.name || "",
              classId: s.classId || "",
              facultyId: s.facultyId || "",
              facultyInCharge: s.facultyInCharge || "",
              trainingMajor: s.trainingMajor || "",
              specialization: s.specialization || "",
              trainingCourse: s.trainingCourse || "",
              academicYears: s.academicYears || "",
              avatar: s.avatar || ""
            }));
          await writeCollectionDiffBatch("publicStudentCards", publicCards, item => item.id.toUpperCase());
        }
      } else if (key === "unihub_organizations" && Array.isArray(data)) {
        await writeCollectionDiffBatch("organizations", data, item => item?.id || null);
      } else if (key === "unihub_activities" && Array.isArray(data)) {
        await writeCollectionDiffBatch("activities", data, item => item?.id || null);
      } else if (key === "unihub_attendance" && Array.isArray(data)) {
        await writeCollectionDiffBatch("attendance", data, item => item?.id || null);
      } else if (key === "unihub_evidence" && Array.isArray(data)) {
        await writeCollectionDiffBatch("evidence", data, item => item?.id || null);
      } else if (key === "unihub_results" && Array.isArray(data)) {
        await writeCollectionDiffBatch("results", data, item => (item?.studentId && item?.periodId ? `${item.studentId}_${item.periodId}` : null));
      } else if (key === "unihub_daily_attendance" && Array.isArray(data)) {
        await writeCollectionDiffBatch("dailyAttendance", data, item => item?.id || null);
      } else if (key === "unihub_members" && Array.isArray(data)) {
        await writeCollectionDiffBatch("members", data, item => item?.id || null);
      } else if (key === "unihub_announcements" && Array.isArray(data)) {
        await writeCollectionDiffBatch("announcements", data, item => item?.id || null);
      } else if (key === "unihub_schedules" && Array.isArray(data)) {
        await writeCollectionDiffBatch("schedules", data, item => item?.id || null);
      } else if (key === "unihub_criteria" && Array.isArray(data)) {
        await writeCollectionDiffBatch("criteria", data, item => item?.id || null);
      } else if (key === "unihub_class_reviews" && Array.isArray(data)) {
        await writeCollectionDiffBatch("classReviews", data, item => item?.classId || null);
      } else if (key === "unihub_faculty_reviews" && Array.isArray(data)) {
        await writeCollectionDiffBatch("facultyReviews", data, item => item?.facultyId || null);
      } else if (key === "unihub_feedbacks" && Array.isArray(data)) {
        await writeCollectionDiffBatch("feedbacks", data, item => item?.id || null);
      } else if (key === "unihub_group_criteria" && Array.isArray(data)) {
        await writeCollectionDiffBatch("groupCriteria", data, item => item?.id || null);
      } else if (key === "unihub_group_attendances" && Array.isArray(data)) {
        await writeCollectionDiffBatch("groupAttendances", data, item => item?.id || null);
      } else if (key === "unihub_system_feedbacks" && Array.isArray(data)) {
        await writeCollectionDiffBatch("systemFeedbacks", data, item => item?.id || null);
      } else if (key === "unihub_teacher_assignments" && Array.isArray(data)) {
        await writeCollectionDiffBatch("teacherAssignments", data, item => item?.id || null);
      } else if (key === "unihub_period" && data) {
        await setDoc(doc(db, "settings", "period"), {
          ...data,
          updatedAt: serverTimestamp()
        }, { merge: true });
      } else if (key === "unihub_subject_grade_sheets" && Array.isArray(data)) {
        await writeCollectionDiffBatch("subjectGradeSheets", data, item => item?.id || null);
      } else if (key === "unihub_custom_classes" && Array.isArray(data)) {
        await setDoc(doc(db, "settings", "customClasses"), {
          classes: data,
          updatedAt: serverTimestamp()
        }, { merge: true });
      } else if (key === "unihub_unlock_requests" && Array.isArray(data)) {
        await writeCollectionDiffBatch("unlockRequests", data, item => item?.id || null);
      } else if (key === "unihub_grade_appeals" && Array.isArray(data)) {
        await writeCollectionDiffBatch("gradeAppeals", data, item => item?.id || null);
      } else if (key === "unihub_grade_audit_logs" && Array.isArray(data)) {
        await writeCollectionDiffBatch("gradeAuditLogs", data, item => item?.id || null);
      } else if (key === "unihub_grading_rules" && data) {
        await setDoc(doc(db, "settings", "gradingRules"), {
          ...data,
          updatedAt: serverTimestamp()
        }, { merge: true });
      } else if (key === "unihub_deleted_classes" && Array.isArray(data)) {
        await setDoc(doc(db, "settings", "deletedClasses"), {
          classes: data,
          updatedAt: serverTimestamp()
        }, { merge: true });
      } else if (key === "unihub_registration_periods" && Array.isArray(data)) {
        await writeCollectionDiffBatch("registrationPeriods", data, item => item?.id || null);
      } else if (key === "unihub_course_offerings" && Array.isArray(data)) {
        await writeCollectionDiffBatch("courseOfferings", data, item => item?.id || null);
      } else if (key === "unihub_credit_enrollments" && Array.isArray(data)) {
        await writeCollectionDiffBatch("creditEnrollments", data, item => item?.id || null);
      } else if (key === "unihub_congress_campaigns" && Array.isArray(data)) {
        await writeCollectionDiffBatch("congressCampaigns", data, item => item?.id || null);
      } else if (key === "unihub_class_congresses" && Array.isArray(data)) {
        await writeCollectionDiffBatch("classCongresses", data, item => item?.id || null);
      } else if (key === "unihub_course_attendance_sessions" && Array.isArray(data)) {
        await writeCollectionDiffBatch("courseAttendanceSessions", data, item => item?.id || null);
      } else if (key === "unihub_service_requests" && Array.isArray(data)) {
        await writeCollectionDiffBatch("serviceRequests", data, item => item?.id || null);
      } else if (key === "unihub_residency_records" && Array.isArray(data)) {
        await writeCollectionDiffBatch("residencyRecords", data, item => item?.studentId || item?.id || null);
      } else if (key === "unihub_early_warning_logs" && Array.isArray(data)) {
        await writeCollectionDiffBatch("earlyWarningLogs", data, item => item?.id || null);
      } else if (key === "unihub_graduation_checklists" && Array.isArray(data)) {
        await writeCollectionDiffBatch("graduationChecklists", data, item => item?.studentId || null);
      } else if (key === "unihub_custom_semesters" && Array.isArray(data)) {
        await setDoc(doc(db, "settings", "customSemesters"), {
          semesters: data,
          updatedAt: serverTimestamp()
        }, { merge: true });
      } else if (key === "unihub_system_notifications" && Array.isArray(data)) {
        await writeCollectionDiffBatch("systemNotifications", data, item => item?.id || null);
      } else if (key === "unihub_recycle_bin" && Array.isArray(data)) {
        await writeCollectionDiffBatch("recycleBin", data, item => item?.id || null);
      }
    } catch (error) {
      console.warn(`Firestore upload failed for key ${key}:`, error);
    }
  };

  // Run automatically on boot to check connection and verify baseline state
  useEffect(() => {
    testConnection();
    
    const ensureFirestoreBaseline = async () => {
      try {
        // Check if organizations collection has all baseline seeds
        const orgsSnapCheck = await getDocs(collection(db, "organizations"));
        const existingOrgIds = new Set(orgsSnapCheck.docs.map(d => d.id.toUpperCase()));
        for (const o of SEED_ORGANIZATIONS) {
          if (!existingOrgIds.has(o.id.toUpperCase())) {
            console.log("Seeding baseline organization:", o.id);
            await setDoc(doc(db, "organizations", o.id), sanitizeForFirestore(o), { merge: true });
          }
        }

        // Only seed users when collection is completely empty (first-time setup)
        // Do NOT re-seed individual missing users — admin may have deliberately deleted them
        try {
          const usersSnapCheck = await getDocs(collection(db, "users"));
          if (usersSnapCheck.empty) {
            console.log("Khởi tạo danh sách users mẫu lên Firestore...");
            for (const u of SEED_USERS) {
              await setDoc(doc(db, "users", u.id), sanitizeForFirestore(u), { merge: true });
            }
          }
        } catch (e) {
          console.warn("Lỗi kiểm tra baseline users:", e);
        }

        // Tự động quét và chuẩn hóa các tài khoản Firestore còn sót đuôi cũ (@hg.edu.vn, @unihub.edu.vn...)
        try {
          const usersSnapCheck = await getDocs(collection(db, "users"));
          for (const d of usersSnapCheck.docs) {
            const userDoc = d.data() as UserAccount;
            const uEmail = (userDoc.email || "").trim().toLowerCase();
            const uUser = (userDoc.username || "").trim().toLowerCase();
            if (
              uEmail === "doantnphhg@phhg.edu.vn" || 
              uUser === "doantnphhg@phhg.edu.vn" || 
              (userDoc.role === UserRole.YOUTH_UNION && userDoc.id !== "U_ORG02" && uEmail !== "doantn@phhg.edu.vn" && (!userDoc.targetId || userDoc.targetId !== "DOANTN"))
            ) {
              console.warn("Tự động dọn dẹp tài khoản Đoàn TN trùng lặp khỏi Firestore:", d.id);
              await deleteDoc(doc(db, "users", d.id)).catch(() => {});
              continue;
            }
            const normalized = normalizeUserAccount(userDoc);
            if (normalized.username !== userDoc.username || normalized.email !== userDoc.email || normalized.role !== userDoc.role) {
              console.log(`Đồng bộ chuẩn hóa tài khoản Firestore ${d.id}:`, normalized.role);
              await setDoc(doc(db, "users", d.id), sanitizeForFirestore(normalized), { merge: true });
            }
          }
        } catch (e) {
          console.warn("Lỗi chuẩn hóa tài khoản Firestore:", e);
        }

        await loadFromFirestore();
      } catch (err) {
        console.warn("Baseline check completed with notice (ignoring auth/network restrictions):", err);
      }
    };

    ensureFirestoreBaseline();
  }, []);

  // Save changes helper
  const saveToStorage = (key: string, data: any) => {
    localStorage.setValue ? localStorage.setValue(key, data) : localStorage.setItem(key, JSON.stringify(data));
    saveToFirestore(key, data);
  };


  // Run automatically whenever criteria, students, members, activities, attendance, evidence changes to make evaluation engine REAL
  useEffect(() => {
    if (students.length === 0) return;
    
    // Helper to find dynamic score rules updated by Admin
    const getRulePoints = (cid: string, rid: string, defaultPoints: number): number => {
      const critObj = criteria.find(c => c.id === cid);
      const ruleObj = critObj?.rules.find(r => r.id === rid);
      return ruleObj !== undefined ? ruleObj.points : defaultPoints;
    };
    
    // Engine Re-calculation
    const computedResults: EvaluationResult[] = students.map(student => {
      const logs: EvaluationResult["logs"] = [];
      const timestampNow = new Date().toISOString().split("T")[0];

      // 1. TC1: Ý thức học tập (Max 20 XP)
      let studyPoints = 0;
      const periodData = student.academicDataByPeriod?.[period.id] || {};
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
      } else {
        logs.push({ criteriaId: "TC1.x", points: 0, reason: "Chưa có dữ liệu GPA học tập chính thức", source: "ĐÀO TẠO", timestamp: timestampNow });
      }

      if (hasWarning) {
        const warningPt = getRulePoints("TC1", "TC1.5", -5);
        studyPoints = Math.max(0, studyPoints + warningPt);
        logs.push({ criteriaId: "TC1.5", points: warningPt, reason: "Bị cảnh báo tình trạng học vụ học kỳ", source: "ĐÀO TẠO", timestamp: timestampNow });
      }

      // 2. TC2: Ý thức chấp hành nội quy (Base 25, subtract violations)
      const maxTC2 = criteria.find(c => c.id === "TC2")?.maxScore || 25;
      let violationPoints = maxTC2;
      // Check if student has bad learning warning or manual warning
      if (studentGpa !== undefined && studentGpa < 1.5) {
        const rule2pt = getRulePoints("TC2", "TC2.2", -10);
        violationPoints = Math.max(0, violationPoints + rule2pt);
        logs.push({ criteriaId: "TC2.2", points: rule2pt, reason: "Vi phạm quy chế nợ nhiều học phần hoặc cảnh báo học lực quá thấp", source: "ĐÀO TẠO", timestamp: timestampNow });
      }

      // Dynamic Daily Attendance: Deduct 2 points for every unexcused absence ("KHÔNG_PHÉP")
      const unexcusedReportCount = dailyAttendance.filter(rep => 
        rep.classId === student.classId && 
        rep.absentees.some(abs => abs.studentId === student.id && abs.type === "KHÔNG_PHÉP")
      ).length;

      // Dynamic classroom tardiness reports from daily attendance and group attendance
      const tardinessCount = dailyAttendance.filter(rep => 
        rep.classId === student.classId && 
        rep.absentees.some(abs => abs.studentId === student.id && abs.reason && /muộn|trễ|tard/i.test(abs.reason))
      ).length + groupAttendances.filter(ga => 
        ga.classId === student.classId && 
        ga.status === "APPROVED" && 
        ga.absentees.some(abs => abs.studentId === student.id && abs.reason && /muộn|trễ|tard/i.test(abs.reason))
      ).length;

      if (tardinessCount > 0) {
        const rule1pt = getRulePoints("TC2", "TC2.1", -2) * tardinessCount;
        violationPoints = Math.max(0, violationPoints + rule1pt);
        logs.push({ criteriaId: "TC2.1", points: rule1pt, reason: `Báo cáo nề nếp lớp: Đi học muộn quá thời gian quy định (${tardinessCount} lần)`, source: "ĐÀO TẠO", timestamp: timestampNow });
      }

      if (unexcusedReportCount > 0) {
        const loss = unexcusedReportCount * -2;
        violationPoints = Math.max(0, violationPoints + loss);
        logs.push({
          criteriaId: "TC2.1",
          points: loss,
          reason: `Hệ thống ghi nhận vắng không phép ${unexcusedReportCount} buổi học tập`,
          source: "ĐÀO TẠO",
          timestamp: timestampNow
        });
      }

      // 3. TC3: Tham gia CLB / hoạt động Đoàn (Max 30 XP)
      let extracurricularPoints = 0;
      const maxTC3 = criteria.find(c => c.id === "TC3")?.maxScore || 30;
      
      // Active membership points
      const activeMemberships = members.filter(m => m.studentId === student.id && m.status === "ACTIVE");
      if (activeMemberships.length > 0) {
        const activeOrgPt = getRulePoints("TC3", "TC3.3", 10);
        extracurricularPoints += activeOrgPt;
        const orgNames = activeMemberships
          .map(m => organizations.find(o => o.id === m.orgId)?.name || m.orgId)
          .join(", ");
        logs.push({ criteriaId: "TC3.3", points: activeOrgPt, reason: `Là thành viên tích cực: ${orgNames}`, source: "CLB_ATTENDANCE", timestamp: timestampNow });
      }

      // 4. TC4: Ý thức công dân, cộng đồng (Max 15 XP)
      let communityPoints = 0;
      const maxTC4 = criteria.find(c => c.id === "TC4")?.maxScore || 15;

      // Attended events points (categorized dynamically between TC3 and TC4)
      const attendedEvents = attendance.filter(a => (a.studentId || "").toLowerCase() === (student.id || "").toLowerCase() && a.attended && a.verified);
      attendedEvents.forEach(att => {
        const act = activities.find(act => act.id === att.activityId);
        if (act) {
          const isCommunityAct = act.criteriaId === "TC4" || act.criteriaId.startsWith("TC4.");
          const scoreIncrement = isCommunityAct
            ? (act.points || getRulePoints("TC4", "TC4.1", 10))
            : (att.role === "BTC" 
                ? getRulePoints("TC3", "TC3.2", 8) 
                : (att.role === "SUPPORTER" ? 6 : getRulePoints("TC3", "TC3.1", 5)));
          if (isCommunityAct) {
            communityPoints += scoreIncrement;
            logs.push({ 
              criteriaId: act.criteriaId, 
              points: scoreIncrement, 
              reason: `Tham gia hoạt động cộng đồng / tình nguyện: "${act.title}"`, 
              source: "CLB_ATTENDANCE", 
              timestamp: timestampNow 
            });
          } else {
            extracurricularPoints += scoreIncrement;
            logs.push({ 
              criteriaId: act.criteriaId, 
              points: scoreIncrement, 
              reason: `Tham gia hoạt động: "${act.title}" (${att.role === "BTC" ? "Ban tổ chức" : (att.role === "SUPPORTER" ? "Ban hỗ trợ" : "Thành viên")})`, 
              source: "CLB_ATTENDANCE", 
              timestamp: timestampNow 
            });
          }
        }
      });
      // Check Approved Evidence Submissions for extracurricular activity (TC3)
      const approvedTC3Evs = evidence.filter(e => e.status === "APPROVED" && e.studentId === student.id && (e.criteriaId === "TC3" || e.criteriaId.startsWith("TC3.")));
      approvedTC3Evs.forEach(ev => {
        extracurricularPoints += ev.pointsRequested;
        logs.push({ 
          criteriaId: ev.criteriaId, 
          points: ev.pointsRequested, 
          reason: `Phê duyệt minh chứng hoạt động: "${ev.activityName}"`, 
          source: "MINH_CHỨNG", 
          timestamp: ev.submittedAt 
        });
      });
      extracurricularPoints = Math.min(maxTC3, extracurricularPoints);
      
      // Check Approved Evidence Submissions for community activity (TC4)
      const approvedTC4Evs = evidence.filter(e => e.status === "APPROVED" && e.studentId === student.id && (e.criteriaId === "TC4" || e.criteriaId.startsWith("TC4.")));
      approvedTC4Evs.forEach(ev => {
        communityPoints += ev.pointsRequested;
        logs.push({ 
          criteriaId: ev.criteriaId, 
          points: ev.pointsRequested, 
          reason: `Phê duyệt minh chứng cộng đồng: "${ev.activityName}"`, 
          source: "MINH_CHỨNG", 
          timestamp: ev.submittedAt 
        });
      });

      // Default class monitor activity (TC4.2): Active class clean duty & self-governance
      const hasCleanDuty = unexcusedReportCount === 0 && tardinessCount === 0;
      if (hasCleanDuty) {
        const cleanPt = getRulePoints("TC4", "TC4.2", 5);
        communityPoints += cleanPt;
        logs.push({ criteriaId: "TC4.2", points: cleanPt, reason: "Phê duyệt nề nếp tự quản, lao động và trực nhật lớp", source: "BCS_DUYỆT", timestamp: timestampNow });
      }

      communityPoints = Math.min(maxTC4, communityPoints);

      // 5. TC5: Chức vụ, khen thưởng, thành tích (Max 10)
      let achievementPoints = 0;
      const maxTC5 = criteria.find(c => c.id === "TC5")?.maxScore || 10;
      const normalizeFullName = (s?: string) => (s || "").trim().toLowerCase().replace(/\s+/g, " ");
      
      // Class monitor bonus: ONLY match the exact student who holds the Class Monitor role (never match all students in classId!)
      const isMonitor = users.some(u => {
        if (u.role !== UserRole.CLASS_MONITOR) return false;
        const uname = (u.username || "").trim().toLowerCase();
        const sid = (student.id || "").trim().toLowerCase();
        if (uname === sid) return true;
        if ((u as any).studentId && String((u as any).studentId).trim().toLowerCase() === sid) return true;
        const sameClass = normalizeClassId(u.targetId) === normalizeClassId(student.classId);
        return Boolean(sameClass && u.name && student.name && normalizeFullName(u.name) === normalizeFullName(student.name));
      });
      if (isMonitor) {
        const monitorPt = getRulePoints("TC5", "TC5.1", 10);
        achievementPoints += monitorPt;
        logs.push({ criteriaId: "TC5.1", points: monitorPt, reason: "Đảm nhiệm chức vụ Ban cán sự Lớp hoàn thành tốt nhiệm vụ", source: "BCS_DUYỆT", timestamp: timestampNow });
      }

      // Org leader / BCH bonus (TC5.2)
      const isBCHMember = members.some(m => 
        m.studentId === student.id && 
        m.status === "ACTIVE" && 
        (m.orgId === "DOANTN" || m.orgId === "HOISV") && 
        ["BAN CHẤP HÀNH", "ỦY VIÊN", "CHỦ NHIỆM"].includes(m.role)
      );
      const isClubLeader = members.some(m => 
        m.studentId === student.id && 
        m.status === "ACTIVE" && 
        m.orgId !== "DOANTN" && 
        m.orgId !== "HOISV" && 
        m.role === "CHỦ NHIỆM"
      );

      if ((isBCHMember || isClubLeader) && !isMonitor) {
        const leaderPt = getRulePoints("TC5", "TC5.2", 8);
        achievementPoints += leaderPt;
        const reasonStr = isBCHMember 
          ? "Đóng vai trò Ủy viên BCH Đoàn / Hội Phân hiệu" 
          : "Đóng vai trò Chủ nhiệm / Ban điều hành CLB sinh viên xuất sắc";
        logs.push({ criteriaId: "TC5.2", points: leaderPt, reason: reasonStr, source: "MINH_CHỨNG", timestamp: timestampNow });
      }

      // Check Approved Evidence Submissions for achievements / awards (TC5)
      const approvedTC5Evs = evidence.filter(e => e.status === "APPROVED" && e.studentId === student.id && (e.criteriaId === "TC5" || e.criteriaId.startsWith("TC5.")));
      approvedTC5Evs.forEach(ev => {
        achievementPoints += ev.pointsRequested;
        logs.push({ 
          criteriaId: ev.criteriaId, 
          points: ev.pointsRequested, 
          reason: `Phê duyệt minh chứng khen thưởng: "${ev.activityName}"`, 
          source: "MINH_CHỨNG", 
          timestamp: ev.submittedAt 
        });
      });

      achievementPoints = Math.min(maxTC5, achievementPoints);

      // Apply manually adjusted scores by Adviser / BCS / Admin & preserve Group Leader & Student Self scores if previously recorded
      const oldRes = results.find(r => r.studentId === student.id && (!r.periodId || r.periodId === period.id));
      const preservedGroupLeaderScore = oldRes?.groupLeaderScore;
      const preservedStudentSelfScore = oldRes?.studentSelfScore;

      // Re-apply manual adjustments logged on previous state so automatic recalculation never wipes them
      const manualLogs = (oldRes?.logs || []).filter(
        l => l.criteriaId === "ADJUST_MANUAL" || l.source === "GV_ĐIỀU_CHỈNH" || l.source === "ADMIN"
      );
      const maxTC1 = criteria.find(c => c.id === "TC1")?.maxScore || 20;
      manualLogs.forEach(ml => {
        const rLower = (ml.reason || "").toLowerCase();
        const delta = Number(ml.points) || 0;
        if (rLower.includes("học tập") || rLower.includes("tc1")) {
          studyPoints = Math.min(maxTC1, Math.max(0, studyPoints + delta));
        } else if (rLower.includes("nội quy") || rLower.includes("tc2")) {
          violationPoints = Math.min(maxTC2, Math.max(0, violationPoints + delta));
        } else if (rLower.includes("hoạt động") || rLower.includes("tc3")) {
          extracurricularPoints = Math.min(maxTC3, Math.max(0, extracurricularPoints + delta));
        } else if (rLower.includes("công dân") || rLower.includes("tc4")) {
          communityPoints = Math.min(maxTC4, Math.max(0, communityPoints + delta));
        } else if (rLower.includes("khen thưởng") || rLower.includes("chức vụ") || rLower.includes("tc5")) {
          achievementPoints = Math.min(maxTC5, Math.max(0, achievementPoints + delta));
        }
        logs.push(ml);
      });

      // Preserve applied Group Leader proposal if BCS/CVHT explicitly approved it
      const appliedGroupLeaderLog = (oldRes?.logs || []).find(l => l.criteriaId === "ALL" && l.source === "BCS_DUYỆT");
      if (appliedGroupLeaderLog && preservedGroupLeaderScore?.approved) {
        studyPoints = preservedGroupLeaderScore.studyPoints;
        violationPoints = preservedGroupLeaderScore.violationPoints;
        extracurricularPoints = preservedGroupLeaderScore.extracurricularPoints;
        communityPoints = preservedGroupLeaderScore.communityPoints;
        achievementPoints = preservedGroupLeaderScore.achievementPoints;
        logs.push(appliedGroupLeaderLog);
      }

      let adviserNotes = oldRes?.adviserNotes || null;
      let status: EvaluationResult["status"] = "AUTO";

      const currentClassReview = classReviews.find(cr => cr.classId === student.classId);
      const currentFacReview = facultyReviews.find(fr => fr.facultyId === student.facultyId);

      if (currentFacReview?.locked) {
        status = "LOCKED";
      } else if (currentClassReview?.adviserApproved) {
        status = "APPROVED_ADVISER";
      } else if (currentClassReview?.representativeApproved) {
        status = "APPROVED_CLASS";
      }

      const totalPoints = studyPoints + violationPoints + extracurricularPoints + communityPoints + achievementPoints;
      const grade: EvaluationResult["grade"] = classifyConductGrade(totalPoints);

      return {
        studentId: student.id,
        studentName: student.name,
        classId: student.classId,
        facultyId: student.facultyId,
        periodId: period.id,
        studyPoints,
        violationPoints,
        extracurricularPoints,
        communityPoints,
        achievementPoints,
        totalPoints,
        grade,
        status,
        adviserNotes,
        ...(preservedGroupLeaderScore ? { groupLeaderScore: preservedGroupLeaderScore } : {}),
        ...(preservedStudentSelfScore ? { studentSelfScore: preservedStudentSelfScore } : {}),
        logs
      };
    });

    setResults(computedResults);
    saveToStorage("unihub_results", computedResults);
  }, [students, members, activities, attendance, evidence, classReviews, facultyReviews, period.id, criteria, dailyAttendance, users, groupAttendances]);

  const login = async (emailInput: string, passwordInput?: string): Promise<boolean> => {
    if (!passwordInput || !passwordInput.trim() || !emailInput || !emailInput.trim()) {
      return false;
    }

    const trimmedInput = emailInput.trim();
    const trimmedPass = passwordInput.trim();
    const lowerInput = trimmedInput.toLowerCase();
    const normInputEmail = normalizeEmailDomain(lowerInput);
    const inputLocalPart = getLoginLocalPart(lowerInput);

    // Phân loại tài khoản: Chỉ xét là sinh viên nếu đầu vào dạng DTG2451... hoặc số CCCD 12 số
    const isStudentCandidate = isStudentIdentifier(trimmedInput);

    // Ưu tiên xác thực trực tiếp với Firebase Auth trước (cho tài khoản đã cấp trên Cloud Auth)
    let preAuthCred: any = null;
    const candidateAuthEmails = Array.from(new Set([
      lowerInput.includes("@") ? normInputEmail : `${lowerInput}@phhg.edu.vn`,
      ...(isStudentCandidate ? [getStudentAuthAliasEmail(trimmedInput)].filter(Boolean) : [])
    ]));
    for (const authEmail of candidateAuthEmails) {
      try {
        preAuthCred = await signInWithEmailAndPassword(auth, authEmail, trimmedPass);
        if (preAuthCred?.user) break;
      } catch {}
    }

    // Helper: kiểm tra mật khẩu nghiêm ngặt — KHÔNG bao giờ cho phép mật khẩu mặc định cứng ("123", "123456"...) vượt qua khi tài khoản đã có mật khẩu hoặc CCCD!
    const checkUserPassword = (u: UserAccount, s?: Student | null) => {
      if (preAuthCred?.user) {
        const authedEmail = (preAuthCred.user.email || "").toLowerCase();
        const uEmail = (u.email || "").toLowerCase();
        const uAlias = u.targetId ? getStudentAuthAliasEmail(u.targetId).toLowerCase() : "";
        if (authedEmail && (authedEmail === uEmail || authedEmail === normalizeEmailDomain(uEmail) || authedEmail === uAlias)) {
          return true;
        }
      }
      const effectiveRole = resolveRoleForAccount(u.email || u.username, u.role);
      if (effectiveRole === UserRole.STUDENT) {
        const stud = s || (isStudentCandidate ? students.find(x => isStudentCodeLoginMatch(x.id, u.targetId || u.username)) : null);
        const studPass = (stud as any)?.password?.trim();
        const explicitPass = (u as any)?.password?.trim();
        // Nếu sinh viên đã đặt mật khẩu riêng -> BẮT BUỘC khớp mật khẩu đó (không rơi xuống CCCD)
        if (studPass) return studPass === trimmedPass;
        if (explicitPass) return explicitPass === trimmedPass;
        // Chưa đổi mật khẩu lần đầu -> chỉ chấp nhận đúng số CCCD trong hồ sơ
        if (stud?.idCard && String(stud.idCard).trim()) {
          return isIdCardLoginMatch(stud.idCard, trimmedPass);
        }
        return false;
      } else {
        const explicitPass = (u as any)?.password?.trim();
        if (explicitPass) return explicitPass === trimmedPass;
        // Tài khoản cán bộ không có mật khẩu cục bộ -> chỉ đăng nhập qua Firebase Auth (preAuthCred)
        // Riêng môi trường phát triển cục bộ (DEV) cho phép mật khẩu khởi tạo duy nhất cho tài khoản mẫu chưa provision Firebase Auth
        if ((import.meta as any)?.env?.DEV) {
          return trimmedPass === "Phhg@2026";
        }
        return false;
      }
    };

    const checkStudentPassword = (s: Student) => {
      if (preAuthCred?.user) {
        const authedEmail = (preAuthCred.user.email || "").toLowerCase();
        const sAlias = getStudentAuthAliasEmail(s.id).toLowerCase();
        if (authedEmail && (authedEmail === sAlias || authedEmail === (s.email || "").toLowerCase())) {
          return true;
        }
      }
      const studPass = (s as any)?.password?.trim();
      if (studPass) return studPass === trimmedPass;
      if (s.idCard && String(s.idCard).trim()) return isIdCardLoginMatch(s.idCard, trimmedPass);
      return false;
    };

    // 1. TÌM VÀ ĐỐI CHIẾU TÀI KHOẢN TRONG LOCAL STATE
    let matchedStudent = isStudentCandidate
      ? (students.find(s => {
          if (!s || !s.id) return false;
          const sEmail = (s.email || "").trim();
          if (isStudentCodeLoginMatch(s.id, trimmedInput)) return true;
          if ((s as any).code && isStudentCodeLoginMatch((s as any).code, trimmedInput)) return true;
          if (s.idCard && isIdCardLoginMatch(s.idCard, trimmedInput)) return true;
          if (isEmailLoginMatch(sEmail, trimmedInput)) return true;
          if (trimmedInput.includes("@") && isStudentCodeLoginMatch(s.id, trimmedInput)) return true;
          return false;
        }) || null)
      : null;

    // Hợp nhất SEED_USERS và users để luôn nhận diện được tài khoản gốc hệ thống
    const allKnownUsers = Array.from(new Map([...SEED_USERS, ...users].map(u => [u.id, u])).values());

    const candidateUsers = allKnownUsers.filter(u => {
      if (!u) return false;
      const uname = (u.username || "").trim();
      const uemail = (u.email || "").trim();
      const utarget = (u.targetId || "").trim();

      if (isEmailLoginMatch(uname, trimmedInput) || isEmailLoginMatch(uemail, trimmedInput)) return true;
      if (isEmailLoginMatch(uname, normInputEmail) || isEmailLoginMatch(uemail, normInputEmail)) return true;
      if (inputLocalPart && (getLoginLocalPart(uname) === inputLocalPart || getLoginLocalPart(uemail) === inputLocalPart)) return true;

      if (isStudentCandidate && u.role === UserRole.STUDENT) {
        if (isStudentCodeLoginMatch(uname, trimmedInput) || isStudentCodeLoginMatch(utarget, trimmedInput)) return true;
      }
      return false;
    });

    let matchedUser = candidateUsers.find(u => checkUserPassword(u, matchedStudent)) || candidateUsers[0] || null;

    // 2. NẾU LOCAL CHƯA KHỚP HOẶC SAI MẬT KHẨU -> TRUY VẤN REAL-TIME CLOUD FIRESTORE
    let isPassValid = false;
    if (matchedUser && checkUserPassword(matchedUser, matchedStudent)) {
      isPassValid = true;
    } else if (matchedStudent && checkStudentPassword(matchedStudent)) {
      isPassValid = true;
    }

    if (!isPassValid) {
      try {
        const queryEmails = [lowerInput, normInputEmail];
        if (!lowerInput.includes("@")) {
          queryEmails.push(`${lowerInput}@phhg.edu.vn`);
        }

        // 2A. Tra cứu trực tiếp đúng 1 tài liệu (getDoc) — hoạt động 100% với firestore.rules chặn list công khai
        if (isStudentCandidate && !matchedStudent) {
          const rawCode = trimmedInput.includes("@") ? trimmedInput.split("@")[0] : trimmedInput;
          const studentDocIds = Array.from(new Set([rawCode.toUpperCase(), rawCode, trimmedInput.toUpperCase(), trimmedInput])).filter(Boolean);
          for (const sid of studentDocIds) {
            try {
              const snap = await getDoc(doc(db, "students", sid));
              if (snap.exists()) {
                const s = { ...snap.data(), id: (snap.data() as Student).id || snap.id } as Student;
                matchedStudent = s;
                setStudents(prev => [s, ...prev.filter(x => !isStudentCodeLoginMatch(x.id, s.id))]);
                if (checkStudentPassword(s)) {
                  isPassValid = true;
                }
                break;
              }
            } catch {}
          }
        }

        if (!isPassValid) {
          const directUserDocIds = Array.from(new Set([
            ...queryEmails,
            ...candidateUsers.map(u => u.id),
            ...(matchedStudent ? [`U_STUD_${matchedStudent.id}`, matchedStudent.id] : []),
            ...(preAuthCred?.user?.uid ? [preAuthCred.user.uid] : [])
          ])).filter(Boolean);

          for (const uid of directUserDocIds) {
            try {
              const snap = await getDoc(doc(db, "users", uid));
              if (snap.exists()) {
                const d = normalizeUserAccount({ ...snap.data(), id: snap.id } as UserAccount);
                if (checkUserPassword(d, matchedStudent)) {
                  matchedUser = d;
                  isPassValid = true;
                  setUsers(prev => [d, ...prev.filter(x => x.id !== d.id)]);
                  break;
                } else if (!matchedUser) {
                  matchedUser = d;
                }
              }
            } catch {}
          }
        }

        // 2B. Chỉ quét collection nếu phiên Firebase Auth đã xác thực (preAuthCred)
        if (!isPassValid && (preAuthCred?.user || auth.currentUser)) {
          const userDocsSnap = await getDocs(collection(db, "users"));
          for (const docSnap of userDocsSnap.docs) {
            const rawDoc = { ...docSnap.data(), id: docSnap.id } as UserAccount;
            const d = normalizeUserAccount(rawDoc);
            const uEmail = (d.email || "").trim();
            const uName = (d.username || "").trim();
            const uTarget = (d.targetId || "").trim();
            const isCandidate = queryEmails.some(q => isEmailLoginMatch(uEmail, q) || isEmailLoginMatch(uName, q)) ||
              (inputLocalPart && (getLoginLocalPart(uEmail) === inputLocalPart || getLoginLocalPart(uName) === inputLocalPart)) ||
              (isStudentCandidate && d.role === UserRole.STUDENT && (isStudentCodeLoginMatch(uTarget, trimmedInput) || isStudentCodeLoginMatch(uName, trimmedInput)));
            if (isCandidate) {
              if (checkUserPassword(d, matchedStudent)) {
                matchedUser = d;
                isPassValid = true;
                setUsers(prev => [d, ...prev.filter(x => x.id !== d.id)]);
                break;
              } else if (!matchedUser) {
                matchedUser = d;
              }
            }
          }

          if (!matchedStudent && isStudentCandidate) {
            const studentDocsSnap = await getDocs(collection(db, "students"));
            for (const docSnap of studentDocsSnap.docs) {
              const s = { ...docSnap.data(), id: (docSnap.data() as Student).id || docSnap.id } as Student;
              const sEmail = (s.email || "").trim();
              const sCode = (s as any).code;
              if (isStudentCodeLoginMatch(s.id, trimmedInput) || isStudentCodeLoginMatch(docSnap.id, trimmedInput) || (sCode && isStudentCodeLoginMatch(sCode, trimmedInput)) || (s.idCard && isIdCardLoginMatch(s.idCard, trimmedInput)) || isEmailLoginMatch(sEmail, trimmedInput)) {
                matchedStudent = s;
                setStudents(prev => [s, ...prev.filter(x => !isStudentCodeLoginMatch(x.id, s.id))]);
                if (checkStudentPassword(s)) {
                  isPassValid = true;
                }
                break;
              }
            }
          }
        }
      } catch (err) {
        console.warn("Lỗi kiểm tra đăng nhập đám mây Firestore:", err);
      }
    }

    // NẾU TÀI KHOẢN KHÔNG TỒN TẠI: CHẶN NGAY!
    if (!matchedUser && !matchedStudent) {
      console.warn("Đăng nhập thất bại: Tài khoản không tồn tại hoặc đã bị thay đổi tên đăng nhập:", trimmedInput);
      return false;
    }

    // NẾU MẬT KHẨU KHÔNG KHỚP: CHẶN NGAY!
    if (!isPassValid) {
      console.warn("Đăng nhập thất bại: Sai mật khẩu hiện hành cho tài khoản:", trimmedInput);
      return false;
    }

    // 3. THÔNG TIN XÁC THỰC HỢP LỆ -> ĐỒNG BỘ VÀ TẠO PHIÊN
    let targetEmail = "";
    if (matchedStudent) {
      targetEmail = getStudentAuthAliasEmail(matchedStudent.id) || `${matchedStudent.id.toLowerCase()}@phhg.edu.vn`;
    } else if (matchedUser) {
      targetEmail = matchedUser.email && matchedUser.email.includes("@")
        ? matchedUser.email
        : (matchedUser.username.includes("@") ? matchedUser.username : `${matchedUser.username}@phhg.edu.vn`);
    }

    // Đồng bộ Firebase Auth trong nền an toàn tuyệt đối, không làm sập luồng đăng nhập
    let authCred: any = preAuthCred || null;
    if (!authCred) {
      try {
        try {
          authCred = await signInWithEmailAndPassword(auth, targetEmail, trimmedPass);
        } catch (err: any) {
          const errorCode = err?.code || "";
          if (
            errorCode === "auth/invalid-credential" || 
            errorCode === "auth/user-not-found" || 
            errorCode === "auth/wrong-password"
          ) {
            try {
              authCred = await createUserWithEmailAndPassword(auth, targetEmail, trimmedPass);
            } catch {}
          }
        }
      } catch (authErr) {
        console.warn("Firebase Auth sync skipped after local login success:", authErr);
      }
    }

    // Xây dựng profile người dùng
    const profileEmail = matchedStudent?.email && matchedStudent.email.includes("@") ? matchedStudent.email : targetEmail;
    
    // Đồng bộ chức danh Bí thư Chi đoàn từ classCongresses hoặc matchedStudent
    const secCongress = (classCongresses || []).find(cc => {
      const sId = (cc.secretaryStudentId || "").trim().toLowerCase();
      return Boolean(sId && (
        sId === (matchedStudent?.id || "").trim().toLowerCase() ||
        sId === trimmedInput.toLowerCase() ||
        (matchedStudent?.email && sId === matchedStudent.email.toLowerCase())
      ));
    });
    const assignedSecretaryClass = secCongress?.classId 
      || (matchedStudent as any)?.classSecretaryForClassId 
      || matchedUser?.classSecretaryForClassId;

    // Chuẩn hóa vai trò người dùng chuẩn xác tuyệt đối (Cán bộ / Đơn vị luôn là vai trò Cán bộ, không bị lẫn sang STUDENT)
    const effectiveRole = matchedStudent
      ? UserRole.STUDENT
      : resolveRoleForAccount(matchedUser?.email || matchedUser?.username || trimmedInput, matchedUser?.role);

    const rawUserDoc: UserAccount = matchedStudent
      ? {
          ...(matchedUser || {}),
          id: `U_STUD_${matchedStudent.id}`,
          username: matchedStudent.id,
          name: matchedStudent.name || matchedUser?.name || matchedStudent.id,
          role: UserRole.STUDENT,
          targetId: matchedStudent.id,
          email: profileEmail,
          ...(assignedSecretaryClass ? { classSecretaryForClassId: normalizeClassId(assignedSecretaryClass) } : (matchedUser?.classSecretaryForClassId ? { classSecretaryForClassId: matchedUser.classSecretaryForClassId } : {}))
        }
      : {
          ...matchedUser!,
          role: effectiveRole,
          email: targetEmail,
          ...(assignedSecretaryClass ? { classSecretaryForClassId: normalizeClassId(assignedSecretaryClass) } : (matchedUser?.classSecretaryForClassId ? { classSecretaryForClassId: matchedUser.classSecretaryForClassId } : {}))
        };

    const userDoc: UserAccount = sanitizeForFirestore(rawUserDoc);

    const matchedStudentId = matchedStudent?.id || "";
    setUsers(prev => {
      const updated = matchedStudent
        ? [userDoc, ...prev.filter(u => u.id !== userDoc.id && !isStudentCodeLoginMatch(u.targetId || u.username, matchedStudentId))]
        : [userDoc, ...prev.filter(u => u.id !== userDoc.id)];
      try {
        localStorage.setItem("unihub_users", JSON.stringify(updated));
      } catch {}
      return updated;
    });

    if (authCred?.user?.uid) {
      try {
        await setDoc(doc(db, "users", authCred.user.uid), sanitizeForFirestore(userDoc), { merge: true }).catch(() => {});
        setAuthUid(authCred.user.uid);
      } catch (e) {
        console.warn("setDoc auth user error:", e);
      }
    }

    // Kiểm tra phân luồng 3 cổng: Sinh viên (unihubhg) vs Quản trị Hệ thống (unihub-admin) vs Cán bộ & Tổ chức (unihubhg-ad)
    const portalMode = getPortalMode();
    if (portalMode === "STUDENT" && !isRoleAllowedInStudentPortal(userDoc.role)) {
      console.warn(`Phân luồng: Chặn đăng nhập Cán bộ tại Cổng Sinh viên. Vai trò: ${userDoc.role}`);
      throw new Error(`PORTAL_MISMATCH_STAFF:${userDoc.role}`);
    }
    if (portalMode === "STAFF" && !isRoleAllowedInStaffPortal(userDoc.role)) {
      console.warn(`Phân luồng: Chặn đăng nhập Sinh viên tại Cổng Cán bộ. Vai trò: ${userDoc.role}`);
      throw new Error(`PORTAL_MISMATCH_STUDENT:${userDoc.role}`);
    }
    if (portalMode === "ADMIN" && !isRoleAllowedInAdminPortal(userDoc.role)) {
      if (isRoleAllowedInStaffPortal(userDoc.role)) {
        console.warn(`Phân luồng: Chặn Cán bộ tại Cổng Quản trị Hệ thống. Vai trò: ${userDoc.role}`);
        throw new Error(`PORTAL_MISMATCH_ADMIN_STAFF:${userDoc.role}`);
      } else {
        console.warn(`Phân luồng: Chặn Sinh viên tại Cổng Quản trị Hệ thống. Vai trò: ${userDoc.role}`);
        throw new Error(`PORTAL_MISMATCH_ADMIN_STUDENT:${userDoc.role}`);
      }
    }

    const { password: _, ...safeUser } = userDoc as any;
    setCurrentUser(safeUser as UserAccount);
    localStorage.setItem("unihub_current_user", JSON.stringify(safeUser));

    // Ghi nhận lượt truy cập thời gian thực lên Firebase Firestore
    recordSystemVisit(safeUser as UserAccount, "WEB_PORTAL").catch(err => {
      console.warn("Lỗi ghi nhận visit:", err);
    });

    // Tự động làm mới và đồng bộ 100% dữ liệu tươi từ Cloud khi đăng nhập thành công
    setTimeout(() => {
      syncFreshFromCloud().catch(err => {
        console.warn("Lỗi auto fresh sync sau login:", err);
      });
    }, 50);

    return true;
  };



  const logout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error("Signout error", err);
    }
    setCurrentUser(null);
    if (typeof window !== "undefined") {
      window.history.pushState(null, "", "/");
      document.title = "UniHub - Phân hiệu ĐH Thái Nguyên tại Hà Giang";
    }
    // B1 FIX: Xóa các cache nhạy cảm khi logout để tránh data leakage
    localStorage.removeItem("unihub_current_user");
    localStorage.removeItem("unihub_announcements");
    localStorage.removeItem("unihub_activities");
  };

  const updatePeriodStatus = (status: "ACTIVE" | "LOCKED") => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to update period status");
      return;
    }
    const updated = { ...period, status };
    setPeriod(updated);
    saveToStorage("unihub_period", updated);
  };

  // Student Actions
  const registerForActivity = (activityId: string, studentId: string): boolean => {
    if (!currentUser) return false;
    const cleanActivityId = (activityId || "").trim();
    if (!cleanActivityId) return false;
    const effectiveStudentId = (currentUser.role === UserRole.ADMIN
      ? (studentId || currentUser.targetId || currentUser.username)
      : (currentUser.targetId || currentUser.username))?.trim();

    if (!effectiveStudentId) return false;

    // Case-insensitive authorization check
    if (currentUser.role !== UserRole.ADMIN && studentId && effectiveStudentId.toLowerCase() !== studentId.trim().toLowerCase()) {
      console.warn("Unauthorized attempt to register another student for activity");
      return false;
    }

    const activityObj = activities.find(act => act.id === cleanActivityId);
    if (!activityObj) return false;

    const today = new Date().toISOString().split("T")[0];
    if (activityObj.registrationOpen === false || activityObj.status === "COMPLETED" || (activityObj.expiryDate && activityObj.expiryDate < today)) {
      notifyToast("Đăng ký thất bại: Hoạt động đã đóng đăng ký, đã hết hạn hoặc đã kết thúc!");
      return false;
    }

    // Check scope INTERNAL: chỉ thành viên chính thức của CLB mới được đăng ký
    const isDoanHoiSpecial = activityObj.orgId === "DOANTN" || activityObj.orgId === "HOISV" || activityObj.orgId === "DOAN_HOI" || activityObj.orgId === "PHANHIEU" || activityObj.orgId === "TRUONG";
    const isInternalScope = activityObj.scope === "INTERNAL" || (!isDoanHoiSpecial && activityObj.criteriaId === "CLB_NOIBO");
    if (isInternalScope && currentUser.role !== UserRole.ADMIN) {
      const isMember = members.some(m => m.studentId?.toLowerCase() === effectiveStudentId.toLowerCase() && m.orgId === activityObj.orgId && m.status === "ACTIVE");
      if (!isMember) {
        notifyToast("Đăng ký thất bại: Đây là hoạt động nội bộ CLB, chỉ thành viên chính thức mới được đăng ký tham gia!");
        return false;
      }
    }

    // Case-insensitive already-registered check
    const alreadyRegistered = attendance.some(a => a.activityId === cleanActivityId && a.studentId.toLowerCase() === effectiveStudentId.toLowerCase());
    if (alreadyRegistered) return false;

    // Case-insensitive student lookup
    const studentObj = students.find(s => s.id.toLowerCase() === effectiveStudentId.toLowerCase());
    if (!studentObj) return false;

    // Check registration limit
    if (activityObj.maxParticipants !== undefined && activityObj.maxParticipants > 0) {
      const currentCount = attendance.filter(a => a.activityId === cleanActivityId).length;
      if (currentCount >= activityObj.maxParticipants) {
        notifyToast("Đăng ký thất bại: Hoạt động đã đạt số lượng người tham gia tối đa!");
        return false;
      }
    }

    const newAttendee: ActivityAttendance = {
      id: `AT_NEW_${Date.now()}`,
      activityId: cleanActivityId,
      studentId: studentObj.id, // Use canonical ID from DB, not effectiveStudentId
      studentName: studentObj.name,
      classId: normalizeClassId(studentObj.classId),
      registeredAt: new Date().toISOString().split("T")[0],
      role: "MEM",
      attended: false,
      verified: false
    };

    const updated = [...attendance, newAttendee];
    setAttendance(updated);
    localStorage.setItem("unihub_attendance", JSON.stringify(updated));
    // Write only new record to Firestore to avoid race condition with realtime listener
    setDoc(doc(db, "attendance", newAttendee.id), newAttendee, { merge: true }).catch(err =>
      console.warn("Firestore write failed for attendance:", err)
    );
    return true;
  };

  const submitEvidence = (data: Omit<EvidenceSubmission, "id" | "submittedAt" | "status">) => {
    if (!currentUser) return;
    const effectiveStudentId = currentUser.role === UserRole.ADMIN
      ? (data.studentId || currentUser.targetId || currentUser.username)
      : (currentUser.targetId || currentUser.username);

    if (currentUser.role !== UserRole.ADMIN && data.studentId && effectiveStudentId !== data.studentId) {
      console.warn("Unauthorized attempt to submit evidence for another student");
      return;
    }

    if (!effectiveStudentId) {
      console.warn("Cannot submit evidence without a valid student identity");
      return;
    }

    const studentObj = students.find(s => s.id === effectiveStudentId);
    const resolvedClassId = normalizeClassId(studentObj?.classId || data.classId || "");
    const resolvedStudentName = studentObj?.name || data.studentName || currentUser.name || "Sinh viên";

    const cleanActivityName = (data.activityName || "").trim();
    const cleanCriteriaId = (data.criteriaId || "").trim();
    if (!cleanActivityName || !cleanCriteriaId) {
      console.warn("Evidence submission requires valid activityName and criteriaId");
      return;
    }

    const rawUrl = (data.proofUrl || "").trim();
    if (/^(javascript|vbscript):/i.test(rawUrl) || rawUrl.startsWith("//") || /^data:(text\/html|application\/)/i.test(rawUrl)) {
      console.warn("Rejected unsafe proofUrl:", rawUrl);
      return;
    }

    const boundedPoints = Math.max(0, Math.min(100, Number(data.pointsRequested) || 0));
    const maxAllowedPoints = cleanCriteriaId.startsWith("TC4") ? 15 : cleanCriteriaId.startsWith("TC5") ? 10 : cleanCriteriaId.startsWith("TC1") ? 20 : cleanCriteriaId.startsWith("TC2") ? 25 : 30;
    const safePoints = Math.max(1, Math.min(maxAllowedPoints, Math.round(boundedPoints) || 5));

    const newEvidence: EvidenceSubmission = {
      ...data,
      activityName: cleanActivityName,
      criteriaId: cleanCriteriaId,
      studentId: effectiveStudentId,
      studentName: resolvedStudentName,
      classId: resolvedClassId,
      pointsRequested: safePoints,
      proofUrl: rawUrl,
      id: `EV_NEW_${Date.now()}`,
      submittedAt: new Date().toISOString().split("T")[0],
      status: "PENDING"
    };

    const updated = [...evidence, newEvidence];
    setEvidence(updated);
    saveToStorage("unihub_evidence", updated);
  };

  const joinOrganizationRequest = (studentId: string, orgId: string, details?: Partial<OrganizationMember>) => {
    if (!currentUser) return;
    const norm = (value?: string | null) => (value || "").trim().toLowerCase();
    const requestedKey = norm(studentId);
    const userKeys = [currentUser.targetId, currentUser.username, currentUser.id, currentUser.email].map(norm).filter(Boolean);
    const effectiveStudentId = currentUser.role === UserRole.ADMIN
      ? ((studentId || currentUser.targetId || currentUser.username) || "").trim()
      : (studentId || currentUser.targetId || currentUser.username || "").trim();

    const studentObj = students.find(s => {
      const keys = [s.id, (s as any).code, s.email].map(norm).filter(Boolean);
      return keys.some(k => requestedKey === k || (currentUser.role === UserRole.STUDENT && userKeys.includes(k)));
    }) || {
      id: effectiveStudentId,
      name: currentUser.name || "Sinh viên",
      classId: (currentUser as any)?.classId || "",
      facultyId: (currentUser as any)?.facultyId || ""
    };

    if (currentUser.role !== UserRole.ADMIN && studentId && effectiveStudentId !== studentId) {
      console.warn("Unauthorized attempt to join organization for another student");
      return;
    }

    if (currentUser.role !== UserRole.ADMIN && requestedKey) {
      const allowedKeys = new Set([studentObj?.id, (studentObj as any)?.code, studentObj?.email, currentUser.targetId, currentUser.username, currentUser.id, currentUser.email].map(norm).filter(Boolean));
      if (!allowedKeys.has(requestedKey)) {
        console.warn("Unauthorized attempt to join organization for another student");
        return;
      }
    }

    const cleanOrgKey = (orgId || "").trim().toUpperCase();
    const targetOrg = organizations.find(o => o.id === orgId);
    if (!targetOrg) {
      console.warn("Attempt to join non-existent organization:", orgId);
      return;
    }
    const effectiveOrgId = targetOrg.id;

    if (currentUser.role !== UserRole.ADMIN && !targetOrg.recruitmentOpen) {
      notifyToast(`Câu lạc bộ "${targetOrg.name}" hiện chưa mở cổng hoặc đã kết thúc đợt tuyển thành viên mới!`);
      return;
    }

    const studentKeys = new Set([effectiveStudentId, studentObj.id, (studentObj as any).code, studentObj.email].map(norm).filter(Boolean));
    const alreadyExists = members.some(m => 
      studentKeys.has(norm(m.studentId)) && 
      (m.orgId || "").trim().toUpperCase() === cleanOrgKey && 
      (m.status === "PENDING" || m.status === "ACTIVE")
    );
    if (alreadyExists) {
      console.warn("Member request already exists or active");
      notifyToast("Bạn đã nộp đơn hoặc đang là thành viên chính thức của CLB này!");
      return;
    }

    const existingRejected = members.find(m => 
      studentKeys.has(norm(m.studentId)) && 
      (m.orgId || "").trim().toUpperCase() === cleanOrgKey && 
      m.status === "REJECTED"
    );

    const safeDetails = { ...(details || {}) };
    if (currentUser.role !== UserRole.ADMIN) {
      delete (safeDetails as any).status;
      delete (safeDetails as any).role;
      delete (safeDetails as any).id;
      delete (safeDetails as any).orgId;
      delete (safeDetails as any).studentId;
      delete (safeDetails as any).studentName;
    }

    const pendingMember: OrganizationMember = {
      ...(existingRejected || {}),
      ...safeDetails,
      id: existingRejected ? existingRejected.id : `M_NEW_${Date.now()}`,
      studentId: effectiveStudentId,
      classId: normalizeClassId(studentObj.classId),
      orgId: effectiveOrgId,
      role: (currentUser.role === UserRole.ADMIN && details?.role) ? details.role : "THÀNH VIÊN",
      joinedDate: new Date().toISOString().split("T")[0],
      term: period?.academicYear || "2025-2026",
      status: (currentUser.role === UserRole.ADMIN && details?.status) ? details.status : "PENDING",
      studentName: (currentUser.role === UserRole.ADMIN && safeDetails.studentName) ? safeDetails.studentName : studentObj.name,
      applicationData: details?.applicationData || (safeDetails as any).applicationData,
      rejectReason: undefined,
      reviewNote: undefined,
      reviewedAt: undefined,
      reviewedBy: undefined
    };

    const updated = existingRejected 
      ? members.map(m => m.id === existingRejected.id ? pendingMember : m)
      : [...members, pendingMember];
    setMembers(updated);
    saveToStorage("unihub_members", updated);

    // Đồng bộ đơn xin gia nhập lên Firestore để Ban Chủ nhiệm ở máy khác thấy ngay
    const cleanPendingMember = sanitizeForFirestore(pendingMember);
    setDoc(doc(db, "members", pendingMember.id), cleanPendingMember, { merge: true }).catch(err =>
      console.warn("Firestore write failed for joinOrganizationRequest:", err)
    );

    // If student entry was missing from local students directory, register synthetic student
    if (!students.some(s => s.id.toLowerCase() === effectiveStudentId.toLowerCase())) {
      const newStudentEntry: Student = {
        id: effectiveStudentId,
        name: currentUser.name || studentObj.name || "Sinh viên",
        classId: normalizeClassId(studentObj.classId) || "Chưa phân lớp",
        facultyId: (currentUser as any)?.facultyId || "K-GDTH",
        email: currentUser.email || `${effectiveStudentId.toLowerCase()}@phhg.edu.vn`,
        avatar: currentUser.avatar,
        gpa: 0,
        creditsEarned: 0,
        learningWarning: false,
        learningStatus: "Bình thường"
      };
      setStudents(prev => {
        const next = [...prev, newStudentEntry];
        saveToStorage("unihub_students", next);
        return next;
      });
    }

    // Direct write to Firestore ensures the pending doc lands in Firestore immediately
    const cleanDoc = sanitizeForFirestore(pendingMember);
    setDoc(doc(db, "members", pendingMember.id), cleanDoc, { merge: true }).catch(err => {
      console.error("Lỗi lưu đơn gia nhập CLB lên Firestore:", err);
    });
  };

  const updateStudentProfile = (studentId: string, name: string, avatar: string, password?: string, additionalFields?: Partial<Student>) => {
    // Check permission: only the student themselves, Admin, or their Class Adviser can update student profile
    const currentStud = students.find(s => s.id === studentId);
    const isSelf = !!currentUser && (
      currentUser.targetId === studentId ||
      currentUser.username === studentId ||
      currentUser.id === studentId
    );
    const isAdmin = currentUser?.role === UserRole.ADMIN;
    const isAdviserOfClass = currentUser?.role === UserRole.ADVISER &&
      !!currentUser.targetId &&
      !!currentStud &&
      normalizeClassId(currentStud.classId) === normalizeClassId(currentUser.targetId);

    if (
      !currentUser ||
      (!isAdmin && !isSelf && !isAdviserOfClass)
    ) {
      console.warn("Cảnh báo bảo mật: Không có quyền cập nhật hồ sơ của sinh viên khác!", studentId);
      return;
    }

    const trimmedNewPass = (isAdmin || isSelf) && password && password.trim() ? password.trim() : undefined;

    // Strip protected academic, administrative & tuition fields if not Admin or Training Dept
    const safeFields: Partial<Student> = { ...(additionalFields || {}) };
    delete (safeFields as any).id;
    if (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT) {
      delete safeFields.gpa;
      delete safeFields.gpa10;
      delete safeFields.creditsEarned;
      delete safeFields.accumulatedCredits;
      delete safeFields.learningWarning;
      delete safeFields.learningStatus;
      delete safeFields.academicGrade;
      delete safeFields.subjectGrades;
      delete safeFields.academicDataByPeriod;
      delete safeFields.classId;
      delete safeFields.facultyId;
      delete safeFields.learningDataLocked;
      delete safeFields.groupName;
      delete safeFields.trainingSystem;
      delete safeFields.trainingCourse;
      delete safeFields.trainingMajor;
      delete safeFields.specialization;
      delete safeFields.facultyInCharge;
      delete safeFields.academicYears;
      delete safeFields.adviser;
      delete safeFields.registeredSubjectsCount;
      delete safeFields.creditClassesList;
      delete safeFields.enrollmentNotes;
      delete safeFields.totalTuition;
      delete safeFields.paidTuition;
      delete safeFields.debtTuition;
      delete safeFields.paymentStatus;
      delete (safeFields as any).isClassSecretary;
      delete (safeFields as any).classSecretaryForClassId;
    }
    if (safeFields.classId) {
      safeFields.classId = normalizeClassId(safeFields.classId);
    }

    // 1. Update students array
    const cleanName = (name || "").trim() || currentStud?.name || "Sinh viên";
    const effectiveName = (!isAdmin && isAdviserOfClass) ? (currentStud?.name || "Sinh viên") : cleanName;
    const currentUserAvatar = currentUser?.avatar || getCachedAvatar(currentUser?.targetId, currentUser?.username, currentUser?.id, currentUser?.email);
    let cleanAvatar = (!isAdmin && isAdviserOfClass)
      ? (currentStud?.avatar || "")
      : ((avatar || "").trim() || currentStud?.avatar || currentUserAvatar || getCachedAvatar(studentId, currentUser?.targetId, currentUser?.username, currentUser?.id, currentUser?.email));
    if (/^(javascript|vbscript):/i.test(cleanAvatar) || cleanAvatar.startsWith("//")) {
      cleanAvatar = currentStud?.avatar || currentUserAvatar || getCachedAvatar(studentId) || "";
    }
    if (/^data:(text\/html|application\/)/i.test(cleanAvatar)) {
      cleanAvatar = currentStud?.avatar || currentUserAvatar || getCachedAvatar(studentId) || "";
    }
    if (cleanAvatar) {
      rememberAvatar(cleanAvatar, studentId, currentUser?.targetId, currentUser?.username, currentUser?.id, currentUser?.email);
    }

    const matchId = (a?: string, b?: string) => {
      if (!a || !b) return false;
      return a.trim().toLowerCase() === b.trim().toLowerCase();
    };

    let found = false;
    const updatedStudents = students.map(s => {
      if (matchId(s.id, studentId) || matchId((s as any).code, studentId)) {
        found = true;
        const mergedFields: any = {};
        Object.entries(safeFields).forEach(([k, v]) => {
          if (v !== undefined && v !== null) {
            mergedFields[k] = v;
          }
        });
        return { 
          ...s, 
          ...mergedFields, 
          name: effectiveName, 
          avatar: cleanAvatar
        };
      }
      return s;
    });

    if (!found) {
      const seedMatch = SEED_STUDENTS.find(s => matchId(s.id, studentId) || matchId((s as any).code, studentId));
      const newStud: Student = {
        ...(seedMatch || {}),
        id: studentId,
        name: effectiveName,
        avatar: cleanAvatar,
        classId: safeFields.classId || (currentUser as any)?.classId || seedMatch?.classId || "",
        facultyId: safeFields.facultyId || seedMatch?.facultyId || "",
        email: currentUser?.email || seedMatch?.email || studentId,
        ...safeFields
      };
      updatedStudents.push(newStud);
    }

    if (cleanAvatar) {
      try {
        const cachedAvatarsStr = localStorage.getItem("unihub_custom_avatars");
        const avatarsMap = cachedAvatarsStr ? JSON.parse(cachedAvatarsStr) : {};
        avatarsMap[studentId] = cleanAvatar;
        avatarsMap[studentId.toLowerCase()] = cleanAvatar;
        if (currentUser?.targetId) avatarsMap[currentUser.targetId] = cleanAvatar;
        if (currentUser?.username) avatarsMap[currentUser.username] = cleanAvatar;
        if (currentUser?.id) avatarsMap[currentUser.id] = cleanAvatar;
        localStorage.setItem("unihub_custom_avatars", JSON.stringify(avatarsMap));
        localStorage.setItem(`unihub_avatar_${studentId}`, cleanAvatar);
      } catch {}
    }

    setStudents(updatedStudents);
    saveToStorage("unihub_students", updatedStudents);
    const targetStud = updatedStudents.find(s => matchId(s.id, studentId));
    if (targetStud) {
      const studData = sanitizeForFirestore(targetStud);
      Object.keys(studData).forEach(key => {
        if ((studData as any)[key] === undefined || (studData as any)[key] === null) {
          delete (studData as any)[key];
        }
      });
      if (trimmedNewPass) (studData as any).password = trimmedNewPass;
      setDoc(doc(db, "students", targetStud.id), studData, { merge: true }).catch(err => {
        console.warn("Lỗi đồng bộ students Firestore:", err);
      });
    }

    // 2. Update Firebase Auth password if requested
    if (trimmedNewPass) {
      try {
        const currentAuthUser = auth.currentUser;
        if (currentAuthUser) {
          import("firebase/auth").then(({ updatePassword: fbUpdatePassword }) => {
            fbUpdatePassword(currentAuthUser, trimmedNewPass).catch(err => {
              console.warn("Lỗi đổi mật khẩu Firebase Auth:", err);
            });
          });
        }
      } catch (err) {
        console.warn("Lỗi đổi mật khẩu:", err);
      }
    }

    // 3. Update users array
    const updatedUsers = users.map(u => {
      if (matchId(u.targetId, studentId) || matchId(u.username, studentId) || matchId(u.email, studentId) || matchId(u.id, studentId)) {
        const updated: any = { ...u, name: effectiveName, avatar: cleanAvatar };
        if (trimmedNewPass) updated.password = trimmedNewPass;
        return updated;
      }
      return u;
    });
    setUsers(updatedUsers);
    saveToStorage("unihub_users", updatedUsers);
    const targetUser = updatedUsers.find(u => matchId(u.targetId, studentId) || matchId(u.username, studentId) || matchId(u.id, studentId));
    if (targetUser) {
      const userData = sanitizeForFirestore(targetUser);
      if (trimmedNewPass) (userData as any).password = trimmedNewPass;
      setDoc(doc(db, "users", targetUser.id), userData, { merge: true }).catch(() => {});
    }
    if (auth.currentUser?.uid) {
      setDoc(doc(db, "users", auth.currentUser.uid), {
        name: effectiveName,
        avatar: cleanAvatar
      }, { merge: true }).catch(() => {});
    }

    // 4. Keep current user in sync
    if (currentUser && (
      matchId(currentUser.targetId, studentId) || 
      matchId(currentUser.username, studentId) || 
      matchId(currentUser.id, studentId)
    )) {
      const { password: _pw, ...cleanCur } = currentUser as any;
      const updatedCur: any = { 
        ...cleanCur, 
        name: effectiveName, 
        avatar: cleanAvatar,
        targetId: currentUser.targetId || studentId 
      };
      if (trimmedNewPass) updatedCur.password = trimmedNewPass;
      setCurrentUser(updatedCur);
      saveToStorage("unihub_current_user", updatedCur);
    }

    // 4. Update seed results
    const updatedResults = results.map(r => {
      if (r.studentId === studentId) {
        return { ...r, studentName: name };
      }
      return r;
    });
    setResults(updatedResults);
    saveToStorage("unihub_results", updatedResults);

    // 5. Update attendance names
    const updatedAttendance = attendance.map(a => {
      if (a.studentId === studentId) {
        return { ...a, studentName: name };
      }
      return a;
    });
    setAttendance(updatedAttendance);
    saveToStorage("unihub_attendance", updatedAttendance);

    // 6. Update evidence submissions
    const updatedEvidence = evidence.map(ev => {
      if (ev.studentId === studentId) {
        return { ...ev, studentName: name };
      }
      return ev;
    });
    setEvidence(updatedEvidence);
    saveToStorage("unihub_evidence", updatedEvidence);
  };

  // Organizer Actions
  const getEffectiveUserOrgId = (u: UserAccount | null): string | undefined => {
    if (!u) return undefined;
    if (u.role === UserRole.YOUTH_UNION) return "DOANTN";
    if (u.role === UserRole.STUDENT_UNION) return "HOISV";
    return u.targetId;
  };

  const createActivity = async (activity: Omit<ExtracurricularActivity, "id" | "status" | "orgName">): Promise<string> => {
    if (!currentUser || (!isOrgRole(currentUser.role) && currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.FACULTY)) {
      throw new Error("Không có quyền tạo hoạt động phong trào.");
    }
    const effectiveOrgId = getEffectiveUserOrgId(currentUser);
    if (currentUser.role !== UserRole.ADMIN && (!effectiveOrgId || activity.orgId !== effectiveOrgId)) {
      const isYouthOrStudentUnion = currentUser.role === UserRole.YOUTH_UNION || currentUser.role === UserRole.STUDENT_UNION;
      if (!(isYouthOrStudentUnion && activity.orgId === "DOAN_HOI")) {
        throw new Error("Không thể tạo hoạt động cho tổ chức khác.");
      }
    }

    const org = organizations.find(o => o.id === activity.orgId);
    let resolvedOrgName = org?.name;
    if (!resolvedOrgName) {
      if (activity.orgId === "DOANTN") resolvedOrgName = "BCH Đoàn TNCS Phân hiệu Hà Giang";
      else if (activity.orgId === "HOISV") resolvedOrgName = "BCH Hội Sinh viên Phân hiệu Hà Giang";
      else if (activity.orgId === "DOAN_HOI") resolvedOrgName = "Đoàn - Hội Sinh viên Phân hiệu";
      else resolvedOrgName = "Ban Tổ chức";
    }

    const cleanTitle = (activity.title || "").trim();
    if (!cleanTitle) {
      throw new Error("Tiêu đề hoạt động không được để trống.");
    }
    const safePoints = Math.max(1, Math.min(30, Math.round(Number(activity.points) || 5)));

    const cleanAct = sanitizeForFirestore({
      ...activity,
      title: cleanTitle,
      points: safePoints,
      id: `ACT_NEW_${Date.now()}`,
      orgName: resolvedOrgName,
      status: "UPCOMING" as const
    });

    try {
      await setDoc(doc(db, "activities", cleanAct.id), cleanAct, { merge: true });
    } catch (error) {
      console.error("Lỗi lưu hoạt động Firestore:", error);
      throw new Error("Hoạt động chưa được lưu lên CSDL. Sinh viên sẽ chưa thấy sự kiện này. Vui lòng kiểm tra quyền tài khoản Đoàn/Hội hoặc kết nối mạng rồi thử lại.");
    }

    // Listener (1441) will auto-sync state + localStorage
    return cleanAct.id;
  };

  const updateActivity = async (activityId: string, data: Partial<ExtracurricularActivity>): Promise<void> => {
    if (!currentUser || (!isOrgRole(currentUser.role) && currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.FACULTY)) {
      throw new Error("Không có quyền chỉnh sửa hoạt động.");
    }
    const cleanActivityId = (activityId || "").trim();
    if (!cleanActivityId) throw new Error("Mã hoạt động không hợp lệ.");
    const act = activities.find(a => a.id === cleanActivityId);
    if (!act) throw new Error("Không tìm thấy hoạt động cần sửa.");
    const effectiveOrgId = getEffectiveUserOrgId(currentUser);
    if (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.FACULTY && (!effectiveOrgId || act.orgId !== effectiveOrgId)) {
      const isYouthOrStudentUnion = currentUser.role === UserRole.YOUTH_UNION || currentUser.role === UserRole.STUDENT_UNION;
      if (!(isYouthOrStudentUnion && act.orgId === "DOAN_HOI")) {
        throw new Error("Không có quyền chỉnh sửa hoạt động của tổ chức khác.");
      }
    }

    const cleanData = sanitizeForFirestore({
      ...data,
      id: cleanActivityId
    });

    const updated = activities.map(a => a.id === cleanActivityId ? { ...a, ...cleanData } : a);
    setActivities(updated);
    saveToStorage("unihub_activities", updated);

    try {
      await setDoc(doc(db, "activities", cleanActivityId), cleanData, { merge: true });
    } catch (error) {
      console.error("Lỗi cập nhật hoạt động Firestore:", error);
      throw new Error("Không thể cập nhật hoạt động lên CSDL. Vui lòng kiểm tra kết nối mạng.");
    }
  };

  const deleteActivity = (activityId: string) => {
    if (!currentUser || (!isOrgRole(currentUser.role) && currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.FACULTY)) {
      console.warn("Unauthorized attempt to delete activity");
      return;
    }
    const cleanActivityId = (activityId || "").trim();
    if (!cleanActivityId) return;
    const act = activities.find(a => a.id === cleanActivityId);
    if (!act) return;
    const effectiveOrgId = getEffectiveUserOrgId(currentUser);
    if (currentUser.role !== UserRole.ADMIN && (!effectiveOrgId || act.orgId !== effectiveOrgId)) {
      const isYouthOrStudentUnion = currentUser.role === UserRole.YOUTH_UNION || currentUser.role === UserRole.STUDENT_UNION;
      if (!(isYouthOrStudentUnion && act.orgId === "DOAN_HOI")) {
        console.warn("Unauthorized attempt to delete activity of another organization");
        return;
      }
    }
    const updated = activities.filter(a => a.id !== cleanActivityId);
    setActivities(updated);
    saveToStorage("unihub_activities", updated);
    deleteDoc(doc(db, "activities", cleanActivityId)).catch(e => console.warn("Lỗi xóa hoạt động Firestore:", e));

    const updatedAttendance = attendance.filter(att => att.activityId !== activityId);
    if (updatedAttendance.length !== attendance.length) {
      setAttendance(updatedAttendance);
      saveToStorage("unihub_attendance", updatedAttendance);
      attendance.filter(att => att.activityId === cleanActivityId).forEach(att => {
        deleteDoc(doc(db, "attendance", att.id)).catch(err => console.warn("Lỗi xóa attendance Firestore:", err));
      });
    }
  };

  const updateActivityStatus = (activityId: string, status: "UPCOMING" | "ONGOING" | "COMPLETED") => {
    if (!currentUser || (!isOrgRole(currentUser.role) && currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.FACULTY)) {
      console.warn("Unauthorized attempt to update activity status");
      return;
    }
    const cleanActivityId = (activityId || "").trim();
    if (!cleanActivityId) return;
    if (!["UPCOMING", "ONGOING", "COMPLETED"].includes(status)) return;
    const act = activities.find(a => a.id === cleanActivityId);
    if (!act) return;
    const effectiveOrgId = getEffectiveUserOrgId(currentUser);
    if (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.FACULTY && (!effectiveOrgId || act.orgId !== effectiveOrgId)) {
      const isYouthOrStudentUnion = currentUser.role === UserRole.YOUTH_UNION || currentUser.role === UserRole.STUDENT_UNION;
      if (!(isYouthOrStudentUnion && act.orgId === "DOAN_HOI")) {
        console.warn("Unauthorized attempt to update activity status of another organization");
        return;
      }
    }
    const nowIso = new Date().toISOString();
    const updated = activities.map(act => {
      if (act.id === cleanActivityId) {
        return { 
          ...act, 
          status,
          ...(status === "COMPLETED" ? {
            completedAt: nowIso,
            verifiedBy: currentUser.name || "Ban Chủ nhiệm"
          } : {})
        };
      }
      return act;
    });

    // If status becomes completed, mark all signed attendance to be verified
    if (status === "COMPLETED") {
      const updatedAttendance = attendance.map(att => {
        if (att.activityId === activityId && att.attended) {
          return { ...att, verified: true };
        }
        return att;
      });
      setAttendance(updatedAttendance);
      saveToStorage("unihub_attendance", updatedAttendance);
      updatedAttendance.filter(a => a.activityId === cleanActivityId && a.attended).forEach(att => {
        const verifiedRec: ActivityAttendance = { 
          ...att, 
          verifiedAt: nowIso,
          verifiedBy: currentUser.name || "Ban Chủ nhiệm"
        };
        setDoc(doc(db, "attendance", att.id), verifiedRec, { merge: true }).catch(err =>
          console.warn("Firestore write failed for attendance verify:", err)
        );
      });
    }

    setActivities(updated);
    saveToStorage("unihub_activities", updated);

    const updatedAct = updated.find(a => a.id === cleanActivityId);
    if (updatedAct) {
      setDoc(doc(db, "activities", cleanActivityId), updatedAct, { merge: true }).catch(err =>
        console.warn("Firestore write failed for updateActivityStatus:", err)
      );
    }
  };

  // New clb actions
  const createAnnouncement = async (announcement: Omit<ClubAnnouncement, "id" | "orgName" | "createdAt">): Promise<string> => {
    if (!currentUser || (!isOrgRole(currentUser.role) && currentUser.role !== UserRole.ADMIN)) {
      throw new Error("Không có quyền tạo thông báo CLB/Đoàn/Hội.");
    }
    const effectiveOrgId = getEffectiveUserOrgId(currentUser);
    if (currentUser.role !== UserRole.ADMIN && (!effectiveOrgId || announcement.orgId !== effectiveOrgId)) {
      const isYouthOrStudentUnion = currentUser.role === UserRole.YOUTH_UNION || currentUser.role === UserRole.STUDENT_UNION;
      if (!(isYouthOrStudentUnion && announcement.orgId === "DOAN_HOI")) {
        throw new Error("Không thể tạo thông báo cho tổ chức khác.");
      }
    }
    const cleanTitle = (announcement.title || "").trim();
    if (!cleanTitle) {
      throw new Error("Tiêu đề thông báo không được để trống.");
    }
    const cleanContent = (announcement.content || "").trim();
    if (!cleanContent) {
      throw new Error("Nội dung thông báo không được để trống.");
    }
    const org = organizations.find(o => o.id === announcement.orgId);
    let resolvedOrgName = org?.name;
    if (!resolvedOrgName) {
      if (announcement.orgId === "DOANTN") resolvedOrgName = "BCH Đoàn TNCS Phân hiệu Hà Giang";
      else if (announcement.orgId === "HOISV") resolvedOrgName = "BCH Hội Sinh viên Phân hiệu Hà Giang";
      else if (announcement.orgId === "DOAN_HOI") resolvedOrgName = "Đoàn - Hội Sinh viên Phân hiệu";
      else resolvedOrgName = "Chi hội";
    }

    const cleanAnn = sanitizeForFirestore({
      ...announcement,
      title: cleanTitle,
      content: cleanContent,
      id: `ANN_${crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`}`,
      orgName: resolvedOrgName,
      createdAt: new Date().toISOString().split("T")[0]
    });

    try {
      await setDoc(doc(db, "announcements", cleanAnn.id), cleanAnn, { merge: true });
    } catch (error) {
      console.error("Lỗi lưu thông báo Firestore:", error);
      throw new Error("Thông báo chưa được lưu lên CSDL. Sinh viên sẽ chưa thấy bản tin này. Vui lòng kiểm tra quyền tài khoản Đoàn/Hội hoặc kết nối mạng rồi thử lại.");
    }

    setAnnouncements(prev => {
      const updated = [cleanAnn as ClubAnnouncement, ...prev.filter(a => a.id !== cleanAnn.id)];
      localStorage.setItem("unihub_announcements", JSON.stringify(updated));
      return updated;
    });

    return cleanAnn.id;
  };

  const deleteAnnouncement = (id: string) => {
    if (!currentUser || (!isOrgRole(currentUser.role) && currentUser.role !== UserRole.ADMIN)) {
      console.warn("Unauthorized attempt to delete announcement");
      return;
    }
    const cleanId = (id || "").trim();
    if (!cleanId) return;
    const ann = announcements.find(a => a.id === cleanId);
    if (!ann) return;
    const effectiveOrgId = getEffectiveUserOrgId(currentUser);
    if (currentUser.role !== UserRole.ADMIN && (!effectiveOrgId || ann.orgId !== effectiveOrgId)) {
      const isYouthOrStudentUnion = currentUser.role === UserRole.YOUTH_UNION || currentUser.role === UserRole.STUDENT_UNION;
      if (!(isYouthOrStudentUnion && ann.orgId === "DOAN_HOI")) {
        console.warn("Unauthorized attempt to delete announcement of another organization");
        return;
      }
    }
    const updated = announcements.filter(a => a.id !== cleanId);
    setAnnouncements(updated);
    saveToStorage("unihub_announcements", updated);
    deleteDoc(doc(db, "announcements", cleanId)).catch(e => console.warn("Lỗi xóa thông báo Firestore:", e));
  };

  const updateAnnouncement = async (announcementId: string, data: Partial<ClubAnnouncement>): Promise<void> => {
    if (!currentUser || (!isOrgRole(currentUser.role) && currentUser.role !== UserRole.ADMIN)) {
      throw new Error("Không có quyền sửa thông báo CLB/Đoàn/Hội.");
    }
    const cleanId = (announcementId || "").trim();
    if (!cleanId) throw new Error("Mã thông báo không hợp lệ.");
    const ann = announcements.find(a => a.id === cleanId);
    if (!ann) throw new Error("Không tìm thấy thông báo cần sửa.");
    const effectiveOrgId = getEffectiveUserOrgId(currentUser);
    if (currentUser.role !== UserRole.ADMIN && (!effectiveOrgId || ann.orgId !== effectiveOrgId)) {
      const isYouthOrStudentUnion = currentUser.role === UserRole.YOUTH_UNION || currentUser.role === UserRole.STUDENT_UNION;
      if (!(isYouthOrStudentUnion && ann.orgId === "DOAN_HOI")) {
        throw new Error("Không thể sửa thông báo của tổ chức khác.");
      }
    }

    const cleanData = sanitizeForFirestore({
      ...data,
      id: cleanId
    });

    const updated = announcements.map(a => a.id === cleanId ? { ...a, ...cleanData } : a);
    setAnnouncements(updated);
    saveToStorage("unihub_announcements", updated);

    try {
      await setDoc(doc(db, "announcements", cleanId), cleanData, { merge: true });
    } catch (error) {
      console.error("Lỗi cập nhật thông báo Firestore:", error);
      throw new Error("Không thể cập nhật thông báo lên CSDL. Vui lòng kiểm tra kết nối mạng.");
    }
  };

  const addMemberManual = (member: Omit<OrganizationMember, "id" | "joinedDate" | "term" | "status">) => {
    if (!currentUser || (!isOrgRole(currentUser.role) && currentUser.role !== UserRole.ADMIN)) {
      console.warn("Unauthorized attempt to add organization member");
      return false;
    }
    const effectiveOrgId = getEffectiveUserOrgId(currentUser);
    if (currentUser.role !== UserRole.ADMIN && (!effectiveOrgId || member.orgId !== effectiveOrgId)) {
      console.warn("Unauthorized attempt to add member to another organization");
      return false;
    }
    const cleanStudentId = (member.studentId || "").trim();
    if (!cleanStudentId) return false;
    const targetStudent = students.find(s => s.id === cleanStudentId);
    if (!targetStudent) {
      console.warn("Cannot add member: student not found in students directory");
      notifyToast("Thêm thất bại: Không tìm thấy sinh viên có mã " + cleanStudentId + " trong cơ sở dữ liệu sinh viên.");
      return false;
    }
    const isCleanDuplicate = members.some(m => m.orgId === member.orgId && m.studentId === cleanStudentId);
    const isDuplicate = members.some(m => m.orgId === member.orgId && m.studentId === member.studentId);
    if (isDuplicate) {
      console.warn("Student is already a member of this organization");
      notifyToast("Thêm thất bại: Sinh viên " + cleanStudentId + " đã là thành viên của tổ chức.");
      return false;
    }
    if (isCleanDuplicate) {
      console.warn("Student is already a member of this organization");
      notifyToast("Thêm thất bại: Sinh viên " + cleanStudentId + " đã là thành viên của tổ chức.");
      return false;
    }
    const newMember: OrganizationMember = {
      ...member,
      studentId: cleanStudentId,
      studentName: member.studentName?.trim() || targetStudent.name,
      classId: member.classId?.trim() || targetStudent.classId,
      id: `M_NEW_${Date.now()}`,
      joinedDate: new Date().toISOString().split("T")[0],
      term: "2025-2026",
      status: "ACTIVE"
    };
    const updated = [...members, newMember];
    setMembers(updated);
    saveToStorage("unihub_members", updated);
    setDoc(doc(db, "members", newMember.id), sanitizeForFirestore(newMember), { merge: true }).catch(err =>
      console.warn("Firestore write failed for addMemberManual:", err)
    );
    return true;
  };

  const deleteMember = (memberId: string) => {
    if (!currentUser || (!isOrgRole(currentUser.role) && currentUser.role !== UserRole.ADMIN)) {
      console.warn("Unauthorized attempt to delete organization member");
      return;
    }
    const cleanMemberId = (memberId || "").trim();
    if (!cleanMemberId) return;
    const member = members.find(m => m.id === cleanMemberId);
    if (!member) return;
    const effectiveOrgId = getEffectiveUserOrgId(currentUser);
    if (currentUser.role !== UserRole.ADMIN && (!effectiveOrgId || (member.orgId || "").trim().toUpperCase() !== effectiveOrgId.trim().toUpperCase())) {
      console.warn("Unauthorized attempt to delete member of another organization");
      return;
    }
    const updated = members.filter(m => m.id !== cleanMemberId);
    setMembers(updated);
    saveToStorage("unihub_members", updated);
    deleteDoc(doc(db, "members", cleanMemberId)).catch(e => console.warn("Lỗi xóa thành viên CLB Firestore:", e));
  };

  const updateMemberDetails = (memberId: string, details: Partial<OrganizationMember>) => {
    if (!currentUser || (!isOrgRole(currentUser.role) && currentUser.role !== UserRole.ADMIN)) {
      console.warn("Unauthorized attempt to update organization member");
      return;
    }
    const cleanMemberId = (memberId || "").trim();
    const member = members.find(m => m.id === cleanMemberId);
    if (!member) return;
    const effectiveOrgId = getEffectiveUserOrgId(currentUser);
    if (currentUser.role !== UserRole.ADMIN && (!effectiveOrgId || (member.orgId || "").trim().toUpperCase() !== effectiveOrgId.trim().toUpperCase())) {
      console.warn("Unauthorized attempt to update member of another organization");
      return;
    }

    const safeDetails = { ...details };
    delete safeDetails.id;
    delete safeDetails.orgId;
    delete safeDetails.studentId;
    if (currentUser.role !== UserRole.ADMIN) {
      delete safeDetails.role;
      delete safeDetails.status;
      delete safeDetails.studentName;
    }
    if (safeDetails.studentName) {
      const realStudent = students.find(s => s.id === member.studentId);
      if (realStudent) safeDetails.studentName = realStudent.name;
    }

    const updated = members.map(m => {
      if (m.id === cleanMemberId) {
        return { ...m, ...safeDetails };
      }
      return m;
    });
    setMembers(updated);
    saveToStorage("unihub_members", updated);
    setDoc(doc(db, "members", cleanMemberId), sanitizeForFirestore(safeDetails), { merge: true }).catch(err => {
      console.error("Lỗi cập nhật chi tiết thành viên Firestore:", err);
    });
  };

  const importMembersExcel = (membersToImport: OrganizationMember[]) => {
    if (!currentUser || (!isOrgRole(currentUser.role) && currentUser.role !== UserRole.ADMIN)) {
      console.warn("Unauthorized attempt to import organization members");
      return;
    }
    const effectiveOrgId = getEffectiveUserOrgId(currentUser);
    if (currentUser.role !== UserRole.ADMIN && !effectiveOrgId) {
      console.warn("Unauthorized attempt to import organization members without assigned org");
      return;
    }
    const validMembers = currentUser.role === UserRole.ADMIN
      ? membersToImport
      : membersToImport.filter(m => m.orgId === effectiveOrgId);

    const cleanMembers = validMembers
      .map(m => {
        const cleanStudentId = (m.studentId || "").trim();
        const targetStudent = students.find(s => s.id === cleanStudentId);
        if (!cleanStudentId || !targetStudent) return null;
        const targetOrg = (currentUser.role === UserRole.ADMIN && m.orgId) ? m.orgId.trim() : effectiveOrgId!;
        const validRole: OrganizationMember["role"] = 
          (m.role?.trim() === "CHỦ NHIỆM" || m.role?.trim() === "BAN CHẤP HÀNH" || m.role?.trim() === "ỦY VIÊN")
            ? (m.role!.trim() as OrganizationMember["role"])
            : "THÀNH VIÊN";
        const memberItem: OrganizationMember = {
          ...m,
          id: m.id?.trim() || `M_IMP_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          studentId: cleanStudentId,
          studentName: currentUser.role === UserRole.ADMIN && m.studentName?.trim() ? m.studentName.trim() : targetStudent.name,
          classId: normalizeClassId(currentUser.role === UserRole.ADMIN && m.classId?.trim() ? m.classId.trim() : targetStudent.classId),
          orgId: targetOrg,
          role: validRole,
          status: (m.status === "ACTIVE" || m.status === "PENDING") ? m.status : "ACTIVE",
          joinedDate: m.joinedDate?.trim() || new Date().toISOString().split("T")[0],
          term: m.term?.trim() || period.academicYear
        };
        return memberItem;
      })
      .filter((m): m is OrganizationMember => m !== null);

    const existingKeys = new Set(members.map(m => `${m.orgId}_${m.studentId}`));
    const deduplicatedMembers: OrganizationMember[] = [];
    cleanMembers.forEach(m => {
      const key = `${m.orgId}_${m.studentId}`;
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        deduplicatedMembers.push(m);
      }
    });

    const updated = [...members, ...deduplicatedMembers];
    setMembers(updated);
    saveToStorage("unihub_members", updated);
    deduplicatedMembers.forEach(m => {
      setDoc(doc(db, "members", m.id), sanitizeForFirestore(m), { merge: true }).catch(err =>
        console.warn("Firestore write failed for imported member:", m.id, err)
      );
    });
  };

  const approveMemberRequest = (memberId: string, note?: string) => {
    if (!currentUser || (!isOrgRole(currentUser.role) && currentUser.role !== UserRole.ADMIN)) {
      console.warn("Unauthorized attempt to approve organization member");
      return;
    }
    const cleanMemberId = (memberId || "").trim();
    if (!cleanMemberId) return;
    const member = members.find(m => m.id === cleanMemberId);
    if (!member || member.status !== "PENDING") return;
    const effectiveOrgId = getEffectiveUserOrgId(currentUser);
    if (currentUser.role !== UserRole.ADMIN && (!effectiveOrgId || (member.orgId || "").trim().toUpperCase() !== effectiveOrgId.trim().toUpperCase())) {
      console.warn("Unauthorized attempt to approve member of another organization");
      return;
    }
    const nowIso = new Date().toISOString();
    const updated = members.map(m => {
      if (m.id === cleanMemberId) {
        return { ...m, status: "ACTIVE" as const };
      }
      return m;
    }).map(m => (m.id === cleanMemberId ? { ...m, reviewNote: note || "", reviewedAt: nowIso, reviewedBy: currentUser.name || "Ban Chủ nhiệm" } : m));
    setMembers(updated);
    saveToStorage("unihub_members", updated);

    // Direct Firestore update ensures active status syncs immediately across devices
    setDoc(doc(db, "members", cleanMemberId), { 
      status: "ACTIVE",
      reviewNote: note || "",
      reviewedAt: nowIso,
      reviewedBy: currentUser.name || "Ban Chủ nhiệm"
    }, { merge: true }).catch(err => {
      console.error("Lỗi duyệt thành viên Firestore:", err);
    });
  };

  const rejectMemberRequest = (memberId: string, reason?: string) => {
    if (!currentUser || (!isOrgRole(currentUser.role) && currentUser.role !== UserRole.ADMIN)) {
      console.warn("Unauthorized attempt to reject organization member");
      return;
    }
    const cleanMemberId = (memberId || "").trim();
    if (!cleanMemberId) return;
    const member = members.find(m => m.id === cleanMemberId);
    if (!member || member.status !== "PENDING") return;
    const effectiveOrgId = getEffectiveUserOrgId(currentUser);
    if (currentUser.role !== UserRole.ADMIN && (!effectiveOrgId || (member.orgId || "").trim().toUpperCase() !== effectiveOrgId.trim().toUpperCase())) {
      console.warn("Unauthorized attempt to reject member of another organization");
      return;
    }
    const nowIso = new Date().toISOString();
    const updated = members.map(m => {
      if (m.id === cleanMemberId) {
        return {
          ...m,
          status: "REJECTED" as const,
          rejectReason: reason || "Chưa đạt tiêu chí xét duyệt đợt này",
          reviewedAt: nowIso,
          reviewedBy: currentUser.name || "Ban Chủ nhiệm"
        };
      }
      return m;
    });
    setMembers(updated);
    saveToStorage("unihub_members", updated);

    setDoc(doc(db, "members", cleanMemberId), {
      status: "REJECTED",
      rejectReason: reason || "Chưa đạt tiêu chí xét duyệt đợt này",
      reviewedAt: nowIso,
      reviewedBy: currentUser.name || "Ban Chủ nhiệm"
    }, { merge: true }).catch(e => console.warn("Lỗi lưu trạng thái từ chối thành viên Firestore:", e));
  };

  const toggleClubRecruitment = (clubId: string, open: boolean, details?: { title?: string; content?: string; deadline?: string; target?: string }) => {
    if (!currentUser || (!isOrgRole(currentUser.role) && currentUser.role !== UserRole.ADMIN)) {
      console.warn("Unauthorized attempt to toggle club recruitment");
      return;
    }
    const cleanId = (clubId || "").trim();
    if (!cleanId) return;

    let targetOrg = organizations.find(o => (o.id || "").trim().toUpperCase() === cleanId.toUpperCase());
    if (!targetOrg) {
      targetOrg = {
        id: cleanId,
        name: currentUser.name || `Câu lạc bộ ${cleanId}`,
        type: currentUser.role === UserRole.YOUTH_UNION ? "DOAN" : currentUser.role === UserRole.STUDENT_UNION ? "HOI" : "CLB",
        leaderName: "Ban Chủ nhiệm",
        field: "Hoạt động phong trào",
        level: "TRUONG"
      };
    }

    const nowIso = new Date().toISOString();
    const updatedClub: Organization = {
      ...targetOrg,
      recruitmentOpen: open,
      recruitmentTitle: details?.title !== undefined ? details.title : targetOrg.recruitmentTitle,
      recruitmentContent: details?.content !== undefined ? details.content : targetOrg.recruitmentContent,
      recruitmentDeadline: details?.deadline !== undefined ? details.deadline : targetOrg.recruitmentDeadline,
      recruitmentTarget: details?.target !== undefined ? details.target : targetOrg.recruitmentTarget,
      recruitmentUpdatedAt: nowIso
    };

    setOrganizations(prev => {
      const exists = prev.some(o => (o.id || "").trim().toUpperCase() === cleanId.toUpperCase());
      const next = exists
        ? prev.map(o => (o.id || "").trim().toUpperCase() === cleanId.toUpperCase() ? updatedClub : o)
        : [...prev, updatedClub];
      localStorage.setItem("unihub_organizations", JSON.stringify(next));
      return next;
    });

    const cleanFirestoreOrg = sanitizeForFirestore(updatedClub);
    setDoc(doc(db, "organizations", updatedClub.id), cleanFirestoreOrg, { merge: true }).catch(err => {
      console.warn("Lỗi lưu trạng thái tuyển CLB Firestore:", err);
    });

    // If opened and has content/title, automatically publish announcement to public feed for all students
    if (open && (details?.content || details?.title)) {
      const annTitle = details.title || `[THÔNG BÁO TUYỂN THÀNH VIÊN] ${targetOrg.name} mở đợt tuyển thành viên mới`;
      const newAnn: ClubAnnouncement = {
        id: `ANN_REC_${Date.now()}`,
        orgId: targetOrg.id,
        orgName: targetOrg.name,
        title: annTitle,
        content: details.content || `Câu lạc bộ ${targetOrg.name} chính thức mở cổng tuyển thành viên mới. Các bạn sinh viên quan tâm vui lòng nộp hồ sơ đăng ký trực tuyến trước ngày ${details.deadline || "sắp tới"}.`,
        createdAt: nowIso.split("T")[0],
        expiryDate: details.deadline || "2026-12-31",
        isRecruitment: true
      };

      setAnnouncements(prev => {
        const next = [newAnn, ...prev.filter(a => a.id !== newAnn.id)];
        localStorage.setItem("unihub_announcements", JSON.stringify(next));
        return next;
      });

      const cleanFirestoreAnn = sanitizeForFirestore(newAnn);
      setDoc(doc(db, "announcements", newAnn.id), cleanFirestoreAnn, { merge: true }).catch(err => {
        console.warn("Lỗi đăng thông báo tuyển quân Firestore:", err);
      });
    }
  };

  const assignMemberRole = (memberId: string, role: "CHỦ NHIỆM" | "BAN CHẤP HÀNH" | "ỦY VIÊN" | "THÀNH VIÊN") => {
    if (!currentUser || (!isOrgRole(currentUser.role) && currentUser.role !== UserRole.ADMIN)) {
      console.warn("Unauthorized attempt to assign member role");
      return;
    }
    const cleanMemberId = (memberId || "").trim();
    if (!cleanMemberId) return;
    const validRoles = ["CHỦ NHIỆM", "BAN CHẤP HÀNH", "ỦY VIÊN", "THÀNH VIÊN"];
    if (!validRoles.includes(role)) {
      console.warn("Invalid member role provided to assignMemberRole");
      return;
    }
    const member = members.find(m => m.id === cleanMemberId);
    if (!member) return;
    const effectiveOrgId = getEffectiveUserOrgId(currentUser);
    if (currentUser.role !== UserRole.ADMIN && (!effectiveOrgId || member.orgId !== effectiveOrgId)) {
      console.warn("Unauthorized attempt to assign role in another organization");
      return;
    }
    const updated = members.map(m => {
      if (m.id === cleanMemberId) {
        return { ...m, role };
      }
      return m;
    });
    setMembers(updated);
    saveToStorage("unihub_members", updated);
    setDoc(doc(db, "members", cleanMemberId), { role }, { merge: true }).catch(err =>
      console.warn("Firestore write failed for assignMemberRole:", err)
    );
  };

  const updateAttendance = (attendanceId: string, attended: boolean, role?: "MEM" | "BTC" | "SUPPORTER") => {
    if (!currentUser || (!isOrgRole(currentUser.role) && currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.FACULTY)) {
      console.warn("Unauthorized attempt to update attendance");
      return;
    }
    const cleanAttendanceId = (attendanceId || "").trim();
    if (!cleanAttendanceId) return;
    const att = attendance.find(a => a.id === cleanAttendanceId);
    if (!att) return;
    const act = activities.find(a => a.id === att.activityId);
    const effectiveOrgId = getEffectiveUserOrgId(currentUser);
    if (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.FACULTY && (!effectiveOrgId || (act && act.orgId !== effectiveOrgId))) {
      console.warn("Unauthorized attempt to update attendance of another organization");
      return;
    }
    const updated = attendance.map(a => {
      if (a.id === cleanAttendanceId) {
        return { 
          ...a, 
          attended, 
          verified: attended,
          role: role || a.role 
        };
      }
      return a;
    });
    setAttendance(updated);
    saveToStorage("unihub_attendance", updated);

    // Đồng bộ tức thì lên Firestore để tài khoản sinh viên nhận trạng thái có mặt ngay lập tức
    const updatedRecord = updated.find(a => a.id === cleanAttendanceId);
    if (updatedRecord) {
      setDoc(doc(db, "attendance", cleanAttendanceId), updatedRecord, { merge: true }).catch(err =>
        console.warn("Firestore write failed for updateAttendance:", err)
      );
    }
  };

  const addBulkAttendance = (activityId: string, studentIds: string[]) => {
    if (!currentUser || (!isOrgRole(currentUser.role) && currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.FACULTY)) {
      console.warn("Unauthorized attempt to bulk add attendance");
      return;
    }
    const cleanActivityId = (activityId || "").trim();
    if (!cleanActivityId) return;
    const currentAct = activities.find(a => a.id === cleanActivityId);
    if (!currentAct) return;
    const effectiveOrgId = getEffectiveUserOrgId(currentUser);
    if (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.FACULTY && (!effectiveOrgId || currentAct.orgId !== effectiveOrgId)) {
      console.warn("Unauthorized attempt to add attendance to another organization's activity");
      return;
    }

    // Filter out duplicate and non-existent studentIds
    const studentMap = new Map(students.map(s => [s.id, s]));
    const cleanIds = Array.from(new Set(studentIds)).filter((id: any) => 
      studentMap.has(id) && !attendance.some(att => att.activityId === cleanActivityId && att.studentId === id)
    );
    
    const newRecords: ActivityAttendance[] = cleanIds.map((sid: any) => {
      const sObj = studentMap.get(sid) as Student;
      return {
        id: `AT_BLK_${Date.now()}_${sid}`,
        activityId: cleanActivityId,
        studentId: sid,
        studentName: sObj.name,
        classId: normalizeClassId(sObj.classId),
        registeredAt: new Date().toISOString().split("T")[0],
        role: "MEM",
        attended: true,
        verified: true
      };
    });

    const updatedRecords = [...attendance, ...newRecords];
    setAttendance(updatedRecords);
    saveToStorage("unihub_attendance", updatedRecords);

    // Đồng bộ danh sách nạp điểm danh lên Firestore
    newRecords.forEach(rec => {
      setDoc(doc(db, "attendance", rec.id), rec, { merge: true }).catch(err =>
        console.warn("Firestore write failed for addBulkAttendance:", err)
      );
    });
  };

  // Training Dept Actions
  const importAcademicData = (excelData: Partial<Student>[], targetSemesterId: string = "HOCKY_2_2025_2026") => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to import academic data");
      return;
    }
    const updated = excelData.reduce<Student[]>((acc, item) => {
      if (!item?.id?.trim()) return acc;
      const existingIndex = acc.findIndex(s => isStudentCodeLoginMatch(s.id, item.id));
      const existingStudent = existingIndex >= 0 ? acc[existingIndex] : null;
      const baseStudent: Student = existingStudent || {
        id: item.id.trim(),
        name: item.name || item.id.trim(),
        classId: normalizeClassId(item.classId) || "CHUA_PHAN_LOP",
        facultyId: item.facultyId || "K-GDTH",
        email: item.email || `${item.id.trim().toLowerCase()}@phhg.edu.vn`,
        gpa: 0,
        creditsEarned: 0,
        learningWarning: false,
        learningStatus: "Bình thường"
      };

      const currentAcademicData = baseStudent.academicDataByPeriod || {};
      const safeGpa = typeof item.gpa === "number" ? Math.max(0, Math.min(4, Math.round(item.gpa * 100) / 100)) : item.gpa;
      const safeGpa10 = typeof item.gpa10 === "number" ? Math.max(0, Math.min(10, Math.round(item.gpa10 * 10) / 10)) : item.gpa10;
      const safeCredits = typeof item.creditsEarned === "number" ? Math.max(0, Math.round(item.creditsEarned)) : item.creditsEarned;
      const newSemesterData = {
        gpa: safeGpa,
        gpa10: safeGpa10,
        creditsEarned: safeCredits,
        learningWarning: item.learningWarning,
        learningStatus: item.learningStatus,
        subjectGrades: item.subjectGrades,
        academicGrade: item.academicGrade,
        notes: item.notes,
        updatedAt: item.updatedAt || new Date().toISOString().split("T")[0]
      };

      const updatedAcademicData = {
        ...currentAcademicData,
        [targetSemesterId]: newSemesterData
      };

      const isCurrent = targetSemesterId === (period?.id || SEED_PERIOD.id);
      const { id: _ignoreId, classId: _ignoreClass, name: _ignoreName, facultyId: _ignoreFaculty, ...academicFields } = item;
      const mergedStudent: Student = {
        ...baseStudent,
        ...academicFields,
        id: baseStudent.id,
        name: existingStudent ? baseStudent.name : (item.name || baseStudent.name),
        classId: existingStudent ? baseStudent.classId : (normalizeClassId(item.classId) || baseStudent.classId),
        facultyId: existingStudent ? baseStudent.facultyId : (item.facultyId || baseStudent.facultyId),
        email: item.email || baseStudent.email || `${baseStudent.id.toLowerCase()}@phhg.edu.vn`,
        academicDataByPeriod: updatedAcademicData,
        ...(isCurrent ? {
          gpa: safeGpa,
          gpa10: safeGpa10,
          creditsEarned: safeCredits,
          learningWarning: item.learningWarning,
          learningStatus: item.learningStatus,
          subjectGrades: item.subjectGrades,
          academicGrade: item.academicGrade,
          notes: item.notes
        } : {}),
        learningDataLocked: true
      };

      if (existingIndex >= 0) acc[existingIndex] = mergedStudent;
      else acc.push(mergedStudent);
      return acc;
    }, [...students]);
    setStudents(updated);
    saveToStorage("unihub_students", updated);
  };

  const toggleLearningDataLock = () => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to toggle learning data lock");
      return;
    }
    const isAllLocked = students.length > 0 && students.every(s => s.learningDataLocked);
    const nextLockState = !isAllLocked;
    const updated = students.map(s => ({ ...s, learningDataLocked: nextLockState }));
    setStudents(updated);
    saveToStorage("unihub_students", updated);
  };

  // BCS / Class Actions
  const approveClassScores = (classId: string) => {
    if (!currentUser || !classId) return;
    const cleanClassId = classId.trim();
    if (!cleanClassId) return;
    const normClassId = normalizeClassId(cleanClassId);
    const isAuthorized = currentUser.role === UserRole.ADMIN ||
      (currentUser.role === UserRole.CLASS_MONITOR && !currentUser.isGroupLeader && (currentUser.targetId === classId || normalizeClassId(currentUser.targetId) === normClassId)) ||
      (currentUser.role === UserRole.ADVISER && (currentUser.targetId === classId || normalizeClassId(currentUser.targetId) === normClassId));
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to approve class scores");
      return;
    }

    // Check if class review exists
    const exists = classReviews.some(cr => cr.classId === classId || normalizeClassId(cr.classId) === normClassId);
    let updated: ClassReviewState[];
    
    if (exists) {
      updated = classReviews.map(cr => {
        if (cr.classId === classId || normalizeClassId(cr.classId) === normClassId) {
          return { ...cr, classId: normClassId, representativeApproved: true, representativeApprovedAt: new Date().toISOString().split("T")[0] };
        }
        return cr;
      });
    } else {
      updated = [
        ...classReviews,
        { classId: normClassId, representativeApproved: true, representativeApprovedAt: new Date().toISOString().split("T")[0], adviserApproved: false }
      ];
    }

    setClassReviews(updated);
    saveToStorage("unihub_class_reviews", updated);
  };

  const toggleClassMeetingDuty = (studentId: string, completed: boolean) => {
    // For local tracking if desired
  };

  // GVCN Actions
  const approveAdviserScores = (classId: string, comment: string) => {
    if (!currentUser || !classId) return;
    const cleanClassId = classId.trim();
    if (!cleanClassId) return;
    const normClassId = normalizeClassId(cleanClassId);
    const isAuthorized = currentUser.role === UserRole.ADMIN ||
      (currentUser.role === UserRole.FACULTY && currentUser.targetId && (students.some(s => s.classId === classId && s.facultyId === currentUser.targetId) || students.some(s => normalizeClassId(s.classId) === normClassId && s.facultyId === currentUser.targetId))) ||
      (currentUser.role === UserRole.ADVISER && (currentUser.targetId === classId || normalizeClassId(currentUser.targetId) === normClassId));
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to approve adviser scores");
      return;
    }

    const exists = classReviews.some(cr => cr.classId === classId || normalizeClassId(cr.classId) === normClassId);
    let updated: ClassReviewState[];

    if (exists) {
      updated = classReviews.map(cr => {
        if (cr.classId === classId || normalizeClassId(cr.classId) === normClassId) {
          return { 
            ...cr, 
            classId: normClassId,
            adviserApproved: true, 
            adviserApprovedAt: new Date().toISOString().split("T")[0], 
            adviserComment: comment
          };
        }
        return cr;
      });
    } else {
      updated = [
        ...classReviews,
        { 
          classId: normClassId, 
          representativeApproved: true, 
          representativeApprovedAt: new Date().toISOString().split("T")[0], 
          adviserApproved: true, 
          adviserApprovedAt: new Date().toISOString().split("T")[0],
          adviserComment: comment
        }
      ];
    }

    setClassReviews(updated);
    saveToStorage("unihub_class_reviews", updated);
  };

  const submitAdviserAdjustment = (studentId: string, criteriaCategory: string, points: number, reason: string) => {
    if (!currentUser) return;
    if (isNaN(points) || !isFinite(points)) return;
    const cleanReason = (reason || "").trim();
    const cleanCategory = (criteriaCategory || "").trim();
    if (!cleanReason || !cleanCategory) {
      console.warn("Reason and category are required for adviser adjustment");
      return;
    }
    const targetStudent = students.find(s => s.id === studentId);
    if (!targetStudent) return;
    const isAuthorized = currentUser.role === UserRole.ADMIN ||
      (currentUser.role === UserRole.ADVISER && currentUser.targetId === targetStudent.classId);
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to submit adviser adjustment");
      return;
    }
    // Adjust result's logs and save
    const updatedResults = results.map(res => {
      if (res.studentId === studentId && (!period?.id || res.periodId === period.id)) {
        const timestampNow = new Date().toISOString().split("T")[0];
        
        // Push adjustment log
        const updatedLogs = [
          ...res.logs,
          {
            criteriaId: "ADJUST_MANUAL",
            points,
            reason: `GVCN điều chỉnh mục ${criteriaCategory}: ${reason}`,
            source: "GV_ĐIỀU_CHỈNH" as const,
            timestamp: timestampNow
          }
        ];

        // Recalculate specific sections depending on category
        let studyPoints = res.studyPoints;
        let violationPoints = res.violationPoints;
        let extracurricularPoints = res.extracurricularPoints;
        let communityPoints = res.communityPoints;
        let achievementPoints = res.achievementPoints;

        if (criteriaCategory.includes("học tập")) studyPoints = Math.min(20, Math.max(0, studyPoints + points));
        else if (criteriaCategory.includes("nội quy")) violationPoints = Math.min(25, Math.max(0, violationPoints + points));
        else if (criteriaCategory.includes("hoạt động")) extracurricularPoints = Math.min(30, Math.max(0, extracurricularPoints + points));
        else if (criteriaCategory.includes("công dân")) communityPoints = Math.min(15, Math.max(0, communityPoints + points));
        else if (criteriaCategory.includes("khen thưởng")) achievementPoints = Math.min(10, Math.max(0, achievementPoints + points));

        const totalPoints = studyPoints + violationPoints + extracurricularPoints + communityPoints + achievementPoints;
        const grade: EvaluationResult["grade"] = classifyConductGrade(totalPoints);

        return {
          ...res,
          studyPoints,
          violationPoints,
          extracurricularPoints,
          communityPoints,
          achievementPoints,
          totalPoints,
          grade,
          adviserNotes: reason,
          logs: updatedLogs
        };
      }
      return res;
    });

    setResults(updatedResults);
    saveToStorage("unihub_results", updatedResults);
  };

  // Faculty Actions
  const lockFacultyData = (facultyId: string, lockedBy: string) => {
    if (!currentUser || !facultyId) return;
    const isAuthorized = currentUser.role === UserRole.ADMIN ||
      (currentUser.role === UserRole.FACULTY && currentUser.targetId === facultyId);
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to lock faculty data");
      return;
    }

    const exists = facultyReviews.some(fr => fr.facultyId === facultyId);
    let updated: FacultyReviewState[];

    if (exists) {
      updated = facultyReviews.map(fr => {
        if (fr.facultyId === facultyId) {
          return { ...fr, locked: true, lockedAt: new Date().toISOString().split("T")[0], lockedBy };
        }
        return fr;
      });
    } else {
      updated = [
        ...facultyReviews,
        { facultyId, locked: true, lockedAt: new Date().toISOString().split("T")[0], lockedBy }
      ];
    }

    setFacultyReviews(updated);
    saveToStorage("unihub_faculty_reviews", updated);

    // Turn all class reviews for this faculty to locked
    const facultyClasses = students.filter(s => s.facultyId === facultyId).map(s => s.classId);
    const updatedClassReviews = classReviews.map(cr => {
      if (facultyClasses.includes(cr.classId)) {
        return { ...cr, adviserApproved: true };
      }
      return cr;
    });
    setClassReviews(updatedClassReviews);
    saveToStorage("unihub_class_reviews", updatedClassReviews);
  };

  // Evidence Management (Review)
  const reviewEvidence = (subId: string, status: "APPROVED" | "REJECTED", comment?: string) => {
    if (!currentUser) return;
    const isAuthorized = [
      UserRole.ADMIN,
      UserRole.ADVISER,
      UserRole.CLASS_MONITOR,
      UserRole.FACULTY,
      UserRole.YOUTH_UNION,
      UserRole.STUDENT_UNION
    ].includes(currentUser.role);
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to review evidence");
      return;
    }

    const targetEv = evidence.find(e => e.id === subId);
    if (!targetEv) return;
    const targetStudent = students.find(s => s.id === targetEv.studentId);
    if (currentUser.role === UserRole.CLASS_MONITOR) {
      if (currentUser.isGroupLeader) {
        console.warn("Group leader cannot review evidence");
        return;
      }
      if (!targetStudent || !currentUser.targetId || (targetStudent.classId !== currentUser.targetId && normalizeClassId(targetStudent.classId) !== normalizeClassId(currentUser.targetId))) {
        console.warn("Cannot review evidence outside assigned class");
        return;
      }
    }
    if (currentUser.role === UserRole.ADVISER) {
      if (!targetStudent || !currentUser.targetId || (targetStudent.classId !== currentUser.targetId && normalizeClassId(targetStudent.classId) !== normalizeClassId(currentUser.targetId))) {
        console.warn("Cannot review evidence outside assigned class");
        return;
      }
    }
    if (currentUser.role === UserRole.FACULTY) {
      if (!targetStudent || !currentUser.targetId || targetStudent.facultyId !== currentUser.targetId) {
        console.warn("Cannot review evidence outside assigned faculty");
        return;
      }
    }
    if (currentUser.role === UserRole.YOUTH_UNION || currentUser.role === UserRole.STUDENT_UNION) {
      if (targetEv.criteriaId && targetEv.criteriaId.startsWith("TC1")) {
        console.warn("Youth Union or Student Union cannot evaluate academic criteria evidence");
        return;
      }
    }

    const updated = evidence.map(e => {
      if (e.id === subId) {
        return { 
          ...e, 
          status, 
          reviewedBy: currentUser?.name || "Cán bộ quản lý",
          reviewComment: comment || "Đã kiểm duyệt minh chứng."
        };
      }
      return e;
    });

    setEvidence(updated);
    saveToStorage("unihub_evidence", updated);
  };

  // Admin Actions
  const updateCriteriaScore = (criteriaId: string, ruleId: string, newPoints: number) => {
    if (!currentUser || currentUser.role !== UserRole.ADMIN) {
      console.warn("Unauthorized attempt to update criteria score");
      return;
    }
    if (!criteriaId || !ruleId) {
      console.warn("Invalid criteriaId or ruleId");
      return;
    }
    const targetCriteria = criteria.find(c => c.id === criteriaId);
    if (!targetCriteria) {
      console.warn("Criteria not found:", criteriaId);
      return;
    }
    const targetRule = targetCriteria.rules.find(r => r.id === ruleId);
    if (!targetRule) {
      console.warn("Rule not found:", ruleId);
      return;
    }
    if (isNaN(newPoints) || !isFinite(newPoints)) {
      console.warn("Invalid points passed to updateCriteriaScore");
      return;
    }
    const clampedPoints = Math.max(0, Math.min(100, Math.round(newPoints)));
    const safePoints = Math.min(targetCriteria.maxPoints || 100, clampedPoints);
    const updated = criteria.map(c => {
      if (c.id === criteriaId) {
        return {
          ...c,
          rules: c.rules.map(r => {
            if (r.id === ruleId) {
              return { ...r, points: safePoints };
            }
            return r;
          })
        };
      }
      return c;
    });
    setCriteria(updated);
    saveToStorage("unihub_criteria", updated);
  };

  const bulkUpdateCriteria = (newCriteria: PointCriteria[]) => {
    if (!currentUser || currentUser.role !== UserRole.ADMIN) {
      console.warn("Unauthorized attempt to bulk update criteria");
      return;
    }
    if (!Array.isArray(newCriteria) || newCriteria.length === 0) {
      console.warn("Invalid criteria array passed to bulkUpdateCriteria");
      return;
    }
    setCriteria(newCriteria);
    saveToStorage("unihub_criteria", newCriteria);
  };

  const resetToSeeds = () => {
    if (!currentUser || currentUser.role !== UserRole.ADMIN) {
      console.warn("Unauthorized attempt to reset local UI cache");
      return;
    }
    // DATA PRESERVATION: Only clear local UI session cache; preserve local backups & NEVER overwrite Firestore
    const preservedStudentsBackup = localStorage.getItem("unihub_students_backup");
    const preservedUsersBackup = localStorage.getItem("unihub_users_backup");
    const preservedAvatars = localStorage.getItem("unihub_custom_avatars");

    signOut(auth).catch(() => {});
    setCurrentUser(null);

    localStorage.clear();
    if (preservedStudentsBackup) localStorage.setItem("unihub_students_backup", preservedStudentsBackup);
    if (preservedUsersBackup) localStorage.setItem("unihub_users_backup", preservedUsersBackup);
    if (preservedAvatars) localStorage.setItem("unihub_custom_avatars", preservedAvatars);
    setPeriod(SEED_PERIOD);
    setUsers(SEED_USERS);
    setCriteria(SEED_CRITERIA);
    setStudents(SEED_STUDENTS);
    setOrganizations(SEED_ORGANIZATIONS);
    setMembers(SEED_MEMBERS);
    setActivities(SEED_ACTIVITIES);
    setAttendance(SEED_ATTENDANCE);
    setEvidence(SEED_EVIDENCE);
    setClassReviews(SEED_CLASS_REVIEW);
    setFacultyReviews(SEED_FACULTY_REVIEW);
    setResults(SEED_RESULTS);
    setDailyAttendance(SEED_DAILY_ATTENDANCE);
    setSchedules(SEED_SCHEDULES);
    setGroupAttendances(SEED_GROUP_ATTENDANCE);
    setFeedbacks([
      { id: "FB1", fromRole: UserRole.ADVISER, fromName: "Hoàng Minh Đức", toClassId: "K20-CNTT", comment: "Cần điều chỉnh, đối chiếu kỹ hơn danh sách nề nếp thi đua lớp trước khi gửi ký chính thống.", createdAt: "2026-05-23", resolved: false }
    ]);
    setGroupCriteria([
      { id: "XS", name: "Tập thể Xuất sắc", minExcellentPercent: 30, maxWeakPercent: 0, description: "Tỉ lệ rèn luyện Xuất sắc & Tốt đạt từ 30% trở lên, không có sinh viên xếp loại Yếu hoặc Kém." },
      { id: "TT", name: "Tập thể Tiên tiến", minExcellentPercent: 20, maxWeakPercent: 5, description: "Tỉ lệ rèn luyện Xuất sắc & Tốt đạt từ 20% trở lên, tỉ lệ xếp loại Yếu hoặc Kém không quá 5%." }
    ]);
    setCustomClasses([]);
    setTeacherAssignments(SEED_TEACHER_ASSIGNMENTS);
    setSubjectGradeSheets(SEED_SUBJECT_GRADES);
    setGradeAppeals([]);
    setUnlockRequests([]);
    // Không tự set currentUser = seed user nữa. Người dùng phải đăng nhập lại.
  };

  // Dedicated Safe Data Restore handler (Restores entire database from JSON or Auto-Shield)
  const restoreAllDataBackup = async (backupData: any) => {
    if (!currentUser || currentUser.role !== UserRole.ADMIN) {
      throw new Error("Chỉ Quản trị viên hệ thống (Admin) mới có quyền khôi phục CSDL.");
    }
    if (!backupData) return;

    if (Array.isArray(backupData.students) && backupData.students.length > 0) {
      setStudents(backupData.students);
      saveToStorage("unihub_students", backupData.students);
      localStorage.setItem("unihub_students_backup", JSON.stringify(backupData.students));
    }
    if (Array.isArray(backupData.users) && backupData.users.length > 0) {
      setUsers(backupData.users);
      saveToStorage("unihub_users", backupData.users);
      localStorage.setItem("unihub_users_backup", JSON.stringify(backupData.users));
    }
    if (Array.isArray(backupData.teacherAssignments)) {
      setTeacherAssignments(backupData.teacherAssignments);
      saveToStorage("unihub_teacher_assignments", backupData.teacherAssignments);
    }
    if (Array.isArray(backupData.subjectGradeSheets)) {
      setSubjectGradeSheets(backupData.subjectGradeSheets);
      saveToStorage("unihub_subject_grade_sheets", backupData.subjectGradeSheets);
    }
    if (Array.isArray(backupData.schedules)) {
      setSchedules(backupData.schedules);
      saveToStorage("unihub_schedules", backupData.schedules);
    }
    if (Array.isArray(backupData.organizations)) {
      setOrganizations(backupData.organizations);
      saveToStorage("unihub_organizations", backupData.organizations);
    }
    if (Array.isArray(backupData.activities)) {
      setActivities(backupData.activities);
      saveToStorage("unihub_activities", backupData.activities);
    }
    if (Array.isArray(backupData.criteria)) {
      setCriteria(backupData.criteria);
      saveToStorage("unihub_criteria", backupData.criteria);
    }
    if (Array.isArray(backupData.classReviews)) {
      setClassReviews(backupData.classReviews);
      saveToStorage("unihub_class_reviews", backupData.classReviews);
    }
    if (Array.isArray(backupData.facultyReviews)) {
      setFacultyReviews(backupData.facultyReviews);
      saveToStorage("unihub_faculty_reviews", backupData.facultyReviews);
    }
    if (Array.isArray(backupData.results)) {
      setResults(backupData.results);
      saveToStorage("unihub_results", backupData.results);
    }
    if (Array.isArray(backupData.evidence)) {
      setEvidence(backupData.evidence);
      saveToStorage("unihub_evidence", backupData.evidence);
    }
    if (Array.isArray(backupData.members)) {
      setMembers(backupData.members);
      saveToStorage("unihub_members", backupData.members);
    }
    if (Array.isArray(backupData.attendance)) {
      setAttendance(backupData.attendance);
      saveToStorage("unihub_attendance", backupData.attendance);
    }
    if (Array.isArray(backupData.dailyAttendance)) {
      setDailyAttendance(backupData.dailyAttendance);
      saveToStorage("unihub_daily_attendance", backupData.dailyAttendance);
    }
    if (Array.isArray(backupData.groupAttendances)) {
      setGroupAttendances(backupData.groupAttendances);
      saveToStorage("unihub_group_attendances", backupData.groupAttendances);
    }
    if (Array.isArray(backupData.announcements)) {
      setAnnouncements(backupData.announcements);
      saveToStorage("unihub_announcements", backupData.announcements);
    }
    if (Array.isArray(backupData.customClasses)) {
      setCustomClasses(backupData.customClasses);
      saveToStorage("unihub_custom_classes", backupData.customClasses);
    }
    if (Array.isArray(backupData.gradeAppeals)) {
      setGradeAppeals(backupData.gradeAppeals);
      saveToStorage("unihub_grade_appeals", backupData.gradeAppeals);
    }
    if (Array.isArray(backupData.unlockRequests)) {
      setUnlockRequests(backupData.unlockRequests);
      saveToStorage("unihub_unlock_requests", backupData.unlockRequests);
    }
    if (Array.isArray(backupData.gradeAuditLogs)) {
      setGradeAuditLogs(backupData.gradeAuditLogs);
      saveToStorage("unihub_grade_audit_logs", backupData.gradeAuditLogs);
    }
    if (backupData.gradingRules) {
      setGradingRules(backupData.gradingRules);
      localStorage.setItem("unihub_grading_rules", JSON.stringify(backupData.gradingRules));
    }
    if (backupData.gradingRules) {
      saveToStorage("unihub_grading_rules", backupData.gradingRules);
    }
    if (backupData.period) {
      setPeriod(backupData.period);
      saveToStorage("unihub_period", backupData.period);
    }
    if (Array.isArray(backupData.registrationPeriods)) {
      setRegistrationPeriods(backupData.registrationPeriods);
      saveToStorage("unihub_registration_periods", backupData.registrationPeriods);
    }
    if (Array.isArray(backupData.courseOfferings)) {
      setCourseOfferings(backupData.courseOfferings);
      saveToStorage("unihub_course_offerings", backupData.courseOfferings);
    }
    if (Array.isArray(backupData.creditEnrollments)) {
      setCreditEnrollments(backupData.creditEnrollments);
      saveToStorage("unihub_credit_enrollments", backupData.creditEnrollments);
    }
    if (Array.isArray(backupData.customSemesters)) {
      setCustomSemesters(backupData.customSemesters);
      saveToStorage("unihub_custom_semesters", backupData.customSemesters);
    }
    if (Array.isArray(backupData.congressCampaigns)) {
      setCongressCampaigns(backupData.congressCampaigns);
      saveToStorage("unihub_congress_campaigns", backupData.congressCampaigns);
    }
    if (Array.isArray(backupData.classCongresses)) {
      setClassCongresses(backupData.classCongresses);
      saveToStorage("unihub_class_congresses", backupData.classCongresses);
    }
    if (Array.isArray(backupData.courseAttendanceSessions)) {
      setCourseAttendanceSessions(backupData.courseAttendanceSessions);
      saveToStorage("unihub_course_attendance_sessions", backupData.courseAttendanceSessions);
    }
    if (Array.isArray(backupData.serviceRequests)) {
      setServiceRequests(backupData.serviceRequests);
      saveToStorage("unihub_service_requests", backupData.serviceRequests);
    }
    if (Array.isArray(backupData.residencyRecords)) {
      setResidencyRecords(backupData.residencyRecords);
      saveToStorage("unihub_residency_records", backupData.residencyRecords);
    }
    if (Array.isArray(backupData.earlyWarningLogs)) {
      setEarlyWarningLogs(backupData.earlyWarningLogs);
      saveToStorage("unihub_early_warning_logs", backupData.earlyWarningLogs);
    }
    if (Array.isArray(backupData.graduationChecklists)) {
      setGraduationChecklists(backupData.graduationChecklists);
      saveToStorage("unihub_graduation_checklists", backupData.graduationChecklists);
    }
    if (Array.isArray(backupData.systemFeedbacks)) {
      setSystemFeedbacks(backupData.systemFeedbacks);
      saveToStorage("unihub_system_feedbacks", backupData.systemFeedbacks);
    }
    if (Array.isArray(backupData.systemNotifications)) {
      setSystemNotifications(backupData.systemNotifications);
      saveToStorage("unihub_system_notifications", backupData.systemNotifications);
    }
    if (Array.isArray(backupData.groupCriteria)) {
      setGroupCriteria(backupData.groupCriteria);
      saveToStorage("unihub_group_criteria", backupData.groupCriteria);
    }
    if (Array.isArray(backupData.recycleBin)) {
      setRecycleBin(backupData.recycleBin);
      saveToStorage("unihub_recycle_bin", backupData.recycleBin);
    }
  };

  const saveGroupSettings = (
    classId: string, 
    assignments: { [studentId: string]: string }, 
    leaders: { [groupName: string]: { studentId: string; username?: string; password?: string } }
  ) => {
    if (!currentUser || !classId) return;
    const cleanClassId = classId.trim();
    if (!cleanClassId) return;
    const normClassId = normalizeClassId(cleanClassId);

    const isAuthorized = currentUser.role === UserRole.ADMIN ||
      (currentUser.role === UserRole.ADVISER && (currentUser.targetId === classId || normalizeClassId(currentUser.targetId) === normClassId)) ||
      (currentUser.role === UserRole.CLASS_MONITOR && !currentUser.isGroupLeader && (currentUser.targetId === classId || normalizeClassId(currentUser.targetId) === normClassId));
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to save group settings");
      return;
    }
    const updatedStudents = students.map(s => {
      if (s.classId === classId || normalizeClassId(s.classId) === normClassId) {
        return {
          ...s,
          groupName: assignments[s.id] || ""
        };
      }
      return s;
    });
    setStudents(updatedStudents);
    saveToStorage("unihub_students", updatedStudents);

    let updatedUsers = [...users];
    
    // Xóa bỏ các tài khoản Tổ trưởng cũ đã được tạo từ trước của lớp này (dựa vào id bắt đầu bằng U_GL_ và role)
    // Để khi cập nhật tổ trưởng mới, các account cũ không bị lưu rác.
    const classStudentIds = students.filter(s => s.classId === classId || normalizeClassId(s.classId) === normClassId).map(s => s.id);
    updatedUsers = updatedUsers.filter(u => !(
      u.role === UserRole.CLASS_MONITOR && 
      u.isGroupLeader && 
      u.id.startsWith("U_GL_") &&
      classStudentIds.includes(u.targetId || "")
    ));

    Object.entries(leaders).forEach(([groupName, leaderInfo]) => {
      const cleanGroupName = (groupName || "").trim();
      if (!cleanGroupName || !leaderInfo || !leaderInfo.studentId) return;
      const studentObj = students.find(s => s.id === leaderInfo.studentId);
      if (!studentObj || (studentObj.classId !== classId && normalizeClassId(studentObj.classId) !== normClassId)) return;

      const rawUsername = (leaderInfo.username || `totruong_${leaderInfo.studentId}`).trim();
      const safeUsername = rawUsername.includes("@") ? rawUsername.split("@")[0] : rawUsername;
      const safeEmail = `${safeUsername}@phhg.edu.vn`;
      
      updatedUsers.push({
        id: `U_GL_${leaderInfo.studentId}`,
        username: safeUsername,
        name: studentObj.name,
        role: UserRole.CLASS_MONITOR,
        email: safeEmail,
        targetId: leaderInfo.studentId,
        isGroupLeader: true,
        groupInCharge: cleanGroupName
      });
    });

    setUsers(updatedUsers);
    saveToStorage("unihub_users", updatedUsers);

    const classStudentIdsToClean = students.filter(s => s.classId === classId || normalizeClassId(s.classId) === normClassId).map(s => s.id);
    const oldUsersToDelete = users.filter(u => 
      u.role === UserRole.CLASS_MONITOR && 
      u.isGroupLeader && 
      u.id.startsWith("U_GL_") &&
      classStudentIdsToClean.includes(u.targetId || "")
    );
    
    const newUsersToSave = updatedUsers.filter(u => 
      u.role === UserRole.CLASS_MONITOR && 
      u.isGroupLeader && 
      u.id.startsWith("U_GL_") &&
      classStudentIdsToClean.includes(u.targetId || "")
    );

    (async () => {
      try {
        for (const u of oldUsersToDelete) {
          await deleteDoc(doc(db, "users", u.id)).catch(e => console.warn("Lỗi xoá GL cũ", e));
        }
        for (const u of newUsersToSave) {
          await setDoc(doc(db, "users", u.id), u, { merge: true }).catch(e => console.warn("Lỗi lưu GL mới", e));
        }
      } catch (err) {
        console.error("Firestore sync error for group leaders:", err);
      }
    })();
  };

  const reportGroupAttendance = (reportData: Omit<GroupAttendanceReport, "id" | "reportedAt">) => {
    if (!currentUser) return;
    const isAuthorized = currentUser.role === UserRole.ADMIN ||
      currentUser.role === UserRole.ADVISER ||
      currentUser.role === UserRole.CLASS_MONITOR ||
      currentUser.isGroupLeader;
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to report group attendance");
      return;
    }

    if (currentUser.isGroupLeader) {
      const glStudent = students.find(s => s.id === currentUser.targetId);
      if (glStudent && reportData.classId && reportData.classId !== glStudent.classId && normalizeClassId(reportData.classId) !== normalizeClassId(glStudent.classId)) {
        console.warn("Group leader cannot report attendance for another class");
        return;
      }
      if (currentUser.groupInCharge && reportData.groupName && reportData.groupName !== currentUser.groupInCharge) {
        console.warn("Group leader cannot report attendance for another group");
        return;
      }
    } else if (currentUser.role === UserRole.ADVISER || currentUser.role === UserRole.CLASS_MONITOR) {
      if (currentUser.targetId && reportData.classId && reportData.classId !== currentUser.targetId && normalizeClassId(reportData.classId) !== normalizeClassId(currentUser.targetId)) {
        console.warn("Cannot report group attendance for another class");
        return;
      }
    }

    const groupStudents = students.filter(s => s.classId === reportData.classId && s.groupName === reportData.groupName);
    const groupStudentIds = new Set(groupStudents.map(s => s.id));
    students.filter(s => normalizeClassId(s.classId) === normalizeClassId(reportData.classId) && s.groupName === reportData.groupName).forEach(s => groupStudentIds.add(s.id));
    const seenAbsentIds = new Set<string>();
    const sanitizedAbsentees = (reportData.absentees || []).filter(a => {
      if (!a.studentId || !groupStudentIds.has(a.studentId) || seenAbsentIds.has(a.studentId)) return false;
      seenAbsentIds.add(a.studentId);
      return true;
    });

    const totalStudents = groupStudentIds.size;
    const absentCount = sanitizedAbsentees.length;
    const presentCount = Math.max(0, totalStudents - absentCount);

    const report: GroupAttendanceReport = {
      ...reportData,
      id: `GR_ATT_${Date.now()}`,
      totalStudents,
      presentCount,
      absentCount,
      absentees: sanitizedAbsentees,
      status: "PENDING",
      reportedAt: new Date().toISOString().replace("T", " ").substring(0, 19)
    };

    const filtered = groupAttendances.filter(ga => !(ga.classId === reportData.classId && ga.groupName === reportData.groupName && ga.date === reportData.date));
    const updated = [report, ...filtered];
    setGroupAttendances(updated);
    saveToStorage("unihub_group_attendances", updated);
  };

  const approveGroupAttendance = (reportId: string, reviewerName: string) => {
    if (!currentUser) return;
    const isAuthorized = currentUser.role === UserRole.ADMIN ||
      currentUser.role === UserRole.ADVISER ||
      (currentUser.role === UserRole.CLASS_MONITOR && !currentUser.isGroupLeader);
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to approve group attendance");
      return;
    }

    const targetReport = groupAttendances.find(ga => ga.id === reportId);
    if (!targetReport) return;
    if (currentUser.role !== UserRole.ADMIN) {
      if (!currentUser.targetId) {
        console.warn("Unauthorized attempt by unassigned user to approve group attendance");
        return;
      }
      if (currentUser.targetId && targetReport.classId !== currentUser.targetId && normalizeClassId(targetReport.classId) !== normalizeClassId(currentUser.targetId)) {
        console.warn("Unauthorized attempt to approve group attendance for another class");
        return;
      }
    }

    const updated = groupAttendances.map(ga => {
      if (ga.id === reportId) {
        return {
          ...ga,
          status: "APPROVED" as const,
          reviewedBy: reviewerName,
          reviewedAt: new Date().toISOString().replace("T", " ").substring(0, 19)
        };
      }
      return ga;
    });
    setGroupAttendances(updated);
    saveToStorage("unihub_group_attendances", updated);
  };

  const rejectGroupAttendance = (reportId: string, reviewerName: string) => {
    if (!currentUser) return;
    const isAuthorized = currentUser.role === UserRole.ADMIN ||
      currentUser.role === UserRole.ADVISER ||
      (currentUser.role === UserRole.CLASS_MONITOR && !currentUser.isGroupLeader);
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to reject group attendance");
      return;
    }

    const targetReport = groupAttendances.find(ga => ga.id === reportId);
    if (!targetReport) return;
    if (currentUser.role !== UserRole.ADMIN) {
      if (!currentUser.targetId) {
        console.warn("Unauthorized attempt by unassigned user to reject group attendance");
        return;
      }
      if (currentUser.targetId && targetReport.classId !== currentUser.targetId && normalizeClassId(targetReport.classId) !== normalizeClassId(currentUser.targetId)) {
        console.warn("Unauthorized attempt to reject group attendance for another class");
        return;
      }
    }

    const updated = groupAttendances.map(ga => {
      if (ga.id === reportId) {
        return {
          ...ga,
          status: "REJECTED" as const,
          reviewedBy: reviewerName,
          reviewedAt: new Date().toISOString().replace("T", " ").substring(0, 19)
        };
      }
      return ga;
    });
    setGroupAttendances(updated);
    saveToStorage("unihub_group_attendances", updated);
  };

  const submitGroupLeaderScore = (
    studentId: string, 
    scores: { studyPoints: number; violationPoints: number; extracurricularPoints: number; communityPoints: number; achievementPoints: number; totalPoints: number; comment?: string }
  ) => {
    if (!currentUser) return;
    const targetStudent = students.find(s => s.id === studentId);
    if (!targetStudent) return;

    if (currentUser.isGroupLeader) {
      if (currentUser.targetId === studentId) {
        console.warn("Group leader cannot grade themselves");
        return;
      }
      const glStudent = students.find(s => s.id === currentUser.targetId);
      if (!glStudent || (targetStudent.classId !== glStudent.classId && normalizeClassId(targetStudent.classId) !== normalizeClassId(glStudent.classId))) {
        console.warn("Group leader cannot grade student in another class");
        return;
      }
      if (!currentUser.groupInCharge || targetStudent.groupName !== currentUser.groupInCharge) {
        console.warn("Group leader cannot grade student in another group");
        return;
      }
    } else {
      const isAuthorized = currentUser.role === UserRole.ADMIN ||
        (currentUser.role === UserRole.ADVISER && (currentUser.targetId === targetStudent.classId || normalizeClassId(currentUser.targetId) === normalizeClassId(targetStudent.classId))) ||
        (currentUser.role === UserRole.CLASS_MONITOR && !currentUser.isGroupLeader && (currentUser.targetId === targetStudent.classId || normalizeClassId(currentUser.targetId) === normalizeClassId(targetStudent.classId)));
      if (!isAuthorized) {
        console.warn("Unauthorized attempt to submit group leader score");
        return;
      }
    }

    const safeStudy = Math.max(0, Math.min(20, Math.round(Number(scores.studyPoints) || 0)));
    const safeViolation = Math.max(0, Math.min(25, Math.round(Number(scores.violationPoints) || 0)));
    const safeExtra = Math.max(0, Math.min(30, Math.round(Number(scores.extracurricularPoints) || 0)));
    const safeComm = Math.max(0, Math.min(15, Math.round(Number(scores.communityPoints) || 0)));
    const safeAchieve = Math.max(0, Math.min(10, Math.round(Number(scores.achievementPoints) || 0)));
    const rawTotal = safeStudy + safeViolation + safeExtra + safeComm + safeAchieve;
    const safeTotal = Math.max(0, Math.min(100, rawTotal));

    const updatedResults = results.map(r => {
      if (r.studentId === studentId && r.periodId === period.id) {
        return {
          ...r,
          groupLeaderScore: {
            studyPoints: safeStudy,
            violationPoints: safeViolation,
            extracurricularPoints: safeExtra,
            communityPoints: safeComm,
            achievementPoints: safeAchieve,
            totalPoints: safeTotal,
            comment: (scores.comment || "").trim().substring(0, 500),
            approved: true,
            approvedAt: new Date().toISOString().split("T")[0]
          }
        };
      }
      return r;
    });
    setResults(updatedResults);
    saveToStorage("unihub_results", updatedResults);
  };

  const applyGroupLeaderScore = (studentId: string) => {
    if (!currentUser) return;
    const targetStudent = students.find(s => s.id === studentId);
    if (!targetStudent) return;

    const normTarget = normalizeClassId(currentUser.targetId);
    const normClass = normalizeClassId(targetStudent.classId);
    const isAuthorized = currentUser.role === UserRole.ADMIN ||
      (currentUser.role === UserRole.ADVISER && (currentUser.targetId === targetStudent.classId || normTarget === normClass)) ||
      (currentUser.role === UserRole.CLASS_MONITOR && !currentUser.isGroupLeader && (currentUser.targetId === targetStudent.classId || normTarget === normClass));
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to apply group leader score");
      return;
    }

    const res = results.find(r => r.studentId === studentId && r.periodId === period.id);
    if (!res || !res.groupLeaderScore) return;
    
    const updatedResults = results.map(r => {
      if (r.studentId === studentId && r.periodId === period.id) {
        const gl = r.groupLeaderScore!;
        const newLogs = [
          ...r.logs,
          {
            criteriaId: "ALL",
            points: gl.totalPoints - r.totalPoints,
            reason: `Áp dụng điểm đề xuất từ Tổ trưởng: ${gl.comment || "Đồng thuận"}`,
            source: "BCS_DUYỆT",
            timestamp: new Date().toISOString().split("T")[0]
          }
        ];

        return {
          ...r,
          studyPoints: gl.studyPoints,
          violationPoints: gl.violationPoints,
          extracurricularPoints: gl.extracurricularPoints,
          communityPoints: gl.communityPoints,
          achievementPoints: gl.achievementPoints,
          totalPoints: gl.totalPoints,
          logs: newLogs
        };
      }
      return r;
    });
    setResults(updatedResults);
    saveToStorage("unihub_results", updatedResults);
    notifyToast("Đã áp dụng toàn bộ điểm đề xuất của Tổ trưởng thành công!");
  };

  const aggregateGroupAttendancesToDaily = (classId: string, date: string, reporterName: string) => {
    if (!currentUser || !classId) return;
    const cleanClassId = classId.trim();
    if (!cleanClassId) return;
    const normClassId = normalizeClassId(cleanClassId);

    const isAuthorized = currentUser.role === UserRole.ADMIN ||
      (currentUser.role === UserRole.CLASS_MONITOR && !currentUser.isGroupLeader && (currentUser.targetId === classId || normalizeClassId(currentUser.targetId) === normClassId)) ||
      (currentUser.role === UserRole.ADVISER && (currentUser.targetId === classId || normalizeClassId(currentUser.targetId) === normClassId));
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to aggregate group attendance");
      return;
    }

    const approvedReports = groupAttendances.filter(ga => (ga.classId === classId || normalizeClassId(ga.classId) === normClassId) && ga.date === date && ga.status === "APPROVED");
    if (approvedReports.length === 0) {
      notifyToast("Không có báo cáo chuyên cần cấp Tổ nào đã được duyệt cho ngày này!");
      return;
    }

    const classStudentIds = new Set(students.filter(s => s.classId === classId || normalizeClassId(s.classId) === normClassId).map(s => s.id));
    const allAbsentees: { studentId: string; studentName: string; type: "PHÉP" | "KHÔNG_PHÉP"; reason?: string }[] = [];
    const seenStudentIds = new Set<string>();

    approvedReports.forEach(r => {
      r.absentees.forEach(abs => {
        if (classStudentIds.has(abs.studentId) && !seenStudentIds.has(abs.studentId)) {
          seenStudentIds.add(abs.studentId);
          allAbsentees.push(abs);
        }
      });
    });

    const totalStuds = classStudentIds.size;
    const absCount = allAbsentees.length;
    const presCount = Math.max(0, totalStuds - absCount);

    const classReport: DailyAttendanceReport = {
      id: `DAR_${Date.now()}`,
      classId: normClassId,
      date,
      totalStudents: totalStuds,
      presentCount: presCount,
      absentCount: absCount,
      absentees: allAbsentees,
      reportedBy: `${reporterName} (Tổng hợp từ Tổ)`,
      reportedAt: new Date().toISOString()
    };

    const filteredDaily = dailyAttendance.filter(da => !( (da.classId === classId || normalizeClassId(da.classId) === normClassId) && da.date === date));
    const updatedDaily = [classReport, ...filteredDaily];
    setDailyAttendance(updatedDaily);
    saveToStorage("unihub_daily_attendance", updatedDaily);
  };

  const sendGroupReminder = (classId: string, targetStudentIds: string[], message: string) => {
    if (!currentUser || !classId) return;
    const cleanClassId = classId.trim();
    if (!cleanClassId) return;
    const normClassId = normalizeClassId(cleanClassId);

    const userClass = students.find(s => s.id === currentUser.targetId || s.username === currentUser.username || s.email === currentUser.email)?.classId;
    const isAuthorized = currentUser.role === UserRole.ADMIN ||
      (currentUser.role === UserRole.ADVISER && currentUser.targetId && (currentUser.targetId === classId || normalizeClassId(currentUser.targetId) === normClassId)) ||
      (currentUser.role === UserRole.CLASS_MONITOR && (
        (currentUser.targetId && (currentUser.targetId === classId || normalizeClassId(currentUser.targetId) === normClassId)) ||
        (userClass && (userClass === classId || normalizeClassId(userClass) === normClassId))
      ));
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to send group reminder");
      return;
    }

    const cleanMessage = (message || "").trim();
    if (!cleanMessage) return;

    const classStudentIds = new Set(students.filter(s => s.classId === classId || normalizeClassId(s.classId) === normClassId).map(s => s.id));
    const validTargetIds = Array.from(new Set(targetStudentIds.filter(sid => classStudentIds.has(sid))));
    if (validTargetIds.length === 0) return;

    const newFeedbacks = validTargetIds.map(sid => ({
      id: `FB_REMIND_${sid}_${Date.now()}_${Math.random()}`,
      fromRole: currentUser.role,
      fromName: currentUser.name || "Ban Cán sự Lớp",
      toClassId: normClassId,
      studentId: sid,
      comment: cleanMessage,
      createdAt: new Date().toISOString().split("T")[0],
      resolved: false
    }));

    const updated = [...newFeedbacks, ...feedbacks];
    setFeedbacks(updated);
    saveToStorage("unihub_feedbacks", updated);
  };

  const importScheduleData = (slots: ScheduleSlot[]) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to import schedule data");
      return;
    }
    const validSlots = (slots || []).filter(s => s && typeof s.classId === "string" && s.classId.trim() && typeof s.subjectName === "string" && s.subjectName.trim()).map((s, idx) => ({
      ...s,
      classId: normalizeClassId(s.classId.trim()),
      subjectCode: (s.subjectCode || "").trim(),
      subjectName: (s.subjectName || "").trim(),
      credits: Math.max(1, Math.min(20, Number(s.credits) || 1)),
      dayOfWeek: Math.max(2, Math.min(8, Number(s.dayOfWeek) || 2)),
      periodStart: Math.max(1, Math.min(12, Number(s.periodStart) || 1)),
      periodEnd: Math.max(Math.max(1, Math.min(12, Number(s.periodStart) || 1)), Math.min(12, Number(s.periodEnd) || 1)),
      id: (s.id && String(s.id).trim()) ? String(s.id).trim() : `SCH_${normalizeClassId(s.classId.trim())}_${(s.subjectCode || "SUB").trim()}_${Math.max(2, Math.min(8, Number(s.dayOfWeek) || 2))}_${Math.max(1, Math.min(12, Number(s.periodStart) || 1))}_${idx}`
    }));
    if (db) {
      const validIds = new Set(validSlots.map(s => s.id));
      schedules.forEach(s => {
        if (s.id && !validIds.has(s.id)) {
          deleteDoc(doc(db, "schedules", s.id)).catch(() => {});
        }
      });
    }
    setSchedules(validSlots);
    saveToStorage("unihub_schedules", validSlots);
  };

  const deleteScheduleSlot = (id: string) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to delete schedule slot");
      return;
    }
    const cleanId = (id || "").trim();
    if (!cleanId) return;
    const updated = schedules.filter(s => s.id !== cleanId);
    setSchedules(updated);
    saveToStorage("unihub_schedules", updated);
    if (db) {
      deleteDoc(doc(db, "schedules", cleanId)).catch(e => console.error("Error deleting schedule doc from firestore:", e));
    }
  };

  const clearSchedules = () => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to clear schedules");
      return;
    }
    schedules.forEach(s => {
      if (db && s.id) deleteDoc(doc(db, "schedules", s.id)).catch(() => {});
    });
    if (db) {
      getDocs(collection(db, "schedules")).then(snap => {
        snap.forEach(d => deleteDoc(doc(db, "schedules", d.id)).catch(() => {}));
      }).catch(() => {});
    }
    setSchedules([]);
    saveToStorage("unihub_schedules", []);
  };

  const reportDailyAttendance = (
    classId: string, 
    date: string, 
    absentees: { studentId: string; studentName: string; type: "PHÉP" | "KHÔNG_PHÉP"; reason?: string }[], 
    reportedBy: string
  ) => {
    if (!currentUser) return;
    const cleanClassId = (classId || "").trim();
    if (!cleanClassId) return;
    const normClass = normalizeClassId(cleanClassId);
    const normTarget = normalizeClassId(currentUser.targetId);
    const userClass = students.find(s => s.id === currentUser.targetId || s.username === currentUser.username || s.email === currentUser.email)?.classId;
    const isAuthorized = currentUser.role === UserRole.ADMIN ||
      (currentUser.role === UserRole.CLASS_MONITOR && !currentUser.isGroupLeader && (
        currentUser.targetId === classId || normTarget === normClass || (userClass && (userClass === classId || normalizeClassId(userClass) === normClass))
      )) ||
      (currentUser.role === UserRole.ADVISER && (currentUser.targetId === classId || normTarget === normClass));
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to report daily attendance");
      return;
    }

    const classStudentIds = new Set(students.filter(s => s.classId === classId).map(s => s.id));
    students.filter(s => normalizeClassId(s.classId) === normClass).forEach(s => classStudentIds.add(s.id));
    const seenAbsentIds = new Set<string>();
    const sanitizedAbsentees = (absentees || []).filter(a => {
      if (!a.studentId || !classStudentIds.has(a.studentId) || seenAbsentIds.has(a.studentId)) return false;
      seenAbsentIds.add(a.studentId);
      return true;
    });

    const totalStuds = classStudentIds.size;
    const absCount = sanitizedAbsentees.length;
    const presCount = Math.max(0, totalStuds - absCount);

    const report: DailyAttendanceReport = {
      id: `DAR_${Date.now()}`,
      classId: normClass,
      date,
      totalStudents: totalStuds,
      presentCount: presCount,
      absentCount: absCount,
      absentees: sanitizedAbsentees,
      reportedBy,
      reportedAt: new Date().toISOString()
    };

    const filteredDaily = dailyAttendance.filter(da => !(normalizeClassId(da.classId) === normClass && da.date === date));
    const updated = [report, ...filteredDaily];
    setDailyAttendance(updated);
    saveToStorage("unihub_daily_attendance", updated);
  };

  const sendFeedback = (
    fromRole: UserRole, 
    fromName: string, 
    toClassId: string, 
    comment: string, 
    studentId?: string
  ) => {
    if (!currentUser) return;
    const isAuthorized = currentUser.role === UserRole.ADMIN ||
      currentUser.role === UserRole.FACULTY ||
      currentUser.role === UserRole.ADVISER ||
      (currentUser.role === UserRole.CLASS_MONITOR && !currentUser.isGroupLeader);
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to send feedback");
      return;
    }
    if (currentUser.role === UserRole.ADVISER || currentUser.role === UserRole.CLASS_MONITOR) {
      if (!toClassId || !currentUser.targetId || (currentUser.targetId !== toClassId && normalizeClassId(currentUser.targetId) !== normalizeClassId(toClassId))) {
        console.warn("Unauthorized attempt to send feedback to another class");
        return;
      }
    }
    if (currentUser.role === UserRole.FACULTY) {
      if (!currentUser.targetId) {
        console.warn("Unauthorized attempt by unassigned faculty to send feedback");
        return;
      }
      const isFacultyClass = students.some(s => (s.classId === toClassId || normalizeClassId(s.classId) === normalizeClassId(toClassId)) && s.facultyId === currentUser.targetId);
      if (!isFacultyClass) {
        console.warn("Unauthorized attempt by faculty to send feedback to another faculty's class");
        return;
      }
    }

    if (studentId) {
      const targetStudent = students.find(s => s.id === studentId);
      if (!targetStudent) {
        console.warn("Target student not found");
        return;
      }
      if (targetStudent && targetStudent.classId !== toClassId && normalizeClassId(targetStudent.classId) !== normalizeClassId(toClassId)) {
        console.warn("Target student does not belong to specified class");
        return;
      }
    }

    const cleanComment = (comment || "").trim();
    if (!cleanComment) return;

    const newFeedback: ScoreFeedback = {
      id: `FB_${Date.now()}`,
      fromRole: currentUser.role,
      fromName: currentUser.name || fromName,
      toClassId: normalizeClassId(toClassId),
      studentId,
      comment: cleanComment,
      createdAt: new Date().toISOString().split("T")[0],
      resolved: false
    };

    const updated = [newFeedback, ...feedbacks];
    setFeedbacks(updated);
    saveToStorage("unihub_feedbacks", updated);
  };

  const resolveFeedback = (feedbackId: string) => {
    if (!currentUser || !feedbackId) return;
    const cleanFeedbackId = feedbackId.trim();
    if (!cleanFeedbackId) return;
    const isAuthorized = currentUser.role === UserRole.ADMIN ||
      currentUser.role === UserRole.ADVISER ||
      (currentUser.role === UserRole.CLASS_MONITOR && !currentUser.isGroupLeader);
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to resolve feedback");
      return;
    }

    const targetFb = feedbacks.find(fb => fb.id === cleanFeedbackId);
    if (!targetFb) return;

    if (currentUser.role !== UserRole.ADMIN) {
      if (!currentUser.targetId) {
        console.warn("Unauthorized attempt by unassigned user to resolve feedback");
        return;
      }
      if (currentUser.targetId && targetFb.toClassId && targetFb.toClassId !== currentUser.targetId && normalizeClassId(targetFb.toClassId) !== normalizeClassId(currentUser.targetId)) {
        console.warn("Unauthorized attempt to resolve feedback for another class");
        return;
      }
    }

    const updated = feedbacks.map(fb => {
      if (fb.id === cleanFeedbackId) {
        return { ...fb, resolved: true };
      }
      return fb;
    });
    setFeedbacks(updated);
    saveToStorage("unihub_feedbacks", updated);
  };

  const sendSystemFeedback = async (category: string, title: string, content: string) => {
    if (!currentUser) return;
    const cleanCat = (category || "").trim();
    const cleanTitle = (title || "").trim().substring(0, 200);
    const cleanContent = (content || "").trim().substring(0, 5000);
    if (!cleanTitle || !cleanContent) return;

    const fbId = "SF_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7);
    const feedback: SystemFeedback = {
      id: fbId,
      userId: currentUser.id,
      userName: currentUser.name,
      userRole: currentUser.role,
      category: cleanCat,
      title: cleanTitle,
      content: cleanContent,
      createdAt: new Date().toISOString()
    };
    try {
      await setDoc(doc(db, "systemFeedbacks", fbId), feedback, { merge: true });
    } catch (err) {
      console.warn("Lỗi lưu systemFeedbacks Firestore:", err);
    }
    const updated = [feedback, ...systemFeedbacks];
    setSystemFeedbacks(updated);
    localStorage.setItem("unihub_system_feedbacks", JSON.stringify(updated));
  };

  const addSystemNotification = async (title: string, message: string, type: "info" | "warning" | "alert" = "info") => {
    if (!currentUser || currentUser.role !== UserRole.ADMIN) return;
    const id = `sysnotif_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const notif = { id, title: title.trim(), message: message.trim(), type, createdAt: new Date().toISOString(), createdBy: currentUser.name };
    try {
      await setDoc(doc(db, "systemNotifications", id), notif, { merge: true });
    } catch (err) {
      console.warn("Lỗi lưu systemNotifications:", err);
    }
    setSystemNotifications(prev => [notif, ...prev]);
  };

  const importGroupCriteria = (criteriaList: GroupEvaluationCriteria[]) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.FACULTY)) {
      console.warn("Unauthorized attempt to import group criteria");
      return;
    }
    setGroupCriteria(criteriaList);
    saveToStorage("unihub_group_criteria", criteriaList);
  };

  const approveFacultyScores = (classId: string, comment: string) => {
    if (!currentUser || !classId) return;
    const cleanClassId = classId.trim();
    if (!cleanClassId) return;
    const normClassId = normalizeClassId(cleanClassId);
    const isAuthorized = currentUser.role === UserRole.ADMIN ||
      (currentUser.role === UserRole.FACULTY && currentUser.targetId && (students.some(s => s.classId === classId && s.facultyId === currentUser.targetId) || students.some(s => normalizeClassId(s.classId) === normClassId && s.facultyId === currentUser.targetId)));
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to approve faculty scores");
      return;
    }

    const exists = classReviews.some(cr => cr.classId === classId || normalizeClassId(cr.classId) === normClassId);
    let updated: ClassReviewState[];
    if (exists) {
      updated = classReviews.map(cr => {
        if (cr.classId === classId || normalizeClassId(cr.classId) === normClassId) {
          return { 
            ...cr, 
            classId: normClassId,
            facultyApproved: true, 
            facultyApprovedAt: new Date().toISOString().split("T")[0], 
            facultyComment: comment 
          };
        }
        return cr;
      });
    } else {
      updated = [
        ...classReviews,
        { 
          classId: normClassId, 
          representativeApproved: true, 
          adviserApproved: true, 
          facultyApproved: true, 
          facultyApprovedAt: new Date().toISOString().split("T")[0], 
          facultyComment: comment 
        }
      ];
    }
    setClassReviews(updated);
    saveToStorage("unihub_class_reviews", updated);
  };

  const approveAdminScores = (classId: string, comment: string) => {
    if (!currentUser || currentUser.role !== UserRole.ADMIN || !classId) {
      console.warn("Unauthorized attempt to approve admin scores");
      return;
    }
    const cleanClassId = classId.trim();
    if (!cleanClassId) return;
    const normClassId = normalizeClassId(cleanClassId);

    const exists = classReviews.some(cr => cr.classId === classId || normalizeClassId(cr.classId) === normClassId);
    let updated: ClassReviewState[];
    if (exists) {
      updated = classReviews.map(cr => {
        if (cr.classId === classId || normalizeClassId(cr.classId) === normClassId) {
          return { 
            ...cr, 
            classId: normClassId,
            adminApproved: true, 
            adminApprovedAt: new Date().toISOString().split("T")[0],
            adminComment: comment 
          };
        }
        return cr;
      });
    } else {
      updated = [
        ...classReviews,
        { 
          classId: normClassId, 
          representativeApproved: true, 
          adviserApproved: true, 
          facultyApproved: true, 
          adminApproved: true, 
          adminApprovedAt: new Date().toISOString().split("T")[0], 
          adminComment: comment 
        }
      ];
    }
    setClassReviews(updated);
    saveToStorage("unihub_class_reviews", updated);

    const classStudentIds = students.filter(s => s.classId === classId || normalizeClassId(s.classId) === normClassId).map(s => s.id);
    const updatedResults = results.map(res => {
      if (classStudentIds.includes(res.studentId)) {
        return {
          ...res,
          status: "APPROVED_ADMIN" as const
        };
      }
      return res;
    });
    setResults(updatedResults);
    saveToStorage("unihub_results", updatedResults);
  };

  const createClubWithAccount = (club: Organization, account: UserAccount) => {
    if (!currentUser || currentUser.role !== UserRole.ADMIN) {
      console.warn("Unauthorized attempt to create club with account");
      return;
    }
    if (!club.id?.trim() || !club.name?.trim() || !account.username?.trim()) {
      console.warn("Invalid club or account details");
      return;
    }

    const normUsername = account.username.trim().toLowerCase();
    const existingUser = users.find(u => u.username.toLowerCase() === normUsername && u.id !== account.id);
    if (existingUser) {
      notifyToast(`Tên đăng nhập "${account.username}" đã tồn tại trên hệ thống! Vui lòng chọn tên đăng nhập khác.`);
      return;
    }

    const cleanClub = sanitizeForFirestore(club);
    const cleanAccount = sanitizeForFirestore({ ...account, targetId: club.id });

    setOrganizations(prev => {
      const exists = prev.some(o => o.id === cleanClub.id);
      const updated = exists ? prev.map(o => o.id === cleanClub.id ? { ...o, ...cleanClub } : o) : [...prev, cleanClub];
      localStorage.setItem("unihub_organizations", JSON.stringify(updated));
      return updated;
    });

    setUsers(prev => {
      const exists = prev.some(u => u.id === cleanAccount.id || (u.targetId && u.targetId.toLowerCase() === cleanClub.id.toLowerCase()));
      const updated = exists 
        ? prev.map(u => (u.id === cleanAccount.id || (u.targetId && u.targetId.toLowerCase() === cleanClub.id.toLowerCase())) ? { ...u, ...cleanAccount } : u) 
        : [...prev, cleanAccount];
      localStorage.setItem("unihub_users", JSON.stringify(updated));
      return updated;
    });

    setDoc(doc(db, "organizations", cleanClub.id), cleanClub, { merge: true }).catch(e => console.warn("Lỗi lưu club Firestore:", e));
    setDoc(doc(db, "users", cleanAccount.id), cleanAccount, { merge: true }).catch(e => console.warn("Lỗi lưu user liên kết Firestore:", e));
  };

  const updateClubAndAccount = (clubId: string, updatedClub: Partial<Organization>, updatedAccount: Partial<UserAccount>) => {
    if (!currentUser || currentUser.role !== UserRole.ADMIN) {
      console.warn("Unauthorized attempt to update club and account");
      return;
    }
    const cleanClub = sanitizeForFirestore(updatedClub);
    const cleanAccount = sanitizeForFirestore({ ...updatedAccount, targetId: clubId });

    setOrganizations(prev => {
      const updated = prev.map(o => o.id === clubId ? { ...o, ...cleanClub } : o);
      localStorage.setItem("unihub_organizations", JSON.stringify(updated));
      return updated;
    });

    const existingUser = users.find(u => isOrgRole(u.role) && (u.targetId === clubId || u.targetId?.toLowerCase() === clubId.toLowerCase() || u.username === cleanAccount.username));
    const userDocId = existingUser ? existingUser.id : (cleanAccount.id || `U_ORG_GEN_${clubId}`);

    setUsers(prev => {
      const updated = prev.map(u => {
        if (isOrgRole(u.role) && (u.targetId === clubId || u.targetId?.toLowerCase() === clubId.toLowerCase() || u.username === cleanAccount.username || u.id === userDocId)) {
          return { ...u, ...cleanAccount, targetId: clubId, id: userDocId };
        }
        return u;
      });
      localStorage.setItem("unihub_users", JSON.stringify(updated));
      return updated;
    });

    setDoc(doc(db, "organizations", clubId), cleanClub, { merge: true }).catch(e => console.warn("Lỗi cập nhật club Firestore:", e));
    setDoc(doc(db, "users", userDocId), { ...cleanAccount, targetId: clubId, id: userDocId }, { merge: true }).catch(e => console.warn("Lỗi cập nhật user Firestore:", e));
  };

  const deleteClubAndAccount = (clubId: string) => {
    if (!currentUser || currentUser.role !== UserRole.ADMIN || !clubId) {
      console.warn("Unauthorized attempt to delete club and account");
      return;
    }
    const clubIdClean = (clubId || "").trim().toLowerCase();
    if (!clubIdClean) return;
    const protectedOrgs = ["doantn", "hoisv", "doan_hoi"];
    if (protectedOrgs.includes(clubIdClean)) {
      notifyToast("Không thể xóa tổ chức Đoàn - Hội mặc định của Phân hiệu!");
      return;
    }
    const orgToDelete = organizations.find(o => o.id.toLowerCase() === clubIdClean);

    // 1. Remove organization from state, cache, and Firestore
    setOrganizations(prev => {
      const updated = prev.filter(o => o.id.toLowerCase() !== clubIdClean);
      localStorage.setItem("unihub_organizations", JSON.stringify(updated));
      return updated;
    });

    deleteDoc(doc(db, "organizations", clubId)).catch(e => console.warn("Lỗi xóa organization Firestore:", e));
    if (orgToDelete && orgToDelete.id !== clubId) {
      deleteDoc(doc(db, "organizations", orgToDelete.id)).catch(e => console.warn("Lỗi xóa organization Firestore:", e));
    }

    // 2. Find ALL associated user accounts matching targetId, username, email, or name
    const assocUsers = users.filter(u => {
      if (!isOrgRole(u.role)) return false;
      const targetMatch = u.targetId && u.targetId.trim().toLowerCase() === clubIdClean;
      const userMatch = u.username && u.username.toLowerCase().includes(clubIdClean);
      const emailMatch = u.email && u.email.toLowerCase().includes(clubIdClean);
      const nameMatch = orgToDelete && u.name && u.name.trim().toLowerCase() === orgToDelete.name.trim().toLowerCase();
      return targetMatch || userMatch || emailMatch || nameMatch;
    });

    const assocUserIds = assocUsers.map(u => u.id);

    // 3. Remove all associated user accounts from state, cache, and Firestore
    setUsers(prev => {
      const updated = prev.filter(u => !assocUserIds.includes(u.id));
      localStorage.setItem("unihub_users", JSON.stringify(updated));
      return updated;
    });

    assocUserIds.forEach(uId => {
      deleteDoc(doc(db, "users", uId)).catch(e => console.warn("Lỗi xóa user liên kết Firestore:", e));
    });

    // 4. Clean up club's activities and their attendances
    const clubActIds = activities.filter(a => a.orgId.toLowerCase() === clubIdClean).map(a => a.id);
    setActivities(prev => {
      const updated = prev.filter(a => a.orgId.toLowerCase() !== clubIdClean);
      localStorage.setItem("unihub_activities", JSON.stringify(updated));
      return updated;
    });
    setAttendance(prev => {
      const updated = prev.filter(att => !clubActIds.includes(att.activityId));
      localStorage.setItem("unihub_attendance", JSON.stringify(updated));
      return updated;
    });

    // 5. Clean up announcements
    setAnnouncements(prev => {
      const updated = prev.filter(ann => ann.orgId.toLowerCase() !== clubIdClean);
      localStorage.setItem("unihub_announcements", JSON.stringify(updated));
      return updated;
    });

    // 6. Clean up members
    setMembers(prev => {
      const updated = prev.filter(m => m.orgId.toLowerCase() !== clubIdClean);
      localStorage.setItem("unihub_members", JSON.stringify(updated));
      return updated;
    });
  };

  const createUserAccount = (account: UserAccount) => {
    if (!currentUser || currentUser.role !== UserRole.ADMIN) {
      console.warn("Unauthorized attempt to create user account");
      return;
    }
    if (!account.username?.trim()) return;
    const normUsername = account.username.trim().toLowerCase();
    const existingWithSameUsername = users.find(u => u.username.toLowerCase() === normUsername && u.id !== account.id);
    if (existingWithSameUsername) {
      notifyToast(`Tên đăng nhập "${account.username}" đã tồn tại trên hệ thống! Vui lòng chọn tên đăng nhập khác.`);
      return;
    }
    const safeAccount = { ...account };
    if (safeAccount.targetId && (safeAccount.role === UserRole.CLASS_MONITOR || safeAccount.role === UserRole.ADVISER)) {
      safeAccount.targetId = normalizeClassId(safeAccount.targetId);
    }
    const clean = sanitizeForFirestore(safeAccount);
    setUsers(prev => {
      const exists = prev.some(u => u.id === clean.id);
      const updated = exists ? prev.map(u => u.id === clean.id ? { ...u, ...clean } : u) : [...prev, clean];
      localStorage.setItem("unihub_users", JSON.stringify(updated));
      return updated;
    });
    setDoc(doc(db, "users", clean.id), clean, { merge: true }).catch(e => console.warn("Lỗi lưu user Firestore:", e));
  };

  const updateUserAccount = (userId: string, updatedAccount: Partial<UserAccount>) => {
    if (!currentUser) return;
    if (!userId || !userId.trim()) return;
    const existingTarget = users.find(u => u.id === userId);
    if (!existingTarget) return;
    if (currentUser.role !== UserRole.ADMIN && currentUser.id !== userId) {
      console.warn("Unauthorized attempt to update user account");
      return;
    }
    const safeAccount = { ...updatedAccount };
    if (safeAccount.username) {
      const normUsername = safeAccount.username.trim().toLowerCase();
      const existingWithSameUsername = users.find(u => u.username.toLowerCase() === normUsername && u.id !== userId);
      if (existingWithSameUsername) {
        notifyToast(`Tên đăng nhập "${safeAccount.username}" đã tồn tại trên hệ thống! Vui lòng chọn tên đăng nhập khác.`);
        return;
      }
    }
    if (safeAccount.targetId && (safeAccount.role === UserRole.CLASS_MONITOR || safeAccount.role === UserRole.ADVISER || (!safeAccount.role && (existingTarget.role === UserRole.CLASS_MONITOR || existingTarget.role === UserRole.ADVISER)))) {
      safeAccount.targetId = normalizeClassId(safeAccount.targetId);
    }
    if (currentUser.role !== UserRole.ADMIN) {
      delete safeAccount.role;
      delete safeAccount.targetId;
      delete safeAccount.isGroupLeader;
      delete safeAccount.groupInCharge;
      delete safeAccount.monitorTitle;
      delete (safeAccount as any).id;
      delete (safeAccount as any).username;
    } else {
      if (userId === currentUser.id && safeAccount.role && safeAccount.role !== UserRole.ADMIN) {
        notifyToast("Không thể tự hạ quyền tài khoản quản trị viên đang đăng nhập!");
        return;
      }
      const targetUser = users.find(u => u.id === userId);
      if (targetUser?.username === "admin" && safeAccount.role && safeAccount.role !== UserRole.ADMIN) {
        notifyToast("Không thể thay đổi vai trò của tài khoản quản trị viên hệ thống mặc định!");
        return;
      }
      const otherRootAdmins = ["cthssv@phhg.edu.vn", "cthssv@hg.edu.vn", "pcthssv@hg.edu.vn", "admin@phhg.edu.vn", "superadmin"];
      if (targetUser && otherRootAdmins.includes(targetUser.username.toLowerCase()) && safeAccount.role && safeAccount.role !== UserRole.ADMIN) {
        notifyToast("Không thể thay đổi vai trò của tài khoản quản trị viên hệ thống mặc định!");
        return;
      }
    }

    const clean = sanitizeForFirestore(safeAccount);
    setUsers(prev => {
      const updated = prev.map(u => u.id === userId ? { ...u, ...clean } : u);
      localStorage.setItem("unihub_users", JSON.stringify(updated));
      return updated;
    });
    setDoc(doc(db, "users", userId), clean, { merge: true }).catch(e => console.warn("Lỗi cập nhật user Firestore:", e));
  };

  const deleteUserAccount = (userId: string) => {
    if (!currentUser || currentUser.role !== UserRole.ADMIN) {
      console.warn("Unauthorized attempt to delete user account");
      return;
    }
    if (!userId || !userId.trim()) return;
    if (userId === currentUser.id) {
      notifyToast("Không thể tự xóa tài khoản quản trị viên đang đăng nhập!");
      return;
    }
    const userToDelete = users.find(u => u.id === userId);
    if (!userToDelete) return;
    if (userToDelete?.username === "admin") {
      notifyToast("Không thể xóa tài khoản quản trị viên hệ thống mặc định!");
      return;
    }
    const otherRootAdmins = ["cthssv@phhg.edu.vn", "cthssv@hg.edu.vn", "pcthssv@hg.edu.vn", "admin@phhg.edu.vn", "superadmin"];
    if (userToDelete && otherRootAdmins.includes(userToDelete.username.toLowerCase())) {
      notifyToast("Không thể xóa tài khoản quản trị viên hệ thống mặc định!");
      return;
    }
    setUsers(prev => {
      const updated = prev.filter(u => u.id !== userId);
      localStorage.setItem("unihub_users", JSON.stringify(updated));
      return updated;
    });
    deleteDoc(doc(db, "users", userId)).catch(e => console.warn("Lỗi xóa user Firestore:", e));

    if (userToDelete && isOrgRole(userToDelete.role) && userToDelete.targetId) {
      const orgId = userToDelete.targetId.toLowerCase();
      setOrganizations(prev => {
        const updated = prev.filter(o => o.id.toLowerCase() !== orgId);
        localStorage.setItem("unihub_organizations", JSON.stringify(updated));
        return updated;
      });
      deleteDoc(doc(db, "organizations", userToDelete.targetId)).catch(e => console.warn("Lỗi xóa organization liên kết Firestore:", e));

      const orgActIds = activities.filter(a => a.orgId.toLowerCase() === orgId).map(a => a.id);
      setActivities(prev => {
        const updated = prev.filter(a => a.orgId.toLowerCase() !== orgId);
        localStorage.setItem("unihub_activities", JSON.stringify(updated));
        return updated;
      });
      setAttendance(prev => {
        const updated = prev.filter(att => !orgActIds.includes(att.activityId));
        localStorage.setItem("unihub_attendance", JSON.stringify(updated));
        return updated;
      });
      setAnnouncements(prev => {
        const updated = prev.filter(ann => ann.orgId.toLowerCase() !== orgId);
        localStorage.setItem("unihub_announcements", JSON.stringify(updated));
        return updated;
      });
      setMembers(prev => {
        const updated = prev.filter(m => m.orgId.toLowerCase() !== orgId);
        localStorage.setItem("unihub_members", JSON.stringify(updated));
        return updated;
      });
    }

    if (userToDelete && userToDelete.role === UserRole.TEACHER) {
      teacherAssignments.filter(ta => ta.teacherId === userId || ta.teacherId === userToDelete.username || ta.teacherName === userToDelete.name).forEach(ta => {
        if (db && ta.id) deleteDoc(doc(db, "teacherAssignments", ta.id)).catch(() => {});
      });
      setTeacherAssignments(prev => {
        const updated = prev.filter(ta => ta.teacherId !== userId && ta.teacherId !== userToDelete.username);
        saveToStorage("unihub_teacher_assignments", updated);
        return updated;
      });
      setSchedules(prev => {
        const updated = prev.map(sch => (sch.teacherId === userId || sch.teacherId === userToDelete.username) ? { ...sch, teacherId: "" } : sch);
        saveToStorage("unihub_schedules", updated);
        return updated;
      });
    }

    if (userToDelete && (userToDelete.role === UserRole.STUDENT || userToDelete.role === UserRole.CLASS_MONITOR)) {
      const studentIdToDelete = userToDelete.targetId;
      if (studentIdToDelete) {
        setGradeAppeals(prev => {
          const updated = prev.filter(ga => ga.studentId !== studentIdToDelete);
          localStorage.setItem("unihub_grade_appeals", JSON.stringify(updated));
          return updated;
        });
      }
    }
  };

  const normalizeAllAccounts = () => {
    if (!currentUser || currentUser.role !== UserRole.ADMIN) {
      console.warn("Unauthorized attempt to normalize accounts");
      return;
    }
    const updated = users.map(normalizeUserAccount);
    setUsers(updated);
    try {
      localStorage.setItem("unihub_users", JSON.stringify(updated));
      localStorage.setItem("unihub_users_backup", JSON.stringify(updated));
    } catch {}
    updated.forEach(u => {
      setDoc(doc(db, "users", u.id), sanitizeForFirestore(u), { merge: true }).catch(() => {});
    });
    if (currentUser) {
      const updatedCurrent = normalizeUserAccount(currentUser);
      setCurrentUser(updatedCurrent);
      try {
        localStorage.setItem("unihub_current_user", JSON.stringify(updatedCurrent));
      } catch {}
    }
  };

  const importNewClassesExcel = (studentsToImport: Student[], usersToImport: UserAccount[]) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to import new classes");
      return;
    }
    const combinedStudents = [...students];
    const newClassNames = new Set<string>();

    studentsToImport.forEach(newStud => {
      const cleanId = (newStud.id || "").trim();
      if (!cleanId) return;
      const cleanName = (newStud.name || "").trim();
      if (!cleanName) return;
      const normClass = normalizeClassId(newStud.classId);
      if (normClass) newClassNames.add(normClass);
      const cleanStud: Student = { 
        ...newStud, 
        id: cleanId, 
        name: cleanName,
        classId: normClass
      };
      const existingIdx = combinedStudents.findIndex(s => s.id === cleanId);
      if (existingIdx !== -1) {
        combinedStudents[existingIdx] = { ...combinedStudents[existingIdx], ...cleanStud };
      } else {
        combinedStudents.push(cleanStud);
      }
    });

    const combinedUsers = [...users];
    usersToImport.forEach(newUser => {
      const cleanUsername = (newUser.username || "").trim();
      if (!cleanUsername) return;
      // Security: clamp role to STUDENT or CLASS_MONITOR; never allow importing administrative accounts
      const safeRole = (newUser.role === UserRole.CLASS_MONITOR) ? UserRole.CLASS_MONITOR : UserRole.STUDENT;
      const cleanUser: UserAccount = {
        ...newUser,
        username: cleanUsername,
        targetId: normalizeClassId(newUser.targetId),
        role: safeRole
      };

      const existingIdx = combinedUsers.findIndex(u => 
        (u.username && cleanUser.username && u.username.toLowerCase() === cleanUser.username.toLowerCase()) || 
        (u.email && cleanUser.email && u.email.toLowerCase() === cleanUser.email.toLowerCase())
      );
      if (existingIdx !== -1) {
        const existing = combinedUsers[existingIdx];
        // Protect privileged roles and organizational accounts from being hijacked or modified by class Excel import
        if (existing.role !== UserRole.STUDENT && existing.role !== UserRole.CLASS_MONITOR) {
          console.warn(`Skipping overwrite of privileged/organizational account: ${existing.username}`);
          return;
        }
        combinedUsers[existingIdx] = { ...existing, ...cleanUser, role: safeRole };
      } else {
        combinedUsers.push(cleanUser);
      }
    });

    if (newClassNames.size > 0) {
      setCustomClasses(prev => {
        const existingNorm = new Set(prev.map(c => normalizeClassId(c)));
        const toAdd = Array.from(newClassNames).filter(c => !existingNorm.has(c));
        if (toAdd.length === 0) return prev;
        const updated = [...prev, ...toAdd];
        saveToStorage("unihub_custom_classes", updated);
        return updated;
      });
    }

    setStudents(combinedStudents);
    setUsers(combinedUsers);
    saveToStorage("unihub_students", combinedStudents);
    saveToStorage("unihub_users", combinedUsers);
  };

  const addNewClass = (className: string) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to add class");
      return;
    }
    if (!className.trim()) return;
    const normalized = normalizeClassId(className.trim());
    if (!customClasses.some(c => normalizeClassId(c) === normalized)) {
      const updated = [...customClasses, normalized];
      setCustomClasses(updated);
      saveToStorage("unihub_custom_classes", updated);
    }
  };

  const renameClass = (oldClassId: string, newClassId: string) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to rename class");
      return;
    }
    if (!oldClassId.trim() || !newClassId.trim()) return;
    const oldNorm = normalizeClassId(oldClassId);
    const newNorm = normalizeClassId(newClassId);
    if (oldNorm === newNorm) return;

    const updatedCustom = customClasses.map(c => normalizeClassId(c) === oldNorm ? newNorm : c);
    if (!updatedCustom.includes(newNorm)) updatedCustom.push(newNorm);
    setCustomClasses(updatedCustom);
    saveToStorage("unihub_custom_classes", updatedCustom);

    const updatedStudents = students.map(s => normalizeClassId(s.classId) === oldNorm ? { ...s, classId: newNorm } : s);
    setStudents(updatedStudents);
    saveToStorage("unihub_students", updatedStudents);

    const updatedSchedules = schedules.map(sch => normalizeClassId(sch.classId) === oldNorm ? { ...sch, classId: newNorm, className: newNorm } : sch);
    setSchedules(updatedSchedules);
    saveToStorage("unihub_schedules", updatedSchedules);

    const updatedAssignments = teacherAssignments.map(ta => normalizeClassId(ta.classId) === oldNorm ? { ...ta, classId: newNorm } : ta);
    setTeacherAssignments(updatedAssignments);
    saveToStorage("unihub_teacher_assignments", updatedAssignments);

    const updatedGradeSheets = subjectGradeSheets.map(sg => normalizeClassId(sg.classId) === oldNorm ? { ...sg, classId: newNorm } : sg);
    setSubjectGradeSheets(updatedGradeSheets);
    saveToStorage("unihub_subject_grade_sheets", updatedGradeSheets);

    const updatedUsers = users.map(u => {
      if ((u.role === UserRole.CLASS_MONITOR || u.role === UserRole.ADVISER) && normalizeClassId(u.targetId) === oldNorm) {
        return { ...u, targetId: newNorm };
      }
      return u;
    });
    setUsers(updatedUsers);
    localStorage.setItem("unihub_users", JSON.stringify(updatedUsers));

    const updatedClassReviews = classReviews.map(cr => normalizeClassId(cr.classId) === oldNorm ? { ...cr, classId: newNorm } : cr);
    setClassReviews(updatedClassReviews);
    saveToStorage("unihub_class_reviews", updatedClassReviews);

    const updatedDailyAttendance = dailyAttendance.map(da => normalizeClassId(da.classId) === oldNorm ? { ...da, classId: newNorm } : da);
    setDailyAttendance(updatedDailyAttendance);
    saveToStorage("unihub_daily_attendance", updatedDailyAttendance);

    const updatedGroupAttendances = groupAttendances.map(ga => normalizeClassId(ga.classId) === oldNorm ? { ...ga, classId: newNorm } : ga);
    setGroupAttendances(updatedGroupAttendances);
    saveToStorage("unihub_group_attendances", updatedGroupAttendances);

    const updatedEvidence = evidence.map(ev => normalizeClassId(ev.classId) === oldNorm ? { ...ev, classId: newNorm } : ev);
    setEvidence(updatedEvidence);
    saveToStorage("unihub_evidence", updatedEvidence);

    const updatedFeedbacks = feedbacks.map(fb => normalizeClassId(fb.toClassId) === oldNorm ? { ...fb, toClassId: newNorm } : fb);
    setFeedbacks(updatedFeedbacks);
    saveToStorage("unihub_feedbacks", updatedFeedbacks);

    const updatedUnlockRequests = unlockRequests.map(ur => normalizeClassId(ur.classId) === oldNorm ? { ...ur, classId: newNorm } : ur);
    setUnlockRequests(updatedUnlockRequests);
    localStorage.setItem("unihub_unlock_requests", JSON.stringify(updatedUnlockRequests));

    const updatedGradeAppeals = gradeAppeals.map(ga => normalizeClassId(ga.classId) === oldNorm ? { ...ga, classId: newNorm } : ga);
    setGradeAppeals(updatedGradeAppeals);
    localStorage.setItem("unihub_grade_appeals", JSON.stringify(updatedGradeAppeals));

    const updatedResults = results.map(r => normalizeClassId(r.classId) === oldNorm ? { ...r, classId: newNorm } : r);
    setResults(updatedResults);
    saveToStorage("unihub_results", updatedResults);

    const updatedMembers = members.map(m => normalizeClassId(m.classId) === oldNorm ? { ...m, classId: newNorm } : m);
    setMembers(updatedMembers);
    saveToStorage("unihub_members", updatedMembers);
  };

  const deleteClass = (classId: string) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to delete class");
      return;
    }
    if (!classId.trim()) return;
    const norm = normalizeClassId(classId);

    // Đóng gói dữ liệu vào Thùng rác ngầm (hạn 7 ngày)
    const classStudents = students.filter(s => normalizeClassId(s.classId) === norm);
    const deletedStudentIds = new Set(classStudents.map(s => s.id));
    const classUsers = users.filter(u => u.role === UserRole.STUDENT && deletedStudentIds.has(u.targetId));
    const classResults = results.filter(r => deletedStudentIds.has(r.studentId));
    const classSchedules = schedules.filter(sch => normalizeClassId(sch.classId) === norm);
    const classTeacherAssignments = teacherAssignments.filter(ta => normalizeClassId(ta.classId) === norm);
    const classGradeSheets = subjectGradeSheets.filter(sg => normalizeClassId(sg.classId) === norm);
    const classReviewsList = classReviews.filter(cr => normalizeClassId(cr.classId) === norm);
    const classDailyAtt = dailyAttendance.filter(da => normalizeClassId(da.classId) === norm);
    const classGroupAtt = groupAttendances.filter(ga => normalizeClassId(ga.classId) === norm);
    const classFeedbacks = feedbacks.filter(fb => normalizeClassId(fb.toClassId) === norm);
    const classUnlockReqs = unlockRequests.filter(ur => normalizeClassId(ur.classId) === norm);
    const classGradeAppeals = gradeAppeals.filter(ga => normalizeClassId(ga.classId) === norm);
    const classEvidence = evidence.filter(ev => normalizeClassId(ev.classId) === norm || deletedStudentIds.has(ev.studentId));
    const classMembers = members.filter(m => deletedStudentIds.has(m.studentId) || normalizeClassId(m.classId) === norm);
    const classAttendance = attendance.filter(a => deletedStudentIds.has(a.studentId));
    const isCustom = customClasses.some(c => normalizeClassId(c) === norm);

    const recycleItem: RecycleBinItem = {
      id: `CLASS_${norm}`,
      type: "CLASS",
      name: norm,
      deletedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      deletedBy: currentUser.email || currentUser.username || "daotao@phhg.edu.vn",
      itemCount: classStudents.length,
      data: {
        students: classStudents,
        users: classUsers,
        results: classResults,
        schedules: classSchedules,
        teacherAssignments: classTeacherAssignments,
        subjectGradeSheets: classGradeSheets,
        classReviews: classReviewsList,
        dailyAttendance: classDailyAtt,
        groupAttendances: classGroupAtt,
        feedbacks: classFeedbacks,
        unlockRequests: classUnlockReqs,
        gradeAppeals: classGradeAppeals,
        evidence: classEvidence,
        members: classMembers,
        attendance: classAttendance,
        isCustomClass: isCustom
      }
    };

    if (db) {
      setDoc(doc(db, "recycleBin", `CLASS_${norm}`), recycleItem, { merge: true }).catch(err => {
        console.warn("Failed to archive class to recycleBin:", err);
      });
    }
    setRecycleBin(prev => {
      const next = [recycleItem, ...prev.filter(i => i.id !== `CLASS_${norm}`)];
      localStorage.setItem("unihub_recycle_bin", JSON.stringify(next));
      return next;
    });

    const updatedCustom = customClasses.filter(c => normalizeClassId(c) !== norm);
    setCustomClasses(updatedCustom);
    saveToStorage("unihub_custom_classes", updatedCustom);

    students.filter(s => normalizeClassId(s.classId) === norm).forEach(s => {
      if (db && s.id) deleteDoc(doc(db, "students", s.id)).catch(() => {});
    });
    users.filter(u => u.role === UserRole.STUDENT && deletedStudentIds.has(u.targetId)).forEach(u => {
      if (db && u.id) deleteDoc(doc(db, "users", u.id)).catch(() => {});
    });
    results.filter(r => deletedStudentIds.has(r.studentId)).forEach(r => {
      if (db) {
        deleteDoc(doc(db, "results", `${r.studentId}_${r.periodId}`)).catch(() => {});
      }
    });
    try {
      const c = localStorage.getItem("unihub_deleted_classes");
      const currentDeleted: string[] = c ? JSON.parse(c) : [];
      const nextDeleted = Array.from(new Set([...currentDeleted, norm]));
      localStorage.setItem("unihub_deleted_classes", JSON.stringify(nextDeleted));
      if (db) {
        setDoc(doc(db, "settings", "deletedClasses"), {
          classes: nextDeleted,
          updatedAt: serverTimestamp()
        }, { merge: true }).catch(() => {});
      }
    } catch {}
    const updatedStudents = students.filter(s => normalizeClassId(s.classId) !== norm);
    setStudents(updatedStudents);
    saveToStorage("unihub_students", updatedStudents);

    const updatedResults = results.filter(r => !deletedStudentIds.has(r.studentId));
    setResults(updatedResults);
    saveToStorage("unihub_results", updatedResults);

    schedules.filter(sch => normalizeClassId(sch.classId) === norm).forEach(sch => {
      if (db && sch.id) deleteDoc(doc(db, "schedules", sch.id)).catch(() => {});
    });
    const updatedSchedules = schedules.filter(sch => normalizeClassId(sch.classId) !== norm);
    setSchedules(updatedSchedules);
    saveToStorage("unihub_schedules", updatedSchedules);

    teacherAssignments.filter(ta => normalizeClassId(ta.classId) === norm).forEach(ta => {
      if (db && ta.id) deleteDoc(doc(db, "teacherAssignments", ta.id)).catch(() => {});
    });
    const updatedAssignments = teacherAssignments.filter(ta => normalizeClassId(ta.classId) !== norm);
    setTeacherAssignments(updatedAssignments);
    saveToStorage("unihub_teacher_assignments", updatedAssignments);

    const updatedGradeSheets = subjectGradeSheets.filter(sg => normalizeClassId(sg.classId) !== norm);
    setSubjectGradeSheets(updatedGradeSheets);
    saveToStorage("unihub_subject_grade_sheets", updatedGradeSheets);

    const updatedUsers = users.filter(u => {
      if (u.role === UserRole.STUDENT && deletedStudentIds.has(u.targetId)) {
        return false;
      }
      return true;
    }).map(u => {
      if ((u.role === UserRole.CLASS_MONITOR || u.role === UserRole.ADVISER) && normalizeClassId(u.targetId) === norm) {
        return { ...u, targetId: "" };
      }
      return u;
    });
    setUsers(updatedUsers);
    saveToStorage("unihub_users", updatedUsers);

    const updatedClassReviews = classReviews.filter(cr => normalizeClassId(cr.classId) !== norm);
    setClassReviews(updatedClassReviews);
    saveToStorage("unihub_class_reviews", updatedClassReviews);

    const updatedDailyAttendance = dailyAttendance.filter(da => normalizeClassId(da.classId) !== norm);
    setDailyAttendance(updatedDailyAttendance);
    saveToStorage("unihub_daily_attendance", updatedDailyAttendance);

    const updatedGroupAttendances = groupAttendances.filter(ga => normalizeClassId(ga.classId) !== norm);
    setGroupAttendances(updatedGroupAttendances);
    saveToStorage("unihub_group_attendances", updatedGroupAttendances);

    const updatedFeedbacks = feedbacks.filter(fb => normalizeClassId(fb.toClassId) !== norm);
    setFeedbacks(updatedFeedbacks);
    saveToStorage("unihub_feedbacks", updatedFeedbacks);

    const updatedUnlockRequests = unlockRequests.filter(ur => normalizeClassId(ur.classId) !== norm);
    setUnlockRequests(updatedUnlockRequests);
    saveToStorage("unihub_unlock_requests", updatedUnlockRequests);

    const updatedGradeAppeals = gradeAppeals.filter(ga => normalizeClassId(ga.classId) !== norm);
    setGradeAppeals(updatedGradeAppeals);
    saveToStorage("unihub_grade_appeals", updatedGradeAppeals);

    const updatedEvidence = evidence.filter(ev => normalizeClassId(ev.classId) !== norm && !deletedStudentIds.has(ev.studentId));
    setEvidence(updatedEvidence);
    saveToStorage("unihub_evidence", updatedEvidence);

    const updatedMembers = members.filter(m => !deletedStudentIds.has(m.studentId) && normalizeClassId(m.classId) !== norm);
    setMembers(updatedMembers);
    saveToStorage("unihub_members", updatedMembers);

    const updatedAttendance = attendance.filter(a => !deletedStudentIds.has(a.studentId));
    setAttendance(updatedAttendance);
    saveToStorage("unihub_attendance", updatedAttendance);
  };

  const restoreClassFromRecycleBin = async (classId: string) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to restore class");
      return;
    }
    const norm = normalizeClassId(classId);
    const item = recycleBin.find(i => i.id === `CLASS_${norm}` || normalizeClassId(i.name) === norm);
    if (!item) {
      console.warn(`Class ${norm} not found in recycle bin`);
      return;
    }

    const { data } = item;

    if (data.students && data.students.length > 0) {
      setStudents(prev => {
        const next = [...prev.filter(s => normalizeClassId(s.classId) !== norm), ...data.students];
        saveToStorage("unihub_students", next);
        return next;
      });
      if (db) {
        data.students.forEach(s => {
          if (s.id) setDoc(doc(db, "students", s.id), s, { merge: true }).catch(() => {});
        });
      }
    }

    if (data.users && data.users.length > 0) {
      setUsers(prev => {
        const next = [...prev.filter(u => !(u.role === UserRole.STUDENT && normalizeClassId(u.targetId) === norm)), ...data.users];
        saveToStorage("unihub_users", next);
        return next;
      });
      if (db) {
        data.users.forEach(u => {
          if (u.id) setDoc(doc(db, "users", u.id), u, { merge: true }).catch(() => {});
        });
      }
    }

    if (data.results && data.results.length > 0) {
      setResults(prev => {
        const next = [...prev.filter(r => normalizeClassId(r.classId) !== norm), ...data.results];
        saveToStorage("unihub_results", next);
        return next;
      });
      if (db) {
        data.results.forEach(r => {
          const rid = `${r.studentId}_${r.periodId}`;
          setDoc(doc(db, "results", rid), r, { merge: true }).catch(() => {});
        });
      }
    }

    if (data.schedules && data.schedules.length > 0) {
      setSchedules(prev => {
        const next = [...prev.filter(s => normalizeClassId(s.classId) !== norm), ...data.schedules];
        saveToStorage("unihub_schedules", next);
        return next;
      });
      if (db) {
        data.schedules.forEach(sch => {
          if (sch.id) setDoc(doc(db, "schedules", sch.id), sch, { merge: true }).catch(() => {});
        });
      }
    }

    if (data.teacherAssignments && data.teacherAssignments.length > 0) {
      setTeacherAssignments(prev => {
        const next = [...prev.filter(ta => normalizeClassId(ta.classId) !== norm), ...data.teacherAssignments];
        saveToStorage("unihub_teacher_assignments", next);
        return next;
      });
      if (db) {
        data.teacherAssignments.forEach(ta => {
          if (ta.id) setDoc(doc(db, "teacherAssignments", ta.id), ta, { merge: true }).catch(() => {});
        });
      }
    }

    if (data.isCustomClass) {
      setCustomClasses(prev => {
        const next = Array.from(new Set([...prev, norm]));
        saveToStorage("unihub_custom_classes", next);
        return next;
      });
    }

    try {
      const c = localStorage.getItem("unihub_deleted_classes");
      const currentDeleted: string[] = c ? JSON.parse(c) : [];
      const nextDeleted = currentDeleted.filter(d => normalizeClassId(d) !== norm);
      localStorage.setItem("unihub_deleted_classes", JSON.stringify(nextDeleted));
      if (db) {
        await setDoc(doc(db, "settings", "deletedClasses"), {
          classes: nextDeleted,
          updatedAt: serverTimestamp()
        }, { merge: true });
      }
    } catch {}

    if (db) {
      await deleteDoc(doc(db, "recycleBin", `CLASS_${norm}`)).catch(() => {});
    }
    setRecycleBin(prev => {
      const next = prev.filter(i => i.id !== `CLASS_${norm}` && normalizeClassId(i.name) !== norm);
      localStorage.setItem("unihub_recycle_bin", JSON.stringify(next));
      return next;
    });
  };

  const purgeClassPermanently = async (classId: string) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to purge class");
      return;
    }
    const norm = normalizeClassId(classId);
    if (db) {
      await deleteDoc(doc(db, "recycleBin", `CLASS_${norm}`)).catch(() => {});
    }
    setRecycleBin(prev => {
      const next = prev.filter(i => i.id !== `CLASS_${norm}` && normalizeClassId(i.name) !== norm);
      localStorage.setItem("unihub_recycle_bin", JSON.stringify(next));
      return next;
    });
  };

  const syncFreshFromCloud = async () => {
    try {
      console.log("Bắt đầu đồng bộ làm mới dữ liệu từ Cloud...");
      let serverDeleted: string[] = [];
      try {
        const delSnap = await getDoc(doc(db, "settings", "deletedClasses"));
        if (delSnap.exists()) {
          const data = delSnap.data();
          if (Array.isArray(data?.classes)) {
            serverDeleted = data.classes.map((c: string) => normalizeClassId(c));
            localStorage.setItem("unihub_deleted_classes", JSON.stringify(serverDeleted));
          }
        }
      } catch {}

      await loadFromFirestore();

      try {
        const schedSnap = await getDocs(collection(db, "schedules"));
        if (!schedSnap.empty) {
          const freshSlots: ScheduleSlot[] = [];
          schedSnap.forEach(d => {
            const s = { ...d.data(), id: d.id } as ScheduleSlot;
            if (!serverDeleted.includes(normalizeClassId(s.classId))) {
              freshSlots.push(s);
            }
          });
          setSchedules(freshSlots);
          localStorage.setItem("unihub_schedules", JSON.stringify(freshSlots));
        }
      } catch {}

      try {
        const ccSnap = await getDoc(doc(db, "settings", "customClasses"));
        if (ccSnap.exists()) {
          const data = ccSnap.data();
          if (Array.isArray(data?.classes)) {
            const freshCustom = data.classes.filter((c: string) => !serverDeleted.includes(normalizeClassId(c)));
            setCustomClasses(freshCustom);
            localStorage.setItem("unihub_custom_classes", JSON.stringify(freshCustom));
          }
        }
      } catch {}
      console.log("Hoàn tất đồng bộ làm mới dữ liệu từ Cloud.");
    } catch (err) {
      console.warn("Lỗi đồng bộ dữ liệu Cloud:", err);
    }
  };

  const bulkApproveScores = (classId: string, studentIds: string[], role: UserRole) => {
    if (!currentUser || !classId) return;
    const normTarget = normalizeClassId(currentUser.targetId);
    const normClass = normalizeClassId(classId);
    const isAuthorized = currentUser.role === UserRole.ADMIN ||
      (currentUser.role === UserRole.CLASS_MONITOR && !currentUser.isGroupLeader && (currentUser.targetId === classId || normTarget === normClass)) ||
      (currentUser.role === UserRole.ADVISER && (currentUser.targetId === classId || normTarget === normClass));
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to bulk approve scores");
      return;
    }

    const effectiveRole = currentUser.role === UserRole.ADMIN ? role : currentUser.role;
    const classStudentIds = students.filter(s => s.classId === classId || normalizeClassId(s.classId) === normClass).map(s => s.id);
    const validStudentIds = studentIds.filter(sid => classStudentIds.includes(sid));

    const updatedResults = results.map(res => {
      if (validStudentIds.includes(res.studentId)) {
        let newStatus = res.status;
        if (effectiveRole === UserRole.CLASS_MONITOR) {
          newStatus = "APPROVED_CLASS" as const;
        } else if (effectiveRole === UserRole.ADVISER) {
          newStatus = "APPROVED_ADVISER" as const;
        }
        return { ...res, status: newStatus };
      }
      return res;
    });
    setResults(updatedResults);
    saveToStorage("unihub_results", updatedResults);
  };

  const adjustStudentScoreSpecific = (studentId: string, category: string, points: number, reason: string) => {
    if (!currentUser) return;
    if (isNaN(points) || !isFinite(points)) return;
    const safePoints = Math.max(-30, Math.min(30, points));
    const cleanReason = (reason || "").trim();
    const cleanCategory = (category || "").trim();
    if (!cleanReason || !cleanCategory) {
      console.warn("Reason and category are required for score adjustment");
      return;
    }
    const targetStudent = students.find(s => s.id === studentId);
    if (!targetStudent) return;
    const normTarget = normalizeClassId(currentUser.targetId);
    const normClass = normalizeClassId(targetStudent.classId);
    const isAuthorized = currentUser.role === UserRole.ADMIN ||
      (currentUser.role === UserRole.CLASS_MONITOR && !currentUser.isGroupLeader && (currentUser.targetId === targetStudent.classId || normTarget === normClass)) ||
      (currentUser.role === UserRole.ADVISER && (currentUser.targetId === targetStudent.classId || normTarget === normClass));
    if (!isAuthorized) {
      console.warn("Unauthorized attempt to adjust score");
      return;
    }
    const updatedResults = results.map(res => {
      if (res.studentId === studentId && (!period?.id || res.periodId === period.id)) {
        let studyPoints = res.studyPoints;
        let violationPoints = res.violationPoints;
        let extracurricularPoints = res.extracurricularPoints;
        let communityPoints = res.communityPoints;
        let achievementPoints = res.achievementPoints;

        if (category.toLowerCase().includes("học tập") || category.includes("TC1")) studyPoints = Math.min(20, Math.max(0, studyPoints + safePoints));
        else if (category.toLowerCase().includes("nội quy") || category.includes("TC2")) violationPoints = Math.max(0, Math.min(25, violationPoints + safePoints));
        else if (category.toLowerCase().includes("hoạt động") || category.includes("TC3")) extracurricularPoints = Math.min(30, Math.max(0, extracurricularPoints + safePoints));
        else if (category.toLowerCase().includes("công dân") || category.includes("TC4")) communityPoints = Math.min(15, Math.max(0, communityPoints + safePoints));
        else if (category.toLowerCase().includes("khen thưởng") || category.includes("TC5")) achievementPoints = Math.min(10, Math.max(0, achievementPoints + safePoints));

        const totalPoints = studyPoints + violationPoints + extracurricularPoints + communityPoints + achievementPoints;
        const grade: EvaluationResult["grade"] = classifyConductGrade(totalPoints);

        const adjusterSource = currentUser.role === UserRole.ADVISER ? "GV_ĐIỀU_CHỈNH" : currentUser.role === UserRole.ADMIN ? "ADMIN" : "BCS_DUYỆT";
        const updatedLogs = [
          ...res.logs,
          {
            criteriaId: "ADJUST_MANUAL",
            points: safePoints,
            reason: `Hiệu chỉnh [${cleanCategory}]: ${cleanReason}`,
            source: adjusterSource as any,
            timestamp: new Date().toISOString().split("T")[0]
          }
        ];

        return {
          ...res,
          studyPoints,
          violationPoints,
          extracurricularPoints,
          communityPoints,
          achievementPoints,
          totalPoints,
          grade,
          logs: updatedLogs
        };
       }
       return res;
    });
    setResults(updatedResults);
    saveToStorage("unihub_results", updatedResults);
  };

  // ─── CUSTOM SEMESTER ACTIONS ───────────────────────────────────
  const addCustomSemester = async (name: string, customId?: string, meta?: { term?: string; academicYear?: string }): Promise<SemesterItem> => {
    const trimmedName = name.trim();
    if (!trimmedName) throw new Error("Tên học kỳ không được để trống!");

    let id = customId?.trim();
    if (!id) {
      const ascii = trimmedName
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D")
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
      id = `HOCKY_${ascii}`;
    }

    const newSem: SemesterItem = { 
      id, 
      name: trimmedName, 
      isCustom: true,
      term: meta?.term,
      academicYear: meta?.academicYear
    };

    setCustomSemesters(prev => {
      const filtered = prev.filter(s => s.id !== id);
      const next = [...filtered, newSem];
      localStorage.setItem("unihub_custom_semesters", JSON.stringify(next));
      return next;
    });

    try {
      const currentList = customSemesters.filter(s => s.id !== id);
      const updatedList = [...currentList, newSem];
      await setDoc(doc(db, "settings", "semesters"), { list: updatedList }, { merge: true });
    } catch (e) {
      console.warn("Lỗi lưu học kỳ tùy chỉnh lên Firestore:", e);
    }

    return newSem;
  };

  const deleteCustomSemester = async (id: string): Promise<void> => {
    setCustomSemesters(prev => {
      const next = prev.filter(s => s.id !== id);
      localStorage.setItem("unihub_custom_semesters", JSON.stringify(next));
      return next;
    });

    try {
      const updatedList = customSemesters.filter(s => s.id !== id);
      await setDoc(doc(db, "settings", "semesters"), { list: updatedList }, { merge: true });
    } catch (e) {
      console.warn("Lỗi xóa học kỳ tùy chỉnh trên Firestore:", e);
    }
  };

  // ─── CREDIT REGISTRATION ACTIONS ──────────────────────────────
  const saveRegistrationPeriod = async (regPeriod: RegistrationPeriod) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to save registration period");
      return;
    }

    // Tự động ghi nhận học kỳ tùy chỉnh nếu chưa có trong danh mục cố định
    if (regPeriod.semesterId && !SEMESTER_LIST.some(s => s.id === regPeriod.semesterId)) {
      const semName = regPeriod.semesterName || regPeriod.name;
      if (semName) {
        addCustomSemester(semName, regPeriod.semesterId).catch(() => {});
      }
    }

    const cleanPeriod = sanitizeForFirestore({
      ...regPeriod,
      id: regPeriod.id || `REGPERIOD_${regPeriod.semesterId || Date.now()}`,
      updatedAt: new Date().toISOString()
    });
    setRegistrationPeriods(prev => {
      const idx = prev.findIndex(p => p.id === cleanPeriod.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = cleanPeriod;
        return next;
      }
      return [cleanPeriod, ...prev];
    });
    await setDoc(doc(db, "registrationPeriods", cleanPeriod.id), cleanPeriod, { merge: true });
  };

  const deleteRegistrationPeriod = async (id: string) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to delete registration period");
      return;
    }
    setRegistrationPeriods(prev => prev.filter(p => p.id !== id));
    await deleteDoc(doc(db, "registrationPeriods", id));
  };

  const toggleRegistrationPeriodStatus = async (id: string, newStatus: "UPCOMING" | "OPEN" | "CLOSED") => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to update registration period status");
      return;
    }
    setRegistrationPeriods(prev => prev.map(p => p.id === id ? { ...p, status: newStatus, updatedAt: new Date().toISOString() } : p));
    await setDoc(doc(db, "registrationPeriods", id), {
      status: newStatus,
      updatedAt: new Date().toISOString()
    }, { merge: true });
  };

  const saveCourseOffering = async (offering: CourseOffering) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to save course offering");
      return;
    }
    const id = offering.id || `OFFERING_${offering.semesterId}_${offering.subjectCode}`;
    const cleanOffering = sanitizeForFirestore({
      ...offering,
      id,
      updatedAt: new Date().toISOString()
    });
    setCourseOfferings(prev => {
      const idx = prev.findIndex(o => o.id === id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = cleanOffering;
        return next;
      }
      return [...prev, cleanOffering];
    });
    await setDoc(doc(db, "courseOfferings", id), cleanOffering, { merge: true });
  };

  const deleteCourseOffering = async (id: string) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to delete course offering");
      return;
    }
    setCourseOfferings(prev => prev.filter(o => o.id !== id));
    await deleteDoc(doc(db, "courseOfferings", id));
  };

  const importCourseOfferingsExcel = async (offerings: CourseOffering[]) => {
    if (!currentUser || (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.TRAINING_DEPT)) {
      console.warn("Unauthorized attempt to import course offerings");
      return;
    }
    for (const off of offerings) {
      if (!off.subjectCode || !off.subjectName) continue;
      const id = off.id || `OFFERING_${off.semesterId}_${off.subjectCode}`;
      const cleanOffering = sanitizeForFirestore({
        ...off,
        id,
        updatedAt: new Date().toISOString()
      });
      await setDoc(doc(db, "courseOfferings", id), cleanOffering, { merge: true });
    }
  };

  const enrollCreditCourses = async (
    studentId: string,
    studentName: string,
    classId: string,
    offeringIds: string[]
  ): Promise<{ success: boolean; message: string }> => {
    if (!offeringIds || offeringIds.length === 0) {
      return { success: false, message: "Vui lòng chọn ít nhất một học phần để đăng ký." };
    }

    const targetOfferings = courseOfferings.filter(o => offeringIds.includes(o.id) && o.isActive);
    if (targetOfferings.length === 0) {
      return { success: false, message: "Không tìm thấy học phần hợp lệ hoặc học phần đã tạm dừng." };
    }

    const targetSemesterId = targetOfferings[0]?.semesterId || selectedSemesterId;
    const activePeriod = registrationPeriods.find(p => p.semesterId === targetSemesterId && p.status === "OPEN") ||
      registrationPeriods.find(p => p.status === "OPEN");

    if (!activePeriod) {
      return { success: false, message: "Hiện tại đợt đăng ký tín chỉ của học kỳ này đang đóng." };
    }

    const existingEnrollments = creditEnrollments.filter(
      e => e.studentId === studentId && e.semesterId === activePeriod.semesterId && e.isActive
    );
    const existingOfferingIds = new Set(existingEnrollments.map(e => e.offeringId));
    const newOfferings = targetOfferings.filter(o => !existingOfferingIds.has(o.id));

    if (newOfferings.length === 0) {
      return { success: false, message: "Học phần này đã được đăng ký trước đó rồi." };
    }

    const existingCredits = existingEnrollments.reduce((sum, e) => sum + (Number(e.credits) || 0), 0);
    const newCredits = newOfferings.reduce((sum, o) => sum + (Number(o.credits) || 0), 0);
    const totalCreditsAfter = existingCredits + newCredits;

    if (totalCreditsAfter > activePeriod.maxCreditsPerStudent) {
      return {
        success: false,
        message: `Tổng số tín chỉ sau khi đăng ký (${totalCreditsAfter} TC) vượt quá giới hạn tối đa cho phép (${activePeriod.maxCreditsPerStudent} TC).`
      };
    }

    // Kiểm tra học phần đã học trước đó của sinh viên (phục vụ kiểm tra tiên quyết & phân loại Học mới / Học lại / Cải thiện)
    const passedSubjectCodes = new Set<string>();
    const failedSubjectCodes = new Set<string>();
    subjectGradeSheets.forEach(sheet => {
      const g = sheet.grades?.find(row => row.studentId === studentId);
      if (g) {
        const code = (sheet.subjectCode || "").trim().toUpperCase();
        const score10 = Number(g.tb10);
        const letter = String(g.diemChu || "").trim().toUpperCase();
        if (letter === "F" || (!isNaN(score10) && score10 < (gradingRules?.passScoreMin10 ?? 4.0))) {
          failedSubjectCodes.add(code);
        } else if (letter || !isNaN(score10)) {
          passedSubjectCodes.add(code);
        }
      }
    });

    // Kiểm tra sĩ số tối đa, học phần tiên quyết và xung đột Thời khóa biểu
    const existingOfferingObjs = existingEnrollments
      .map(e => courseOfferings.find(o => o.id === e.offeringId))
      .filter((o): o is CourseOffering => Boolean(o));

    const hasScheduleOverlap = (a: CourseOffering, b: CourseOffering) => {
      if (!a.scheduleDayOfWeek || !b.scheduleDayOfWeek) return false;
      if (a.scheduleDayOfWeek !== b.scheduleDayOfWeek) return false;
      const aStart = a.scheduleStartPeriod || 1;
      const aEnd = a.scheduleEndPeriod || aStart;
      const bStart = b.scheduleStartPeriod || 1;
      const bEnd = b.scheduleEndPeriod || bStart;
      return aStart <= bEnd && bStart <= aEnd;
    };

    for (const off of newOfferings) {
      // 1. Sĩ số tối đa lớp học phần
      if (off.maxCapacity && off.maxCapacity > 0) {
        const currentCount = creditEnrollments.filter(e => e.offeringId === off.id && e.isActive).length;
        if (currentCount >= off.maxCapacity && currentUser?.role === UserRole.STUDENT) {
          return {
            success: false,
            message: `Lớp học phần "${off.subjectName}" (${off.subjectCode}) đã đủ sĩ số tối đa (${currentCount}/${off.maxCapacity} SV).`
          };
        }
      }

      // 2. Học phần tiên quyết
      if (off.prerequisites && off.prerequisites.length > 0 && currentUser?.role === UserRole.STUDENT) {
        const missingPrereqs = off.prerequisites
          .map(p => p.trim().toUpperCase())
          .filter(p => p && !passedSubjectCodes.has(p));
        if (missingPrereqs.length > 0) {
          return {
            success: false,
            message: `Chưa đạt học phần tiên quyết [${missingPrereqs.join(", ")}] để đăng ký môn "${off.subjectName}" (${off.subjectCode}).`
          };
        }
      }

      // 3. Chống trùng tiết Thời khóa biểu
      const conflictExisting = existingOfferingObjs.find(ex => hasScheduleOverlap(off, ex));
      if (conflictExisting) {
        return {
          success: false,
          message: `Trùng lịch học (Thứ ${off.scheduleDayOfWeek}, tiết ${off.scheduleStartPeriod}-${off.scheduleEndPeriod}) giữa "${off.subjectName}" và học phần đã đăng ký "${conflictExisting.subjectName}".`
        };
      }
      const conflictBatch = newOfferings.find(other => other.id !== off.id && hasScheduleOverlap(off, other));
      if (conflictBatch) {
        return {
          success: false,
          message: `Hai học phần đang chọn "${off.subjectName}" và "${conflictBatch.subjectName}" bị trùng lịch học (Thứ ${off.scheduleDayOfWeek}).`
        };
      }
    }

    for (const off of newOfferings) {
      const enrollmentId = `ENROLL_${studentId}_${activePeriod.semesterId}_${off.subjectCode}`;
      const codeUpper = off.subjectCode.trim().toUpperCase();
      const enrollmentType: CreditEnrollment["enrollmentType"] = failedSubjectCodes.has(codeUpper)
        ? "HOC_LAI"
        : passedSubjectCodes.has(codeUpper)
          ? "CAI_THIEN"
          : "HOC_MOI";
      const item: CreditEnrollment = {
        id: enrollmentId,
        periodId: activePeriod.id,
        semesterId: activePeriod.semesterId,
        offeringId: off.id,
        studentId,
        studentName,
        classId: normalizeClassId(classId),
        subjectCode: off.subjectCode,
        subjectName: off.subjectName,
        credits: off.credits,
        teacherName: off.teacherName,
        enrollmentType,
        registeredAt: new Date().toISOString(),
        registeredBy: (currentUser?.role === UserRole.STUDENT) ? "STUDENT" : "TRAINING_DEPT",
        isActive: true
      };
      await setDoc(doc(db, "creditEnrollments", enrollmentId), sanitizeForFirestore(item), { merge: true });
    }

    // Tự động cập nhật số học phần đã đăng ký và danh sách lớp tín chỉ của SV
    const targetStudent = students.find(s => s.id === studentId);
    if (targetStudent) {
      const allSubjCodes = Array.from(new Set([
        ...existingEnrollments.map(e => e.subjectCode),
        ...newOfferings.map(o => o.subjectCode)
      ]));
      await setDoc(doc(db, "students", targetStudent.id), {
        registeredSubjectsCount: allSubjCodes.length,
        creditClassesList: allSubjCodes.join(", "),
        updatedAt: new Date().toISOString().split("T")[0]
      }, { merge: true });
    }

    return { success: true, message: `Đã đăng ký thành công ${newOfferings.length} môn học phần (${newCredits} tín chỉ).` };
  };

  const cancelCreditEnrollment = async (enrollmentId: string) => {
    const enrollment = creditEnrollments.find(e => e.id === enrollmentId);
    if (!enrollment) return;

    if (currentUser?.role === UserRole.STUDENT) {
      const period = registrationPeriods.find(p => p.id === enrollment.periodId || p.semesterId === enrollment.semesterId);
      if (!period || period.status !== "OPEN") {
        throw new Error("Đợt đăng ký đã đóng, không thể hủy môn học này.");
      }
    }

    await deleteDoc(doc(db, "creditEnrollments", enrollmentId));

    const student = students.find(s => s.id === enrollment.studentId);
    if (student) {
      const remaining = creditEnrollments.filter(
        e => e.studentId === enrollment.studentId && e.semesterId === enrollment.semesterId && e.id !== enrollmentId && e.isActive
      );
      const allSubjCodes = remaining.map(e => e.subjectCode);
      await setDoc(doc(db, "students", student.id), {
        registeredSubjectsCount: allSubjCodes.length,
        creditClassesList: allSubjCodes.join(", "),
        updatedAt: new Date().toISOString().split("T")[0]
      }, { merge: true });
    }
  };

  // --- KHÔNG GIAN ĐẠI HỘI CHI ĐOÀN CẤP PHÂN HIỆU (KẾ HOẠCH V4) ---
  const persistCongressCampaigns = (newList: CongressCampaign[]) => {
    setCongressCampaigns(newList);
    try {
      localStorage.setItem("unihub_congressCampaigns", JSON.stringify(newList));
      localStorage.setItem("unihub_congress_campaigns", JSON.stringify(newList));
    } catch {}
  };

  const persistClassCongresses = (newList: ClassCongress[]) => {
    setClassCongresses(newList);
    try {
      localStorage.setItem("unihub_classCongresses", JSON.stringify(newList));
      localStorage.setItem("unihub_class_congresses", JSON.stringify(newList));
    } catch {}
  };

  const saveCongressCampaign = async (campaign: CongressCampaign) => {
    const existingIdx = congressCampaigns.findIndex(c => c.id === campaign.id);
    let nextList: CongressCampaign[];
    if (existingIdx >= 0) {
      nextList = [...congressCampaigns];
      nextList[existingIdx] = campaign;
    } else {
      nextList = [campaign, ...congressCampaigns];
    }
    persistCongressCampaigns(nextList);
    try {
      await setDoc(doc(db, "congressCampaigns", campaign.id), campaign, { merge: true });
    } catch (e) {
      console.warn("Lỗi đồng bộ congressCampaigns lên Firestore:", e);
    }
  };

  const lockAndDistributeCampaign = async (campaignId: string) => {
    const campaign = congressCampaigns.find(c => c.id === campaignId);
    if (!campaign) throw new Error("Chiến dịch không tồn tại.");

    const now = new Date().toISOString();
    const updatedCampaign: CongressCampaign = {
      ...campaign,
      status: "DISTRIBUTED",
      lockedAt: campaign.lockedAt || now,
      distributedAt: now
    };

    const uniqueClasses = Array.from(
      new Set(students.map(s => normalizeClassId(s.classId)).filter(Boolean))
    );

    let createdCount = 0;
    const nextCongresses = [...classCongresses];

    uniqueClasses.forEach((rawClassId: any) => {
      const normClass = normalizeClassId(String(rawClassId || ""));
      const exists = nextCongresses.some(
        cc => cc.campaignId === campaignId && normalizeClassId(cc.classId) === normClass
      );
      if (!exists) {
        const secUser = users.find(
          u => u.role === UserRole.STUDENT && u.classSecretaryForClassId && normalizeClassId(u.classSecretaryForClassId) === normClass
        );
        const advUser = users.find(
          u => u.role === UserRole.ADVISER && u.targetId && normalizeClassId(u.targetId) === normClass
        );

        const newCongress: ClassCongress = {
          id: `CONG_${campaignId}_${normClass.replace(/[^a-zA-Z0-9]/g, "_")}`,
          campaignId,
          classId: normClass,
          title: `Đại hội Chi đoàn ${normClass} nhiệm kỳ ${campaign.academicYear}`,
          status: "RECEIVED",
          voterIds: [],
          bchChiDoanSeats: 3,
          bchChiHoiSeats: 3,
          banCanSuSeats: 3,
          secretaryStudentId: secUser?.targetId || secUser?.username || undefined,
          adviserId: advUser?.id || advUser?.email || undefined,
          ballotBoxes: [
            {
              id: `BOX_CD_${normClass.replace(/[^a-zA-Z0-9]/g, "_")}`,
              type: "BCH_CHI_DOAN",
              title: `Bầu Ban Chấp hành Chi đoàn ${normClass}`,
              status: "DRAFT",
              maxWinners: 3,
              maxVotesPerBallot: 3,
              candidates: [],
              votes: []
            },
            {
              id: `BOX_CH_${normClass.replace(/[^a-zA-Z0-9]/g, "_")}`,
              type: "BCH_CHI_HOI",
              title: `Bầu Ban Chấp hành Chi hội ${normClass}`,
              status: "DRAFT",
              maxWinners: 3,
              maxVotesPerBallot: 3,
              candidates: [],
              votes: []
            },
            {
              id: `BOX_BCS_${normClass.replace(/[^a-zA-Z0-9]/g, "_")}`,
              type: "BAN_CAN_SU",
              title: `Bầu Ban cán sự lớp ${normClass}`,
              status: "DRAFT",
              maxWinners: 3,
              maxVotesPerBallot: 3,
              candidates: [],
              votes: []
            }
          ],
          appointments: [],
          updatedAt: now
        };
        nextCongresses.push(newCongress);
        createdCount++;
      }
    });

    await saveCongressCampaign(updatedCampaign);
    persistClassCongresses(nextCongresses);
    try {
      await Promise.all(
        nextCongresses.map(c => setDoc(doc(db, "classCongresses", c.id), c, { merge: true }))
      );
    } catch (e) {
      console.warn("Lỗi lưu classCongresses Firestore:", e);
    }
    return { createdCount };
  };

  const finalizeCampaign = async (campaignId: string) => {
    const campaign = congressCampaigns.find(c => c.id === campaignId);
    if (!campaign) return;
    const updated: CongressCampaign = {
      ...campaign,
      status: "FINALIZED",
      finalizedAt: new Date().toISOString()
    };
    await saveCongressCampaign(updated);
  };

  const saveClassCongress = async (congress: ClassCongress) => {
    const updatedCongress = { ...congress, updatedAt: new Date().toISOString() };
    const idx = classCongresses.findIndex(c => c.id === congress.id);
    let nextList: ClassCongress[];
    if (idx >= 0) {
      nextList = [...classCongresses];
      nextList[idx] = updatedCongress;
    } else {
      nextList = [updatedCongress, ...classCongresses];
    }
    persistClassCongresses(nextList);
    try {
      await setDoc(doc(db, "classCongresses", congress.id), updatedCongress, { merge: true });
    } catch (e) {
      console.warn("Lỗi lưu classCongresses Firestore:", e);
    }
  };

  const assignClassSecretary = async (studentId: string, classId: string) => {
    const normClass = normalizeClassId(classId);
    const lowerStudentId = studentId.trim().toLowerCase();

    // 1. Cập nhật state users cục bộ
    let matchedUser: UserAccount | null = null;
    setUsers(prevUsers => {
      const nextUsers = prevUsers.map(u => {
        const uStudentId = (u.targetId || u.username || "").toLowerCase();
        if (uStudentId === lowerStudentId) {
          matchedUser = { ...u, classSecretaryForClassId: normClass };
          return matchedUser;
        }
        return u;
      });
      try {
        localStorage.setItem("unihub_users", JSON.stringify(nextUsers));
      } catch {}
      return nextUsers;
    });

    // 2. Cập nhật state students cục bộ
    setStudents(prevStudents => {
      const nextStudents = prevStudents.map(s => {
        if (s.id.toLowerCase() === lowerStudentId) {
          return { ...s, isClassSecretary: true, classSecretaryForClassId: normClass };
        }
        return s;
      });
      try {
        localStorage.setItem("unihub_students", JSON.stringify(nextStudents));
      } catch {}
      return nextStudents;
    });

    // 3. Cập nhật currentUser nếu chính là sinh viên này đang online
    setCurrentUser(prevUser => {
      if (!prevUser) return prevUser;
      const uStudentId = (prevUser.targetId || prevUser.username || "").toLowerCase();
      if (uStudentId === lowerStudentId) {
        const updatedUser = { ...prevUser, classSecretaryForClassId: normClass };
        try {
          localStorage.setItem("unihub_current_user", JSON.stringify(updatedUser));
        } catch {}
        return updatedUser;
      }
      return prevUser;
    });

    // 4. Cập nhật và lưu classCongresses vào Firestore
    let targetCc: ClassCongress | undefined;
    let found = false;
    const updatedCongresses = classCongresses.map(cc => {
      if (normalizeClassId(cc.classId) === normClass) {
        targetCc = { ...cc, secretaryStudentId: studentId, updatedAt: new Date().toISOString() };
        found = true;
        return targetCc;
      }
      return cc;
    });

    if (!found) {
      const seed = SEED_CLASS_CONGRESSES.find(c => normalizeClassId(c.classId) === normClass);
      if (seed) {
        targetCc = { ...seed, secretaryStudentId: studentId, updatedAt: new Date().toISOString() };
      } else {
        targetCc = {
          id: `CONG_CAMP_2026_2027_01_${normClass.replace(/[^a-zA-Z0-9]/g, "_")}`,
          campaignId: congressCampaigns[0]?.id || "CAMP_2026_2027_01",
          classId: normClass,
          title: `Đại hội Chi đoàn ${normClass} nhiệm kỳ 2026 - 2027`,
          status: "CANDIDATE_APPROVED",
          voterIds: [studentId],
          bchChiDoanSeats: 3,
          bchChiHoiSeats: 3,
          banCanSuSeats: 3,
          secretaryStudentId: studentId,
          ballotBoxes: [],
          appointments: [],
          updatedAt: new Date().toISOString()
        };
      }
      updatedCongresses.push(targetCc);
    }

    persistClassCongresses(updatedCongresses);
    if (targetCc) {
      try {
        await setDoc(doc(db, "classCongresses", (targetCc as ClassCongress).id), targetCc, { merge: true });
      } catch (e) {
        console.warn("Lỗi lưu secretaryStudentId lên Firestore:", e);
      }
    }

    // 5. Đồng bộ Firestore cho users và students collections
    try {
      await setDoc(doc(db, "students", studentId), { isClassSecretary: true, classSecretaryForClassId: normClass }, { merge: true });
    } catch {}
    try {
      await setDoc(doc(db, "users", `U_STUD_${studentId}`), { classSecretaryForClassId: normClass }, { merge: true });
    } catch {}
    if (matchedUser && (matchedUser as any).id) {
      try {
        await setDoc(doc(db, "users", (matchedUser as any).id), { classSecretaryForClassId: normClass }, { merge: true });
      } catch {}
    }
  };

  const submitCandidatesForApproval = async (congressId: string) => {
    const congress = classCongresses.find(c => c.id === congressId);
    if (!congress) return;
    const updatedBoxes = congress.ballotBoxes.map(b => ({
      ...b,
      status: "WAITING_APPROVAL" as const,
      candidates: b.candidates.map(c => ({ ...c, status: "SUBMITTED" as const }))
    }));
    const updated: ClassCongress = {
      ...congress,
      status: "WAITING_ADVISER_APPROVAL",
      ballotBoxes: updatedBoxes,
      updatedAt: new Date().toISOString()
    };
    await saveClassCongress(updated);
  };

  const reviewCandidates = async (
    congressId: string, 
    ballotType: BallotBoxType | "ALL", 
    action: "APPROVE" | "REJECT", 
    adviserNote?: string
  ) => {
    const congress = classCongresses.find(c => c.id === congressId);
    if (!congress) return;

    const updatedBoxes = congress.ballotBoxes.map(b => {
      if (ballotType === "ALL" || b.type === ballotType) {
        return {
          ...b,
          status: action === "APPROVE" ? ("APPROVED" as const) : ("DRAFT" as const),
          approvedAt: action === "APPROVE" ? new Date().toISOString() : undefined,
          candidates: b.candidates.map(c => ({
            ...c,
            status: action === "APPROVE" ? ("APPROVED" as const) : ("REJECTED" as const),
            adviserNote: adviserNote || c.adviserNote
          }))
        };
      }
      return b;
    });

    const allApproved = updatedBoxes.every(b => b.status === "APPROVED");
    const nextStatus = action === "REJECT" 
      ? "CANDIDATE_DRAFT" 
      : allApproved ? "CANDIDATE_APPROVED" : "WAITING_ADVISER_APPROVAL";

    const updated: ClassCongress = {
      ...congress,
      status: nextStatus,
      ballotBoxes: updatedBoxes,
      minutesNote: adviserNote ? `CVHT: ${adviserNote}` : congress.minutesNote,
      updatedAt: new Date().toISOString()
    };
    await saveClassCongress(updated);
  };

  const openCongressBallotBox = async (congressId: string, ballotBoxId?: string) => {
    const congress = classCongresses.find(c => c.id === congressId);
    if (!congress) return;

    if (!congress.isYouthUnionApproved) {
      notifyToast("Chi đoàn chưa được BCH Đoàn TNCS Hồ Chí Minh Phân hiệu cấp phép mở Đại hội! Vui lòng liên hệ Đoàn cấp trên phê duyệt trước khi mở hòm phiếu.");
      return;
    }
    if (congress.isYouthUnionClosed) {
      notifyToast("Đại hội Chi đoàn hiện đang bị ĐÓNG / KHÓA bởi BCH Đoàn Phân hiệu. Không thể mở hòm phiếu!");
      return;
    }

    const now = new Date().toISOString();
    const updatedBoxes = congress.ballotBoxes.map(b => {
      if (!ballotBoxId || b.id === ballotBoxId) {
        return { ...b, status: "OPEN" as const, openedAt: now };
      }
      return b;
    });
    const updated: ClassCongress = {
      ...congress,
      status: "VOTING",
      ballotBoxes: updatedBoxes,
      updatedAt: now
    };
    await saveClassCongress(updated);
  };

  const closeCongressBallotBox = async (congressId: string, ballotBoxId?: string) => {
    const congress = classCongresses.find(c => c.id === congressId);
    if (!congress) return;
    const now = new Date().toISOString();
    const updatedBoxes = congress.ballotBoxes.map(b => {
      if (!ballotBoxId || b.id === ballotBoxId) {
        return { ...b, status: "CLOSED" as const, closedAt: now };
      }
      return b;
    });

    const allClosed = updatedBoxes.every(b => b.status === "CLOSED" || b.status === "COUNTED");
    const updated: ClassCongress = {
      ...congress,
      status: allClosed ? "COUNTED" : "VOTING",
      ballotBoxes: updatedBoxes,
      updatedAt: now
    };
    await saveClassCongress(updated);
  };

  const castCongressVote = async (
    congressId: string, 
    ballotBoxId: string, 
    voterStudentId: string, 
    selectedCandidateIds: string[]
  ): Promise<{ success: boolean; message: string }> => {
    // Luôn ưu tiên đọc dữ liệu mới nhất từ Firestore để tránh ghi đè mất phiếu
    let congress = classCongresses.find(c => c.id === congressId);
    try {
      const snap = await getDoc(doc(db, "classCongresses", congressId));
      if (snap.exists()) {
        congress = snap.data() as ClassCongress;
      }
    } catch {}

    if (!congress) return { success: false, message: "Không tìm thấy phiên đại hội." };

    const boxIdx = congress.ballotBoxes.findIndex(b => b.id === ballotBoxId);
    if (boxIdx < 0) return { success: false, message: "Không tìm thấy hòm phiếu." };
    const box = congress.ballotBoxes[boxIdx];

    // BẢO VỆ CHẶT CHẼ: Kiểm tra sinh viên có đúng thuộc Chi đoàn/lớp này không!
    const allKnown = (students && students.length > 0) ? students : SEED_STUDENTS;
    const voter = allKnown.find(s => 
      (s.id && s.id.toLowerCase() === voterStudentId.trim().toLowerCase()) ||
      (s.email && s.email.toLowerCase() === voterStudentId.trim().toLowerCase()) ||
      ((s as any).code && (s as any).code.toLowerCase() === voterStudentId.trim().toLowerCase())
    );
    const voterClassNorm = normalizeClassId(voter?.classId || "");
    const congressClassNorm = normalizeClassId(congress.classId);

    if (!voter || !voterClassNorm || voterClassNorm !== congressClassNorm) {
      return { 
        success: false, 
        message: `Bạn thuộc lớp "${voter?.classId || 'Chưa phân lớp'}", không phải đoàn viên/sinh viên thuộc Chi đoàn "${congress.classId}". Bạn không có quyền bỏ phiếu tại Đại hội này!` 
      };
    }

    if (!congress.isYouthUnionApproved) {
      return { 
        success: false, 
        message: "Đại hội Chi đoàn chưa được Đoàn TNCS Hồ Chí Minh Phân hiệu cấp phép mở. Cử tri chưa thể bỏ phiếu lúc này!" 
      };
    }

    if (congress.isYouthUnionClosed) {
      return { 
        success: false, 
        message: "Đoàn TNCS Hồ Chí Minh Phân hiệu đã đóng phiên Đại hội của Chi đoàn. Hòm phiếu đã dừng tiếp nhận phiếu!" 
      };
    }

    if (box.status !== "OPEN") {
      return { success: false, message: "Hòm phiếu chưa mở hoặc đã khóa." };
    }

    if (selectedCandidateIds.length > box.maxVotesPerBallot) {
      return { success: false, message: `Bạn chỉ được chọn tối đa ${box.maxVotesPerBallot} ứng viên.` };
    }

    // Mã băm một chiều SHA-256 chống truy ngược danh tính cử tri (kèm kiểm tra tương thích ngược chống bỏ phiếu lặp)
    const voterHash = await hashCongressVoter(congress.campaignId, congress.classId, ballotBoxId, voterStudentId);
    const legacyHashes = getLegacyCongressVoterHashes(congress.campaignId, congress.classId, ballotBoxId, voterStudentId);

    const existingVotes = box.votes || [];
    if (existingVotes.some(v => v.voterHash === voterHash || legacyHashes.includes(v.voterHash))) {
      return { success: false, message: "Bạn đã hoàn thành bỏ phiếu cho hòm phiếu này rồi." };
    }

    const newVote: CongressVote = {
      id: `VOTE_${Math.random().toString(36).substring(2, 10)}_${Math.random().toString(36).substring(2, 6)}`,
      ballotBoxId,
      voterHash,
      selectedCandidateIds,
      submittedAt: new Date().toISOString().split("T")[0]
    };

    // Chèn ngẫu nhiên vào hòm phiếu để không thể đối chiếu theo thứ tự thời gian với danh sách cử tri đã bỏ phiếu
    const nextVotes = [...existingVotes];
    const insertIdx = Math.floor(Math.random() * (nextVotes.length + 1));
    nextVotes.splice(insertIdx, 0, newVote);
    const nextBoxes = [...congress.ballotBoxes];
    nextBoxes[boxIdx] = { ...box, votes: nextVotes };

    // Sắp xếp danh sách cử tri đã bỏ phiếu theo thứ tự từ điển (không theo thứ tự thời gian)
    const nextVoterIds = Array.from(new Set([...(congress.voterIds || []), voterStudentId.trim()])).sort((a, b) => a.localeCompare(b));
    const updatedCongress: ClassCongress = {
      ...congress,
      voterIds: nextVoterIds,
      ballotBoxes: nextBoxes,
      updatedAt: new Date().toISOString()
    };

    await saveClassCongress(updatedCongress);
    return { success: true, message: "Bỏ phiếu thành công! Phiếu bầu của bạn đã được mã hóa một chiều và ghi nhận ẩn danh." };
  };

  const appointCongressRoles = async (congressId: string, appointments: CongressAppointment[]) => {
    const congress = classCongresses.find(c => c.id === congressId);
    if (!congress) return;

    const secApp = appointments.find(a => a.role === "BI_THU_CHI_DOAN");
    if (secApp && secApp.studentId) {
      await assignClassSecretary(secApp.studentId, congress.classId);
    }

    const updated: ClassCongress = {
      ...congress,
      appointments,
      secretaryStudentId: secApp?.studentId || congress.secretaryStudentId,
      status: "APPOINTED",
      updatedAt: new Date().toISOString()
    };

    await saveClassCongress(updated);
  };

  const signCongressMinutes = async (congressId: string, signerName: string, note?: string) => {
    const congress = classCongresses.find(c => c.id === congressId);
    if (!congress) return;

    const updated: ClassCongress = {
      ...congress,
      status: "MINUTES_SIGNED",
      minutesSignedBy: signerName,
      minutesSignedAt: new Date().toISOString(),
      minutesNote: note || congress.minutesNote,
      updatedAt: new Date().toISOString()
    };
    await saveClassCongress(updated);
  };

  const submitCongressMinutes = async (congressId: string, note?: string) => {
    const congress = classCongresses.find(c => c.id === congressId);
    if (!congress) return;
    const now = new Date().toISOString();
    const updated: ClassCongress = {
      ...congress,
      status: "SUBMITTED",
      submittedBySecretary: true,
      submittedAt: now,
      submittedBy: currentUser?.name || "Bí thư Chi đoàn",
      submittedNote: note || congress.submittedNote || "Biên bản Đại hội Chi đoàn và danh sách nhân sự bầu cử đã được gửi tới GVCN và Đoàn Phân hiệu.",
      adviserReceived: false,
      adviserReceivedAt: undefined,
      youthUnionReceived: false,
      youthUnionReceivedAt: undefined,
      updatedAt: now
    };
    await saveClassCongress(updated);
  };

  const receiveCongressMinutesByAdviser = async (congressId: string, receiverName?: string) => {
    const congress = classCongresses.find(c => c.id === congressId);
    if (!congress) return;
    const now = new Date().toISOString();
    const actor = receiverName || currentUser?.name || "Cố vấn học tập";
    const updated: ClassCongress = {
      ...congress,
      adviserReceived: true,
      adviserReceivedAt: now,
      adviserReceivedBy: actor,
      updatedAt: now
    };
    await saveClassCongress(updated);
  };

  const receiveCongressMinutesByYouthUnion = async (congressId: string, receiverName?: string) => {
    const congress = classCongresses.find(c => c.id === congressId);
    if (!congress) return;
    const now = new Date().toISOString();
    const actor = receiverName || currentUser?.name || "BCH Đoàn Phân hiệu";
    const updated: ClassCongress = {
      ...congress,
      youthUnionReceived: true,
      youthUnionReceivedAt: now,
      youthUnionReceivedBy: actor,
      updatedAt: now
    };
    await saveClassCongress(updated);
  };

  const submitCongressToAdmin = async (congressId: string) => {
    await submitCongressMinutes(congressId);
  };

  const approveCongressFinal = async (congressId: string) => {
    const congress = classCongresses.find(c => c.id === congressId);
    if (!congress) return;
    const updated: ClassCongress = {
      ...congress,
      status: "APPROVED",
      approvedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    await saveClassCongress(updated);
  };

  const setCongressYouthUnionPermission = async (
    congressId: string | "ALL", 
    action: "OPEN" | "CLOSE", 
    actorName?: string
  ) => {
    const now = new Date().toISOString();
    const actor = actorName || currentUser?.name || "BCH Đoàn Phân hiệu";

    const targetList = congressId === "ALL" 
      ? [...classCongresses] 
      : classCongresses.filter(c => c.id === congressId);

    if (targetList.length === 0) return;

    for (const cong of targetList) {
      if (action === "OPEN") {
        const updated: ClassCongress = {
          ...cong,
          isYouthUnionApproved: true,
          youthUnionApprovedAt: now,
          youthUnionApprovedBy: actor,
          isYouthUnionClosed: false,
          youthUnionClosedAt: undefined,
          updatedAt: now
        };
        await saveClassCongress(updated);
      } else {
        // CLOSE
        const closedBoxes = cong.ballotBoxes.map(b => ({
          ...b,
          status: (b.status === "OPEN" ? "CLOSED" : b.status) as BallotBoxStatus,
          closedAt: b.status === "OPEN" ? now : b.closedAt
        }));
        const updated: ClassCongress = {
          ...cong,
          isYouthUnionClosed: true,
          youthUnionClosedAt: now,
          status: cong.status === "VOTING" ? "VOTING_CLOSED" : cong.status,
          ballotBoxes: closedBoxes,
          updatedAt: now
        };
        await saveClassCongress(updated);
      }
    }
  };

  // =========================================================
  // GIAI ĐOẠN 5: CÁC PHÂN HỆ ĐẠI HỌC SỐ CHUYÊN NGHIỆP (V5)
  // =========================================================

  const submitStudentSelfScore = async (
    studentId: string,
    scores: {
      studyPoints: number;
      violationPoints: number;
      extracurricularPoints: number;
      communityPoints: number;
      achievementPoints: number;
      selfComment?: string;
    }
  ) => {
    if (!currentUser) return;
    const isSelf =
      currentUser.role === UserRole.STUDENT &&
      (currentUser.targetId?.toLowerCase() === studentId.toLowerCase() ||
        currentUser.username?.toLowerCase() === studentId.toLowerCase());
    if (!isSelf && currentUser.role !== UserRole.ADMIN) {
      notifyToast("Bạn chỉ có thể nộp phiếu tự đánh giá rèn luyện của chính mình.", "error");
      return;
    }

    const safeStudy = Math.max(0, Math.min(20, Math.round(Number(scores.studyPoints) || 0)));
    const safeViolation = Math.max(0, Math.min(25, Math.round(Number(scores.violationPoints) || 0)));
    const safeExtra = Math.max(0, Math.min(30, Math.round(Number(scores.extracurricularPoints) || 0)));
    const safeComm = Math.max(0, Math.min(15, Math.round(Number(scores.communityPoints) || 0)));
    const safeAchieve = Math.max(0, Math.min(10, Math.round(Number(scores.achievementPoints) || 0)));
    const safeTotal = safeStudy + safeViolation + safeExtra + safeComm + safeAchieve;

    const selfPayload = {
      studyPoints: safeStudy,
      violationPoints: safeViolation,
      extracurricularPoints: safeExtra,
      communityPoints: safeComm,
      achievementPoints: safeAchieve,
      totalPoints: safeTotal,
      selfComment: (scores.selfComment || "").trim().slice(0, 500),
      submittedAt: new Date().toISOString()
    };

    const updatedResults = results.map(r => {
      if (r.studentId.toLowerCase() === studentId.toLowerCase() && (!r.periodId || r.periodId === period.id)) {
        return { ...r, studentSelfScore: selfPayload };
      }
      return r;
    });
    setResults(updatedResults);
    saveToStorage("unihub_results", updatedResults);

    const matched = updatedResults.find(r => r.studentId.toLowerCase() === studentId.toLowerCase() && (!r.periodId || r.periodId === period.id));
    if (matched) {
      const docId = `${matched.studentId}_${matched.periodId || period.id}`;
      await setDoc(doc(db, "results", docId), sanitizeForFirestore(matched), { merge: true }).catch(err => {
        console.warn("Lỗi lưu phiếu tự chấm ĐRL Firestore:", err);
      });
    }
  };

  const saveCourseAttendanceSession = async (session: CourseAttendanceSession) => {
    if (!currentUser) return;
    const isAuthorized =
      currentUser.role === UserRole.ADMIN ||
      currentUser.role === UserRole.TRAINING_DEPT ||
      currentUser.role === UserRole.TEACHER;
    if (!isAuthorized) return;

    const now = new Date().toISOString();
    const clean = sanitizeForFirestore({
      ...session,
      id: session.id || `CATT_${session.assignmentId}_${session.sessionDate}_${Date.now()}`,
      classId: normalizeClassId(session.classId),
      createdAt: session.createdAt || now,
      updatedAt: now
    });

    setCourseAttendanceSessions(prev => {
      const exists = prev.some(s => s.id === clean.id);
      const next = exists ? prev.map(s => (s.id === clean.id ? clean : s)) : [clean, ...prev];
      try { localStorage.setItem("unihub_courseAttendanceSessions", JSON.stringify(next)); } catch {}
      return next;
    });
    await setDoc(doc(db, "courseAttendanceSessions", clean.id), clean, { merge: true });
  };

  const deleteCourseAttendanceSession = async (sessionId: string) => {
    if (!currentUser) return;
    const isAuthorized =
      currentUser.role === UserRole.ADMIN ||
      currentUser.role === UserRole.TRAINING_DEPT ||
      currentUser.role === UserRole.TEACHER;
    if (!isAuthorized) return;

    setCourseAttendanceSessions(prev => {
      const next = prev.filter(s => s.id !== sessionId);
      try { localStorage.setItem("unihub_courseAttendanceSessions", JSON.stringify(next)); } catch {}
      return next;
    });
    await deleteDoc(doc(db, "courseAttendanceSessions", sessionId)).catch(() => {});
  };

  const submitServiceRequest = async (
    req: Omit<StudentServiceRequest, "id" | "ticketCode" | "status" | "submittedAt" | "updatedAt" | "verificationCode">
  ): Promise<StudentServiceRequest> => {
    const now = new Date();
    const nowIso = now.toISOString();
    const randCode = Math.random().toString(36).slice(2, 6).toUpperCase();
    const ticketCode = `HS-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-${randCode}`;
    const verifySig = `${req.studentId.slice(-4).toUpperCase()}-${randCode}`;

    const item: StudentServiceRequest = sanitizeForFirestore({
      ...req,
      id: `SRV_${Date.now()}_${randCode}`,
      ticketCode,
      classId: normalizeClassId(req.classId),
      status: "SUBMITTED",
      submittedAt: nowIso,
      updatedAt: nowIso,
      verificationCode: verifySig
    });

    setServiceRequests(prev => {
      const next = [item, ...prev];
      try { localStorage.setItem("unihub_serviceRequests", JSON.stringify(next)); } catch {}
      return next;
    });
    await setDoc(doc(db, "serviceRequests", item.id), item, { merge: true });
    return item;
  };

  const updateServiceRequestStatus = async (
    requestId: string,
    status: ServiceRequestStatus,
    handlerNote?: string
  ) => {
    if (!currentUser) return;
    const isAuthorized =
      currentUser.role === UserRole.ADMIN ||
      currentUser.role === UserRole.TRAINING_DEPT ||
      currentUser.role === UserRole.FACULTY ||
      currentUser.role === UserRole.ADVISER;
    if (!isAuthorized) return;

    const nowIso = new Date().toISOString();
    const handlerName = currentUser.name || currentUser.username || "Cán bộ Một cửa";

    setServiceRequests(prev => {
      const next = prev.map(r =>
        r.id === requestId
          ? { ...r, status, handledBy: handlerName, handlerNote: handlerNote ?? r.handlerNote, updatedAt: nowIso }
          : r
      );
      try { localStorage.setItem("unihub_serviceRequests", JSON.stringify(next)); } catch {}
      return next;
    });
    await setDoc(
      doc(db, "serviceRequests", requestId),
      sanitizeForFirestore({
        status,
        handledBy: handlerName,
        ...(handlerNote !== undefined ? { handlerNote } : {}),
        updatedAt: nowIso
      }),
      { merge: true }
    );
  };

  const cancelServiceRequest = async (requestId: string) => {
    const target = serviceRequests.find(r => r.id === requestId);
    if (!target || !currentUser) return;
    const isOwner =
      currentUser.role === UserRole.STUDENT &&
      target.studentId.toLowerCase() === (currentUser.targetId || currentUser.username || "").toLowerCase() &&
      target.status === "SUBMITTED";
    const isStaff = currentUser.role === UserRole.ADMIN || currentUser.role === UserRole.TRAINING_DEPT;
    if (!isOwner && !isStaff) return;

    setServiceRequests(prev => {
      const next = prev.filter(r => r.id !== requestId);
      try { localStorage.setItem("unihub_serviceRequests", JSON.stringify(next)); } catch {}
      return next;
    });
    await deleteDoc(doc(db, "serviceRequests", requestId)).catch(() => {});
  };

  const saveResidencyRecord = async (record: Omit<StudentResidencyRecord, "updatedAt">) => {
    if (!currentUser) return;
    const docId = (record.id || record.studentId).trim();
    if (!docId) return;

    const clean: StudentResidencyRecord = sanitizeForFirestore({
      ...record,
      id: docId,
      studentId: record.studentId.trim(),
      classId: normalizeClassId(record.classId),
      verified: currentUser.role === UserRole.STUDENT ? false : Boolean(record.verified),
      updatedAt: new Date().toISOString()
    });

    setResidencyRecords(prev => {
      const exists = prev.some(r => r.id === docId || r.studentId === clean.studentId);
      const next = exists ? prev.map(r => (r.id === docId || r.studentId === clean.studentId ? clean : r)) : [clean, ...prev];
      try { localStorage.setItem("unihub_residencyRecords", JSON.stringify(next)); } catch {}
      return next;
    });
    await setDoc(doc(db, "residencyRecords", docId), clean, { merge: true });
  };

  const verifyResidencyRecord = async (studentId: string, verified: boolean, note?: string) => {
    if (!currentUser) return;
    const isAuthorized =
      currentUser.role === UserRole.ADMIN ||
      currentUser.role === UserRole.TRAINING_DEPT ||
      currentUser.role === UserRole.FACULTY ||
      currentUser.role === UserRole.ADVISER;
    if (!isAuthorized) return;

    const nowIso = new Date().toISOString();
    const verifier = currentUser.name || currentUser.username || "Cán bộ quản lý";

    setResidencyRecords(prev => {
      const next = prev.map(r =>
        r.studentId === studentId || r.id === studentId
          ? { ...r, verified, verifiedBy: verifier, verifiedAt: nowIso, ...(note !== undefined ? { note } : {}), updatedAt: nowIso }
          : r
      );
      try { localStorage.setItem("unihub_residencyRecords", JSON.stringify(next)); } catch {}
      return next;
    });
    await setDoc(
      doc(db, "residencyRecords", studentId),
      sanitizeForFirestore({
        verified,
        verifiedBy: verifier,
        verifiedAt: nowIso,
        ...(note !== undefined ? { note } : {}),
        updatedAt: nowIso
      }),
      { merge: true }
    );
  };

  const addEarlyWarningIntervention = async (entry: Omit<EarlyWarningIntervention, "id" | "createdAt">) => {
    if (!currentUser) return;
    const isAuthorized =
      currentUser.role === UserRole.ADMIN ||
      currentUser.role === UserRole.TRAINING_DEPT ||
      currentUser.role === UserRole.FACULTY ||
      currentUser.role === UserRole.ADVISER;
    if (!isAuthorized) return;

    const item: EarlyWarningIntervention = sanitizeForFirestore({
      ...entry,
      id: `EW_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      classId: normalizeClassId(entry.classId),
      createdAt: new Date().toISOString()
    });

    setEarlyWarningLogs(prev => {
      const next = [item, ...prev];
      try { localStorage.setItem("unihub_earlyWarningLogs", JSON.stringify(next)); } catch {}
      return next;
    });
    await setDoc(doc(db, "earlyWarningLogs", item.id), item, { merge: true });
  };

  const saveGraduationChecklist = async (checklist: StudentGraduationChecklist) => {
    if (!currentUser || !checklist.studentId) return;
    const clean: StudentGraduationChecklist = sanitizeForFirestore({
      ...checklist,
      updatedAt: new Date().toISOString()
    });
    setGraduationChecklists(prev => {
      const next = { ...prev, [clean.studentId]: clean };
      try { localStorage.setItem("unihub_graduationChecklists", JSON.stringify(next)); } catch {}
      return next;
    });
    await setDoc(doc(db, "graduationChecklists", clean.studentId), clean, { merge: true });
  };

  return (
    <UniHubContext.Provider value={{
      currentUser,
      period,
      users,
      criteria,
      students,
      organizations,
      members,
      activities,
      attendance,
      evidence,
      classReviews,
      facultyReviews,
      results,
      dailyAttendance,
      feedbacks,
      groupCriteria,
      announcements,
      schedules,
      groupAttendances,
      systemFeedbacks,
      systemNotifications,
      themeConfig,
      
      login,
      logout,
      updatePeriodStatus,
      importScheduleData,
      deleteScheduleSlot,
      clearSchedules,
      
      registerForActivity,
      submitEvidence,
      joinOrganizationRequest,
      updateStudentProfile,
      createActivity,
      updateActivity,
      deleteActivity,
      updateActivityStatus,
      approveMemberRequest,
      rejectMemberRequest,
      toggleClubRecruitment,
      assignMemberRole,
      updateAttendance,
      addBulkAttendance,
      createAnnouncement,
      updateAnnouncement,
      deleteAnnouncement,
      addMemberManual,
      deleteMember,
      updateMemberDetails,
      importMembersExcel,
      importAcademicData,
      toggleLearningDataLock,
      importNewClassesExcel,
      customClasses,
      addNewClass,
      renameClass,
      deleteClass,
      approveClassScores,
      toggleClassMeetingDuty,
      reportDailyAttendance,
      bulkApproveScores,
      reviewEvidence,
      approveAdviserScores,
      submitAdviserAdjustment,
      lockFacultyData,
      approveFacultyScores,
      importGroupCriteria,
      approveAdminScores,
      sendFeedback,
      resolveFeedback,
      sendSystemFeedback,
      addSystemNotification,
      adjustStudentScoreSpecific,
      updateCriteriaScore,
      bulkUpdateCriteria,
      resetToSeeds,
      createClubWithAccount,
      updateClubAndAccount,
      deleteClubAndAccount,
      activePortletTab,
      setActivePortletTab,
      selectedSemesterId,
      setSelectedSemesterId,
      createUserAccount,
      updateUserAccount,
      deleteUserAccount,
      normalizeAllAccounts,
      
      saveGroupSettings,
      reportGroupAttendance,
      approveGroupAttendance,
      rejectGroupAttendance,
      submitGroupLeaderScore,
      applyGroupLeaderScore,
      aggregateGroupAttendancesToDaily,
      sendGroupReminder,

      teacherAssignments,
      subjectGradeSheets,
      unlockRequests,
      gradeAppeals,
      gradeAuditLogs,
      gradingRules,
      saveTeacherAssignments,
      deleteTeacherAssignment,
      importTeacherAssignmentsExcel,
      saveSubjectGradeSheet,
      submitSubjectGradeSheet,
      requestGradeUnlock,
      approveUnlockRequest,
      rejectUnlockRequest,
      submitGradeAppeal,
      resolveGradeAppeal,
      addGradeAuditLog,
      updateGradingRules,
      aggregateSubjectGradesToSemesterGpa,
      restoreAllDataBackup,
      recycleBin,
      restoreClassFromRecycleBin,
      purgeClassPermanently,
      syncFreshFromCloud,

      // Credit Registration
      customSemesters,
      allSemesters,
      addCustomSemester,
      deleteCustomSemester,
      registrationPeriods,
      courseOfferings,
      creditEnrollments,
      saveRegistrationPeriod,
      deleteRegistrationPeriod,
      toggleRegistrationPeriodStatus,
      saveCourseOffering,
      deleteCourseOffering,
      importCourseOfferingsExcel,
      enrollCreditCourses,
      cancelCreditEnrollment,

      // Không gian Đại hội Chi đoàn cấp Phân hiệu (Kế hoạch v4)
      congressCampaigns,
      classCongresses,
      saveCongressCampaign,
      lockAndDistributeCampaign,
      finalizeCampaign,
      saveClassCongress,
      assignClassSecretary,
      submitCandidatesForApproval,
      reviewCandidates,
      openCongressBallotBox,
      closeCongressBallotBox,
      castCongressVote,
      appointCongressRoles,
      signCongressMinutes,
      submitCongressToAdmin,
      submitCongressMinutes,
      receiveCongressMinutesByAdviser,
      receiveCongressMinutesByYouthUnion,
      approveCongressFinal,
      setCongressYouthUnionPermission,

      // Giai đoạn 5: Các phân hệ Đại học Số chuyên nghiệp (V5)
      submitStudentSelfScore,
      courseAttendanceSessions,
      saveCourseAttendanceSession,
      deleteCourseAttendanceSession,
      serviceRequests,
      submitServiceRequest,
      updateServiceRequestStatus,
      cancelServiceRequest,
      residencyRecords,
      saveResidencyRecord,
      verifyResidencyRecord,
      earlyWarningLogs,
      addEarlyWarningIntervention,
      graduationChecklists,
      saveGraduationChecklist
    }}>
      {children}
    </UniHubContext.Provider>
  );
};

export const useUniHub = () => {
  const context = useContext(UniHubContext);
  if (context === undefined) {
    throw new Error("useUniHub must be used within a UniHubProvider");
  }
  return context;
};
