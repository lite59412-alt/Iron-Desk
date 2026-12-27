/**
 * Single source of truth for the installed app version.
 * Bump this constant whenever you build a new APK.
 */
export const CURRENT_APP_VERSION = '1.0.0';

/**
 * Strips leading "v"/"V" and whitespace so values like "v1.2.0" and "1.2.0"
 * compare consistently.
 */
export function normalizeVersionString(version?: string | null): string {
  if (!version) return '';
  return version.trim().replace(/^[vV]+/, '').trim();
}

/**
 * Formats a version string with a single leading "v" for display badges.
 */
export function formatVersionBadge(version?: string | null): string {
  const clean = normalizeVersionString(version);
  return clean ? `v${clean}` : `v${CURRENT_APP_VERSION}`;
}

/**
 * Compares two semantic version strings (e.g. "1.1.0" > "1.0.0", "1.10.0" > "1.2.0").
 * Returns true strictly when `latest` is newer than `current`.
 */
export function isNewerVersion(
  latest?: string | null,
  current: string = CURRENT_APP_VERSION
): boolean {
  const latestClean = normalizeVersionString(latest);
  const currentClean = normalizeVersionString(current);
  if (!latestClean) return false;
  if (!currentClean) return true;

  const parseParts = (v: string): number[] =>
    v
      .split('-')[0]
      .split('.')
      .map((part) => {
        const num = parseInt(part.replace(/[^0-9]/g, ''), 10);
        return Number.isFinite(num) ? num : 0;
      });

  const a = parseParts(latestClean);
  const b = parseParts(currentClean);
  const maxLen = Math.max(a.length, b.length);

  for (let i = 0; i < maxLen; i += 1) {
    const aPart = a[i] ?? 0;
    const bPart = b[i] ?? 0;
    if (aPart > bPart) return true;
    if (aPart < bPart) return false;
  }

  return false;
}
