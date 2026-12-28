import type { Metadata } from "next";
import LegalContent from "./LegalContent";

export const metadata: Metadata = {
  title: "Legal & Commercial Policies | Virtanis",
  description:
    "Terms and Conditions, Privacy Policy, Acceptable-Use Policy, Hosting Agreement, Domain Policy, Refund Policy, SLA, and Algerian company contact details.",
};

export default function LegalPage() {
  return <LegalContent locale="en" />;
}
