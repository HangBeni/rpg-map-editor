import { lingui } from '@lingui/vite-plugin';
import { devtools } from '@tanstack/devtools-vite';
import { nitroV2Plugin } from '@tanstack/nitro-v2-vite-plugin';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react-swc';
import { defineConfig, loadEnv } from 'vite';
import tsConfigPaths from 'vite-tsconfig-paths';

export default defineConfig(() => {
  const env = loadEnv('', process.cwd(), '');
  return {
    server: { port: env.PORT ? +env.PORT : undefined, host: true },
    plugins: [
      devtools(),
      lingui(),
      tsConfigPaths(),
      tanstackStart(),
      nitroV2Plugin({ preset: 'bun', compatibilityDate: 'latest' }),
      viteReact({ plugins: [['@lingui/swc-plugin', {}]] }),
    ],
    // Workaround for this issue: https://github.com/resend/react-email/issues/2474
    resolve: {
      noExternal: [/^@react-email\//],
    },
  };
});
