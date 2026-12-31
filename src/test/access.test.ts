import { describe, expect, it } from "vitest";
import { canManageAccounts, canManagePurchases, validateAccessChange } from "@/lib/access";

describe("Account permissions", () => {
  it("allows admins to manage users and lists", () =>
    expect(canManageAccounts("admin")).toBe(true));
  it("denies regular users administrative controls", () =>
    expect(canManageAccounts("user")).toBe(false));
  it("allows regular active users to manage purchases", () =>
    expect(canManagePurchases(false)).toBe(true));
  it("denies suspended users purchase access", () => expect(canManagePurchases(true)).toBe(false));
  it("denies suspended admins administrative controls", () =>
    expect(canManageAccounts("admin", true)).toBe(false));
  it("prevents an admin demoting themselves", () =>
    expect(() => validateAccessChange("a", "a", "user", false)).toThrow());
  it("prevents an admin suspending themselves", () =>
    expect(() => validateAccessChange("a", "a", "admin", true)).toThrow());
});
