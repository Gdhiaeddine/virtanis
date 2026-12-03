import type { Metadata } from "next";
import { Suspense } from "react";
import AuthContent from "../../login/AuthContent";

export const metadata: Metadata = {
  title: "Connexion Espace Client",
  description:
    "Connectez-vous ou créez votre compte Virtanis pour gérer vos hébergements web, serveurs VPS KVM et factures.",
};

export default function FrenchLoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#050505]" />}>
      <AuthContent locale="fr" />
    </Suspense>
  );
}
