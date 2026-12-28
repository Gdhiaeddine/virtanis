import { HttpException, Injectable } from '@nestjs/common';
import { sendEmailSafe } from '../lib/mailer.js';
import { formatErrorForLog } from '../common/log-sanitizer.js';
import type { ContactHeaders } from './contact.dto.js';
import { ContactDto } from './contact.dto.js';

const RECIPIENT_EMAIL =
  process.env.SUPPORT_NOTIFICATION_EMAIL?.trim() ||
  process.env.ADMIN_NOTIFICATION_EMAIL?.trim() ||
  '';
const CONTACT_FORM_HEADER = 'virtanis-contact-form';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildEmailHtml({
  name,
  email,
  subject,
  message,
}: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): string {
  return `
    <!doctype html>
    <html>
      <body style="margin:0;background:#050505;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;color:#ffffff;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:680px;margin:0 auto;background:#101114;border:1px solid #24262d;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="padding:30px 32px;background:linear-gradient(135deg,#141821 0%,#08090b 100%);border-bottom:1px solid #24262d;">
              <p style="margin:0 0 10px;color:#4da3ff;font-size:12px;letter-spacing:3px;text-transform:uppercase;font-weight:700;">Portfolio Contact</p>
              <h1 style="margin:0;color:#ffffff;font-size:28px;line-height:1.2;font-weight:700;">New project message</h1>
              <p style="margin:12px 0 0;color:#a1a1aa;font-size:15px;line-height:1.6;">Someone reached out from your website contact form.</p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="padding:14px 0;border-bottom:1px solid #24262d;">
                    <p style="margin:0 0 6px;color:#6f7685;font-size:11px;letter-spacing:2px;text-transform:uppercase;">Name</p>
                    <p style="margin:0;color:#ffffff;font-size:16px;font-weight:700;">${name}</p>
                  </td>
                </tr>
                <tr>
                  <td style="padding:14px 0;border-bottom:1px solid #24262d;">
                    <p style="margin:0 0 6px;color:#6f7685;font-size:11px;letter-spacing:2px;text-transform:uppercase;">Email</p>
                    <a href="mailto:${email}" style="color:#4da3ff;font-size:16px;font-weight:700;text-decoration:none;">${email}</a>
                  </td>
                </tr>
                <tr>
                  <td style="padding:14px 0;border-bottom:1px solid #24262d;">
                    <p style="margin:0 0 6px;color:#6f7685;font-size:11px;letter-spacing:2px;text-transform:uppercase;">Subject</p>
                    <p style="margin:0;color:#ffffff;font-size:16px;font-weight:700;">${subject}</p>
                  </td>
                </tr>
              </table>

              <div style="margin-top:24px;padding:22px;background:#0b0d11;border:1px solid #24262d;border-radius:12px;">
                <p style="margin:0 0 12px;color:#6f7685;font-size:11px;letter-spacing:2px;text-transform:uppercase;">Message</p>
                <p style="margin:0;color:#e5e7eb;font-size:16px;line-height:1.75;">${message}</p>
              </div>

              <table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:28px;">
                <tr>
                  <td>
                    <a href="mailto:${email}?subject=Re:%20${encodeURIComponent(subject)}" style="display:inline-block;background:#ffffff;color:#050505;padding:13px 20px;border-radius:8px;font-size:14px;font-weight:700;text-decoration:none;">Reply to ${name}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px;background:#08090b;border-top:1px solid #24262d;">
              <p style="margin:0;color:#6f7685;font-size:12px;line-height:1.5;">Sent automatically from dhiaeddine portfolio contact form.</p>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;
}

function getAllowedOrigins(requestOrigin: string) {
  const configuredOrigins = process.env.CONTACT_ALLOWED_ORIGINS?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return new Set([requestOrigin, ...(configuredOrigins ?? [])]);
}

function isSameOriginContactRequest(
  requestOrigin: string,
  headers: ContactHeaders,
) {
  const allowedOrigins = getAllowedOrigins(requestOrigin);
  const origin = headers.origin;
  const referer = headers.referer;
  const source = headers.contactFormSource;

  if (source !== CONTACT_FORM_HEADER) {
    return false;
  }

  if (origin) {
    return allowedOrigins.has(origin);
  }

  if (!referer) {
    return false;
  }

  try {
    return allowedOrigins.has(new URL(referer).origin);
  } catch {
    return false;
  }
}

@Injectable()
export class ContactService {
  async submit(
    body: ContactDto,
    requestOrigin: string,
    headers: ContactHeaders,
  ) {
    if (!process.env.RESEND_API_KEY) {
      throw new HttpException('Email service is not configured.', 500);
    }

    if (!isSameOriginContactRequest(requestOrigin, headers)) {
      throw new HttpException('This request is not allowed.', 403);
    }

    const safeName = escapeHtml(body.name);
    const safeEmail = escapeHtml(body.email);
    const safeSubject = escapeHtml(body.subject);
    const safeMessage = escapeHtml(body.message).replaceAll('\n', '<br />');

    try {
      if (RECIPIENT_EMAIL) {
        await sendEmailSafe({
          to: RECIPIENT_EMAIL,
        replyTo: body.email,
        subject: `Portfolio contact: ${body.subject}`,
        html: buildEmailHtml({
          name: safeName,
          email: safeEmail,
          subject: safeSubject,
          message: safeMessage,
        }),
        });
      }

      return { ok: true };
    } catch (error) {
      console.error('Failed to send contact email:', formatErrorForLog(error));
      throw new HttpException(
        'Could not send your message. Please try again.',
        500,
      );
    }
  }

  private escapeHtml(value: string): string {
    return value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }
}