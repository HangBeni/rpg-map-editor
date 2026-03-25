import { lingui } from '@lingui/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { devtools } from '@tanstack/devtools-vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react-swc';
import { nitro } from 'nitro/vite';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(() => {
  const env = loadEnv('', process.cwd(), '');
  const port = env.PORT ? +env.PORT : undefined;
  return {
    server: { port, host: true },
    plugins: [
      devtools(),
      lingui(),
      tanstackStart(),
      tailwindcss(),
      nitro({ preset: 'bun', compatibilityDate: 'latest' }),
      viteReact({ plugins: [['@lingui/swc-plugin', {}]] }),
      tailwindcss(),
    ],
    // Workaround for this issue: https://github.com/resend/react-email/issues/2474
    resolve: {
      noExternal: [/^@react-email\//],
      tsconfigPaths: true,
    },
  };
});
