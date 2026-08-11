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
    ELECTRIC_URL: z.string().trim().url(),
    ELECTRIC_SECRET: z.string().min(1).trim(),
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
    ELECTRIC_URL: process.env.ELECTRIC_URL,
    ELECTRIC_SECRET: process.env.ELECTRIC_SECRET,
    MAIL_COMPANY_NAME: process.env.MAIL_COMPANY_NAME,
  });
