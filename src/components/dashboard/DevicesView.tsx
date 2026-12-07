"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Modal, Select } from "@/components/ui/Form";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import type { DeviceStatus } from "@/lib/queries/devices";

type Option = { value: string; label: string };

type FormState = {
  name: string;
  location: string;
  employeeId: string;
  deviceUid: string;
  ipAddress: string;
  firmware: string;
};

const EMPTY: FormState = {
  name: "",
  location: "",
  employeeId: "",
  deviceUid: "",
  ipAddress: "",
  firmware: "",
};

/**
 * Device management. Renders either the per-device row actions or the
 * "register device" trigger, depending on mode. Both share one form.
 */
export function DevicesView({
  device,
  employees,
  departments,
  mode,
}: {
  device?: DeviceStatus;
  employees: Option[];
  departments: Option[];
  mode: "row-actions" | "register";
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isEdit = Boolean(device);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setConfirmDelete(false);
    if (device) {
      setForm({
        name: device.name,
        location: device.location ?? "",
        employeeId: String(device.employeeId),
        deviceUid: device.deviceUid ?? "",
        ipAddress: device.ipAddress ?? "",
        firmware: device.firmware ?? "",
      });
    } else {
      setForm({ ...EMPTY, employeeId: employees[0]?.value ?? "" });
    }
  }, [open, device, employees]);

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
    if (!form.name.trim()) nextErrors.name = "Workstation name is required.";
    if (!form.employeeId) nextErrors.employeeId = "Select the assigned employee.";
    if (form.deviceUid && !/^[A-Za-z0-9._:-]{3,80}$/.test(form.deviceUid)) {
      nextErrors.deviceUid = "Use 3–80 letters, digits, dot, colon, dash or underscore.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setPending(true);
    try {
      const payload = {
        name: form.name.trim(),
        location: form.location.trim() || null,
        employeeId: Number(form.employeeId),
        deviceUid: form.deviceUid.trim() || null,
        ipAddress: form.ipAddress.trim() || null,
        firmware: form.firmware.trim() || null,
      };

      const res = await fetch(
        isEdit ? `/api/devices/${device!.cameraId}` : "/api/devices",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const json = await res.json();

      if (!res.ok || !json.ok) {
        const message = json?.error?.message ?? "The change could not be saved.";
        setErrors({ name: message });
        toast.error("Save failed", message);
        setPending(false);
        return;
      }

      toast.success(isEdit ? "Workstation updated" : "Workstation added");
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("Network error", "The server did not respond. Try again.");
      setPending(false);
    }
  }

  async function remove() {
    if (!device) return;
    setPending(true);
    try {
      const res = await fetch(`/api/devices/${device.cameraId}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        toast.error("Could not delete", json?.error?.message ?? "Delete failed.");
        setPending(false);
        return;
      }
      toast.success("Workstation removed");
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("Network error", "The server did not respond.");
      setPending(false);
    }
  }

  const dialog = (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title={isEdit ? "Edit workstation" : "Add workstation"}
      description={
        isEdit
          ? "Update this workstation's details. Online status is reported automatically."
          : "Register a workstation so it can record activity for its assigned employee."
      }
      footer={
        <>
          {isEdit && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              className="mr-auto"
              icon={confirmDelete ? "alert" : "trash"}
              disabled={pending}
              onClick={() => (confirmDelete ? remove() : setConfirmDelete(true))}
            >
              {confirmDelete ? "Confirm delete" : "Delete"}
            </Button>
          )}
          <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form="device-form" size="sm" loading={pending}>
            {isEdit ? "Save changes" : "Add workstation"}
          </Button>
        </>
      }
    >
      <form id="device-form" onSubmit={submit} className="space-y-3.5" noValidate>
        <Input
          label="Workstation name"
          required
          value={form.name}
          onChange={(e) => set("name", e.target.value)}
          error={errors.name}
          placeholder="e.g. Front desk workstation"
          disabled={pending}
        />
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Select
            label="Assigned employee"
            required
            value={form.employeeId}
            onChange={(e) => set("employeeId", e.target.value)}
            error={errors.employeeId}
            disabled={pending}
          >
            <option value="">Select employee</option>
            {employees.map((e) => (
              <option key={e.value} value={e.value}>{e.label}</option>
            ))}
          </Select>
          <Input
            label="Location"
            value={form.location}
            onChange={(e) => set("location", e.target.value)}
            placeholder="e.g. Employee PC 1"
            disabled={pending}
          />
        </div>
        <Input
          label="Workstation ID"
          value={form.deviceUid}
          onChange={(e) => set("deviceUid", e.target.value)}
          error={errors.deviceUid}
          hint="Use the same identifier configured on the workstation"
          placeholder="Workstation 1"
          disabled={pending}
        />
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Input
            label="Network address"
            value={form.ipAddress}
            onChange={(e) => set("ipAddress", e.target.value)}
            placeholder="Optional"
            disabled={pending}
          />
          <Input
            label="Version"
            value={form.firmware}
            onChange={(e) => set("firmware", e.target.value)}
            placeholder="1.0.0"
            disabled={pending}
          />
        </div>

        {confirmDelete && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
            <Icon name="alert" size={14} className="mt-0.5 shrink-0 text-red-600" />
            <p className="text-[11.5px] leading-relaxed text-red-800">
              A workstation with recorded activity cannot be removed, because that
              would leave gaps in your history. It can stay listed as offline instead.
            </p>
          </div>
        )}
      </form>
    </Modal>
  );

  if (mode === "register") {
    return (
      <>
        <Button size="sm" icon="plus" onClick={() => setOpen(true)}>
          Add workstation
        </Button>
        {dialog}
      </>
    );
  }

  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[10.5px] text-ink-500">
        {departments.length} department{departments.length === 1 ? "" : "s"} available
      </span>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-1 text-[11px] font-medium text-primary hover:border-ink-300"
      >
        <Icon name="edit" size={12} />
        Edit workstation
      </button>
      {dialog}
    </div>
  );
}