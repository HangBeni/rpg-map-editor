import { z } from 'zod';

export const serverEnv = z
  .object({
    PORT: z.coerce.number().int().positive(),
    POSTGRES_HOST: z.string().min(1).trim(),
    POSTGRES_PORT: z.coerce.number().int().positive(),
    POSTGRES_USER: z.string().min(1).trim(),
    POSTGRES_PASSWORD: z.string().min(1).trim(),
    POSTGRES_DB: z.string().min(1).trim(),
    POSTGRES_SSL: z.stringbool(),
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
    POSTGRES_HOST: process.env.POSTGRES_HOST,
    POSTGRES_PORT: process.env.POSTGRES_PORT,
    POSTGRES_USER: process.env.POSTGRES_USER,
    POSTGRES_PASSWORD: process.env.POSTGRES_PASSWORD,
    POSTGRES_DB: process.env.POSTGRES_DB,
    POSTGRES_SSL: process.env.POSTGRES_SSL,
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
