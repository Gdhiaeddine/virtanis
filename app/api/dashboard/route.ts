import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/auth";
import { findUserById, getUserPortalData, toPublicUser } from "@/lib/store";

export async function GET() {
  const session = await getSessionPayload();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await findUserById(session.userId);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const portal = await getUserPortalData(user.id, user.email);

  return NextResponse.json({
    user: toPublicUser(user),
    ...portal,
  });
}
