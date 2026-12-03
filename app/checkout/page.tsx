import type { Metadata } from "next";
import { Suspense } from "react";
import CheckoutContent from "./CheckoutContent";

export const metadata: Metadata = {
  title: "Hosting & VPS Checkout",
  description:
    "Order Virtanis Web Hosting or KVM VPS in Algeria with CIB, Edahabia (Chargily Pay), or BaridiMob.",
};

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#050505]" />}>
      <CheckoutContent locale="en" />
    </Suspense>
  );
}
