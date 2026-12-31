export type AccountRole = "admin" | "user";
export function canManageAccounts(role: AccountRole, suspended = false) {
  return role === "admin" && !suspended;
}
export function canManagePurchases(suspended: boolean) {
  return !suspended;
}
export function validateAccessChange(
  actorId: string,
  targetId: string,
  role: AccountRole,
  suspended: boolean,
) {
  if (actorId === targetId && (role !== "admin" || suspended)) {
    throw new Error("You cannot remove your own administrator access.");
  }
}
