
import { createHmac } from "node:crypto";
import { LoginAttempt } from "../models";
import { env } from "../config/env";
import { ApiError } from "../middleware/errors";

export const MAX_FAILED_ATTEMPTS = 5;
export const FAILURE_WINDOW_MS = 15 * 60 * 1000;
export const LOCKOUT_MS = 15 * 60 * 1000;

/**
 * Protect email addresses stored in login attempt records.
 */
export function accountKey(email: string): string {
  return createHmac("sha256", env.JWT_SECRET)
    .update("login-protection:")
    .update(email.trim().toLowerCase())
    .digest("hex");
}

/**
 * Reject login attempts while the account is locked.
 */
export async function checkAccountLock(
  email: string
): Promise<void> {
  const attempt = await LoginAttempt.findOne({
    accountKey: accountKey(email),
    lockedUntil: {
      $gt: new Date(),
    },
  }).lean();

  if (attempt?.lockedUntil) {
    const remaining = Math.max(
      1,
      Math.ceil(
        (attempt.lockedUntil.getTime() - Date.now()) / 60_000
      )
    );

    throw new ApiError(
      429,
      "account_locked",
      `Too many failed login attempts. Try again in ${remaining} minute(s).`
    );
  }
}

/**
 * Atomically record a failed login attempt.
 */
export async function recordFailedLogin(
  email: string
): Promise<void> {
  const key = accountKey(email);

  const now = new Date();

  const windowStart = new Date(
    now.getTime() - FAILURE_WINDOW_MS
  );

  const lockedUntil = new Date(
    now.getTime() + LOCKOUT_MS
  );

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await LoginAttempt.findOneAndUpdate(
        { accountKey: key },
        [
          {
            $set: {
              accountKey: key,

              currentlyLocked: {
                $gt: [
                  {
                    $ifNull: [
                      "$lockedUntil",
                      new Date(0),
                    ],
                  },
                  now,
                ],
              },

              activeWindow: {
                $and: [
                  {
                    $gte: [
                      {
                        $ifNull: [
                          "$firstFailedAt",
                          new Date(0),
                        ],
                      },
                      windowStart,
                    ],
                  },
                  {
                    $eq: [
                      {
                        $ifNull: [
                          "$lockedUntil",
                          null,
                        ],
                      },
                      null,
                    ],
                  },
                ],
              },
            },
          },

          {
            $set: {
              failedAttempts: {
                $cond: [
                  "$currentlyLocked",
                  "$failedAttempts",
                  {
                    $cond: [
                      "$activeWindow",
                      {
                        $add: [
                          {
                            $ifNull: [
                              "$failedAttempts",
                              0,
                            ],
                          },
                          1,
                        ],
                      },
                      1,
                    ],
                  },
                ],
              },

              firstFailedAt: {
                $cond: [
                  {
                    $or: [
                      "$currentlyLocked",
                      "$activeWindow",
                    ],
                  },
                  "$firstFailedAt",
                  now,
                ],
              },
            },
          },

          {
            $set: {
              lockedUntil: {
                $cond: [
                  "$currentlyLocked",
                  "$lockedUntil",
                  {
                    $cond: [
                      {
                        $gte: [
                          "$failedAttempts",
                          MAX_FAILED_ATTEMPTS,
                        ],
                      },
                      lockedUntil,
                      null,
                    ],
                  },
                ],
              },
            },
          },

          {
            $set: {
              expiresAt: {
                $ifNull: [
                  "$lockedUntil",
                  {
                    $add: [
                      "$firstFailedAt",
                      FAILURE_WINDOW_MS,
                    ],
                  },
                ],
              },
            },
          },

          {
            $unset: [
              "currentlyLocked",
              "activeWindow",
            ],
          },
        ],
        {
          upsert: true,
          new: true,
        }
      );

      return;

    } catch (error) {
      const duplicate =
        (error as { code?: number }).code === 11000;

      if (duplicate && attempt < 2) {
        continue;
      }

      throw error;
    }
  }
}

/**
 * Clear failed attempts after successful authentication,
 * password reset or permanent account deletion.
 */
export async function clearFailedLogins(
  email: string
): Promise<void> {
  await LoginAttempt.deleteOne({
    accountKey: accountKey(email),
  });
}
