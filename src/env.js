import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  /**
   * Specify your server-side environment variables schema here. This way you can ensure the app
   * isn't built with invalid env vars.
   */
  server: {
    REDIS_URL: z.string().url(),
    AUTH_SECRET:
      process.env.NODE_ENV === "production"
        ? z.string()
        : z.string().optional(),
    DATABASE_URL: z.string().url(),
    GOOGLE_GENERATIVE_AI_API_KEY: z.string(),
    SERPER_API_KEY: z.string(),
    TAVILY_API_KEY: z.string(),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    LANGFUSE_SECRET_KEY: z.string(),
    LANGFUSE_PUBLIC_KEY: z.string(),
    LANGFUSE_BASEURL: z.string().url(),
    EVAL_DATASET: z.enum(["dev", "ci", "regression"]).default("dev"),
    SEARCH_RESULTS_COUNT: z.coerce.number().default(3),
    MAX_AI_STEPS: z.coerce.number().default(15),
    SCRAPE_URLS_MIN: z.coerce.number().default(2),
    SCRAPE_URLS_MAX: z.coerce.number().default(2),
    MIN_CITATIONS: z.coerce.number().default(3),
    DAILY_REQUEST_LIMIT: z.coerce.number().default(50),
    GLOBAL_RATE_LIMIT_REQUESTS: z.coerce.number().default(10),
    GLOBAL_RATE_LIMIT_WINDOW_MS: z.coerce.number().default(5000),
    GLOBAL_RATE_LIMIT_RETRIES: z.coerce.number().default(3),
  },

  /**
   * Specify your client-side environment variables schema here. This way you can ensure the app
   * isn't built with invalid env vars. To expose them to the client, prefix them with
   * `NEXT_PUBLIC_`.
   */
  client: {},

  /**
   * You can't destruct `process.env` as a regular object in the Next.js edge runtimes (e.g.
   * middlewares) or client-side so we need to destruct manually.
   */
  runtimeEnv: {
    REDIS_URL: process.env.REDIS_URL,
    AUTH_SECRET: process.env.AUTH_SECRET,
    DATABASE_URL: process.env.DATABASE_URL,
    GOOGLE_GENERATIVE_AI_API_KEY: process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    SERPER_API_KEY: process.env.SERPER_API_KEY,
    TAVILY_API_KEY: process.env.TAVILY_API_KEY,
    NODE_ENV: process.env.NODE_ENV,
    LANGFUSE_SECRET_KEY: process.env.LANGFUSE_SECRET_KEY,
    LANGFUSE_PUBLIC_KEY: process.env.LANGFUSE_PUBLIC_KEY,
    LANGFUSE_BASEURL: process.env.LANGFUSE_BASEURL,
    EVAL_DATASET: process.env.EVAL_DATASET,
    SEARCH_RESULTS_COUNT: process.env.SEARCH_RESULTS_COUNT,
    MAX_AI_STEPS: process.env.MAX_AI_STEPS,
    SCRAPE_URLS_MIN: process.env.SCRAPE_URLS_MIN,
    SCRAPE_URLS_MAX: process.env.SCRAPE_URLS_MAX,
    MIN_CITATIONS: process.env.MIN_CITATIONS,
    DAILY_REQUEST_LIMIT: process.env.DAILY_REQUEST_LIMIT,
    GLOBAL_RATE_LIMIT_REQUESTS: process.env.GLOBAL_RATE_LIMIT_REQUESTS,
    GLOBAL_RATE_LIMIT_WINDOW_MS: process.env.GLOBAL_RATE_LIMIT_WINDOW_MS,
    GLOBAL_RATE_LIMIT_RETRIES: process.env.GLOBAL_RATE_LIMIT_RETRIES,
  },
  /**
   * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially
   * useful for Docker builds.
   */
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  /**
   * Makes it so that empty strings are treated as undefined. `SOME_VAR: z.string()` and
   * `SOME_VAR=''` will throw an error.
   */
  emptyStringAsUndefined: true,
});
