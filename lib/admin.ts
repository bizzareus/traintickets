/**
 * Shared admin check. `localStorage["admin"] === "true"` is set by
 * `AdminPasswordGate` after the admin password is verified. Admins skip
 * product analytics and — for chart alerts — skip the payment popup and
 * create the alert directly.
 */
export const ADMIN_PASSWORD_STORAGE_KEY = "irctc_keeper_admin_password";

export function isAdminUser(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      window.localStorage.getItem("admin") === "true" ||
      window.sessionStorage.getItem("railchart_admin_unlocked") === "1" ||
      Boolean(window.localStorage.getItem(ADMIN_PASSWORD_STORAGE_KEY))
    );
  } catch {
    return false;
  }
}

export function adminPasswordHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const pw = window.localStorage.getItem(ADMIN_PASSWORD_STORAGE_KEY);
    return pw ? { "x-admin-password": pw } : {};
  } catch {
    return {};
  }
}
