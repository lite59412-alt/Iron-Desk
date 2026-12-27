/**
 * Single authorized Super Admin email address.
 * Super Admin access is granted strictly via Firebase Authentication
 * (Email/Password or Google Sign-In) matching this email.
 */
export const SUPER_ADMIN_EMAIL = 'lite59412@gmail.com';

/**
 * Strict case-insensitive check against SUPER_ADMIN_EMAIL.
 */
export function isSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
}
