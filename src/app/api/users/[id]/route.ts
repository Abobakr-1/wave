import { z } from "zod";
import { requireApiUser } from "@/lib/guard";
import { recordAudit } from "@/lib/audit";
import { clientIp, hashPassword } from "@/lib/auth";
import { fail, ok, handleApiError, parseId } from "@/lib/http";
import { ROLES } from "@/lib/roles";
import { listDepartments } from "@/lib/queries/employees";
import {
  getUser, updateUser, setUserPassword, setUserActive, deleteUser, adminCount,
} from "@/lib/queries/users";

export const dynamic = "force-dynamic";

const UpdateBody = z.object({
  fullName: z.string().trim().min(2).max(150).optional(),
  email: z.string().trim().email("Enter a valid email address.").max(190).nullable().optional(),
  role: z.enum(ROLES).optional(),
  isActive: z.boolean().optional(),
  employeeId: z.number().int().positive().nullable().optional(),
  departmentId: z.number().int().positive().nullable().optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireApiUser("users:manage");
    const id = parseId((await params).id);
    if (!id) return fail(400, "invalid_id", "Invalid user identifier.");

    const target = await getUser(id);
    if (!target) return fail(404, "not_found", "User not found.");

    const json = await request.json().catch(() => null);
    const parsed = UpdateBody.safeParse(json);
    if (!parsed.success) {
      return fail(400, "invalid_input", "Check the highlighted fields.", {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;

    // Guard against removing the final administrator.
    const demoting = data.role !== undefined && data.role !== "admin";
    const deactivating = data.isActive === false;
    if ((demoting || deactivating) && target.role === "admin") {
      const others = await adminCount(id);
      if (others === 0) {
        return fail(
          409,
          "last_admin",
          "At least one active administrator must remain. Grant admin to another account first.",
        );
      }
    }

    if (deactivating && id === actor.userId) {
      return fail(409, "self_deactivate", "You cannot deactivate your own account.");
    }

    const nextRole = data.role ?? (target.role as (typeof ROLES)[number]);
    // A manager must always reference a real department, and changing the
    // department is how a manager is moved — never granted wider access.
    if (nextRole === "manager") {
      const nextDept = data.departmentId !== undefined ? data.departmentId : target.departmentId;
      if (!nextDept) {
        return fail(400, "manager_department_required", "Select the department this manager oversees.");
      }
      const departments = await listDepartments();
      if (!departments.some((d) => d.departmentId === nextDept)) {
        return fail(400, "invalid_department", "That department does not exist.");
      }
    }
    if (data.isActive !== undefined && data.role === undefined) {
      await setUserActive(id, data.isActive);
    } else {
      await updateUser(id, {
        fullName: data.fullName ?? target.fullName,
        email: data.email !== undefined ? data.email : target.email,
        role: data.role ?? (target.role as (typeof ROLES)[number]),
        isActive: data.isActive ?? target.isActive,
        employeeId: data.employeeId !== undefined ? data.employeeId : target.employeeId,
        departmentId:
          nextRole === "manager"
            ? data.departmentId !== undefined
              ? data.departmentId
              : target.departmentId
            : null,
      });
    }

    const ip = await clientIp();
    await recordAudit({
      user: actor,
      action: "user.update",
      entity: "user_account",
      entityId: id,
      detail: target.username,
      ip,
    });

    return ok({ userId: id });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Duplicate entry")) {
      return fail(409, "duplicate", "That email is already in use.");
    }
    return handleApiError(error);
  }
}

const PasswordBody = z.object({
  password: z.string().min(12, "Use at least 12 characters.").max(200),
});

/** Administrative password reset. Forces a change at next sign-in. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireApiUser("users:manage");
    const id = parseId((await params).id);
    if (!id) return fail(400, "invalid_id", "Invalid user identifier.");

    const target = await getUser(id);
    if (!target) return fail(404, "not_found", "User not found.");

    const json = await request.json().catch(() => null);
    const parsed = PasswordBody.safeParse(json);
    if (!parsed.success) {
      return fail(400, "invalid_input", "Use at least 12 characters.");
    }

    await setUserPassword(id, await hashPassword(parsed.data.password));

    const ip = await clientIp();
    await recordAudit({
      user: actor,
      action: "user.password_reset",
      entity: "user_account",
      entityId: id,
      detail: target.username,
      ip,
    });

    return ok({ reset: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireApiUser("users:manage");
    const id = parseId((await params).id);
    if (!id) return fail(400, "invalid_id", "Invalid user identifier.");

    if (id === actor.userId) {
      return fail(409, "self_delete", "You cannot delete your own account.");
    }

    const target = await getUser(id);
    if (!target) return fail(404, "not_found", "User not found.");

    if (target.role === "admin") {
      const others = await adminCount(id);
      if (others === 0) {
        return fail(409, "last_admin", "At least one active administrator must remain.");
      }
    }

    await deleteUser(id);

    const ip = await clientIp();
    await recordAudit({
      user: actor,
      action: "user.delete",
      entity: "user_account",
      entityId: id,
      detail: target.username,
      ip,
    });

    return ok({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}