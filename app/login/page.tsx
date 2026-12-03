import type { Metadata } from "next";
import { Suspense } from "react";
import AuthContent from "./AuthContent";

export const metadata: Metadata = {
  title: "Client Area Login",
  description:
    "Sign in or create your Virtanis client account to manage hosting packages, KVM VPS, domains, and invoices.",
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#050505]" />}>
      <AuthContent locale="en" />
    </Suspense>
  );
}
