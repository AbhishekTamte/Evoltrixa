
import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({
  path: path.resolve(__dirname, "../../.env"),
});

const booleanEnv = z.enum(["true", "false"])
  .transform((value) => value === "true");

const schema = z.object({
  MONGODB_URI: z.string().min(1),

  JWT_SECRET: z.string()
    .min(32, "must be at least 32 characters"),

  AI_SERVICE_URL: z.string()
    .url()
    .default("http://127.0.0.1:8000"),

  AI_SERVICE_KEY: z.string()
    .default(""),

  PORT: z.coerce.number()
    .int()
    .min(1)
    .max(65535)
    .default(5000),

  // Number of trusted reverse proxy hops.
  // Zero means direct connections without a reverse proxy.
  TRUST_PROXY: z.coerce.number()
    .int()
    .min(0)
    .max(10)
    .default(0),

  FRONTEND_URL: z.string()
    .url()
    .default("http://localhost:5173"),

  // Email configuration.
  SMTP_HOST: z.string().default(""),
  SMTP_PORT: z.string().default(""),
  SMTP_USER: z.string().default(""),
  SMTP_PASS: z.string().default(""),
  MAIL_FROM: z.string().default(""),

  // Google authentication.
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),

  // Application environment.
  NODE_ENV: z.enum([
    "development",
    "test",
    "production",
  ]).default("development"),

  // AES-256-GCM encryption key.
  FILE_ENCRYPTION_KEY: z.string()
    .regex(
      /^[a-fA-F0-9]{64}$/,
      "must contain exactly 64 hexadecimal characters"
    )
    .optional(),

  // ClamAV malware scanning.
  CLAMAV_ENABLED: booleanEnv.default(false),

  CLAMAV_HOST: z.string()
    .trim()
    .min(1)
    .default("127.0.0.1"),

  CLAMAV_PORT: z.coerce.number()
    .int()
    .min(1)
    .max(65535)
    .default(3310),

  CLAMAV_REQUIRED: booleanEnv.default(false),

  CLAMAV_TIMEOUT_MS: z.coerce.number()
    .int()
    .min(1000)
    .max(120000)
    .default(15000),

}).superRefine((config, ctx) => {

  // Encryption is mandatory outside tests.
  if (
    config.NODE_ENV !== "test" &&
    !config.FILE_ENCRYPTION_KEY
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["FILE_ENCRYPTION_KEY"],
      message:
        'Encryption key is required. Run "npm run env:init".',
    });
  }

  // AI service authentication is mandatory outside tests.
  if (
    config.NODE_ENV !== "test" &&
    !/^[a-fA-F0-9]{64}$/.test(config.AI_SERVICE_KEY)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["AI_SERVICE_KEY"],
      message:
        "A shared 64-character hexadecimal AI service key is required.",
    });
  }

  // Required scanning cannot work when disabled.
  if (
    config.CLAMAV_REQUIRED &&
    !config.CLAMAV_ENABLED
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["CLAMAV_ENABLED"],
      message:
        "Must be true when CLAMAV_REQUIRED is true.",
    });
  }

  // Production uploads must never bypass malware scanning.
  if (config.NODE_ENV === "production") {

    if (!config.CLAMAV_ENABLED) {
      ctx.addIssue({
        code: "custom",
        path: ["CLAMAV_ENABLED"],
        message:
          "Malware scanning must be enabled in production.",
      });
    }

    if (!config.CLAMAV_REQUIRED) {
      ctx.addIssue({
        code: "custom",
        path: ["CLAMAV_REQUIRED"],
        message:
          "Malware scanning must be required in production.",
      });
    }
  }
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const problems = parsed.error.issues
    .map((issue) =>
      `  ${issue.path.join(".")}: ${issue.message}`
    )
    .join("\n");

  throw new Error(
    `Invalid configuration. Run "npm run env:init" or edit backend/.env\n${problems}`
  );
}

export const env = parsed.data;
