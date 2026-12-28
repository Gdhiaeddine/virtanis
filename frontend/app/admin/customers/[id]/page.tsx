"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Lock } from "lucide-react";
import { useAdmin } from "../../_components/AdminContext";
import {
  AdminBadge,
  AdminLoadingState,
  AdminPageHeader,
} from "../../_components/ui";

type CustTab =
  | "overview"
  | "services"
  | "orders"
  | "invoices"
  | "transactions"
  | "support"
  | "activity"
  | "notes";

export default function AdminCustomerDetailsPage() {
  const params = useParams<{ id: string }>();
  const { data, loading, runAction } = useAdmin();
  const [tab, setTab] = useState<CustTab>("overview");
  const [noteInput, setNoteInput] = useState("");

  if (loading) return <AdminLoadingState />;
  const customer = data?.customers.find((c) => c.id === params.id);
  if (!data || !customer) {
    return (
      <div className="rounded-lg border border-[#EAEAEA] bg-white p-8 text-center">
        <p className="text-sm text-[#666666]">Customer not found.</p>
        <Link href="/admin/customers" className="text-xs font-medium text-[#111111] mt-2 inline-block">
          Back to Customers
        </Link>
      </div>
    );
  }

  const services = data.services.filter((s) => s.customerId === customer.id);
  const domains = data.domains.filter((d) => d.customerId === customer.id);
  const orders = data.orders.filter((o) => o.customerId === customer.id);
  const invoices = data.invoices.filter((i) => i.customerId === customer.id);
  const tickets = data.tickets.filter((t) => t.customerId === customer.id);

  const tabs: { key: CustTab; label: string }[] = [
    { key: "overview", label: "Overview" },
    { key: "services", label: "Services" },
    { key: "orders", label: "Orders" },
    { key: "invoices", label: "Invoices" },
    { key: "transactions", label: "Transactions" },
    { key: "support", label: "Support" },
    { key: "activity", label: "Activity" },
    { key: "notes", label: "Internal Notes" },
  ];

  return (
    <div className="space-y-5">
      <Link href="/admin/customers" className="inline-flex items-center gap-1.5 text-xs text-[#666666] hover:text-[#111111]">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Customers
      </Link>

      <AdminPageHeader
        title={`${customer.name} (${customer.id})`}
        subtitle={`Registered ${customer.registeredAt} • Group: ${customer.groupName}`}
        actions={<AdminBadge status={customer.status} />}
      />

      <div className="flex gap-1 border-b border-[#EAEAEA] overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-3.5 py-2 text-xs font-medium border-b-2 whitespace-nowrap cursor-pointer ${
              tab === t.key ? "border-[#111111] text-[#111111]" : "border-transparent text-[#666666]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 max-w-2xl">
          <dl className="divide-y divide-[#EAEAEA] text-xs">
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Email</dt><dd>{customer.email}</dd></div>
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Phone</dt><dd>{customer.phone}</dd></div>
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Company</dt><dd>{customer.company}</dd></div>
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Address</dt><dd>{customer.address}, {customer.country}</dd></div>
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Total Revenue</dt><dd className="font-semibold">{customer.totalSpendingDzd.toLocaleString("en-US")} DA</dd></div>
            <div className="py-2.5 flex justify-between"><dt className="text-[#666666]">Last Login</dt><dd>{customer.lastLogin}</dd></div>
          </dl>
        </div>
      )}

      {tab === "services" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3 text-xs">
          <h3 className="font-semibold">
            Hosting &amp; VPS ({services.length + data.vps.filter((v) => v.customerId === customer.id).length}) + Domains ({domains.length}) + Email ({data.emails.filter((e) => e.customerId === customer.id).length})
          </h3>
          {services.map((s) => (
            <div key={s.id} className="flex justify-between py-2 border-b border-[#EAEAEA]">
              <span>{s.name} ({s.domainOrHost})</span>
              <AdminBadge status={s.status} />
            </div>
          ))}
          {data.vps
            .filter((v) => v.customerId === customer.id)
            .map((v) => (
              <div key={v.id} className="flex justify-between py-2 border-b border-[#EAEAEA]">
                <span>VPS: {v.hostname} ({v.ipAddress})</span>
                <AdminBadge status={v.status} />
              </div>
            ))}
          {domains.map((d) => (
            <div key={d.id} className="flex justify-between py-2 border-b border-[#EAEAEA]">
              <span className="font-mono">{d.domain}</span>
              <AdminBadge status={d.status} />
            </div>
          ))}
          {data.emails
            .filter((e) => e.customerId === customer.id)
            .map((e) => (
              <div key={e.id} className="flex justify-between py-2 border-b border-[#EAEAEA]">
                <span className="font-mono">{e.domain} ({e.mailboxCount} mailboxes)</span>
                <AdminBadge status={e.status} />
              </div>
            ))}
        </div>
      )}

      {tab === "orders" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 text-xs space-y-2">
          {orders.map((o) => (
            <div key={o.orderId} className="flex justify-between py-2 border-b border-[#EAEAEA]">
              <Link href={`/admin/orders/${o.orderId}`} className="font-mono font-semibold hover:text-[#dc2626]">{o.orderId} — {o.product}</Link>
              <AdminBadge status={o.provisioningStatus} />
            </div>
          ))}
        </div>
      )}

      {tab === "invoices" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 text-xs space-y-2">
          {invoices.map((i) => (
            <div key={i.id} className="flex justify-between py-2 border-b border-[#EAEAEA]">
              <Link href={`/admin/invoices/${i.id}`} className="font-mono font-semibold">{i.invoiceNumber} ({i.amountDzd.toLocaleString("en-US")} DA)</Link>
              <AdminBadge status={i.status} />
            </div>
          ))}
        </div>
      )}

      {tab === "transactions" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 text-xs">
          {data.transactions.filter((t) => t.customerName === customer.name).map((t) => (
            <div key={t.id} className="flex justify-between py-2 border-b border-[#EAEAEA]">
              <span>{t.reference} • {t.paymentMethod}</span>
              <span className="font-medium">{t.amountDzd.toLocaleString("en-US")} DA</span>
            </div>
          ))}
        </div>
      )}

      {tab === "support" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 text-xs space-y-2">
          {tickets.map((t) => (
            <div key={t.id} className="flex justify-between py-2 border-b border-[#EAEAEA]">
              <Link href={`/admin/support/${t.id}`} className="font-medium hover:text-[#dc2626]">{t.ticketNumber} — {t.subject}</Link>
              <AdminBadge status={t.status} />
            </div>
          ))}
        </div>
      )}

      {tab === "activity" && (
        <div className="rounded-lg border border-[#EAEAEA] bg-white p-5 text-xs space-y-2">
          {(() => {
            const customerLogs = data.auditLogs.filter((l) => {
              const haystack = `${l.resource} ${l.action} ${JSON.stringify(l.details ?? {})}`.toLowerCase();
              return (
                haystack.includes(customer.id.toLowerCase()) ||
                haystack.includes(customer.email.toLowerCase()) ||
                haystack.includes(customer.name.toLowerCase())
              );
            });
            if (customerLogs.length === 0) {
              return (
                <p className="text-[#666666]">
                  No administrative activity recorded for this customer.
                </p>
              );
            }
            return customerLogs.slice(0, 10).map((l) => (
              <div key={l.id} className="flex justify-between py-2 border-b border-[#EAEAEA]">
                <span>{l.action} — {l.resource}</span>
                <span className="text-[#666666]">{l.timestamp.slice(0, 16)}</span>
              </div>
            ));
          })()}
        </div>
      )}

      {tab === "notes" && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-5 max-w-2xl space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
            <Lock className="w-3.5 h-3.5" /> Private Administrator Notes (Never visible to customer)
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await runAction({ action: "customer.addNote", customerId: customer.id, note: noteInput });
              if (ok) setNoteInput("");
            }}
            className="flex gap-2"
          >
            <input
              required
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Add risk flag or internal communication note..."
              className="flex-1 h-9 px-3 rounded border border-[#EAEAEA] bg-white text-xs"
            />
            <button type="submit" className="h-9 px-4 rounded bg-[#111111] text-white text-xs font-medium cursor-pointer">
              Save Note
            </button>
          </form>
          <div className="space-y-2">
            {customer.internalNotes.map((n, i) => (
              <div key={i} className="rounded border border-[#EAEAEA] bg-white p-3 text-xs text-[#111111]">
                {n}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
