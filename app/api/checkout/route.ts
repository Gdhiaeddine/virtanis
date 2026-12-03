import crypto from "node:crypto";
import { Resend } from "resend";
import {
  HOSTING_PLANS,
  VPS_PLANS,
  getDomainPriceDzd,
} from "@/app/data/hosting-plans";
import { FULL_DOMAIN_REGEX, checkSingleDomain } from "@/lib/domain-check";
import { getSessionPayload } from "@/lib/auth";
import { recordOrderAndSubscription } from "@/lib/store";

const RECIPIENT_EMAIL = "guettafdhiaeddine@gmail.com";
const FROM_EMAIL = "onboarding@resend.dev";

type PaymentMethod = "chargily" | "baridimob" | "international";
type DomainOption = "new" | "existing" | "subdomain";

interface CheckoutPayload {
  planId: string;
  locale?: "en" | "fr";
  fullName: string;
  email: string;
  phone: string;
  company?: string;
  domainOption: DomainOption;
  domainName?: string;
  paymentMethod: PaymentMethod;
  receiptRef?: string;
  notes?: string;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function findPlan(planId: string) {
  const web = HOSTING_PLANS.find((p) => p.id === planId);
  if (web) {
    return {
      id: web.id,
      name: web.name,
      category: "Web Hosting" as const,
      priceDzd: web.priceDzd,
      period: "year" as const,
    };
  }
  const vps = VPS_PLANS.find((v) => v.id === planId);
  if (vps) {
    return {
      id: vps.id,
      name: vps.name,
      category: "KVM VPS" as const,
      priceDzd: vps.priceDzd,
      period: "month" as const,
    };
  }
  return null;
}

function generateOrderId() {
  const datePart = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const randPart = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `VRT-${datePart}-${randPart}`;
}

export async function POST(request: Request) {
  let body: CheckoutPayload;
  try {
    body = (await request.json()) as CheckoutPayload;
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const plan = findPlan(body.planId);
  if (!plan) {
    return Response.json({ error: "Selected plan not found." }, { status: 400 });
  }

  const fullName = body.fullName?.trim() ?? "";
  const email = body.email?.trim() ?? "";
  const phone = body.phone?.trim() ?? "";
  const company = body.company?.trim() ?? "";
  const domainName = body.domainName?.trim() ?? "";
  const receiptRef = body.receiptRef?.trim() ?? "";
  const notes = body.notes?.trim() ?? "";
  const paymentMethod: PaymentMethod = body.paymentMethod ?? "chargily";
  const domainOption: DomainOption = body.domainOption ?? "new";
  const locale = body.locale === "fr" ? "fr" : "en";

  if (!fullName || !email || !phone) {
    return Response.json(
      { error: "Please fill in your name, email, and phone number." },
      { status: 400 }
    );
  }

  if (paymentMethod === "baridimob" && !receiptRef) {
    return Response.json(
      { error: "Please enter your BaridiMob / CCP transfer reference." },
      { status: 400 }
    );
  }

  let domainPriceDzd = 0;
  if (domainOption === "new") {
    const normalizedDomain = domainName.toLowerCase();
    if (!normalizedDomain || !FULL_DOMAIN_REGEX.test(normalizedDomain)) {
      return Response.json(
        { error: "Please enter a valid domain name to register." },
        { status: 400 }
      );
    }

    const domainCheck = await checkSingleDomain(normalizedDomain);
    if (domainCheck.status === "taken") {
      return Response.json(
        {
          error: `${normalizedDomain} is already registered and cannot be ordered. Choose an available domain or switch to 'Use my existing domain'.`,
        },
        { status: 409 }
      );
    }
    if (domainCheck.status !== "available") {
      return Response.json(
        {
          error: `Unable to verify availability for ${normalizedDomain}. Please try again or choose another domain.`,
        },
        { status: 422 }
      );
    }

    domainPriceDzd = getDomainPriceDzd(normalizedDomain);
  }

  const totalAmountDzd = plan.priceDzd + domainPriceDzd;
  const orderId = generateOrderId();
  const origin = new URL(request.url).origin;
  const checkoutBase = locale === "fr" ? `${origin}/fr/checkout` : `${origin}/checkout`;

  // Chargily Pay v2 integration when CHARGILY_API_KEY is configured
  const chargilyKey = process.env.CHARGILY_API_KEY;
  if (paymentMethod === "chargily" && chargilyKey) {
    const isLive = process.env.CHARGILY_MODE === "live";
    const endpoint = isLive
      ? "https://pay.chargily.net/api/v2/checkouts"
      : "https://pay.chargily.net/test/api/v2/checkouts";

    try {
      const chargilyRes = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${chargilyKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: totalAmountDzd,
          currency: "dzd",
          success_url: `${checkoutBase}?status=success&order=${encodeURIComponent(orderId)}&plan=${encodeURIComponent(plan.id)}`,
          failure_url: `${checkoutBase}?status=failed&order=${encodeURIComponent(orderId)}&plan=${encodeURIComponent(plan.id)}`,
          webhook_endpoint: `${origin}/api/webhooks/chargily`,
          locale,
          description: `${plan.name} (${plan.category})${domainPriceDzd > 0 ? ` + ${domainName}` : ""} — ${orderId}`,
          metadata: {
            orderId,
            planId: plan.id,
            planName: plan.name,
            domainPriceDzd: String(domainPriceDzd),
            totalAmountDzd: String(totalAmountDzd),
            customerName: fullName,
            customerEmail: email,
            customerPhone: phone,
            domainOption,
            domainName,
          },
        }),
      });

      if (chargilyRes.ok) {
        const data = (await chargilyRes.json()) as { checkout_url?: string };
        if (data.checkout_url) {
          const session = await getSessionPayload();
          await recordOrderAndSubscription({
            orderId,
            userId: session?.userId,
            email,
            fullName,
            phone,
            planId: plan.id,
            planName: plan.name,
            category: plan.category === "KVM VPS" ? "vps" : "web",
            domainOption,
            domainName,
            domainPriceDzd,
            totalAmountDzd,
            paymentMethod,
            receiptRef,
            priceDzd: plan.priceDzd,
            billingPeriod: plan.period,
            status: "pending_verification",
          });

          return Response.json({
            ok: true,
            mode: "chargily",
            orderId,
            checkoutUrl: data.checkout_url,
          });
        }
      }
    } catch (err) {
      console.error("Chargily Pay checkout creation failed:", err);
      return Response.json(
        { error: "Unable to initialize Chargily Pay checkout. Please try BaridiMob/CCP or try again." },
        { status: 502 }
      );
    }
  }

  // Send order notification via Resend when configured
  if (process.env.RESEND_API_KEY) {
    try {
      const resend = new Resend(process.env.RESEND_API_KEY);
      await resend.emails.send({
        from: FROM_EMAIL,
        to: RECIPIENT_EMAIL,
        replyTo: email,
        subject: `[Virtanis Order ${orderId}] ${plan.name} (${totalAmountDzd.toLocaleString("en-US")} DA)`,
        html: `
          <div style="background:#050505;color:#ffffff;padding:28px;font-family:Arial,sans-serif;border-radius:12px;">
            <p style="color:#ef4444;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 8px;">New Hosting Order</p>
            <h1 style="margin:0 0 18px;font-size:24px;">Order ${escapeHtml(orderId)}</h1>
            <p><strong>Plan:</strong> ${escapeHtml(plan.name)} (${escapeHtml(plan.category)}) — ${plan.priceDzd.toLocaleString("en-US")} DA / ${plan.period}</p>
            ${domainPriceDzd > 0 ? `<p><strong>Domain Registration:</strong> ${escapeHtml(domainName)} — ${domainPriceDzd.toLocaleString("en-US")} DA / year</p>` : ""}
            <p><strong>Total Due:</strong> ${totalAmountDzd.toLocaleString("en-US")} DA</p>
            <p><strong>Payment Method:</strong> ${escapeHtml(paymentMethod)}</p>
            ${receiptRef ? `<p><strong>Transfer Reference:</strong> ${escapeHtml(receiptRef)}</p>` : ""}
            <hr style="border:none;border-top:1px solid #262626;margin:18px 0;" />
            <p><strong>Customer:</strong> ${escapeHtml(fullName)}</p>
            <p><strong>Email:</strong> ${escapeHtml(email)}</p>
            <p><strong>Phone:</strong> ${escapeHtml(phone)}</p>
            ${company ? `<p><strong>Company:</strong> ${escapeHtml(company)}</p>` : ""}
            <p><strong>Domain Option:</strong> ${escapeHtml(domainOption)} ${domainName ? `(${escapeHtml(domainName)})` : ""}</p>
            ${notes ? `<p><strong>Notes:</strong> ${escapeHtml(notes)}</p>` : ""}
          </div>
        `,
      });
    } catch (err) {
      console.error("Failed to send order email via Resend:", err);
    }
  }

  const session = await getSessionPayload();
  await recordOrderAndSubscription({
    orderId,
    userId: session?.userId,
    email,
    fullName,
    phone,
    planId: plan.id,
    planName: plan.name,
    category: plan.category === "KVM VPS" ? "vps" : "web",
    domainOption,
    domainName,
    domainPriceDzd,
    totalAmountDzd,
    paymentMethod,
    receiptRef,
    priceDzd: plan.priceDzd,
    billingPeriod: plan.period,
    status: "pending_verification",
  });

  return Response.json({
    ok: true,
    mode: "manual",
    orderId,
    planName: plan.name,
    amountDzd: totalAmountDzd,
    domainPriceDzd,
    period: plan.period,
    status: "pending_verification",
  });
}
