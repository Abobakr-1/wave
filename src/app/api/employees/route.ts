import { z } from "zod";
import { requireApiUser, requireApiScope } from "@/lib/guard";
import { recordAudit } from "@/lib/audit";
import { clientIp } from "@/lib/auth";
import { fail, ok, handleApiError } from "@/lib/http";
import { createEmployee, emailInUse, listEmployees, listDepartments } from "@/lib/queries/employees";
import { parsePreset, resolveRange } from "@/lib/range";

export const dynamic = "force-dynamic";

const CreateBody = z.object({
  fullName: z.string().trim().min(2, "Full name is required.").max(150),
  departmentId: z.number().int().positive("Select a department."),
  jobTitle: z.string().trim().max(100).nullable().optional(),
  email: z.string().trim().email("Enter a valid email address.").max(150).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  status: z.enum(["active", "inactive"]).default("active"),
  hiredOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the date picker.")
    .nullable()
    .optional(),
});

export async function GET(request: Request) {
  try {
    // Any role that can see employee records may read the directory, but the
    // returned rows are still constrained by the caller's scope: an employee
    // gets only themselves, a manager only their department, and the
    // whole-workspace roles get everyone. The permission only decides who may
    // open this surface at all.
    const { scope } = await requireApiScope([
      "employees:read",
      "department:read",
      "self:read",
    ]);
    const url = new URL(request.url);
    const range = resolveRange(
      parsePreset(url.searchParams.get("preset")) ?? "30d",
      url.searchParams.get("from"),
      url.searchParams.get("to"),
    );
    const employees = await listEmployees(range, {
      scope,
      search: url.searchParams.get("q") ?? undefined,
      departmentId: url.searchParams.get("dept") ? Number(url.searchParams.get("dept")) : null,
      status: url.searchParams.get("status"),
      sort: (url.searchParams.get("sort") as "name") ?? "name",
    });
    return ok({ employees, range });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireApiUser("employees:write");
    const json = await request.json().catch(() => null);
    const parsed = CreateBody.safeParse(json);

    if (!parsed.success) {
      return fail(400, "invalid_input", "Check the highlighted fields.", {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;

    // Confirm the department exists before inserting.
    const departments = await listDepartments();
    if (!departments.some((d) => d.departmentId === data.departmentId)) {
      return fail(400, "invalid_department", "That department does not exist.");
    }

    if (data.email && (await emailInUse(data.email))) {
      return fail(409, "duplicate_email", "Another employee already uses that email address.");
    }

    const employeeId = await createEmployee({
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
      action: "employee.create",
      entity: "employee",
      entityId: employeeId,
      detail: data.fullName,
      ip,
    });

    return ok({ employeeId }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Duplicate entry")) {
      return fail(409, "duplicate", "That email address is already in use.");
    }
    return handleApiError(error);
  }
}