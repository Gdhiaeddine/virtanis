import { getSessionPayload, isAdminRole } from "@/lib/auth";
import { readAdminSnapshot } from "@/lib/admin-store";

export async function GET() {
  const session = await getSessionPayload();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAdminRole(session.role)) {
    return Response.json({ error: "Forbidden: Staff role required" }, { status: 403 });
  }

  const snapshot = await readAdminSnapshot();
  const activeStaff = snapshot.staff.find(
    (s) => s.email.toLowerCase() === session.email.toLowerCase()
  );

  return Response.json({
    ...snapshot,
    currentAdmin: activeStaff
      ? {
          id: activeStaff.id,
          name: activeStaff.name,
          email: activeStaff.email,
          role: activeStaff.role,
          roleLabel: activeStaff.roleLabel,
        }
      : snapshot.currentAdmin,
  });
}
