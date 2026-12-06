
import {
  ActivityLog,
  CareerRecommendation,
  EmailVerificationToken,
  GithubEvaluation,
  Notification,
  PasswordResetToken,
  Profile,
  Resume,
  Session,
  SkillGapAnalysis,
  User,
  UserCareerPreference,
} from "../models";

import { discard } from "./files";

export async function deleteAccount(userId: string): Promise<void> {
  const filter = { userId };

  // Retrieve file references before deleting database records.
  const profile = await Profile.findOne(filter);

  const resumes = await Resume.find(filter)
    .select("storedFile")
    .lean();

  // Revoke existing sessions.
  await Session.updateMany(filter, {
    revokedAt: new Date(),
  });

  // Remove all uploaded and generated resumes.
  for (const resume of resumes) {
    if (resume.storedFile) {
      await discard("resumes", resume.storedFile);
    }
  }

  // Remove the profile picture.
  if (profile?.pictureFile) {
    await discard("pictures", profile.pictureFile);
  }

  // Remove account-specific application data.
  await Promise.all([
    Resume.deleteMany(filter),
    Profile.deleteMany(filter),
    UserCareerPreference.deleteMany(filter),
    CareerRecommendation.deleteMany(filter),
    SkillGapAnalysis.deleteMany(filter),
    GithubEvaluation.deleteMany(filter),
    Notification.deleteMany(filter),
    ActivityLog.deleteMany(filter),
    PasswordResetToken.deleteMany(filter),
    EmailVerificationToken.deleteMany(filter),
  ]);

  // Remove authentication sessions.
  await Session.deleteMany(filter);

  // Delete the user account after associated data is removed.
  await User.deleteOne({ _id: userId });
}
