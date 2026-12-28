import {
  formatErrorForLog,
  redactSecrets,
  sanitizeLogValue,
} from '../common/log-sanitizer.js';
import {
  renderBilingualEmail,
  type EmailLocale,
  type EmailTemplateKey,
} from './email-templates.js';

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

const FROM_EMAIL =
  process.env.BREVO_FROM_EMAIL?.trim() || 'onboarding@virtanis.net';
const FROM_NAME = 'Virtanis Hosting';
const SUPPORT_EMAIL =
  process.env.SUPPORT_NOTIFICATION_EMAIL?.trim() ||
  process.env.ADMIN_NOTIFICATION_EMAIL?.trim() ||
  '';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderEmailLayout(
  eyebrow: string,
  heading: string,
  bodyHtml: string,
): string {
  return `
    <div style="background:#050505;color:#ffffff;padding:28px;font-family:Arial,sans-serif;border-radius:12px;max-width:600px;">
      <p style="color:#ef4444;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 8px;">${escapeHtml(eyebrow)}</p>
      <h1 style="margin:0 0 14px;font-size:21px;color:#ffffff;">${escapeHtml(heading)}</h1>
      ${bodyHtml}
      <hr style="border:none;border-top:1px solid #262626;margin:20px 0;" />
      <p style="color:#71717a;font-size:11px;margin:0;">Virtanis Hosting — https://virtanis.net • DZD Billing &amp; Algerian Cloud Infrastructure</p>
    </div>
  `;
}

export interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
  attachments?: Array<{
    filename: string;
    content: Buffer;
    contentType?: string;
  }>;
}

/**
 * Strict transactional email sender via Brevo. Throws on missing configuration,
 * non-2xx HTTP responses, or network failures so BullMQ workers can retry
 * and route permanent failures to DLQ + EmailLog.
 */
export async function sendEmailStrict(
  params: SendEmailParams,
): Promise<{ messageId?: string }> {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    throw new Error('BREVO_API_KEY is not configured');
  }

  const attachments = params.attachments?.map((a) => ({
    filename: a.filename,
    content: a.content.toString('base64'),
    contentType: a.contentType ?? 'application/octet-stream',
  }));

  const response = await fetch(BREVO_API_URL, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': apiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: { email: FROM_EMAIL, name: FROM_NAME },
      to: [{ email: params.to }],
      replyTo: params.replyTo ? { email: params.replyTo } : undefined,
      subject: params.subject,
      htmlContent: params.html,
      ...(attachments && attachments.length > 0
        ? { attachment: attachments }
        : {}),
    }),
  });

  const responseText = await response.text();
  if (!response.ok) {
    let error: unknown;
    try {
      error = JSON.parse(responseText);
    } catch {
      error = responseText;
    }
    console.error(
      'Brevo delivery error:',
      response.status,
      sanitizeLogValue(error),
    );
    throw new Error(`Brevo delivery failed with HTTP ${response.status}`);
  }

  try {
    const parsed = JSON.parse(responseText) as { messageId?: string };
    return { messageId: parsed.messageId };
  } catch {
    return {};
  }
}

export async function sendEmailSafe(params: SendEmailParams): Promise<void> {
  if (!process.env.BREVO_API_KEY) {
    console.warn('BREVO_API_KEY not set, skipping email');
    return;
  }

  try {
    await sendEmailStrict(params);
  } catch (err) {
    console.error('Brevo delivery error:', formatErrorForLog(err));
  }
}

/**
 * Sends an invoice PDF to the customer by email.
 */
export async function sendInvoiceEmail(params: {
  to: string;
  customerName: string;
  invoiceNumber: string;
  amountDzd: number;
  pdfBuffer: Buffer;
}): Promise<void> {
  await sendEmailSafe({
    to: params.to,
    subject: `[Virtanis Billing] Invoice ${params.invoiceNumber}`,
    html: renderEmailLayout(
      'Invoice',
      `Invoice ${params.invoiceNumber}`,
      `
        <p style="color:#d4d4d8;font-size:14px;">Hello ${escapeHtml(params.customerName)},</p>
        <p>Your invoice <strong>${escapeHtml(params.invoiceNumber)}</strong> is ready for payment.</p>
        <p><strong>Amount:</strong> ${params.amountDzd.toLocaleString('en-US')} DA</p>
        <p style="color:#a1a1aa;font-size:12px;margin-top:16px;">The PDF invoice is attached to this email.</p>
      `,
    ),
    attachments: [
      {
        filename: `invoice-${params.invoiceNumber}.pdf`,
        content: params.pdfBuffer,
        contentType: 'application/pdf',
      },
    ],
  });
}

export async function sendProvisionedWelcomeEmail(input: {
  to: string;
  customerName: string;
  orderId: string;
  planName: string;
  domainOrHost: string;
  ipAddress: string;
  nameservers: string[];
}): Promise<void> {
  await sendEmailSafe({
    to: input.to,
    subject: `[Virtanis Hosting] Service Active — ${input.planName} (${input.domainOrHost})`,
    html: renderEmailLayout(
      'Virtanis Hosting Provisioning',
      `Your ${input.planName} service is now Active`,
      `
        <p style="color:#d4d4d8;font-size:14px;">Hello ${escapeHtml(input.customerName)}, order <strong>${escapeHtml(input.orderId)}</strong> has been provisioned.</p>
        <p><strong>Domain / Hostname:</strong> ${escapeHtml(input.domainOrHost)}</p>
        <p><strong>Server IP:</strong> ${escapeHtml(input.ipAddress)}</p>
        <p><strong>Nameservers:</strong> ${escapeHtml(input.nameservers.join(', '))}</p>
        <p style="color:#a1a1aa;font-size:12px;margin-top:16px;">Sign in to your Client Dashboard (/dashboard) to open the Control Panel via 1-click SSO or reset your FTP/SSH credentials.</p>
      `,
    ),
  });
}

export async function sendPaymentReceiptEmail(input: {
  to: string;
  customerName: string;
  invoiceNumber: string;
  amountDzd: number;
  paymentMethod: string;
  reference: string;
}): Promise<void> {
  await sendEmailSafe({
    to: input.to,
    subject: `[Virtanis Billing] Payment Confirmed — ${input.invoiceNumber}`,
    html: renderEmailLayout(
      'Payment Confirmation',
      `Invoice ${input.invoiceNumber} Paid`,
      `
        <p style="color:#d4d4d8;font-size:14px;">Hello ${escapeHtml(input.customerName)}, we have confirmed your payment.</p>
        <p><strong>Amount:</strong> ${input.amountDzd.toLocaleString('en-US')} DA</p>
        <p><strong>Method:</strong> ${escapeHtml(input.paymentMethod)}</p>
        <p><strong>Reference:</strong> ${escapeHtml(input.reference)}</p>
        <p style="color:#a1a1aa;font-size:12px;margin-top:16px;">Download your PDF invoice anytime from /dashboard/invoices.</p>
      `,
    ),
  });
}

/**
 * Notifies the customer of a manual payment decision (approved or rejected).
 */
export async function sendPaymentDecisionEmail(input: {
  to: string;
  customerName: string;
  orderId: string;
  amountDzd: number;
  decision: 'approved' | 'rejected';
  reference?: string;
  reviewNotes?: string;
}): Promise<void> {
  const approved = input.decision === 'approved';
  await sendEmailSafe({
    to: input.to,
    subject: approved
      ? `[Virtanis Billing] Payment Approved — Order ${input.orderId}`
      : `[Virtanis Billing] Payment Rejected — Order ${input.orderId}`,
    html: renderEmailLayout(
      approved ? 'Payment Approved' : 'Payment Rejected',
      approved ? `Your payment for order ${input.orderId} has been approved.` : `Your payment for order ${input.orderId} was not approved.`,
      `
        <p style="color:#d4d4d8;font-size:14px;">Hello ${escapeHtml(input.customerName)},</p>
        <p>
          ${approved
            ? `Your payment of ${input.amountDzd.toLocaleString('en-US')} DA has been <strong>approved</strong>. Your service is being provisioned.`
            : `Your payment of ${input.amountDzd.toLocaleString('en-US')} DA has been <strong>rejected</strong>. Please contact support or submit a new payment receipt.`}
        </p>
        ${input.reference ? `<p><strong>Reference:</strong> ${escapeHtml(input.reference)}</p>` : ''}
        ${input.reviewNotes ? `<p><strong>Notes:</strong> ${escapeHtml(input.reviewNotes)}</p>` : ''}
        <p style="color:#a1a1aa;font-size:12px;margin-top:16px;">
          Questions? Reply to this email or open a support ticket from your dashboard.
        </p>
      `,
    ),
  });
}

export async function sendTicketNotificationEmail(input: {
  to: string;
  ticketNumber: string;
  subject: string;
  authorName: string;
  message: string;
  isStaffReply?: boolean;
}): Promise<void> {
  const recipient = input.isStaffReply ? input.to : SUPPORT_EMAIL;
  await sendEmailSafe({
    to: recipient,
    replyTo: input.isStaffReply ? SUPPORT_EMAIL : input.to,
    subject: `[Ticket ${input.ticketNumber}] ${input.subject}`,
    html: renderEmailLayout(
      input.isStaffReply
        ? 'Virtanis Support Reply'
        : 'New Support Ticket Activity',
      `${input.ticketNumber} — ${input.subject}`,
      `
        <p style="color:#d4d4d8;font-size:13px;"><strong>From:</strong> ${escapeHtml(input.authorName)}</p>
        <div style="background:#111111;border:1px solid #262626;border-radius:8px;padding:14px;margin-top:12px;color:#e4e4e7;font-size:13px;line-height:1.5;">
          ${escapeHtml(input.message)}
        </div>
        <p style="color:#a1a1aa;font-size:12px;margin-top:16px;">View and reply in your Virtanis Dashboard (/dashboard/support).</p>
      `,
    ),
  });
}

export async function sendProvisioningFailureEmail(input: {
  to: string;
  customerName: string;
  orderId: string;
  domainName: string;
  reason: string;
  attempts: number;
}): Promise<void> {
  await sendEmailSafe({
    to: input.to,
    subject: `[Virtanis Alert] Provisioning failed for order ${input.orderId}`,
    html: renderEmailLayout(
      'Provisioning Failure',
      `Service provisioning failed for ${escapeHtml(input.domainName)}`,
      `
        <p style="color:#d4d4d8;font-size:14px;">Hello ${escapeHtml(input.customerName)},</p>
        <p style="color:#d4d4d8;font-size:14px;">Provisioning for order <strong>${escapeHtml(input.orderId)}</strong> (${escapeHtml(input.domainName)}) has failed after <strong>${input.attempts}</strong> attempt(s).</p>
        <p style="color:#d4d4d8;font-size:14px;"><strong>Reason:</strong> ${escapeHtml(input.reason)}</p>
        <p style="color:#d4d4d8;font-size:14px;">Your order remains paid and the service has not been activated. Our team has been notified and will review the failure.</p>
        <p style="color:#a1a1aa;font-size:12px;margin-top:16px;">No additional charges have been applied.</p>
      `,
    ),
  });
}

export async function sendRenewalReminderEmail(input: {
  to: string;
  customerName: string;
  serviceName: string;
  domainOrHost: string;
  renewsAt: string;
  amountDzd: number;
}): Promise<void> {
  await sendEmailSafe({
    to: input.to,
    subject: `[Virtanis Renewal] ${input.serviceName} (${input.domainOrHost}) renews ${input.renewsAt}`,
    html: renderEmailLayout(
      'Renewal Reminder',
      `Upcoming Renewal: ${input.serviceName}`,
      `
        <p style="color:#d4d4d8;font-size:14px;">Hello ${escapeHtml(input.customerName)},</p>
        <p style="color:#d4d4d8;font-size:14px;">Your service <strong>${escapeHtml(input.serviceName)}</strong> (${escapeHtml(input.domainOrHost)}) is scheduled to renew on <strong>${escapeHtml(input.renewsAt)}</strong>.</p>
        <p><strong>Renewal Amount:</strong> ${input.amountDzd.toLocaleString('en-US')} DA</p>
        <p style="color:#a1a1aa;font-size:12px;margin-top:16px;">Pay via CIB, Edahabia, or BaridiMob in /dashboard/invoices to avoid service interruption.</p>
      `,
    ),
  });
}

export async function sendDomainExpirationNotice(input: {
  to: string;
  customerName: string;
  domainName: string;
  expiresAt: string;
  daysRemaining: number;
  renewalPriceDzd: number;
  noticeType: '30_days' | '15_days' | '7_days' | '1_day';
}): Promise<void> {
  const urgency =
    input.daysRemaining <= 7
      ? 'Your domain expires very soon. Please renew immediately to avoid service interruption.'
      : 'Your domain is approaching its expiration date. Please renew to maintain uninterrupted service.';
  await sendEmailSafe({
    to: input.to,
    subject: `[Virtanis Domain] ${input.domainName} expires in ${input.daysRemaining} day(s)`,
    html: renderEmailLayout(
      'Domain Expiration Notice',
      `Domain Expiration: ${escapeHtml(input.domainName)}`,
      `
        <p style="color:#d4d4d8;font-size:14px;">Hello ${escapeHtml(input.customerName)},</p>
        <p style="color:#d4d4d8;font-size:14px;">Your domain <strong>${escapeHtml(input.domainName)}</strong> expires on <strong>${escapeHtml(input.expiresAt)}</strong> — in <strong>${input.daysRemaining}</strong> day(s).</p>
        <p style="color:#d4d4d8;font-size:14px;"><strong>Renewal Amount:</strong> ${input.renewalPriceDzd.toLocaleString('en-US')} DA</p>
        <p style="color:#d4d4d8;font-size:14px;"><strong>${urgency}</strong></p>
        <p style="color:#d4d4d8;font-size:14px;">Renew now in your dashboard to keep your domain active. If the domain expires, it may become available for registration by others.</p>
        <p style="color:#a1a1aa;font-size:12px;margin-top:16px;">If you have already renewed, please ignore this email.</p>
      `,
    ),
  });
}

export async function sendDomainExpiredNotice(input: {
  to: string;
  customerName: string;
  domainName: string;
  expiredAt: string;
  renewalPriceDzd: number;
}): Promise<void> {
  await sendEmailSafe({
    to: input.to,
    subject: `[Virtanis Domain] ${input.domainName} has expired`,
    html: renderEmailLayout(
      'Domain Expired',
      `Domain Expired: ${escapeHtml(input.domainName)}`,
      `
        <p style="color:#d4d4d8;font-size:14px;">Hello ${escapeHtml(input.customerName)},</p>
        <p style="color:#d4d4d8;font-size:14px;">Your domain <strong>${escapeHtml(input.domainName)}</strong> expired on <strong>${escapeHtml(input.expiredAt)}</strong>.</p>
        <p style="color:#d4d4d8;font-size:14px;"><strong>Renewal Amount:</strong> ${input.renewalPriceDzd.toLocaleString('en-US')} DA</p>
        <p style="color:#d4d4d8;font-size:14px;">Your domain may be suspended or become available for registration by others if not renewed promptly.</p>
        <p style="color:#d4d4d8;font-size:14px;">Renew now in your dashboard or contact support to recover your domain.</p>
        <p style="color:#a1a1aa;font-size:12px;margin-top:16px;">If you have already renewed, please ignore this email.</p>
      `,
    ),
  });
}

export async function sendEmailVerificationEmail(input: {
  to: string;
  customerName: string;
  verificationUrl: string;
}): Promise<void> {
  await sendEmailSafe({
    to: input.to,
    subject: '[Virtanis] Verify your email address',
    html: renderEmailLayout(
      'Email Verification',
      'Welcome to Virtanis Hosting',
      `
        <p style="color:#d4d4d8;font-size:14px;">Hello ${escapeHtml(input.customerName)},</p>
        <p style="color:#d4d4d8;font-size:14px;">Thank you for registering. Please verify your email address by clicking the button below:</p>
        <p style="text-align:center;margin:24px 0;">
          <a href="${escapeHtml(input.verificationUrl)}" style="background:#ef4444;color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block;">Verify Email Address</a>
        </p>
        <p style="color:#a1a1aa;font-size:12px;margin-top:16px;">Or copy this link: <br /><a href="${escapeHtml(input.verificationUrl)}" style="color:#ef4444;word-break:break-all;">${escapeHtml(input.verificationUrl)}</a></p>
        <p style="color:#a1a1aa;font-size:12px;margin-top:16px;">This link expires in 24 hours. If you didn't create an account, please ignore this email.</p>
      `,
    ),
  });
}

export async function sendPasswordResetEmail(input: {
  to: string;
  customerName: string;
  resetUrl: string;
}): Promise<void> {
  await sendEmailSafe({
    to: input.to,
    subject: '[Virtanis] Reset your password',
    html: renderEmailLayout(
      'Password Reset',
      'Reset your Virtanis Hosting password',
      `
        <p style="color:#d4d4d8;font-size:14px;">Hello ${escapeHtml(input.customerName)},</p>
        <p style="color:#d4d4d8;font-size:14px;">You requested a password reset. Click the button below to set a new password:</p>
        <p style="text-align:center;margin:24px 0;">
          <a href="${escapeHtml(input.resetUrl)}" style="background:#ef4444;color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block;">Reset Password</a>
        </p>
        <p style="color:#a1a1aa;font-size:12px;margin-top:16px;">Or copy this link: <br /><a href="${escapeHtml(input.resetUrl)}" style="color:#ef4444;word-break:break-all;">${escapeHtml(input.resetUrl)}</a></p>
        <p style="color:#a1a1aa;font-size:12px;margin-top:16px;">This link expires in 1 hour. If you didn't request this, please ignore this email or contact support.</p>
      `,
    ),
  });
}

export async function sendBilingualTemplateEmail(input: {
  to: string;
  template: EmailTemplateKey;
  vars: Record<string, unknown>;
  locale?: EmailLocale;
  strict?: boolean;
}): Promise<{ messageId?: string } | void> {
  const rendered = renderBilingualEmail(
    input.template,
    input.vars,
    input.locale ?? 'bilingual',
  );
  if (input.strict) {
    return sendEmailStrict({
      to: input.to,
      subject: rendered.subject,
      html: rendered.html,
    });
  }
  await sendEmailSafe({
    to: input.to,
    subject: rendered.subject,
    html: rendered.html,
  });
}

export async function sendWelcomeEmail(input: {
  to: string;
  customerName: string;
  locale?: EmailLocale;
}) {
  return sendBilingualTemplateEmail({
    to: input.to,
    template: 'welcome',
    vars: { customerName: input.customerName },
    locale: input.locale,
  });
}

export async function sendOrderConfirmationEmail(input: {
  to: string;
  customerName: string;
  orderId: string;
  serviceName: string;
  domainOrHost: string;
  amountDzd: number;
  locale?: EmailLocale;
}) {
  return sendBilingualTemplateEmail({
    to: input.to,
    template: 'order_confirmation',
    vars: input,
    locale: input.locale,
  });
}

export async function sendDomainRegisteredEmail(input: {
  to: string;
  customerName: string;
  domainName: string;
  expiresAt?: string;
  locale?: EmailLocale;
}) {
  return sendBilingualTemplateEmail({
    to: input.to,
    template: 'domain_registered',
    vars: input,
    locale: input.locale,
  });
}

export async function sendServiceSuspendedEmail(input: {
  to: string;
  customerName: string;
  serviceName: string;
  domainOrHost: string;
  reason?: string;
  locale?: EmailLocale;
}) {
  return sendBilingualTemplateEmail({
    to: input.to,
    template: 'service_suspended',
    vars: input,
    locale: input.locale,
  });
}

export async function sendServiceReactivatedEmail(input: {
  to: string;
  customerName: string;
  serviceName: string;
  domainOrHost: string;
  locale?: EmailLocale;
}) {
  return sendBilingualTemplateEmail({
    to: input.to,
    template: 'service_reactivated',
    vars: input,
    locale: input.locale,
  });
}

export async function sendSslNotificationEmail(input: {
  to: string;
  customerName: string;
  domainOrHost: string;
  reason: string;
  locale?: EmailLocale;
}) {
  return sendBilingualTemplateEmail({
    to: input.to,
    template: 'ssl_notification',
    vars: input,
    locale: input.locale,
  });
}

export async function sendBackupRestoreNotificationEmail(input: {
  to: string;
  customerName: string;
  domainOrHost: string;
  reason: string;
  locale?: EmailLocale;
}) {
  return sendBilingualTemplateEmail({
    to: input.to,
    template: 'backup_restore_notification',
    vars: input,
    locale: input.locale,
  });
}

export async function sendRefundConfirmationEmail(input: {
  to: string;
  customerName: string;
  orderId?: string;
  invoiceNumber?: string;
  amountDzd: number;
  locale?: EmailLocale;
}) {
  return sendBilingualTemplateEmail({
    to: input.to,
    template: 'refund_confirmation',
    vars: input,
    locale: input.locale,
  });
}