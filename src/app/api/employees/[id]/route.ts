import { z } from "zod";
import { requireApiUser, requireApiScope } from "@/lib/guard";
import { canAccessEmployee } from "@/lib/scope";
import { recordAudit } from "@/lib/audit";
import { clientIp } from "@/lib/auth";
import { fail, ok, handleApiError, parseId } from "@/lib/http";
import {
  getEmployee, updateEmployee, deleteEmployee, emailInUse, listDepartments,
} from "@/lib/queries/employees";

export const dynamic = "force-dynamic";

const UpdateBody = z.object({
  fullName: z.string().trim().min(2, "Full name is required.").max(150),
  departmentId: z.number().int().positive("Select a department."),
  jobTitle: z.string().trim().max(100).nullable().optional(),
  email: z.string().trim().email("Enter a valid email address.").max(150).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  status: z.enum(["active", "inactive"]).default("active"),
  hiredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    // Any role that may see employee records can load a single profile; the row
    // is still checked against the caller's scope below, so an employee can only
    // read themselves and a manager only their own department.
    const { scope } = await requireApiScope([
      "employees:read",
      "department:read",
      "self:read",
    ]);
    const id = parseId((await params).id);
    if (!id) return fail(400, "invalid_id", "Invalid employee identifier.");

    const employee = await getEmployee(id);
    // Row-level authorization: never reveal an employee the caller may not see.
    if (
      !employee ||
      !canAccessEmployee(scope, {
        employeeId: employee.employeeId,
        departmentId: employee.departmentId,
      })
    ) {
      return fail(404, "not_found", "Employee not found.");
    }
    return ok({ employee });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireApiUser("employees:write");
    const id = parseId((await params).id);
    if (!id) return fail(400, "invalid_id", "Invalid employee identifier.");

    const existing = await getEmployee(id);
    if (!existing) return fail(404, "not_found", "Employee not found.");

    const json = await request.json().catch(() => null);
    const parsed = UpdateBody.safeParse(json);
    if (!parsed.success) {
      return fail(400, "invalid_input", "Check the highlighted fields.", {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;

    const departments = await listDepartments();
    if (!departments.some((d) => d.departmentId === data.departmentId)) {
      return fail(400, "invalid_department", "That department does not exist.");
    }
    if (data.email && (await emailInUse(data.email, id))) {
      return fail(409, "duplicate_email", "Another employee already uses that email address.");
    }

    await updateEmployee(id, {
      fullName: data.fullName,
      departmentId: data.departmentId,
      email: data.email ?? null,
      jobTitle: data.jobTitle ?? null,
      phone: data.phone ?? null,
      status: data.status,
      hiredOn: data.hiredOn ?? null,
    });

    const ip = await clientIp();
    await recordAudit({
      user,
      action: "employee.update",
      entity: "employee",
      entityId: id,
      detail: data.fullName,
      ip,
    });

    return ok({ employeeId: id });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Duplicate entry")) {
      return fail(409, "duplicate", "That email address is already in use.");
    }
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireApiUser("employees:write");
    const id = parseId((await params).id);
    if (!id) return fail(400, "invalid_id", "Invalid employee identifier.");

    const existing = await getEmployee(id);
    if (!existing) return fail(404, "not_found", "Employee not found.");

    try {
      await deleteEmployee(id);
    } catch (error) {
      return fail(
        409,
        "has_activity",
        error instanceof Error ? error.message : "This employee cannot be deleted.",
      );
    }

    const ip = await clientIp();
    await recordAudit({
      user,
      action: "employee.delete",
      entity: "employee",
      entityId: id,
      detail: existing.fullName,
      ip,
    });

    return ok({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}