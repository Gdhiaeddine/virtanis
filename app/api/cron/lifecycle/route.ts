import { suspendHostingAccount } from "@/lib/providers/hosting-panel";
import { mutatePortalSnapshot } from "@/lib/portal-store";

export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

  if (cronSecret && provided !== cronSecret) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  // Lifecycle check for overdue services on demo/active accounts
  const today = new Date().toISOString().slice(0, 10);
  let suspendedCount = 0;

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
      }
    }
    return snap;
  });

  return Response.json({ ok: true, checkedAt: today, suspendedCount });
}
