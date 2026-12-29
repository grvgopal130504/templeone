import { MATRIX, PERMISSIONS } from '../src/constants/permissions.js';
import { ROLES } from './roles.js';

/** Idempotent. Makes roles, permissions and the matrix match the code. */
export async function seedRbac(db) {
  for (const [code, name] of ROLES) {
    await db.role.upsert({ where: { code }, update: { name }, create: { code, name } });
  }
  for (const code of PERMISSIONS) {
    await db.permission.upsert({ where: { code }, update: {}, create: { code } });
  }
  const roles = new Map((await db.role.findMany()).map((r) => [r.code, r.id]));
  const perms = new Map((await db.permission.findMany()).map((p) => [p.code, p.id]));
  const rows = Object.entries(MATRIX).flatMap(([role, codes]) =>
    codes.map((code) => ({ roleId: roles.get(role), permissionId: perms.get(code) })),
  );
  await db.$transaction([db.rolePermission.deleteMany(), db.rolePermission.createMany({ data: rows })]);
}
