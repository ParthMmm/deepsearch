import { sql } from "drizzle-orm";
import { setTimeout } from "node:timers/promises";
import { db } from "./db";
import { requests } from "./db/schema";
import { redis } from "./redis/redis";
import { env } from "~/env";

export interface RateLimitConfig {
  // Maximum number of requests
  maxRequests: number;
  // Time window in milliseconds
  windowMs: number;
  keyPrefix?: string;
  // Maximum number of retries before failing
  maxRetries?: number;
}

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  // Unix timestamp when the window resets
  resetTime: number;
  // Current number of requests in window
  totalHits: number;
  // Wait for the rate limit to reset,
  // passing a maximum number of retries
  // to avoid infinite recursion
  retry: () => Promise<boolean>;
}

export class RateLimitError extends Error {
  constructor(message: string, public readonly requestCount: number, public readonly limit: number) {
    super(message);
    this.name = "RateLimitError";
  }
}

export async function checkRateLimit(userId: string): Promise<void> {
  // Get user info to check if they're an admin
  const user = await db.query.users.findFirst({
    where: (users, { eq }) => eq(users.id, userId),
    columns: { isAdmin: true },
  });

  if (!user) {
    throw new Error("User not found");
  }

  // Admin users bypass rate limiting
  if (user.isAdmin) {
    return;
  }

  // Count requests made today
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  
  const requestCount = await db
    .select({ count: sql<number>`count(*)` })
    .from(requests)
    .where(sql`${requests.userId} = ${userId} AND ${requests.createdAt} >= ${today}`)
    .then(result => Number(result[0]?.count ?? 0));

  if (requestCount >= env.DAILY_REQUEST_LIMIT) {
    throw new RateLimitError(
      `Daily request limit of ${env.DAILY_REQUEST_LIMIT} exceeded. Current count: ${requestCount}`,
      requestCount,
      env.DAILY_REQUEST_LIMIT
    );
  }
}

export async function recordRequest(userId: string, promptTokens: number, completionTokens: number): Promise<void> {
  await db.insert(requests).values({
    userId,
    inputTokens: promptTokens,
    outputTokens: completionTokens,
  });
}

/**
 * Records a new request in the rate limit window
 */
export async function recordRateLimit({
  windowMs,
  keyPrefix = "rate_limit",
}: Pick<
  RateLimitConfig,
  "windowMs" | "keyPrefix"
>): Promise<void> {
  const now = Date.now();
  const windowStart =
    Math.floor(now / windowMs) * windowMs;
  const key = `${keyPrefix}:${windowStart}`;

  try {
    const pipeline = redis.pipeline();
    pipeline.incr(key);
    pipeline.expire(key, Math.ceil(windowMs / 1000));

    const results = await pipeline.exec();

    if (!results) {
      throw new Error(
        "Redis pipeline execution failed",
      );
    }
  } catch (error) {
    console.error(
      "Rate limit recording failed:",
      error,
    );
    throw error;
  }
}

/**
 * Checks if a request is allowed under the current rate limit
 * without incrementing the counter
 */
export async function checkGlobalRateLimit({
  maxRequests,
  windowMs,
  keyPrefix = "rate_limit",
  maxRetries = 3,
}: RateLimitConfig): Promise<RateLimitResult> {
  const now = Date.now();
  const windowStart =
    Math.floor(now / windowMs) * windowMs;
  const key = `${keyPrefix}:${windowStart}`;

  try {
    const currentCount = await redis.get(key);
    const count = currentCount
      ? parseInt(currentCount, 10)
      : 0;

    const allowed = count < maxRequests;
    const remaining = Math.max(0, maxRequests - count);
    const resetTime = windowStart + windowMs;

    let retryCount = 0;

    const retry = async (): Promise<boolean> => {
      if (!allowed) {
        const waitTime = resetTime - Date.now();
        if (waitTime > 0) {
          await setTimeout(waitTime);
        }

        // Check rate limit again after waiting
        const retryResult = await checkGlobalRateLimit({
          maxRequests,
          windowMs,
          keyPrefix,
          maxRetries,
        });

        if (!retryResult.allowed) {
          if (retryCount >= maxRetries) {
            return false;
          }
          retryCount++;
          return await retryResult.retry();
        }
        return true;
      }
      return true;
    };

    return {
      allowed,
      remaining,
      resetTime,
      totalHits: count,
      retry,
    };
  } catch (error) {
    console.error("Rate limit check failed:", error);
    // Fail open
    return {
      allowed: true,
      remaining: maxRequests - 1,
      resetTime: windowStart + windowMs,
      totalHits: 0,
      retry: async () => true,
    };
  }
}