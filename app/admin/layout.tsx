import type { Metadata } from "next";
import { AdminProvider } from "./_components/AdminContext";
import AdminShell from "./_components/AdminShell";

export const metadata: Metadata = {
  title: "Administration | Virtanis Hosting",
  description:
    "Virtanis Hosting internal administration platform for customers, services, billing, infrastructure, and support.",
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminProvider>
      <AdminShell>{children}</AdminShell>
    </AdminProvider>
  );
}
