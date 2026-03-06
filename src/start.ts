import { createMiddleware, createStart } from '@tanstack/react-start';

import { dynamicActivate } from '@/utils/lingui/i18n';
import { getLocaleFromRequest } from '@/utils/lingui/i18n.server';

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
