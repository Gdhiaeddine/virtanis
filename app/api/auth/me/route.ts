import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/auth";
import { findUserById, toPublicUser } from "@/lib/store";

export async function GET() {
  const session = await getSessionPayload();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 200 });
  }

  const user = await findUserById(session.userId);
  if (!user) {
    return NextResponse.json({ user: null }, { status: 200 });
  }

  return NextResponse.json({ user: toPublicUser(user) });
}
