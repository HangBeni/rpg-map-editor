import { lingui } from '@lingui/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { devtools } from '@tanstack/devtools-vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { defineConfig, loadEnv } from 'vite';
import { z } from 'zod';

export default defineConfig(() => {
  const env = z
    .object({
      PORT: z.coerce.number().int().min(1).max(65535).default(3000),
      VITE_PUBLIC_AUTH_BASE_URL: z.url().min(1).trim(),
    })
    .parse(loadEnv('', process.cwd(), ''));
  return {
    server: { port: env.PORT, host: true, strictPort: true },
    plugins: [
      devtools(),
      lingui({ macroTransform: true }),
      tanstackStart(),
      tailwindcss(),
      nitro({
        preset: 'bun',
        compatibilityDate: 'latest',
        serverDir: './src/nitro',
        features: { websocket: true },
        plugins: [
          './src/server/plugins/session-cleanup.ts',
          './src/server/plugins/collection-sync.ts',
        ],
      }),
      viteReact({ compiler: true }),
    ],
    resolve: {
      tsconfigPaths: true,
    },
    // Kept from main's stable build: better-auth must stay out of the bundle.
    ssr: {
      external: ['better-auth'],
    },
  };
});
