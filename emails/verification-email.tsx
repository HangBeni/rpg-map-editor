import Email from '@emails/_email';
import { msg } from '@lingui/core/macro';
import type { User } from 'better-auth';
import type { CSSProperties } from 'react';
import { Button, Section, Text, render } from 'react-email';

import { resend } from '@/utils/email';
import { getI18n } from '@/utils/lingui/i18n.server';
import type { Locale } from '@/utils/lingui/locales';
import { appName } from '@/utils/name';
import { serverEnv } from '@/utils/server-env';

type VerificationData = { user: User; url: string; newEmail?: string };

export const sendVerificationEmail = async (
  data: VerificationData,
  locale: Locale
) => {
  const i18n = getI18n(undefined, { override: locale });
  const year = new Date().getFullYear();
  const subject = data.newEmail
    ? i18n.t(msg`Confirm your email change`)
    : i18n.t(msg`Verify your email address`);
  const html = await render(
    <VerificationEmail
      data={data}
      locale={locale}
      year={year}
      subject={subject}
    />
  );
  const { error } = await resend.emails.send({
    from: serverEnv.EMAIL_FROM ?? `${appName} <onboarding@example.com>`,
    to: data.user.email,
    subject,
    html,
  });
  if (error) throw new Error('Could not send verification email');
};

export default function VerificationEmail({
  data,
  locale,
  year,
  subject,
}: {
  data: VerificationData;
  locale: Locale;
  year: number;
  subject: string;
}) {
  const i18n = getI18n(undefined, { override: locale });
  return (
    <Email
      appName={appName}
      i18n={i18n}
      preview={subject}
      title={subject}
      year={year}>
      <Section style={content}>
        <Text style={bodyText}>
          {data.newEmail
            ? i18n.t(
                msg`Approve the change to ${data.newEmail}. Then check that inbox for a second link to finish the change.`
              )
            : i18n.t(
                msg`We received a request to verify your email address. Use the link below to verify.`
              )}
        </Text>
        <Section style={linkBox}>
          <Text style={linkLabel}>{i18n.t(msg`Your verification link:`)}</Text>
          <Button href={data.url} style={button}>
            {i18n.t(msg`Click here`)}
          </Button>
          <Text style={rawUrl}>{data.url}</Text>
        </Section>
        <Text style={note}>
          {i18n.t(msg`If you did not request this, ignore this email.`)}
        </Text>
      </Section>
    </Email>
  );
}

const content: CSSProperties = {
  padding: '0 32px 32px',
  textAlign: 'center',
};

const bodyText: CSSProperties = {
  color: '#475569',
  fontSize: '16px',
  lineHeight: '24px',
  margin: '0 0 24px',
};

const linkBox: CSSProperties = {
  backgroundColor: '#f8fafc',
  borderRadius: '12px',
  border: '1px solid #e2e8f0',
  padding: '32px',
  textAlign: 'center',
};

const linkLabel: CSSProperties = {
  color: '#64748b',
  fontSize: '14px',
  fontWeight: '500',
  margin: '0 0 16px',
};

const button: CSSProperties = {
  backgroundColor: '#2563eb',
  borderRadius: '8px',
  color: '#ffffff',
  fontSize: '14px',
  fontWeight: '600',
  padding: '12px 24px',
  textDecoration: 'none',
};

const rawUrl: CSSProperties = {
  color: '#94a3b8',
  fontSize: '13px',
  margin: '16px 0 0',
  wordBreak: 'break-all',
};

const note: CSSProperties = {
  color: '#64748b',
  fontSize: '14px',
  lineHeight: '20px',
  margin: '24px 0 0',
};
