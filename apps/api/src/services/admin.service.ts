import type { AdminUserDto, AdminUserListQuery } from "@aurafit/shared";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../utils/AppError.js";
import { buildPaginationMeta, toSkipTake } from "../utils/pagination.js";

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  emailVerified: true,
  createdAt: true,
  _count: { select: { workouts: { where: { status: "COMPLETED" } } } },
} satisfies Prisma.UserSelect;

type AdminUserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

function toAdminUserDto(u: AdminUserRow): AdminUserDto {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    status: u.status,
    emailVerified: u.emailVerified,
    createdAt: u.createdAt.toISOString(),
    workoutCount: u._count.workouts,
  };
}

export async function listUsers(query: AdminUserListQuery) {
  const where: Prisma.UserWhereInput = {
    AND: [
      query.status === "all" ? {} : { status: query.status },
      query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { email: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {},
    ],
  };
  const [items, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      select: userSelect,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      ...toSkipTake(query),
    }),
    prisma.user.count({ where }),
  ]);
  return { items: items.map(toAdminUserDto), meta: buildPaginationMeta(query, total) };
}

interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

/**
 * Suspend or reactivate a user. One transaction: the status change, the security
 * log row and (on suspend) removing every session, so they are logged out at once.
 * Admins can't change themselves or another admin. Repeating a call changes nothing.
 */
export async function setUserSuspended(
  adminId: string,
  userId: string,
  suspended: boolean,
  meta: RequestMeta,
): Promise<AdminUserDto> {
  if (userId === adminId) throw AppError.badRequest("You can't suspend your own account");

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId }, select: userSelect });
    if (!user) throw AppError.notFound("User not found");
    if (user.role === "ADMIN") throw AppError.forbidden("Admin accounts can't be suspended here");

    const status = suspended ? "SUSPENDED" : "ACTIVE";
    if (user.status === status) return toAdminUserDto(user);

    const updated = await tx.user.update({
      where: { id: userId },
      data: { status },
      select: userSelect,
    });
    if (suspended) await tx.session.deleteMany({ where: { userId } });
    await tx.securityEvent.create({
      data: {
        type: suspended ? "ACCOUNT_SUSPENDED" : "ACCOUNT_UNSUSPENDED",
        userId,
        ip: meta.ip || null,
        userAgent: meta.userAgent ? meta.userAgent.slice(0, 500) : null,
      },
    });
    return toAdminUserDto(updated);
  });
}
