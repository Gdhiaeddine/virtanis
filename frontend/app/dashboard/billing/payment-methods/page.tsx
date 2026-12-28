"use client";

import React, { useState } from "react";
import { Building2, CheckCircle2, CreditCard, Smartphone, Upload } from "lucide-react";
import { usePortal } from "../../_components/PortalContext";
import { DashboardLoadingState, PageHeader } from "../../_components/ui";
import { API_BASE } from "@/lib/api-client";

export default function PaymentMethodsPage() {
  const { data, loading, refresh, showToast } = usePortal();
  const [selectedInvoiceId, setSelectedInvoiceId] = useState("");
  const [proofRef, setProofRef] = useState("");
  const [proofFileObj, setProofFileObj] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (loading) return <DashboardLoadingState />;
  if (!data) return null;

  const unpaid = data.invoices.filter(
    (i) => i.status === "Unpaid" || i.status === "Overdue"
  );
  const activeInvoiceId = selectedInvoiceId || unpaid[0]?.id || "";

  const methods = [
    {
      name: "CIB Card",
      provider: "Chargily Pay v2",
      icon: CreditCard,
      desc: "Instant DZD settlement using any Algerian interbank CIB card. No recurring auto-debit is stored on Virtanis servers.",
      instructions: "Select CIB at checkout or on an unpaid invoice to pay via Chargily hosted gateway.",
    },
    {
      name: "Edahabia",
      provider: "Algérie Poste / Chargily",
      icon: CreditCard,
      desc: "Instant payment with your Algérie Poste Edahabia card in Algerian Dinars.",
      instructions: "Authorize via SMS OTP on the Chargily payment page.",
    },
    {
      name: "BaridiMob",
      provider: "Algérie Poste Mobile",
      icon: Smartphone,
      desc: "Manual mobile transfer to Virtanis RIP with proof upload for verification.",
      instructions: "RIP: 007 99999 0012345678 90 — Include your invoice number in the transfer note.",
    },
    {
      name: "Bank Transfer (Virement)",
      provider: "CPA / BADR / BEA",
      icon: Building2,
      desc: "Corporate B2B bank transfer in DZD with official stamped invoice.",
      instructions: "RIB: 004 00180 4100234567 11 (CPA Algiers) — Upload transfer receipt below.",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment Methods"
        subtitle="Supported Algerian payment channels, transfer instructions, and proof of payment upload."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {methods.map((m) => {
          const Icon = m.icon;
          return (
            <div
              key={m.name}
              className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-md border border-[#EAEAEA] bg-[#FAFAFA] flex items-center justify-center">
                    <Icon className="w-4 h-4 text-[#111111]" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-[#111111]">
                      {m.name}
                    </h2>
                    <p className="text-[11px] text-[#777777]">{m.provider}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                  <CheckCircle2 className="w-3 h-3" /> Enabled
                </span>
              </div>
              <p className="text-xs text-[#666666] leading-relaxed">{m.desc}</p>
              <div className="rounded-md bg-[#FAFAFA] border border-[#EAEAEA] px-3 py-2 text-xs font-mono text-[#111111]">
                {m.instructions}
              </div>
            </div>
          );
        })}
      </div>

      {/* Upload Proof of Payment */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!activeInvoiceId) {
            showToast("No unpaid invoices to attach proof to.", "error");
            return;
          }
          if (!proofFileObj) {
            showToast("Please select a receipt file (PDF, PNG, or JPG).", "error");
            return;
          }
          const inv = unpaid.find((i) => i.id === activeInvoiceId);
          setSubmitting(true);
          try {
            const formData = new FormData();
            formData.append("file", proofFileObj);
            formData.append("orderId", inv?.invoiceNumber ?? activeInvoiceId);
            formData.append("paymentMethod", "BaridiMob");
            formData.append("reference", proofRef.trim());
            const res = await fetch(`${API_BASE}/api/payments/receipts`, {
              method: "POST",
              credentials: "include",
              body: formData,
            });
            const body = (await res.json().catch(() => ({}))) as {
              message?: string;
              error?: string;
            };
            if (!res.ok) {
              throw new Error(body.message || body.error || "Receipt upload failed");
            }
            showToast(
              body.message ||
                "Payment proof submitted for billing verification."
            );
            setProofRef("");
            setProofFileObj(null);
            await refresh();
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : "Failed to upload receipt.",
              "error"
            );
          } finally {
            setSubmitting(false);
          }
        }}
        className="rounded-lg border border-[#EAEAEA] bg-white p-6 max-w-2xl space-y-4"
      >
        <h2 className="text-sm font-semibold text-[#111111] flex items-center gap-2">
          <Upload className="w-4 h-4" /> Submit Proof of Payment (BaridiMob / Bank Transfer)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#666666] mb-1">
              Unpaid Invoice
            </label>
            <select
              value={activeInvoiceId}
              onChange={(e) => setSelectedInvoiceId(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm bg-white"
            >
              {unpaid.length === 0 ? (
                <option value="">No unpaid invoices</option>
              ) : (
                unpaid.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.invoiceNumber} — {i.totalDzd.toLocaleString("en-US")} DA
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#666666] mb-1">
              Transfer Reference / Transaction ID
            </label>
            <input
              type="text"
              required
              placeholder="BM-2026-99412"
              value={proofRef}
              onChange={(e) => setProofRef(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-[#EAEAEA] text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#666666] mb-1">
            Receipt File (PDF, PNG, JPG)
          </label>
          <input
            type="file"
            accept=".pdf,.png,.jpg,.jpeg"
            onChange={(e) => setProofFileObj(e.target.files?.[0] ?? null)}
            className="text-xs text-[#666666]"
          />
        </div>
        <button
          type="submit"
          disabled={unpaid.length === 0 || submitting}
          className="h-9 px-4 rounded-lg bg-[#111111] text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
        >
          {submitting ? "Submitting..." : "Submit Payment Proof"}
        </button>
      </form>
    </div>
  );
}
