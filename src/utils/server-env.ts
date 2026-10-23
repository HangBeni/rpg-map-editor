import { z } from 'zod';

export const serverEnv = z
  .object({
    // Optional: Vercel serverless handlers do not need a listening port.
    PORT: z.coerce.number().int().positive().default(3000),
    BETTER_AUTH_SECRET: z.string().min(1).trim(),
    BETTER_AUTH_URL: z.string().min(1).trim(),
    S3_ENDPOINT: z.string().min(1).trim().default('localhost'),
    S3_PORT: z.coerce.number().int().positive().default(9000),
    S3_USE_SSL: z.stringbool().default(false),
    S3_ACCESS_KEY_ID: z.string().min(1).trim().default('rustfsadmin'),
    S3_SECRET_ACCESS_KEY: z.string().min(1).trim().default('rustfsadmin'),
    S3_BUCKET: z.string().min(1).trim().default('rpg-map-editor'),
    ALLOWED_ORIGINS: z
      .array(z.string().min(1))
      .default(['http://localhost:3000']),
  })
  .parse({
    PORT: process.env.PORT,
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
  });
