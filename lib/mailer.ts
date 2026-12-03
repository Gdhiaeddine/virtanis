import { Resend } from "resend";

const FROM_EMAIL = process.env.RESEND_FROM_EMAIL?.trim() || "onboarding@resend.dev";

export async function sendProvisionedWelcomeEmail(input: {
  to: string;
  customerName: string;
  orderId: string;
  planName: string;
  domainOrHost: string;
  ipAddress: string;
  nameservers: string[];
}): Promise<void> {
  if (!process.env.RESEND_API_KEY) return;

  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    await resend.emails.send({
      from: FROM_EMAIL,
      to: input.to,
      subject: `[Virtanis Hosting] Service Active — ${input.planName} (${input.domainOrHost})`,
      html: `
        <div style="background:#050505;color:#ffffff;padding:28px;font-family:Arial,sans-serif;border-radius:12px;">
          <p style="color:#ef4444;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 8px;">Virtanis Hosting Provisioning</p>
          <h1 style="margin:0 0 14px;font-size:22px;">Your ${input.planName} service is now Active</h1>
          <p style="color:#d4d4d8;font-size:14px;">Hello ${input.customerName}, order <strong>${input.orderId}</strong> has been provisioned.</p>
          <hr style="border:none;border-top:1px solid #262626;margin:18px 0;" />
          <p><strong>Domain / Hostname:</strong> ${input.domainOrHost}</p>
          <p><strong>Server IP:</strong> ${input.ipAddress}</p>
          <p><strong>Nameservers:</strong> ${input.nameservers.join(", ")}</p>
          <p style="color:#a1a1aa;font-size:12px;margin-top:18px;">Sign in to your Client Dashboard (/dashboard) to open the Control Panel via 1-click SSO or reset your FTP/SSH credentials.</p>
        </div>
      `,
    });
  } catch (err) {
    console.error("Failed to send welcome email via Resend:", err);
  }
}
