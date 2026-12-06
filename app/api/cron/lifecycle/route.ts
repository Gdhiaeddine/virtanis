import { sendRenewalReminderEmail } from "@/lib/mailer";
import { suspendHostingAccount } from "@/lib/providers/hosting-panel";
import { mutatePortalSnapshot } from "@/lib/portal-store";

export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

  if (cronSecret && provided !== cronSecret) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const reminderCutoff = new Date(now.getTime() + 7 * 86400000)
    .toISOString()
    .slice(0, 10);

  let suspendedCount = 0;
  let remindersSent = 0;

  await mutatePortalSnapshot("usr_demo_virtanis", "demo@virtanis.com", async (snap) => {
    for (const h of snap.hosting) {
      if (h.status === "Active" && h.renewsAt < today) {
        const hasUnpaid = snap.invoices.some(
          (i) => i.status === "Overdue" && i.description.includes(h.primaryDomain)
        );
        if (hasUnpaid) {
          await suspendHostingAccount(h.username);
          h.status = "Suspended";
          suspendedCount += 1;
        }
      } else if (
        h.status === "Active" &&
        h.renewsAt >= today &&
        h.renewsAt <= reminderCutoff
      ) {
        await sendRenewalReminderEmail({
          to: snap.user.email,
          customerName: snap.user.fullName,
          serviceName: h.planName,
          domainOrHost: h.primaryDomain,
          renewsAt: h.renewsAt,
          amountDzd: h.priceDzd,
        });
        remindersSent += 1;
      }
    }
    return snap;
  });

  return Response.json({
    ok: true,
    checkedAt: today,
    suspendedCount,
    remindersSent,
  });
}
