/**
 * Role model (MASTER_PLAN §5 policy shorthand). The database enforces every rule; these helpers
 * only decide what the UI offers, and must mirror supabase/migrations exactly.
 */
export const ROLES = ["viewer", "editor", "admin", "owner"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  viewer: "Viewer",
  editor: "Editor",
  admin: "Admin",
  owner: "Owner",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  viewer: "Reads the workspace.",
  editor: "Prepares quotations, artwork and branding.",
  admin: "Manages settings, viewers and editors.",
  owner: "Full control, including owners and deletion.",
};

const RANK: Record<Role, number> = { viewer: 1, editor: 2, admin: 3, owner: 4 };

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function atLeast(role: Role, minimum: Role): boolean {
  return RANK[role] >= RANK[minimum];
}

/** §5 "P": editors with the separate grant, plus admins and owners. */
export function hasPublishCapability(role: Role, canPublish: boolean): boolean {
  return role === "admin" || role === "owner" || (role === "editor" && canPublish);
}

/** Roles an actor may assign or invite. Admins manage lower roles only. */
export function assignableRoles(actor: Role): readonly Role[] {
  if (actor === "owner") return ROLES;
  if (actor === "admin") return ["viewer", "editor"];
  return [];
}

/** Whether an actor may change or remove a member currently holding `target`. */
export function canManageMember(actor: Role, target: Role): boolean {
  if (actor === "owner") return true;
  return actor === "admin" && RANK[target] < RANK.admin;
}
