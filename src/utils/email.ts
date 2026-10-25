import { Resend } from 'resend';

import { serverEnv } from '@/utils/server-env';

export const resend = new Resend(serverEnv.RESEND_API_KEY);
