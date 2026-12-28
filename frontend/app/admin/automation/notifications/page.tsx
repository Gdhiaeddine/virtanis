"use client";

import React from "react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminLoadingState, AdminPageHeader } from "../../_components/ui";

export default function AdminNotificationTemplatesPage() {
  const { data, loading, runAction } = useAdmin();
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Notification Templates" subtitle="Manage transactional Resend email templates and dynamic template variables." />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {data.templates.map((t) => (
          <div key={t.id} className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{t.name}</h3>
              <button
                type="button"
                onClick={() =>
                  runAction({
                    action: "automation.sendTestTemplate",
                    templateId: t.id,
                  })
                }
                className="h-7 px-2.5 rounded border border-[#EAEAEA] hover:bg-[#FAFAFA] cursor-pointer"
              >
                Send Test
              </button>
            </div>
            <p><strong>Subject:</strong> <span className="font-mono">{t.subject}</span></p>
            <p className="text-[#666666] bg-[#FAFAFA] border border-[#EAEAEA] rounded p-2.5 font-mono">{t.body}</p>
            <p className="text-[11px] text-[#777777]">Variables: {t.variables.join(", ")}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
