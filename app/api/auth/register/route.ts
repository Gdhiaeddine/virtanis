import { NextResponse } from "next/server";
import {
  createSessionToken,
  getSessionCookieOptions,
  hashPassword,
} from "@/lib/auth";
import { createUser, findUserByEmail, toPublicUser } from "@/lib/store";

export async function POST(request: Request) {
  let body: {
    fullName?: string;
    email?: string;
    phone?: string;
    password?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const fullName = body.fullName?.trim() ?? "";
  const email = body.email?.trim().toLowerCase() ?? "";
  const phone = body.phone?.trim() ?? "";
  const password = body.password ?? "";

  if (!fullName || !email || !phone || password.length < 8) {
    return NextResponse.json(
      {
        error:
          "Please fill in all fields and use a password of at least 8 characters.",
      },
      { status: 400 }
    );
  }

  const existing = await findUserByEmail(email);
  if (existing) {
    return NextResponse.json(
      { error: "An account with this email already exists." },
      { status: 409 }
    );
  }

  const user = await createUser({
    fullName,
    email,
    phone,
    passwordHash: hashPassword(password),
  });

  const token = createSessionToken(user.id, user.email);
  const res = NextResponse.json(
    { ok: true, user: toPublicUser(user) },
    { status: 201 }
  );
  res.cookies.set({ ...getSessionCookieOptions(), value: token });
  return res;
}
