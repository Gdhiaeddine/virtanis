import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/auth";
import { sendTicketNotificationEmail } from "@/lib/mailer";
import { createSupportTicket, findUserById } from "@/lib/store";

export async function POST(request: Request) {
  const session = await getSessionPayload();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await findUserById(session.userId);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { subject?: string; message?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const subject = body.subject?.trim() ?? "";
  const message = body.message?.trim() ?? "";
  if (!subject || !message) {
    return NextResponse.json(
      { error: "Subject and message are required." },
      { status: 400 }
    );
  }

  const ticket = await createSupportTicket({
    userId: user.id,
    email: user.email,
    subject,
    message,
  });

  await sendTicketNotificationEmail({
    to: user.email,
    ticketNumber: `TKT-${ticket.id.slice(-4).toUpperCase()}`,
    subject,
    authorName: user.fullName,
    message,
    isStaffReply: false,
  });

  return NextResponse.json({ ok: true, ticket }, { status: 201 });
}
