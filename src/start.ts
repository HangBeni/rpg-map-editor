import {
  createCsrfMiddleware,
  createMiddleware,
  createStart,
} from '@tanstack/react-start';

import { getLocaleFromRequest } from '@/utils/lingui/i18n.server';

import { dynamicActivate } from './utils/lingui/i18n';

const localeMiddleware = createMiddleware().server(
  async ({ request, next }) => {
    await dynamicActivate(getLocaleFromRequest(request));
    return next();
  }
);

// Server functions (avatar upload, asset upload/manipulation) are same-origin
// RPC endpoints. Validate their Origin/Sec-Fetch-Site to block cross-site
// (CSRF) requests. Only serverFn requests are checked, so page routes and tRPC
// are unaffected.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === 'serverFn',
});

export const startInstance = createStart(() => {
  return {
    requestMiddleware: [csrfMiddleware, localeMiddleware],
  };
});
