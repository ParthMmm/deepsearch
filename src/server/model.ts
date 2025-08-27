import { google } from "@ai-sdk/google";

export const model = google("gemini-2.0-flash");
export const factualityModel = google("gemini-2.0-flash");
export const summaryModel = google("gemini-2.0-flash-lite");
export const guardrailModel = google("gemini-2.0-flash-lite");
