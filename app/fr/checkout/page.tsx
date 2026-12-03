import type { Metadata } from "next";
import { Suspense } from "react";
import CheckoutContent from "../../checkout/CheckoutContent";

export const metadata: Metadata = {
  title: "Commande Hébergement & VPS",
  description:
    "Commandez votre hébergement web ou serveur VPS KVM Virtanis en Algérie par CIB, Edahabia (Chargily Pay) ou BaridiMob.",
};

export default function FrenchCheckoutPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#050505]" />}>
      <CheckoutContent locale="fr" />
    </Suspense>
  );
}
