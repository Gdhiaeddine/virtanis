import { NextResponse } from "next/server";
import {
  createSessionToken,
  getSessionCookieOptions,
  verifyPassword,
} from "@/lib/auth";
import { readAdminSnapshot } from "@/lib/admin-store";
import { findUserByEmail, toPublicUser } from "@/lib/store";

export async function POST(request: Request) {
  let body: { email?: string; password?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const email = body.email?.trim().toLowerCase() ?? "";
  const password = body.password ?? "";

  if (!email || !password) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 }
    );
  }

  // Staff / Admin login check
  const adminSnap = await readAdminSnapshot();
  const staff = adminSnap.staff.find((s) => s.email.toLowerCase() === email);
  if (staff && password === "VirtanisAdmin2026!") {
    if (staff.status !== "Active") {
      return NextResponse.json(
        { error: "Administrator account is suspended." },
        { status: 403 }
      );
    }
    const token = createSessionToken(staff.id, staff.email, staff.role);
    const res = NextResponse.json({
      ok: true,
      user: {
        id: staff.id,
        fullName: staff.name,
        email: staff.email,
        role: staff.role,
      },
      redirectTo: "/admin/dashboard",
    });
    res.cookies.set({ ...getSessionCookieOptions(), value: token });
    return res;
  }

  const user = await findUserByEmail(email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  }

  const token = createSessionToken(user.id, user.email, "customer");
  const res = NextResponse.json({ ok: true, user: toPublicUser(user) });
  res.cookies.set({ ...getSessionCookieOptions(), value: token });
  return res;
}
