import { z } from "zod";
import { requireApiUser } from "@/lib/guard";
import { recordAudit } from "@/lib/audit";
import { clientIp, hashPassword } from "@/lib/auth";
import { fail, ok, handleApiError } from "@/lib/http";
import { ROLES } from "@/lib/roles";
import { createUser, usernameTaken, listUsers } from "@/lib/queries/users";
import { listDepartments } from "@/lib/queries/employees";
import { listEmployees } from "@/lib/queries/employees";

export const dynamic = "force-dynamic";

const Body = z.object({
  username: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._-]{3,100}$/, "Use 3–100 letters, digits, dot, dash or underscore."),
  password: z.string().min(12, "Use at least 12 characters.").max(200),
  fullName: z.string().trim().min(2, "Full name is required.").max(150),
  email: z.string().trim().email("Enter a valid email address.").max(190).nullable().optional(),
  role: z.enum(ROLES),
  employeeId: z.number().int().positive().nullable().optional(),
  departmentId: z.number().int().positive().nullable().optional(),
});

export async function GET() {
  try {
    await requireApiUser("users:manage");
    const users = await listUsers();
    return ok({ users });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireApiUser("users:manage");
    const json = await request.json().catch(() => null);
    const parsed = Body.safeParse(json);

    if (!parsed.success) {
      return fail(400, "invalid_input", "Check the highlighted fields.", {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;

    if (await usernameTaken(data.username)) {
      return fail(409, "duplicate_username", "That username is already in use.");
    }

    if (data.employeeId) {
      const employees = await listEmployees(
        { from: "1970-01-01", to: "2100-01-01", preset: "custom" },
        {},
      );
      if (!employees.some((e) => e.employeeId === data.employeeId)) {
        return fail(400, "invalid_employee", "That employee does not exist.");
      }
    }

    // A manager must belong to a real department.
    if (data.role === "manager") {
      if (!data.departmentId) {
        return fail(400, "manager_department_required", "Select the department this manager oversees.");
      }
      const departments = await listDepartments();
      if (!departments.some((d) => d.departmentId === data.departmentId)) {
        return fail(400, "invalid_department", "That department does not exist.");
      }
    }
    const passwordHash = await hashPassword(data.password);
    const userId = await createUser({
      username: data.username,
      fullName: data.fullName,
      email: data.email ?? null,
      role: data.role,
      passwordHash,
      employeeId: data.employeeId ?? null,
      departmentId: data.role === "manager" ? data.departmentId ?? null : null,
    });

    const ip = await clientIp();
    await recordAudit({
      user,
      action: "user.create",
      entity: "user_account",
      entityId: userId,
      detail: `${data.username} (${data.role})`,
      ip,
    });

    return ok({ userId }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Duplicate entry")) {
      return fail(409, "duplicate", "That username or email is already in use.");
    }
    return handleApiError(error);
  }
}