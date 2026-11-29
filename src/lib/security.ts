/**
 * Focus Comunidade Tech — Shared Client/Repository Security Utilities
 * Enforces safe URL schemes, input sanitization, and OWASP ASVS password rules.
 */

const SAFE_LOCAL_ASSET_RE = /^\/(?:src\/)?assets\/[A-Za-z0-9_./-]+$/;
const SAFE_GITHUB_REPO_RE =
  /^https:\/\/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9_.-]{0,98}[A-Za-z0-9])?)\/([A-Za-z0-9](?:[A-Za-z0-9_.-]{0,98}[A-Za-z0-9])?)(?:\.git)?$/;

export function stripControlChars(value: string, maxLength = 500): string {
  return value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').trim().slice(0, maxLength);
}

/**
 * Validates that a URL uses strictly https:// (blocking javascript:, data:, vbscript:, http:, etc.)
 * Optionally permits static relative app assets (/assets/... or /src/assets/...) with no traversal.
 */
export function sanitizeSafeHttpsUrl(
  rawUrl: string | undefined | null,
  options?: { allowRelativeAssets?: boolean; maxLength?: number }
): string | null {
  const maxLen = options?.maxLength ?? 500;
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.length > maxLen) return null;
  if (/[\x00-\x1f\s\\<>"'`]/.test(trimmed)) return null;

  if (options?.allowRelativeAssets && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    if (trimmed.includes('..') || /%2e|%2f|%5c/i.test(trimmed)) return null;
    return SAFE_LOCAL_ASSET_RE.test(trimmed) ? trimmed : null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (!parsed.hostname) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isSafeHttpsUrl(rawUrl: string | undefined | null): boolean {
  return sanitizeSafeHttpsUrl(rawUrl) !== null;
}

export function isSafeImageUrl(rawUrl: string | undefined | null): boolean {
  return sanitizeSafeHttpsUrl(rawUrl, { allowRelativeAssets: true }) !== null;
}

/**
 * Strictly validates GitHub repository URLs (https://github.com/owner/repo)
 * blocking path traversal, credentials, query strings, and non-GitHub hosts.
 */
export function sanitizeGithubRepoUrl(rawUrl: string | undefined | null): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.length > 300) return null;
  if (/[\x00-\x1f\\@?#]/.test(trimmed)) return null;
  if (trimmed.includes('..') || /%2e|%2f|%5c/i.test(trimmed)) return null;
  const match = trimmed.match(SAFE_GITHUB_REPO_RE);
  if (!match) return null;
  const owner = match[1];
  const repo = match[2];
  if (owner === '.' || owner === '..' || repo === '.' || repo === '..') return null;
  return `https://github.com/${owner}/${repo}`;
}

/**
 * OWASP ASVS password validation for registration (8-128 chars, letters + numbers).
 */
export function validateRegistrationPassword(password: string): {
  valid: boolean;
  reason?: string;
} {
  if (password.length < 8) {
    return { valid: false, reason: 'A senha deve possuir no mínimo 8 caracteres.' };
  }
  if (password.length > 128) {
    return { valid: false, reason: 'A senha excede o limite máximo de 128 caracteres.' };
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      valid: false,
      reason: 'A senha deve combinar letras e números para maior proteção.',
    };
  }
  return { valid: true };
}

/**
 * Recursively detects NoSQL operator keys ($...) and prototype pollution keys.
 */
export function containsDangerousObjectKeys(payload: unknown, depth = 0): boolean {
  if (depth > 12 || payload === null || typeof payload !== 'object') {
    return false;
  }
  if (Array.isArray(payload)) {
    return payload.some((item) => containsDangerousObjectKeys(item, depth + 1));
  }
  for (const key of Object.keys(payload as Record<string, unknown>)) {
    if (
      key.startsWith('$') ||
      key === '__proto__' ||
      key === 'constructor' ||
      key === 'prototype'
    ) {
      return true;
    }
    const val = (payload as Record<string, unknown>)[key];
    if (containsDangerousObjectKeys(val, depth + 1)) {
      return true;
    }
  }
  return false;
}
