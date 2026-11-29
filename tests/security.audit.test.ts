/**
 * Focus Comunidade Tech — Automated Security Audit & Defense-in-Depth Test Suite
 * Tests live Express API, Python Tech Analyzer, URL/XSS sanitization, and Firestore Rules invariants:
 * 1. Security Headers (CSP, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, Cache-Control, no X-Powered-By)
 * 2. Restricted CORS allowlist & CSRF Content-Type enforcement
 * 3. XSS & unsafe URL scheme blocking (javascript:, data:, vbscript:, HTML/script payloads)
 * 4. NoSQL Operator Injection & Prototype Pollution blocking ($gt, $ne, __proto__, constructor)
 * 5. Authentication Bypass, Forged JWT & Privilege Escalation (IDOR/BOLA boundaries)
 * 6. Brute-Force Login & Password Recovery Rate-Limit Protection (/api/auth/guard)
 * 7. Request Payload Size Limit Enforcement (413 Payload Too Large)
 * 8. Tech Analyzer SSRF, Cloud Metadata, Localhost, Private IP, Path Traversal & Secret Redaction
 * 9. Firestore Security Rules ESLint + 21 Adversarial Scenarios Verification
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  containsDangerousObjectKeys,
  sanitizeGithubRepoUrl,
  sanitizeSafeHttpsUrl,
  validateRegistrationPassword,
} from '../src/lib/security.ts';
import { DIRTY_DOZEN_TESTS } from '../firestore.rules.test.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const API_BASE = process.env.TEST_API_BASE || 'http://127.0.0.1:3000';

interface SecurityCheckResult {
  id: string;
  category: string;
  name: string;
  passed: boolean;
  detail: string;
}

const results: SecurityCheckResult[] = [];

async function runCheck(id: string, category: string, name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    results.push({ id, category, name, passed: true, detail: 'PASS' });
    console.log(`PASS | [${category}] ${id}: ${name}`);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    results.push({ id, category, name, passed: false, detail });
    console.error(`FAIL | [${category}] ${id}: ${name} -> ${detail}`);
  }
}

function execCommand(cmd: string, args: string[]): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: ROOT_DIR,
      shell: false,
      env: { PATH: process.env.PATH || '/usr/bin:/bin' },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c: Buffer) => {
      stdout += c.toString('utf-8');
    });
    child.stderr.on('data', (c: Buffer) => {
      stderr += c.toString('utf-8');
    });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

async function main() {
  console.log(`\n=== Focus Comunidade Tech — Security Audit Suite (${API_BASE}) ===\n`);

  // 1. Security Headers & Information Disclosure
  await runCheck('SEC-01', 'CONFIG', 'HTTP Security Headers (CSP, nosniff, Referrer, Permissions, Cache-Control, no X-Powered-By)', async () => {
    const resp = await fetch(`${API_BASE}/api/health`);
    assert.equal(resp.status, 200);
    assert.equal(resp.headers.get('x-powered-by'), null, 'X-Powered-By must be disabled');
    assert.equal(resp.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(resp.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.ok((resp.headers.get('permissions-policy') || '').includes('camera=()'));
    assert.ok((resp.headers.get('content-security-policy') || '').includes("object-src 'none'"));
    assert.ok((resp.headers.get('content-security-policy') || '').includes('frame-ancestors'));
    assert.ok((resp.headers.get('cache-control') || '').includes('no-store'));
    assert.equal(resp.headers.get('cross-origin-resource-policy'), 'same-origin');
    assert.equal(resp.headers.get('access-control-allow-origin'), null, 'Never emit wildcard CORS');
  });

  // 2. HSTS emitted when served via HTTPS reverse proxy
  await runCheck('SEC-02', 'CONFIG', 'HSTS header emitted on HTTPS / proxied TLS traffic', async () => {
    const resp = await fetch(`${API_BASE}/api/health`, {
      headers: { 'X-Forwarded-Proto': 'https' },
    });
    assert.equal(resp.status, 200);
    const hsts = resp.headers.get('strict-transport-security') || '';
    assert.ok(hsts.includes('max-age=31536000') && hsts.includes('includeSubDomains'), `Unexpected HSTS: ${hsts}`);
  });

  // 3. Restricted CORS blocks untrusted cross-origin requests
  await runCheck('SEC-03', 'CORS/CSRF', 'Untrusted cross-origin request rejected with 403', async () => {
    const resp = await fetch(`${API_BASE}/api/health`, {
      headers: { Origin: 'https://untrusted-attacker.example.com' },
    });
    assert.equal(resp.status, 403, `Expected 403 for untrusted origin, got ${resp.status}`);
    assert.equal(resp.headers.get('access-control-allow-origin'), null);
  });

  // 4. Content-Type enforcement against simple-form CSRF
  await runCheck('SEC-04', 'CORS/CSRF', 'State-changing POST without application/json rejected with 415', async () => {
    const resp = await fetch(`${API_BASE}/api/auth/guard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'action=login&outcome=attempt&identifier=test@example.com',
    });
    assert.equal(resp.status, 415, `Expected 415 for form content-type, got ${resp.status}`);
  });

  // 5. NoSQL Operator Injection & Prototype Pollution Rejection
  await runCheck('SEC-05', 'INJECTION', 'NoSQL ($gt/$ne) & prototype pollution (__proto__) payloads blocked with 400', async () => {
    const maliciousPayloads = [
      '{"action":"login","outcome":"attempt","identifier":{"$ne":null}}',
      '{"action":"login","outcome":"attempt","identifier":"a@b.com","$where":"1==1"}',
      '{"__proto__":{"isAdmin":true},"action":"login","outcome":"attempt","identifier":"a@b.com"}',
      '{"constructor":{"prototype":{"role":"admin"}},"action":"login","outcome":"attempt","identifier":"a@b.com"}',
    ];
    for (const rawBody of maliciousPayloads) {
      const resp = await fetch(`${API_BASE}/api/auth/guard`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: rawBody,
      });
      assert.equal(resp.status, 400, `Expected 400 for payload ${rawBody}, got ${resp.status}`);
    }
    assert.equal(containsDangerousObjectKeys({ a: { $gt: '' } }), true);
    assert.equal(containsDangerousObjectKeys({ safe: 'ok', nested: ['x'] }), false);
  });

  // 6. XSS & Unsafe URL Scheme Prevention (Client/Repository Defense)
  await runCheck('SEC-06', 'XSS', 'Unsafe URL schemes (javascript:, data:, vbscript:, HTML injection) blocked', () => {
    const unsafeUrls = [
      'javascript:alert(1)',
      'JAVASCRIPT:fetch("https://evil.example")',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'http://insecure.example.com/img.png',
      'https://user:pass@example.com/avatar.png',
      '//evil.example.com/img.png',
      '/assets/../../etc/passwd',
      'https://github.com/user/repo"><script>alert(1)</script>',
    ];
    for (const bad of unsafeUrls) {
      assert.equal(sanitizeSafeHttpsUrl(bad, { allowRelativeAssets: true }), null, `Unsafe URL was not blocked: ${bad}`);
      assert.equal(sanitizeGithubRepoUrl(bad), null, `Unsafe GitHub URL was not blocked: ${bad}`);
    }
    // Verify valid safe URLs pass
    assert.equal(sanitizeSafeHttpsUrl('https://lh3.googleusercontent.com/a/avatar'), 'https://lh3.googleusercontent.com/a/avatar');
    assert.equal(sanitizeSafeHttpsUrl('/src/assets/images/avatar.jpg', { allowRelativeAssets: true }), '/src/assets/images/avatar.jpg');
    assert.equal(sanitizeGithubRepoUrl('https://github.com/expressjs/express'), 'https://github.com/expressjs/express');
  });

  // 7. Password Policy (OWASP ASVS)
  await runCheck('SEC-07', 'AUTH', 'OWASP ASVS registration password policy rejects weak/oversized passwords', () => {
    assert.equal(validateRegistrationPassword('123456').valid, false);
    assert.equal(validateRegistrationPassword('abcdefgh').valid, false);
    assert.equal(validateRegistrationPassword('12345678').valid, false);
    assert.equal(validateRegistrationPassword('A'.repeat(129) + '1').valid, false);
    assert.equal(validateRegistrationPassword('FocusTech2026').valid, true);
  });

  // 8. Authentication Bypass, Forged Token & Privilege Escalation Checks
  await runCheck('SEC-08', 'AUTH/RBAC', 'Protected member & admin routes reject missing/forged/none-alg JWTs with 401', async () => {
    const algNoneJwt = 'eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJ1aWQiOiJhZG1pbiIsImFkbWluIjp0cnVlLCJlbWFpbF92ZXJpZmllZCI6dHJ1ZX0.';
    const targets: Array<{ method: string; path: string; body?: string }> = [
      { method: 'GET', path: '/api/auth/session' },
      { method: 'POST', path: '/api/auth/logout-audit', body: JSON.stringify({ reason: 'manual' }) },
      { method: 'POST', path: '/api/analyzer/run', body: JSON.stringify({ githubUrl: 'https://github.com/expressjs/express' }) },
      { method: 'POST', path: '/api/analyzer/reprocess', body: JSON.stringify({ githubUrl: 'https://github.com/expressjs/express' }) },
      { method: 'POST', path: '/api/gamification/evaluate-approval', body: JSON.stringify({}) },
      { method: 'GET', path: '/api/admin/logs' },
      { method: 'GET', path: '/api/admin/security-events' },
      { method: 'GET', path: '/api/admin/system-status' },
    ];
    for (const t of targets) {
      const resp = await fetch(`${API_BASE}${t.path}`, {
        method: t.method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${algNoneJwt}`,
        },
        body: t.body,
      });
      assert.equal(resp.status, 401, `Expected 401 on ${t.path} with forged alg:none JWT, got ${resp.status}`);
    }
  });

  // 9. Brute-Force Login & Password Reset Rate Limiting
  await runCheck('SEC-09', 'AUTH', 'Brute-force login failures trigger 429 lockout with Retry-After header', async () => {
    const testAccount = `bruteforce-audit-${Date.now()}@focus.test`;
    let blockedStatus = 0;
    let retryHeader = '';
    for (let i = 0; i < 6; i++) {
      const resp = await fetch(`${API_BASE}/api/auth/guard`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'login', outcome: 'failed', identifier: testAccount }),
      });
      if (resp.status === 429) {
        blockedStatus = resp.status;
        retryHeader = resp.headers.get('retry-after') || '';
        break;
      }
    }
    assert.equal(blockedStatus, 429, 'Expected 429 after 5 failed login attempts');
    assert.ok(Number(retryHeader) > 0, 'Expected positive Retry-After header');

    // Subsequent pre-check attempt must stay blocked
    const preResp = await fetch(`${API_BASE}/api/auth/guard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'login', outcome: 'attempt', identifier: testAccount }),
    });
    assert.equal(preResp.status, 429, 'Expected pre-check during cooldown to remain 429');
  });

  // 10. Oversized Payload Protection (413)
  await runCheck('SEC-10', 'DOS', 'Oversized JSON body (>256KB) rejected with 413 Payload Too Large', async () => {
    const hugeBody = JSON.stringify({
      action: 'login',
      outcome: 'attempt',
      identifier: 'a'.repeat(300_000),
    });
    const resp = await fetch(`${API_BASE}/api/auth/guard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: hugeBody,
    });
    assert.equal(resp.status, 413, `Expected 413 for >256KB payload, got ${resp.status}`);
  });

  // 11. Tech Analyzer SSRF, Cloud Metadata, IPv6 Loopback & Path Traversal Protection
  await runCheck('SEC-11', 'SSRF', 'Tech Analyzer blocks cloud metadata, localhost, IPv6 loopback, RFC1918 & traversal', async () => {
    const ssrfVectors = [
      'http://169.254.169.254/latest/meta-data/',
      'https://169.254.169.254/computeMetadata/v1/',
      'https://metadata.google.internal/computeMetadata/v1/',
      'https://[::1]/owner/repo',
      'https://0.0.0.0/owner/repo',
      'https://127.0.0.1:3000/api/health',
      'https://172.16.0.1/internal/repo',
      'https://github.com/owner/repo/../../../etc/passwd',
      'https://github.com/owner/%2e%2e%2fsecret',
    ];
    for (const vec of ssrfVectors) {
      const res = await execCommand('python3', ['analyzer/tech_analyzer.py', vec]);
      assert.notEqual(res.code, 0, `SSRF vector must fail: ${vec}`);
      const parsed = JSON.parse(res.stdout.trim() || '{}') as Record<string, unknown>;
      assert.equal(parsed.code, 'INVALID_URL', `Expected INVALID_URL for ${vec}, got ${res.stdout}`);
    }
  });

  // 12. Firestore Security Rules ESLint Static Audit + 21 Adversarial Scenarios
  await runCheck('SEC-12', 'FIRESTORE', 'ESLint Firebase Security Rules passes (0 issues) & 21 adversarial cases documented', async () => {
    assert.ok(DIRTY_DOZEN_TESTS.length >= 21, `Expected >= 21 adversarial rules tests, got ${DIRTY_DOZEN_TESTS.length}`);
    const lintRes = await execCommand('npx', ['eslint', 'firestore.rules']);
    assert.equal(lintRes.code, 0, `ESLint firestore.rules failed: ${lintRes.stdout} ${lintRes.stderr}`);
  });

  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;
  console.log(`\nSecurity Audit Summary: ${passed}/${results.length} checks passed, ${failed} failed.\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Unhandled security audit error:', err);
  process.exit(1);
});
