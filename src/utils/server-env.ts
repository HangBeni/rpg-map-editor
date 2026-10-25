import { z } from 'zod';

export const serverEnv = z
  .object({
    BETTER_AUTH_SECRET: z.string().trim().min(1),
    BETTER_AUTH_URL: z.url(),
    // MinIO expects a bare host (protocol comes from S3_USE_SSL), so strip any scheme.
    S3_ENDPOINT: z
      .string()
      .min(1)
      .trim()
      .transform((v) => v.replace(/^https?:\/\//, ''))
      .default('localhost'),
    S3_PORT: z.coerce.number().int().min(1).max(65535).default(9000),
    S3_USE_SSL: z.stringbool().default(false),
    S3_ACCESS_KEY_ID: z.string().trim().min(1).default('rustfsadmin'),
    S3_SECRET_ACCESS_KEY: z.string().trim().min(1).default('rustfsadmin'),
    S3_BUCKET: z.string().trim().min(1).default('rpg-map-editor'),
    ALLOWED_ORIGINS: z.array(z.url()).default(['http://localhost:3000']),
    RESEND_API_KEY: z.string().trim().min(1),
    EMAIL_FROM: z.string().trim().min(1),
    OWNER_EMAIL: z.string().trim().toLowerCase().pipe(z.email()),
  })
  .parse({
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
    S3_ENDPOINT: process.env.S3_ENDPOINT,
    S3_PORT: process.env.S3_PORT,
    S3_USE_SSL: process.env.S3_USE_SSL,
    S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY,
    S3_BUCKET: process.env.S3_BUCKET,
    ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS
      ? process.env.ALLOWED_ORIGINS.split(',').map((s) => s.trim())
      : undefined,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    OWNER_EMAIL: process.env.OWNER_EMAIL,
  });
