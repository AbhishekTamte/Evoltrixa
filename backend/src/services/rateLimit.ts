import type {
  Store,
  Options,
  IncrementResponse,
} from "express-rate-limit";

import { RateLimitCounter } from "../models";

/**
 * MongoDB-backed rate limit storage.
 *
 * Counters survive application restarts and are
 * shared across backend instances.
 */
export class MongoRateLimitStore implements Store {
  private windowMs = 60_000;
  readonly prefix: string;

  readonly localKeys = false;

  constructor(prefix: string) {
    this.prefix = prefix;
  }

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  private storageKey(key: string): string {
    return `${this.prefix}:${key}`;
  }

  async increment(
    key: string
  ): Promise<IncrementResponse> {
    const storageKey = this.storageKey(key);

    const now = new Date();

    const resetAt = new Date(
      now.getTime() + this.windowMs
    );

    // Retry if concurrent requests attempt to create
    // the same counter simultaneously.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const counter =
          await RateLimitCounter.findOneAndUpdate(
            { key: storageKey },
            [
              {
                $set: {
                  key: storageKey,

                  totalHits: {
                    $cond: [
                      {
                        $gt: [
                          {
                            $ifNull: [
                              "$resetAt",
                              new Date(0),
                            ],
                          },
                          now,
                        ],
                      },
                      {
                        $add: [
                          {
                            $ifNull: [
                              "$totalHits",
                              0,
                            ],
                          },
                          1,
                        ],
                      },
                      1,
                    ],
                  },

                  resetAt: {
                    $cond: [
                      {
                        $gt: [
                          {
                            $ifNull: [
                              "$resetAt",
                              new Date(0),
                            ],
                          },
                          now,
                        ],
                      },
                      "$resetAt",
                      resetAt,
                    ],
                  },
                },
              },
            ],
            {
              upsert: true,
              new: true,
            }
          );

        if (!counter) {
          throw new Error(
            "Failed to update rate limit counter."
          );
        }

        return {
          totalHits: counter.totalHits,
          resetTime: counter.resetAt,
        };

      } catch (error) {
        const duplicate =
          (error as { code?: number }).code === 11000;

        if (duplicate && attempt < 2) {
          continue;
        }

        throw error;
      }
    }

    throw new Error(
      "Rate limit counter update failed."
    );
  }

  async get(
    key: string
  ): Promise<IncrementResponse | undefined> {
    const counter =
      await RateLimitCounter.findOne({
        key: this.storageKey(key),
        resetAt: {
          $gt: new Date(),
        },
      }).lean();

    if (!counter) {
      return undefined;
    }

    return {
      totalHits: counter.totalHits,
      resetTime: counter.resetAt,
    };
  }

  async decrement(key: string): Promise<void> {
    await RateLimitCounter.updateOne(
      {
        key: this.storageKey(key),

        totalHits: {
          $gt: 0,
        },

        resetAt: {
          $gt: new Date(),
        },
      },
      {
        $inc: {
          totalHits: -1,
        },
      }
    );
  }

  async resetKey(key: string): Promise<void> {
    await RateLimitCounter.deleteOne({
      key: this.storageKey(key),
    });
  }
}
