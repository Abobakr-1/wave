"use client";

import { useState } from "react";
import { EmployeeTable } from "./EmployeeTable";
import { EmployeeEditor } from "./EmployeeEditor";
import type { Department, EmployeeListItem } from "@/lib/queries/employees";

/**
 * Client wrapper that owns the editor open/close state so the server page can
 * stay a pure data component.
 */
export function EmployeesView({
  employees,
  departments,
  canWrite,
  canSeeIdentity,
  activeFilters,
}: {
  employees: EmployeeListItem[];
  departments: Department[];
  canWrite: boolean;
  canSeeIdentity: boolean;
  activeFilters: { search: string; department: string; status: string; sort: string };
}) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeListItem | null>(null);

  return (
    <>
      <EmployeeTable
        employees={employees}
        departments={departments}
        canWrite={canWrite}
        canSeeIdentity={canSeeIdentity}
        activeFilters={activeFilters}
        onCreate={() => {
          setEditing(null);
          setEditorOpen(true);
        }}
        onEdit={(employee) => {
          setEditing(employee);
          setEditorOpen(true);
        }}
      />
      <EmployeeEditor
        open={editorOpen}
        employee={editing}
        departments={departments}
        onClose={() => setEditorOpen(false)}
      />
    </>
  );
}