"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Modal, Select } from "@/components/ui/Form";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import type { Department, EmployeeListItem } from "@/lib/queries/employees";

type FormState = {
  fullName: string;
  departmentId: string;
  jobTitle: string;
  email: string;
  phone: string;
  status: string;
  hiredOn: string;
};

const EMPTY: FormState = {
  fullName: "",
  departmentId: "",
  jobTitle: "",
  email: "",
  phone: "",
  status: "active",
  hiredOn: "",
};

/**
 * Create / edit / delete employee. All writes go through the API routes, which
 * re-validate input and check permissions server-side.
 */
export function EmployeeEditor({
  open,
  employee,
  departments,
  onClose,
}: {
  open: boolean;
  employee: EmployeeListItem | null;
  departments: Department[];
  onClose: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isEdit = employee !== null;

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setConfirmDelete(false);
    if (employee) {
      setForm({
        fullName: employee.fullName,
        departmentId: String(employee.departmentId),
        jobTitle: employee.jobTitle ?? "",
        email: employee.email ?? "",
        phone: employee.phone ?? "",
        status: employee.status,
        hiredOn: employee.hiredOn ?? "",
      });
    } else {
      setForm({
        ...EMPTY,
        departmentId: departments[0] ? String(departments[0].departmentId) : "",
      });
    }
  }, [open, employee, departments]);

  function set<K extends keyof FormState>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[key as string];
      return next;
    });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!form.fullName.trim()) nextErrors.fullName = "Full name is required.";
    if (!form.departmentId) nextErrors.departmentId = "Select a department.";
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (form.hiredOn && !/^\d{4}-\d{2}-\d{2}$/.test(form.hiredOn)) {
      nextErrors.hiredOn = "Use the date picker.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setPending(true);
    try {
      const payload = {
        fullName: form.fullName.trim(),
        departmentId: Number(form.departmentId),
        jobTitle: form.jobTitle.trim() || null,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        status: form.status,
        hiredOn: form.hiredOn || null,
      };

      const res = await fetch(
        isEdit ? `/api/employees/${employee.employeeId}` : "/api/employees",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const json = await res.json();

      if (!res.ok || !json.ok) {
        const message = json?.error?.message ?? "The change could not be saved.";
        setErrors({ fullName: message });
        toast.error("Save failed", message);
        setPending(false);
        return;
      }

      toast.success(
        isEdit ? "Employee updated" : "Employee created",
        isEdit ? "The directory has been refreshed." : "They can now be assigned to a device.",
      );
      onClose();
      router.refresh();
    } catch {
      toast.error("Network error", "The server did not respond. Try again.");
      setPending(false);
    }
  }

  async function remove() {
    if (!employee) return;
    setPending(true);
    try {
      const res = await fetch(`/api/employees/${employee.employeeId}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        const message = json?.error?.message ?? "Delete failed.";
        toast.error("Could not delete", message);
        setPending(false);
        return;
      }
      toast.success("Employee removed", "The record has been deleted.");
      onClose();
      router.refresh();
    } catch {
      toast.error("Network error", "The server did not respond. Try again.");
      setPending(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? "Edit employee" : "Add employee"}
      description={
        isEdit
          ? "Update the directory record. Recorded activity is never altered."
          : "Create the directory record that activity events will reference."
      }
      footer={
        <>
          {isEdit && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => (confirmDelete ? remove() : setConfirmDelete(true))}
              disabled={pending}
              className="mr-auto"
              icon={confirmDelete ? "alert" : "trash"}
            >
              {confirmDelete ? "Confirm delete" : "Delete"}
            </Button>
          )}
          <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form="employee-form" size="sm" loading={pending}>
            {isEdit ? "Save changes" : "Create employee"}
          </Button>
        </>
      }
    >
      <form id="employee-form" onSubmit={submit} className="space-y-3.5" noValidate>
        <Input
          label="Full name"
          required
          value={form.fullName}
          onChange={(e) => set("fullName", e.target.value)}
          error={errors.fullName}
          placeholder="e.g. Sara Ahmed"
          disabled={pending}
        />

        <div className="grid gap-3.5 sm:grid-cols-2">
          <Select
            label="Department"
            required
            value={form.departmentId}
            onChange={(e) => set("departmentId", e.target.value)}
            error={errors.departmentId}
            disabled={pending}
          >
            <option value="">Select department</option>
            {departments.map((d) => (
              <option key={d.departmentId} value={d.departmentId}>
                {d.name}
              </option>
            ))}
          </Select>

          <Input
            label="Job title"
            value={form.jobTitle}
            onChange={(e) => set("jobTitle", e.target.value)}
            placeholder="e.g. Operations Specialist"
            disabled={pending}
          />
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <Input
            label="Email"
            type="email"
            value={form.email}
            onChange={(e) => set("email", e.target.value)}
            error={errors.email}
            placeholder="name@company.com"
            disabled={pending}
          />
          <Input
            label="Phone"
            type="tel"
            value={form.phone}
            onChange={(e) => set("phone", e.target.value)}
            placeholder="Optional"
            disabled={pending}
          />
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <Select
            label="Status"
            value={form.status}
            onChange={(e) => set("status", e.target.value)}
            disabled={pending}
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>

          <Input
            label="Hired on"
            type="date"
            value={form.hiredOn}
            onChange={(e) => set("hiredOn", e.target.value)}
            error={errors.hiredOn}
            disabled={pending}
          />
        </div>

        {confirmDelete && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
            <Icon name="alert" size={14} className="mt-0.5 shrink-0 text-red-600" />
            <p className="text-[11.5px] leading-relaxed text-red-800">
              Deletion is permanent. It is blocked automatically if the employee has
              recorded activity — set the status to inactive instead.
            </p>
          </div>
        )}
      </form>
    </Modal>
  );
}