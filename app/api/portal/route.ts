import { getSessionPayload } from "@/lib/auth";
import { getFullPortalSnapshot } from "@/lib/portal-store";

export async function GET() {
  const session = await getSessionPayload();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const snapshot = await getFullPortalSnapshot(session.userId, session.email);
  return Response.json(snapshot);
}
