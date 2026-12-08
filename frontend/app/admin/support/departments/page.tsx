"use client";

import React from "react";
import { useAdmin } from "../../_components/AdminContext";
import { AdminLoadingState, AdminPageHeader } from "../../_components/ui";

export default function AdminSupportDepartmentsPage() {
  const { data, loading } = useAdmin();
  if (loading) return <AdminLoadingState />;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Support Departments" subtitle="Configure routing queues, staff assignments, and response SLA targets." />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {data.departments.map((d) => (
          <div key={d.id} className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-2 text-xs">
            <h3 className="text-sm font-semibold text-[#111111]">{d.name}</h3>
            <p className="font-mono text-[#666666]">{d.recipientEmail}</p>
            <div className="pt-2 border-t border-[#EAEAEA] flex justify-between text-[#111111]">
              <span>Target SLA: <strong>{d.targetResponseMins} mins</strong></span>
              <span>Staff: <strong>{d.assignedStaffCount}</strong></span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
