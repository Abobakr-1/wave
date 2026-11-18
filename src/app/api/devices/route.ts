import { z } from "zod";
import { requireApiUser } from "@/lib/guard";
import { recordAudit } from "@/lib/audit";
import { clientIp } from "@/lib/auth";
import { fail, ok, handleApiError } from "@/lib/http";
import { createDevice } from "@/lib/queries/devices";
import { listEmployees } from "@/lib/queries/employees";

export const dynamic = "force-dynamic";

const Body = z.object({
  name: z.string().trim().min(2, "Device name is required.").max(100),
  location: z.string().trim().max(150).nullable().optional(),
  employeeId: z.number().int().positive("Select the assigned employee."),
  deviceUid: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._:-]{3,80}$/, "Use 3–80 letters, digits, dot, colon, dash or underscore.")
    .nullable()
    .optional(),
  ipAddress: z.string().trim().max(64).nullable().optional(),
  firmware: z.string().trim().max(40).nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiUser("devices:write");
    const json = await request.json().catch(() => null);
    const parsed = Body.safeParse(json);

    if (!parsed.success) {
      return fail(400, "invalid_input", "Check the highlighted fields.", {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;
    const employees = await listEmployees(
      { from: "1970-01-01", to: "2100-01-01", preset: "custom" },
      {},
    );
    if (!employees.some((e) => e.employeeId === data.employeeId)) {
      return fail(400, "invalid_employee", "That employee does not exist.");
    }

    const cameraId = await createDevice({
      name: data.name,
      location: data.location ?? null,
      employeeId: data.employeeId,
      deviceUid: data.deviceUid ?? null,
      ipAddress: data.ipAddress ?? null,
    });

    const ip = await clientIp();
    await recordAudit({
      user,
      action: "device.create",
      entity: "camera",
      entityId: cameraId,
      detail: data.name,
      ip,
    });

    return ok({ cameraId }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Duplicate entry")) {
      return fail(409, "duplicate_uid", "That device UID is already registered.");
    }
    return handleApiError(error);
  }
}