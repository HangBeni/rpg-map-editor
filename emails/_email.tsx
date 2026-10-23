import type { CSSProperties } from 'react';
import type { I18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import {
  Body,
  Container,
  Head,
  Html,
  Preview,
  Section,
  Text,
} from '@react-email/components';

type Props = {
  children: React.ReactNode;
  preview: string;
  appName: string;
  i18n: I18n;
  title: string;
  year: number;
};

const body: CSSProperties = {
  backgroundColor: '#f8fafc',
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  margin: '0 auto',
  padding: '32px 16px',
};

const container: CSSProperties = {
  backgroundColor: '#ffffff',
  borderRadius: '12px',
  border: '1px solid #e2e8f0',
  margin: '0 auto',
  maxWidth: '600px',
};

const header: CSSProperties = {
  borderBottom: '1px solid #e2e8f0',
  padding: '32px',
  textAlign: 'center',
};

const headerTitle: CSSProperties = {
  color: '#0f172a',
  fontSize: '24px',
  fontWeight: '600',
  lineHeight: '1',
  margin: '0',
};

const titleSection: CSSProperties = {
  padding: '32px 32px 0',
  textAlign: 'center',
};

const titleStyle: CSSProperties = {
  color: '#0f172a',
  fontSize: '20px',
  fontWeight: '600',
  lineHeight: '28px',
  margin: '0',
};

const footer: CSSProperties = {
  borderTop: '1px solid #e2e8f0',
  padding: '32px',
  textAlign: 'center',
};

const footerText: CSSProperties = {
  color: '#94a3b8',
  fontSize: '12px',
  lineHeight: '20px',
  margin: '0',
};

export default function Email({
  children,
  preview,
  appName,
  i18n,
  title,
  year,
}: Props) {
  return (
    <Html>
      <Head />
      <Preview>{preview}</Preview>
      <Body style={body}>
        <Container style={container}>
          <Section style={header}>
            <h1 style={headerTitle}>{appName}</h1>
          </Section>
          <Section style={titleSection}>
            <h2 style={titleStyle}>{title}</h2>
          </Section>
          {children}
          <Section style={footer}>
            <Text style={footerText}>
              {i18n.t(
                msg`This email was sent automatically. Do not reply to this address.`,
              )}
            </Text>
            <Text style={footerText}>
              &copy; {year} {appName}
            </Text>
            <Text style={footerText}>{i18n.t(msg`All rights reserved.`)}</Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}
