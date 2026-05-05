import { createMiddleware, createStart } from '@tanstack/react-start';

import { getLocaleFromRequest } from '@/utils/lingui/i18n.server';

import { dynamicActivate } from './utils/lingui/i18n';

const localeMiddleware = createMiddleware().server(
  async ({ request, next }) => {
    await dynamicActivate(getLocaleFromRequest(request));
    return next();
  }
);

export const startInstance = createStart(() => {
  return {
    requestMiddleware: [localeMiddleware],
  };
});
