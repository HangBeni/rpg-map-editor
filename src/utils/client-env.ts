import { z } from 'zod';

export const clientEnv = z
  .object({
    VITE_PUBLIC_AUTH_BASE_URL: z.url().min(1).trim(),
  })
  .parse({
    VITE_PUBLIC_AUTH_BASE_URL: import.meta.env.VITE_PUBLIC_AUTH_BASE_URL,
  });
