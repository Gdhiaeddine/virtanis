"use client";

import React, { useState } from "react";
import { Archive, Pencil, Plus, RotateCcw } from "lucide-react";
import { useAdmin } from "../_components/AdminContext";
import {
  AdminBadge,
  AdminConfirmDialog,
  AdminLoadingState,
  AdminPageHeader,
} from "../_components/ui";
import type { AdminProduct } from "@/lib/admin-types";

type ProductCategory =
  | "Shared Hosting"
  | "Domains"
  | "VPS"
  | "Email Services"
  | "Add-ons";

interface ProductFormState {
  name: string;
  category: ProductCategory;
  description: string;
  sellingPriceDzd: number;
  supplierCostDzd: number;
  operationalCostDzd: number;
  paymentProcessingFeeDzd: number;
  billingPeriod: "year" | "month";
  providerName: string;
  providerPackageName: string;
  specsSummary: string;
  diskGb: number;
  bandwidthGb: number;
  websites: number;
  mailboxes: number;
  databases: number;
  subdomains: number;
  ftpAccounts: number;
  inodes: number;
  nodejs: boolean;
  redis: boolean;
  ssl: boolean;
  backups: boolean;
  popular: boolean;
  promoPriceDzd: string;
  promoStartsAt: string;
  promoEndsAt: string;
  badgeEn: string;
  badgeFr: string;
  audienceEn: string;
  audienceFr: string;
  comparisonEn: string;
  comparisonFr: string;
}

const EMPTY_FORM: ProductFormState = {
  name: "",
  category: "Shared Hosting",
  description: "",
  sellingPriceDzd: 5000,
  supplierCostDzd: 1800,
  operationalCostDzd: 200,
  paymentProcessingFeeDzd: 150,
  billingPeriod: "year",
  providerName: "Plus Datacenter DZ",
  providerPackageName: "",
  specsSummary: "",
  diskGb: 10,
  bandwidthGb: 300,
  websites: 10,
  mailboxes: 15,
  databases: 5,
  subdomains: 10,
  ftpAccounts: 10,
  inodes: 150000,
  nodejs: true,
  redis: false,
  ssl: true,
  backups: true,
  popular: false,
  promoPriceDzd: "",
  promoStartsAt: "",
  promoEndsAt: "",
  badgeEn: "",
  badgeFr: "",
  audienceEn: "",
  audienceFr: "",
  comparisonEn: "",
  comparisonFr: "",
};

function formFromProduct(product: AdminProduct): ProductFormState {
  const diskGb = product.diskGb ?? 0;
  const subdomains = product.subdomains ?? 0;
  return {
    name: product.name,
    category: product.category,
    description: product.description ?? "",
    sellingPriceDzd: product.sellingPriceDzd,
    supplierCostDzd: product.supplierCostDzd,
    operationalCostDzd: product.operationalCostDzd ?? 0,
    paymentProcessingFeeDzd: product.paymentProcessingFeeDzd ?? 0,
    billingPeriod: product.billingPeriod,
    providerName: product.providerName ?? "",
    providerPackageName: product.providerPackageName ?? "",
    specsSummary: product.specsSummary ?? "",
    diskGb,
    bandwidthGb: product.bandwidthGb ?? Math.max(100, diskGb * 30),
    websites: product.websites ?? subdomains,
    mailboxes: product.mailboxes ?? 0,
    databases: product.databases ?? 0,
    subdomains,
    ftpAccounts: product.ftpAccounts ?? subdomains,
    inodes: product.inodes ?? 0,
    nodejs: Boolean(product.nodejs),
    redis: Boolean(product.redis),
    ssl: product.ssl !== false,
    backups: product.backups !== false,
    popular: Boolean(product.popular),
    promoPriceDzd:
      product.promoPriceDzd !== null && product.promoPriceDzd !== undefined
        ? String(product.promoPriceDzd)
        : "",
    promoStartsAt: product.promoStartsAt
      ? product.promoStartsAt.slice(0, 10)
      : "",
    promoEndsAt: product.promoEndsAt ? product.promoEndsAt.slice(0, 10) : "",
    badgeEn: product.badge?.en ?? "",
    badgeFr: product.badge?.fr ?? "",
    audienceEn: product.audience?.en ?? "",
    audienceFr: product.audience?.fr ?? "",
    comparisonEn: product.comparisonNote?.en ?? "",
    comparisonFr: product.comparisonNote?.fr ?? "",
  };
}

function buildActionPayload(form: ProductFormState) {
  const payload: Record<string, unknown> = {
    name: form.name.trim(),
    category: form.category,
    description: form.description.trim(),
    sellingPriceDzd: Number(form.sellingPriceDzd),
    supplierCostDzd: Number(form.supplierCostDzd),
    operationalCostDzd: Number(form.operationalCostDzd),
    paymentProcessingFeeDzd: Number(form.paymentProcessingFeeDzd),
    billingPeriod: form.billingPeriod,
    providerName: form.providerName.trim(),
    providerPackageName: form.providerPackageName.trim() || null,
    specsSummary: form.specsSummary.trim(),
    diskGb: Number(form.diskGb),
    bandwidthGb: Number(form.bandwidthGb),
    websites: Number(form.websites),
    mailboxes: Number(form.mailboxes),
    databases: Number(form.databases),
    subdomains: Number(form.subdomains),
    ftpAccounts: Number(form.ftpAccounts),
    inodes: Number(form.inodes),
    nodejs: form.nodejs,
    redis: form.redis,
    ssl: form.ssl,
    backups: form.backups,
    popular: form.popular,
    promoPriceDzd:
      form.promoPriceDzd.trim() === ""
        ? null
        : Number(form.promoPriceDzd),
    promoStartsAt: form.promoStartsAt.trim() || null,
    promoEndsAt: form.promoEndsAt.trim() || null,
  };
  const badge = { en: form.badgeEn.trim(), fr: form.badgeFr.trim() };
  if (badge.en || badge.fr) payload.badge = badge;
  const audience = { en: form.audienceEn.trim(), fr: form.audienceFr.trim() };
  if (audience.en || audience.fr) payload.audience = audience;
  const comparisonNote = {
    en: form.comparisonEn.trim(),
    fr: form.comparisonFr.trim(),
  };
  if (comparisonNote.en || comparisonNote.fr) {
    payload.comparisonNote = comparisonNote;
  }
  return payload;
}

function defaultPackageName(productId: string) {
  return `virtanis_${productId.replace(/-/g, "_")}`;
}

export default function AdminProductsPage() {
  const { data, loading, runAction } = useAdmin();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AdminProduct | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState<AdminProduct | null>(null);
  const [confirmArchive, setConfirmArchive] = useState<AdminProduct | null>(null);

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  const update = <K extends keyof ProductFormState>(
    key: K,
    value: ProductFormState[K]
  ) => setForm((prev) => ({ ...prev, [key]: value }));

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (product: AdminProduct) => {
    setEditing(product);
    setForm(formFromProduct(product));
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
  };

  const sellingPrice = Number(form.sellingPriceDzd);
  const supplierCost = Number(form.supplierCostDzd);
  const operationalCost = Number(form.operationalCostDzd);
  const paymentProcessingFee = Number(form.paymentProcessingFeeDzd);
  const promoPrice =
    form.promoPriceDzd.trim() === "" ? null : Number(form.promoPriceDzd);
  const today = new Date().toISOString().slice(0, 10);
  const promoActive =
    promoPrice !== null &&
    Number.isFinite(promoPrice) &&
    promoPrice > 0 &&
    promoPrice < sellingPrice &&
    (!form.promoStartsAt || form.promoStartsAt <= today) &&
    (!form.promoEndsAt || form.promoEndsAt >= today);
  const effectivePrice = promoActive ? Number(promoPrice) : sellingPrice;
  const grossMargin = Math.round((effectivePrice - supplierCost) * 100) / 100;
  const grossPct =
    effectivePrice > 0 ? Math.round((grossMargin / effectivePrice) * 100) : 0;
  const netProfit = Math.round((grossMargin - operationalCost - paymentProcessingFee) * 100) / 100;
  const netPct =
    effectivePrice > 0 ? Math.round((netProfit / effectivePrice) * 100) : 0;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = buildActionPayload(form);
      const ok = editing
        ? await runAction({
            action: "product.update",
            productId: editing.id,
            ...payload,
          })
        : await runAction({ action: "product.create", ...payload });
      if (ok) closeForm();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Pricing & Packages"
        subtitle="Configure Virtanis products, selling prices, promotional pricing, package quotas, provider package mapping, availability, and estimated margins."
        actions={
          <button
            type="button"
            onClick={() => (formOpen && !editing ? closeForm() : openCreate())}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#111111] text-white text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#ef4444]" /> Create Product
          </button>
        }
      />

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#111111]">
              {editing ? `Edit ${editing.name}` : "Create Product"}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              className="text-xs text-[#666666] hover:text-[#111111] cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#666666] mb-1">
                Package Name
              </label>
              <input
                required
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
                placeholder="V-Enterprise"
                className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#666666] mb-1">
                Category
              </label>
              <select
                value={form.category}
                onChange={(e) =>
                  update("category", e.target.value as ProductCategory)
                }
                className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs bg-white"
              >
                <option>Shared Hosting</option>
                <option>Domains</option>
                <option>VPS</option>
                <option>Email Services</option>
                <option>Add-ons</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#666666] mb-1">
                Provider
              </label>
              <input
                required
                value={form.providerName}
                onChange={(e) => update("providerName", e.target.value)}
                className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
              />
            </div>
          </div>

          <div>
            <span className="block text-[11px] font-semibold text-[#111111] mb-2">
              Pricing, Billing &amp; Promotions
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#666666] mb-1">
                  Selling Price (DZD)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={form.sellingPriceDzd}
                  onChange={(e) =>
                    update("sellingPriceDzd", Number(e.target.value))
                  }
                  className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#666666] mb-1">
                  Supplier Cost (DZD)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={form.supplierCostDzd}
                  onChange={(e) =>
                    update("supplierCostDzd", Number(e.target.value))
                  }
                  className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#666666] mb-1">
                  Op. Cost / Period (DZD)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={form.operationalCostDzd}
                  onChange={(e) =>
                    update("operationalCostDzd", Number(e.target.value))
                  }
                  className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#666666] mb-1">
                  Payment Fee / Order (DZD)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={form.paymentProcessingFeeDzd}
                  onChange={(e) =>
                    update("paymentProcessingFeeDzd", Number(e.target.value))
                  }
                  className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#666666] mb-1">
                  Billing Cycle
                </label>
                <select
                  value={form.billingPeriod}
                  onChange={(e) =>
                    update("billingPeriod", e.target.value as "year" | "month")
                  }
                  className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs bg-white"
                >
                  <option value="year">Annual (/year)</option>
                  <option value="month">Monthly (/month)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#666666] mb-1">
                  Promo Price (DZD)
                </label>
                <input
                  type="number"
                  min={1}
                  value={form.promoPriceDzd}
                  onChange={(e) => update("promoPriceDzd", e.target.value)}
                  placeholder="Optional"
                  className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#666666] mb-1">
                  Promo Starts
                </label>
                <input
                  type="date"
                  value={form.promoStartsAt}
                  onChange={(e) => update("promoStartsAt", e.target.value)}
                  className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#666666] mb-1">
                  Promo Ends
                </label>
                <input
                  type="date"
                  value={form.promoEndsAt}
                  onChange={(e) => update("promoEndsAt", e.target.value)}
                  className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
                />
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-[#777777]">
              Leave the promo price empty to clear a promotion. Dates are
              inclusive (UTC); an active promo price replaces the selling price
              in the storefront and checkout.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#666666] mb-1">
                Provider Package Mapping (WHM package name)
              </label>
              <input
                value={form.providerPackageName}
                onChange={(e) =>
                  update("providerPackageName", e.target.value)
                }
                placeholder={
                  editing
                    ? defaultPackageName(editing.id)
                    : "Leave blank for default virtanis_<plan> name"
                }
                className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
              />
              <p className="mt-1 text-[11px] text-[#777777]">
                Used by provider package synchronization and automated
                provisioning. Leave blank to use the deterministic default.
              </p>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#666666] mb-1">
                Description
              </label>
              <input
                value={form.description}
                onChange={(e) => update("description", e.target.value)}
                placeholder="Small companies and business websites"
                className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#666666] mb-1">
                Specs Summary
              </label>
              <input
                required
                value={form.specsSummary}
                onChange={(e) => update("specsSummary", e.target.value)}
                placeholder="50 GB NVMe • 50 mailboxes • 25 DBs • PHP + Node.js + Redis"
                className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
              />
            </div>
          </div>

          <div>
            <span className="block text-[11px] font-semibold text-[#111111] mb-2">
              Shared Hosting Resource Limits
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(
                [
                  ["diskGb", "NVMe Storage (GB)"],
                  ["bandwidthGb", "Bandwidth (GB/mo)"],
                  ["websites", "Websites Limit"],
                  ["mailboxes", "Email Accounts"],
                  ["databases", "Databases"],
                  ["subdomains", "Subdomains"],
                  ["ftpAccounts", "FTP Accounts"],
                  ["inodes", "Inodes"],
                ] as Array<[keyof ProductFormState, string]>
              ).map(([key, label]) => (
                <div key={key}>
                  <label className="block text-[11px] font-medium text-[#666666] mb-1">
                    {label}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={Number(form[key])}
                    onChange={(e) =>
                      update(key, Number(e.target.value) as never)
                    }
                    className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            {(
              [
                ["nodejs", "Node.js"],
                ["redis", "Redis"],
                ["ssl", "Free SSL"],
                ["backups", "Automated Backups"],
                ["popular", "Mark as Popular"],
              ] as Array<[keyof ProductFormState, string]>
            ).map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={Boolean(form[key])}
                  onChange={(e) => update(key, e.target.checked as never)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div>
            <span className="block text-[11px] font-semibold text-[#111111] mb-2">
              Storefront Copy (EN / FR)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#666666] mb-1">
                    Badge (EN)
                  </label>
                  <input
                    value={form.badgeEn}
                    onChange={(e) => update("badgeEn", e.target.value)}
                    placeholder="Most Popular"
                    className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#666666] mb-1">
                    Badge (FR)
                  </label>
                  <input
                    value={form.badgeFr}
                    onChange={(e) => update("badgeFr", e.target.value)}
                    placeholder="Plus Populaire"
                    className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#666666] mb-1">
                    Audience (EN)
                  </label>
                  <input
                    value={form.audienceEn}
                    onChange={(e) => update("audienceEn", e.target.value)}
                    placeholder="Small companies"
                    className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#666666] mb-1">
                    Audience (FR)
                  </label>
                  <input
                    value={form.audienceFr}
                    onChange={(e) => update("audienceFr", e.target.value)}
                    placeholder="PME"
                    className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#666666] mb-1">
                    Comparison (EN)
                  </label>
                  <input
                    value={form.comparisonEn}
                    onChange={(e) => update("comparisonEn", e.target.value)}
                    placeholder="39% cheaper than Medium"
                    className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#666666] mb-1">
                    Comparison (FR)
                  </label>
                  <input
                    value={form.comparisonFr}
                    onChange={(e) => update("comparisonFr", e.target.value)}
                    placeholder="39 % moins cher que Medium"
                    className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[#EAEAEA] text-xs">
            <span>
              Gross Margin:{" "}
              <strong className="text-emerald-700">
                {grossMargin.toLocaleString("en-US")} DA ({grossPct}%)
              </strong>
              <br />
              <span className="text-[10px] text-[#777777]">
                Net Profit:{netProfit.toLocaleString("en-US")} DA ({netPct}%) •{" "}
                Op. Cost:{operationalCost.toLocaleString("en-US")} •{" "}
                Pmt. Fee:{paymentProcessingFee.toLocaleString("en-US")}
              </span>
              {promoActive && (
                <span className="ml-2 text-[#777777]">
                  Promo price {Number(promoPrice).toLocaleString("en-US")} DA
                  {" "}vs {sellingPrice.toLocaleString("en-US")} DA
                </span>
              )}
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="h-8 px-4 rounded bg-[#111111] text-white font-medium cursor-pointer disabled:opacity-60"
            >
              {submitting
                ? "Saving..."
                : editing
                  ? "Update Package"
                  : "Save Package"}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {data.products.map((p) => {
          const archived = Boolean(p.archived);
          return (
            <div
              key={p.id}
              className={`rounded-lg border border-[#EAEAEA] bg-white p-5 flex flex-col justify-between gap-4 ${
                archived ? "opacity-75" : ""
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#666666]">
                    {p.category}
                  </span>
                  <AdminBadge
                    status={archived ? "Archived" : p.enabled ? "Active" : "Inactive"}
                  />
                </div>
                <h3 className="text-base font-semibold text-[#111111]">
                  {p.name}
                </h3>
                <p className="text-xs text-[#666666]">{p.specsSummary}</p>
                <p className="text-[11px] text-[#777777]">
                  {p.bandwidthGb.toLocaleString("en-US")} GB bandwidth •{" "}
                  {p.websites} websites • {p.mailboxes} mailboxes •{" "}
                  {p.databases} DBs • {p.ftpAccounts} FTP
                </p>
                <p className="text-[11px] text-[#777777]">
                  Provider package:{" "}
                  <code className="font-mono">
                    {p.providerPackageName || defaultPackageName(p.id)}
                  </code>
                </p>
                {p.promoActive && p.promoPriceDzd !== null && (
                  <p className="text-[11px] font-medium text-amber-700">
                    Promotion active:{" "}
                    {p.promoPriceDzd.toLocaleString("en-US")} DA
                    {p.promoEndsAt ? ` until ${p.promoEndsAt}` : ""} (base{" "}
                    {p.sellingPriceDzd.toLocaleString("en-US")} DA)
                  </p>
                )}
                {archived && (
                  <p className="text-[11px] text-[#777777]">
                    Archived{p.archivedAt ? ` on ${p.archivedAt.slice(0, 10)}` : ""}.
                    Hidden from storefront, checkout, and new orders.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-6 gap-2 text-xs py-3 border-y border-[#EAEAEA]">
                <div>
                  <span className="text-[#777777] block">Selling</span>
                  <span className="font-semibold">
                    {(p.effectivePriceDzd ?? p.sellingPriceDzd).toLocaleString(
                      "en-US"
                    )}{" "}
                    DA
                  </span>
                  <span className="block text-[10px] text-[#777777]">
                    /{p.billingPeriod}
                  </span>
                </div>
                <div>
                  <span className="text-[#777777] block">Provider Cost</span>
                  <span>{p.supplierCostDzd.toLocaleString("en-US")} DA</span>
                </div>
                <div>
                  <span className="text-[#777777] block">Op. Cost</span>
                  <span>{p.operationalCostDzd.toLocaleString("en-US")} DA</span>
                </div>
                <div>
                  <span className="text-[#777777] block">Pmt. Fee</span>
                  <span>{p.paymentProcessingFeeDzd.toLocaleString("en-US")} DA</span>
                </div>
                <div>
                  <span className="text-[#777777] block">Profit</span>
                  <span className="font-semibold text-emerald-700">
                    {p.estimatedNetProfitDzd.toLocaleString("en-US")} DA
                  </span>
                </div>
                <div>
                  <span className="text-[#777777] block">Margin %</span>
                  <span className="font-semibold text-emerald-700">
                    {p.estimatedNetMarginPercent}%
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
                <span className="text-[#666666]">
                  {p.activeSubscribers} active subscribers
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded border border-[#EAEAEA] font-medium hover:bg-[#FAFAFA] cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" /> Edit
                  </button>
                  {!archived && (
                    <button
                      type="button"
                      onClick={() => {
                        if (p.enabled) setConfirmDisable(p);
                        else
                          void runAction({
                            action: "product.toggle",
                            productId: p.id,
                          });
                      }}
                      className="h-7 px-2.5 rounded border border-[#EAEAEA] font-medium hover:bg-[#FAFAFA] cursor-pointer"
                    >
                      {p.enabled ? "Disable" : "Enable"}
                    </button>
                  )}
                  {archived ? (
                    <button
                      type="button"
                      onClick={() =>
                        void runAction({
                          action: "product.restore",
                          productId: p.id,
                        })
                      }
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded border border-[#EAEAEA] font-medium hover:bg-[#FAFAFA] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Restore
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmArchive(p)}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded border border-[#EAEAEA] font-medium hover:bg-[#FAFAFA] cursor-pointer"
                    >
                      <Archive className="w-3 h-3" /> Archive
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <AdminConfirmDialog
        open={Boolean(confirmDisable)}
        title={`Disable ${confirmDisable?.name ?? "Product"}?`}
        description={`Disabling this product removes it from new orders. It currently has ${confirmDisable?.activeSubscribers ?? 0} active subscribers whose existing services are unaffected.`}
        confirmLabel="Disable Product"
        destructive
        onCancel={() => setConfirmDisable(null)}
        onConfirm={async () => {
          const target = confirmDisable;
          setConfirmDisable(null);
          if (!target) return;
          await runAction({ action: "product.toggle", productId: target.id });
        }}
      />

      <AdminConfirmDialog
        open={Boolean(confirmArchive)}
        title={`Archive ${confirmArchive?.name ?? "Product"}?`}
        description={`Archiving this product hides it from the storefront, checkout, provisioning lookups, and new orders while preserving its history and ${confirmArchive?.activeSubscribers ?? 0} active subscribers' existing services. It can be restored later as a disabled product.`}
        confirmLabel="Archive Product"
        destructive
        onCancel={() => setConfirmArchive(null)}
        onConfirm={async () => {
          const target = confirmArchive;
          setConfirmArchive(null);
          if (!target) return;
          await runAction({ action: "product.archive", productId: target.id });
        }}
      />
    </div>
  );
}
