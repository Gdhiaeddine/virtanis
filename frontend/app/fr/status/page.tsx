import type { Metadata } from "next";
import StatusContent from "../../status/StatusContent";

export const metadata: Metadata = {
  title: "État des Services & Disponibilité",
  description:
    "Statut en temps réel des serveurs d'hébergement web, VPS KVM, DNS et paiements DZD Virtanis Hosting.",
};

export default function FrenchStatusPage() {
  return <StatusContent locale="fr" />;
}
