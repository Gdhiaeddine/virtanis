import type { Metadata } from "next";
import LegalContent from "../../legal/LegalContent";

export const metadata: Metadata = {
  title: "Mentions Légales & Politiques | Virtanis",
  description:
    "CGU/CGV, Politique de Confidentialité, AUP, Contrat d'Hébergement, Domaines .dz, Remboursement, SLA et coordonnées Virtanis.",
};

export default function FrLegalPage() {
  return <LegalContent locale="fr" />;
}
