import type { Metadata } from "next";
import { PortalProvider } from "./_components/PortalContext";
import DashboardShell from "./_components/DashboardShell";

export const metadata: Metadata = {
  title: "Client Dashboard | Virtanis Hosting",
  description:
    "Manage your Virtanis Hosting domains, web hosting, VPS servers, DNS, SSL, backups, billing, and support.",
};

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <PortalProvider>
      <DashboardShell>{children}</DashboardShell>
    </PortalProvider>
  );
}
