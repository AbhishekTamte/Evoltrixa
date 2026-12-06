
import { Schema, model } from "mongoose";

const opts = { timestamps: true };
const owner = { type: Schema.Types.ObjectId, ref: "User", required: true, index: true } as const;
const text = (max = 200) => ({ type: String, trim: true, maxlength: max, default: "" });

export const User = model("User", new Schema({
  fullName: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, select: false },
  googleId: { type: String, unique: true, sparse: true },
  emailVerified: { type: Boolean, default: true },
  termsAcceptedAt: Date,
}, opts));

const sessionSchema = new Schema({
  userId: owner,
  familyId: { type: String, required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
}, opts);

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const Session = model("Session", sessionSchema);

const resetSchema = new Schema({
  userId: owner,
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  usedAt: { type: Date, default: null },
}, opts);

resetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const PasswordResetToken = model(
  "PasswordResetToken",
  resetSchema,
  "passwordResetTokens"
);

const emailVerificationSchema = new Schema({
  userId: owner,
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  usedAt: { type: Date, default: null },
}, opts);

emailVerificationSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

export const EmailVerificationToken = model(
  "EmailVerificationToken",
  emailVerificationSchema,
  "emailVerificationTokens"
);

export const Profile = model("Profile", new Schema({
  userId: { ...owner, unique: true },
  phone: text(30), location: text(), linkedinUrl: text(300), githubUrl: text(300), portfolioUrl: text(300),
  headline: text(160), summary: text(2000), pictureFile: text(),
  skills: [{ name: { type: String, required: true }, category: text(), level: { type: Number, min: 1, max: 4 }, years: { type: Number, min: 0, max: 60 } }],
  interests: [String], preferredDomains: [String],
  education: [{ institution: text(), degree: text(), branch: text(), currentYear: text(20), graduationYear: text(10), score: text(30), coursework: [String] }],
  experience: [{ company: text(), role: text(), employmentType: text(50), duration: text(100), description: text(3000), responsibilities: [String] }],
  projects: [{ name: text(), description: text(3000), technologies: [String], githubUrl: text(300), liveUrl: text(300), role: text() }],
  certifications: [{ name: text(), organization: text(), issueDate: text(30), credentialUrl: text(300) }],
  activities: [{ activity: text(), organization: text(), role: text(), description: text(2000), achievements: text(1000) }],
}, opts));

export const Resume = model("Resume", new Schema({
  userId: owner,
  originalName: text(255),
  storedFile: { type: String, required: true },
  kind: { type: String, enum: ["uploaded", "generated"], default: "uploaded" },
  size: Number,
  extraction: Schema.Types.Mixed,
  approvedAt: Date,
}, opts));

export const SkillTaxonomy = model("SkillTaxonomy", new Schema({
  name: { type: String, required: true, unique: true },
  category: String,
  type: String,
  synonyms: [String],
  related: [String],
  description: String,
}, opts), "skillTaxonomy");

export const CareerRole = model("CareerRole", new Schema({
  name: { type: String, required: true, unique: true },
  description: String,
  education: [String],
  projectTypes: [String],
  relatedRoles: [String],
  relatedCategories: [String],
}, opts), "careerRoles");

const roleSkillSchema = new Schema({
  role: { type: String, required: true },
  skill: { type: String, required: true },
  kind: { type: String, enum: ["required", "preferred"] },
  importance: Number,
  level: Number,
}, opts);

roleSkillSchema.index({ role: 1, skill: 1 }, { unique: true });
export const CareerRoleSkill = model(
  "CareerRoleSkill",
  roleSkillSchema,
  "careerRoleSkills"
);

export const UserCareerPreference = model("UserCareerPreference", new Schema({
  userId: { ...owner, unique: true },
  roles: [{ name: String, priority: Number }],
}, opts), "userCareerPreferences");

export const CareerRecommendation = model("CareerRecommendation", new Schema({
  userId: { ...owner, unique: true },
  result: Schema.Types.Mixed,
}, opts), "careerRecommendations");

export const SkillGapAnalysis = model("SkillGapAnalysis", new Schema({
  userId: owner,
  roles: [String],
  result: Schema.Types.Mixed,
}, opts), "skillGapAnalyses");

export const GithubEvaluation = model("GithubEvaluation", new Schema({
  userId: owner,
  repository: String,
  overallScore: Number,
  report: Schema.Types.Mixed,
}, opts), "githubEvaluations");

export const Notification = model("Notification", new Schema({
  userId: owner,
  title: text(),
  body: text(1000),
  dueAt: Date,
  readAt: Date,
}, opts));

export const ActivityLog = model("ActivityLog", new Schema({
  userId: owner,
  action: { type: String, required: true },
  detail: text(500),
}, opts), "activityLogs");


// Persistent request rate limiting.
const rateLimitSchema = new Schema({
  key: {
    type: String,
    required: true,
    unique: true,
  },

  totalHits: {
    type: Number,
    required: true,
    default: 0,
    min: 0,
  },

  resetAt: {
    type: Date,
    required: true,
  },
}, opts);

rateLimitSchema.index(
  { resetAt: 1 },
  { expireAfterSeconds: 0 }
);

export const RateLimitCounter = model(
  "RateLimitCounter",
  rateLimitSchema,
  "rateLimitCounters"
);

// Account-level brute-force protection.
const loginAttemptSchema = new Schema({
  accountKey: {
    type: String,
    required: true,
    unique: true,
  },

  failedAttempts: {
    type: Number,
    required: true,
    default: 0,
    min: 0,
  },

  firstFailedAt: {
    type: Date,
    required: true,
  },

  lockedUntil: {
    type: Date,
    default: null,
  },

  expiresAt: {
    type: Date,
    required: true,
  },
}, opts);

loginAttemptSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

export const LoginAttempt = model(
  "LoginAttempt",
  loginAttemptSchema,
  "loginAttempts"
);


export const allModels = [
  User,
  Session,
  PasswordResetToken,
  EmailVerificationToken,
  Profile,
  Resume,
  SkillTaxonomy,
  CareerRole,
  CareerRoleSkill,
  UserCareerPreference,
  SkillGapAnalysis,
  GithubEvaluation,
  Notification,
  ActivityLog,
  CareerRecommendation,
  RateLimitCounter,
  LoginAttempt,
];
