"use client";

import React, { useState } from "react";
import { Plus } from "lucide-react";
import { useAdmin } from "../_components/AdminContext";
import { AdminBadge, AdminDataTable, AdminLoadingState, AdminPageHeader } from "../_components/ui";
import type { KnowledgeArticle } from "@/lib/admin-types";

export default function AdminKnowledgeBasePage() {
  const { data, loading, runAction } = useAdmin();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Web Hosting");
  const [summary, setSummary] = useState("");

  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Knowledge Base Management" subtitle="Publish and organize Virtanis Hosting documentation and FAQs." />

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await runAction({ action: "kb.create", title, category, summary });
          if (ok) {
            setTitle("");
            setSummary("");
          }
        }}
        className="rounded-lg border border-[#EAEAEA] bg-white p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
      >
        <div>
          <label className="block text-[11px] font-medium text-[#666666] mb-1">Article Title</label>
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Setting up SPF & DKIM" className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[#666666] mb-1">Category</label>
          <input required value={category} onChange={(e) => setCategory(e.target.value)} className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[#666666] mb-1">Summary</label>
          <input required value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Email deliverability guide" className="w-full h-8 px-2.5 rounded border border-[#EAEAEA] text-xs" />
        </div>
        <button type="submit" className="h-8 px-4 rounded bg-[#111111] text-white text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer">
          <Plus className="w-3.5 h-3.5" /> Publish Article
        </button>
      </form>

      <AdminDataTable<KnowledgeArticle>
        rows={data.articles}
        rowKey={(a) => a.id}
        columns={[
          { key: "title", header: "Title", render: (a) => <span className="font-medium">{a.title}</span> },
          { key: "category", header: "Category", render: (a) => <span>{a.category}</span> },
          { key: "summary", header: "Summary", render: (a) => <span className="text-[#666666]">{a.summary}</span> },
          { key: "updatedAt", header: "Updated", render: (a) => <span>{a.updatedAt}</span> },
          { key: "published", header: "Status", render: (a) => <AdminBadge status={a.published ? "Active" : "Inactive"} /> },
        ]}
      />
    </div>
  );
}
