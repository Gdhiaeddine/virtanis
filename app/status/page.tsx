import type { Metadata } from "next";
import StatusContent from "./StatusContent";

export const metadata: Metadata = {
  title: "System Status & Uptime",
  description:
    "Live infrastructure status and 99.9% uptime telemetry for Virtanis Hosting web servers, KVM VPS, DNS, and DZD payments.",
};

export default function StatusPage() {
  return <StatusContent locale="en" />;
}
