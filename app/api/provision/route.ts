import { getSessionPayload } from "@/lib/auth";
import { provisionPaidOrder } from "@/lib/provision";

export async function POST(request: Request) {
  const internalSecret = process.env.PROVISION_INTERNAL_SECRET?.trim();
  const authHeader = request.headers.get("x-provision-secret");
  const session = await getSessionPayload();

  if (!session && (!internalSecret || authHeader !== internalSecret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    orderId?: string;
    planId?: string;
    planName?: string;
    category?: "web" | "vps";
    domainName?: string;
    totalAmountDzd?: number;
    paymentMethod?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  if (!body.orderId || !body.planId) {
    return Response.json(
      { error: "orderId and planId are required" },
      { status: 400 }
    );
  }

  const result = await provisionPaidOrder({
    orderId: body.orderId,
    userId: session?.userId,
    email: session?.email ?? "demo@virtanis.com",
    fullName: "Virtanis Client",
    planId: body.planId,
    planName: body.planName ?? body.planId,
    category: body.category === "vps" ? "vps" : "web",
    domainName: body.domainName ?? "app.virtanis.dz",
    totalAmountDzd: Number(body.totalAmountDzd ?? 0),
    paymentMethod: body.paymentMethod ?? "manual",
  });

  return Response.json({ ok: true, ...result });
}
