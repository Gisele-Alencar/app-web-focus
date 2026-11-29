/**
 * Focus Comunidade Tech — Backend Integration, Tech Analyzer & Security Test Suite
 * Tests:
 * 1. Live Express API health (v2.0.0-py-static), auth (401), reprocess route, and 404 JSON fallback
 * 2. SSRF, localhost, private IP, credentials-in-URL, custom port, path traversal & invalid domain rejection
 * 3. Python 3 Tech Analyzer static parsers across all 4 areas (Front-end, Back-end, Data & Analytics, Cybersecurity)
 * 4. README-only mention guard (never credits tools from README alone) & Secret Redaction (zero secrets persisted)
 * 5. Real GitHub API live inspection against public repositories with known technologies + invalid repo 404 handling
 * 6. Deterministic Server Gamification & Approval Rules Engine
 * 7. Firestore Security Rules adversarial specification coverage (18 scenarios)
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  calculateLevelInfo,
  evaluateProjectApproval,
} from '../src/server/gamificationEngine.ts';
import { DIRTY_DOZEN_TESTS } from '../firestore.rules.test.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const API_BASE = process.env.TEST_API_BASE || 'http://127.0.0.1:3000';

interface TestResult {
  name: string;
  passed: boolean;
  detail: string;
}

const results: TestResult[] = [];

async function runTest(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    results.push({ name, passed: true, detail: 'OK' });
    console.log(`PASS | ${name}`);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, detail });
    console.error(`FAIL | ${name} -> ${detail}`);
  }
}

function execPythonAnalyzer(
  githubUrl: string,
  context?: {
    projectTitle?: string;
    projectRequirements?: string[];
    declaredTechnologies?: string[];
    githubAccessToken?: string;
  }
): Promise<{ code: number | null; json: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const scriptPath = path.resolve(ROOT_DIR, 'analyzer', 'tech_analyzer.py');
    const args = context ? [scriptPath, githubUrl, '--context-stdin'] : [scriptPath, githubUrl];
    const child = spawn('python3', args, {
      shell: false,
      env: {
        PATH: process.env.PATH || '/usr/bin:/bin',
        GITHUB_TOKEN: process.env.GITHUB_TOKEN || '',
      },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf-8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf-8');
    });
    child.on('error', reject);
    child.on('close', (code) => {
      try {
        resolve({ code, json: JSON.parse(stdout.trim() || '{}') });
      } catch {
        resolve({ code, json: { raw: stdout.trim(), stderr: stderr.trim() } });
      }
    });
    if (context) {
      child.stdin.write(JSON.stringify(context));
      child.stdin.end();
    }
  });
}

function execPythonInline(code: string): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-c', code], {
      cwd: ROOT_DIR,
      shell: false,
      env: {
        PATH: process.env.PATH || '/usr/bin:/bin',
      },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf-8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf-8');
    });
    child.on('error', reject);
    child.on('close', (exitCode) => resolve({ code: exitCode, stdout, stderr }));
  });
}

async function main() {
  console.log(`\nRunning Focus Comunidade Tech Backend & Tech Analyzer Suite against ${API_BASE}\n`);

  // 1. Health Endpoint
  await runTest('GET /api/health returns 200, v2.0.0-py-static, and hides secrets', async () => {
    const resp = await fetch(`${API_BASE}/api/health`);
    assert.equal(resp.status, 200, `Expected 200, got ${resp.status}`);
    const body = (await resp.json()) as Record<string, unknown>;
    assert.equal(body.status, 'ok');
    assert.equal(body.analyzerEngine, 'python3-static');
    assert.equal(body.analyzerVersion, '2.0.0-py-static');
    assert.equal(body.authMode, 'firebase-admin-jwt');
    assert.equal('GITHUB_TOKEN' in body, false);
    assert.equal('BOOTSTRAP_ADMIN_EMAIL' in body, false);
  });

  // 2. Auth Guard on all protected routes (missing Bearer token -> 401)
  const protectedRoutes: Array<{ method: string; path: string; body?: unknown }> = [
    { method: 'GET', path: '/api/auth/session' },
    { method: 'POST', path: '/api/submissions/validate-repo', body: { githubUrl: 'https://github.com/expressjs/express' } },
    { method: 'POST', path: '/api/analyzer/run', body: { githubUrl: 'https://github.com/expressjs/express' } },
    { method: 'POST', path: '/api/analyzer/reprocess', body: { githubUrl: 'https://github.com/expressjs/express' } },
    { method: 'POST', path: '/api/gamification/calculate-level', body: { xp: 500 } },
    { method: 'POST', path: '/api/gamification/evaluate-approval', body: {} },
    { method: 'GET', path: '/api/admin/logs' },
    { method: 'GET', path: '/api/admin/system-status' },
  ];

  for (const route of protectedRoutes) {
    await runTest(`Unauthenticated ${route.method} ${route.path} returns 401`, async () => {
      const resp = await fetch(`${API_BASE}${route.path}`, {
        method: route.method,
        headers: { 'Content-Type': 'application/json' },
        body: route.body ? JSON.stringify(route.body) : undefined,
      });
      assert.equal(resp.status, 401, `Expected 401 for ${route.path}, got ${resp.status}`);
    });
  }

  // 3. Forged/Malformed Bearer token rejected with 401
  await runTest('Forged Bearer token rejected with 401 on /api/auth/session, /api/analyzer/reprocess & /api/admin/logs', async () => {
    const checks: Array<{ method: string; p: string; body?: string }> = [
      { method: 'GET', p: '/api/auth/session' },
      { method: 'POST', p: '/api/analyzer/reprocess', body: JSON.stringify({ githubUrl: 'https://github.com/expressjs/express' }) },
      { method: 'GET', p: '/api/admin/logs' },
    ];
    for (const check of checks) {
      const resp = await fetch(`${API_BASE}${check.p}`, {
        method: check.method,
        headers: {
          Authorization: 'Bearer eyJhbGciOiJSUzI1NiJ9.forged.signature',
          'Content-Type': 'application/json',
        },
        body: check.body,
      });
      assert.equal(resp.status, 401, `Expected 401 on ${check.p}, got ${resp.status}`);
    }
  });

  // 4. Unknown API route returns 404 JSON
  await runTest('Unknown /api/* route returns 404 JSON', async () => {
    const resp = await fetch(`${API_BASE}/api/does-not-exist`);
    assert.equal(resp.status, 404);
    const body = (await resp.json()) as Record<string, unknown>;
    assert.equal(typeof body.error, 'string');
  });

  // 5. Strict SSRF, Localhost, Private IP, Credentials, Port, Traversal & Domain Allowlist Blocking
  await runTest('Python Tech Analyzer blocks SSRF, localhost, private IPs, credentials, custom ports & path traversal', async () => {
    const badUrls = [
      'http://169.254.169.254/latest/meta-data',
      'https://127.0.0.1/user/repo',
      'https://localhost/user/repo',
      'https://10.0.0.1/internal/repo',
      'https://192.168.1.1/router/config',
      'http://github.com/expressjs/express',
      'https://user:pass@github.com/expressjs/express',
      'https://github.com:8443/expressjs/express',
      'https://github.com/expressjs/express?token=abc',
      'https://evil.example.com/user/repo',
      'file:///etc/passwd',
      'https://github.com/../../etc/passwd',
      'https://github.com/owner/%2e%2e/secret',
      'https://github.com/only-owner',
    ];
    for (const url of badUrls) {
      const { code, json } = await execPythonAnalyzer(url);
      assert.notEqual(code, 0, `Expected non-zero exit for ${url}`);
      assert.equal(json.code, 'INVALID_URL', `Expected INVALID_URL for ${url}, got ${JSON.stringify(json)}`);
    }
  });

  // 6. Python Static Parsers across all 4 Areas, README-only Guard, Secret Redaction & Path Safety
  await runTest('Python static parsers classify all 4 areas, block README-only claims & redact secrets', async () => {
    const pyScript = `
import json, sys
sys.path.insert(0, "analyzer")
import tech_analyzer as ta

# 6a. Path traversal & null byte validation
assert ta.validate_safe_repo_path("src/app/index.ts") is True
assert ta.validate_safe_repo_path("../etc/passwd") is False
assert ta.validate_safe_repo_path("a/%2e%2e/b") is False
assert ta.validate_safe_repo_path("/abs/path") is False
assert ta.validate_safe_repo_path("bad\\x00file.py") is False

# 6b. Secret redaction (must never leave tokens/keys intact)
raw_secret_blob = (
    "AWS_KEY=AKIAIOSFODNN7EXAMPLE\\n"
    "GH_PAT=ghp_1234567890abcdefghij1234567890abcd\\n"
    "DB_URL=postgresql://admin:SuperSecret99@db.internal:5432/prod\\n"
    "CUSTOM_TOK=my-temporary-private-token-999"
)
sanitized, count = ta.redact_secrets(raw_secret_blob, "my-temporary-private-token-999")
assert count >= 4, f"Expected >= 4 redacted secrets, got {count}"
assert "AKIAIOSFODNN7EXAMPLE" not in sanitized
assert "ghp_1234567890abcdefghij1234567890abcd" not in sanitized
assert "SuperSecret99" not in sanitized
assert "my-temporary-private-token-999" not in sanitized

# 6c. README-only mentions MUST NOT be credited as detected technologies
readme_text = "# Projeto SOC\\n## Arquitetura\\nUsamos Nmap, Wireshark, Splunk, Wazuh, OWASP ZAP, Burp Suite e Power BI."
present, length, sections, r_count, mentions = ta.inspect_readme(readme_text)
assert present is True and len(sections) == 2
for expected in ["Nmap", "Wireshark", "Splunk", "Wazuh", "OWASP ZAP", "Burp Suite", "Power BI"]:
    assert expected in mentions, f"Expected {expected} flagged as README-only mention"

# 6d. Concrete Back-end (Java/Spring Boot, PHP/Laravel, Python/FastAPI/Django/Flask)
j_fw, j_lib, j_tools, _ = ta.parse_java_manifest("<artifactId>spring-boot-starter-web</artifactId><artifactId>postgresql</artifactId><artifactId>burp-extender-api</artifactId>")
assert "Spring Boot" in j_fw and "PostgreSQL" in j_lib and "Burp Suite" in j_tools

c_fw, c_lib, _ = ta.parse_composer_json(json.dumps({"require": {"php": "^8.2", "laravel/framework": "^11.0"}, "require-dev": {"phpunit/phpunit": "^11"}}))
assert "Laravel" in c_fw and "PHPUnit" in c_lib

py_deps = ta.parse_requirements_txt("fastapi==0.115.0\\ndjango>=5.0\\nflask==3.0\\npandas==2.2\\nnumpy==2.0\\npsycopg2-binary\\npymysql\\njupyterlab\\npython-nmap\\npyshark\\nsplunk-sdk\\n")
for d in ["fastapi", "django", "flask", "pandas", "numpy", "psycopg2-binary", "pymysql", "jupyterlab", "python-nmap", "pyshark", "splunk-sdk"]:
    assert d in py_deps

# 6e. Concrete Data & Analytics Jupyter Notebook static JSON inspection (never executes code)
nb_json = json.dumps({"cells": [{"cell_type": "code", "source": ["import pandas as pd\\n", "import numpy as np\\n", "import sqlalchemy\\n"]}]})
nb_libs, nb_tools = ta.parse_notebook_imports(nb_json)
assert "Pandas" in nb_libs and "NumPy" in nb_libs and "SQLAlchemy" in nb_libs and "Jupyter" in nb_tools

# 6f. Concrete Cybersecurity operational files (non-README)
op_tools, op_libs, _, _ = ta.inspect_operational_file_for_tools(
    ".github/workflows/security.yml",
    "image: postgres:16\\nnmap -sV target\\ntshark -i eth0\\nimage: wazuh/wazuh-manager\\nimage: splunk/splunk\\nzap-baseline.py -t https://app\\nsemgrep --config auto\\ntrivy fs .\\nbandit -r src\\ngitleaks detect\\n"
)
for expected_sec in ["Nmap", "Wireshark", "Wazuh", "Splunk", "OWASP ZAP", "Semgrep", "Trivy", "Bandit", "Gitleaks"]:
    assert expected_sec in op_tools, f"Missing concrete security tool: {expected_sec}"
assert "PostgreSQL" in op_libs

# 6g. 4-Area Classification
areas = ta.classify_technologies_by_area([
    "HTML", "CSS", "JavaScript", "TypeScript", "React", "Next.js", "Vue", "Angular", "Tailwind CSS",
    "Node.js", "Express", "Python", "Django", "Flask", "FastAPI", "Java", "Spring Boot", "PHP",
    "Pandas", "NumPy", "SQL", "PostgreSQL", "MySQL", "Jupyter", "Power BI",
    "Nmap", "Wireshark", "Splunk", "Wazuh", "OWASP ZAP", "Burp Suite"
])
assert len(areas["frontend"]) >= 9
assert len(areas["backend"]) >= 9
assert len(areas["dataAnalytics"]) >= 8
assert len(areas["cybersecurity"]) >= 6

print("PY_UNIT_OK")
`;
    const res = await execPythonInline(pyScript);
    assert.equal(res.code, 0, `Python unit tests failed (code ${res.code}): ${res.stderr || res.stdout}`);
    assert.ok(res.stdout.includes('PY_UNIT_OK'));
  });

  // 7. Real GitHub API Live Test #1: Express.js (JavaScript / Node.js / Express)
  await runTest('Real GitHub API static analysis: expressjs/express (Back-end Node.js/Express)', async () => {
    const { code, json } = await execPythonAnalyzer('https://github.com/expressjs/express', {
      projectTitle: 'API REST Express',
      projectRequirements: ['README completo', 'package.json configurado', 'Testes automatizados'],
      declaredTechnologies: ['JavaScript', 'Node.js', 'Express', 'Wazuh'],
    });

    if (code === 3 && String(json.error || '').includes('Limite de requisições')) {
      console.log('INFO | GitHub public API rate limit reached; handled cleanly.');
      return;
    }

    assert.equal(code, 0, `Expected exit code 0, got ${code}: ${JSON.stringify(json)}`);
    assert.equal(json.codeExecuted, false);
    assert.equal(json.repositoryFullName, 'expressjs/express');
    assert.equal(json.isPrivateRepo, false);
    assert.ok((json.languages as string[]).includes('JavaScript'), `Expected JavaScript in languages: ${JSON.stringify(json.languages)}`);
    assert.ok((json.detectedTechnologies as string[]).includes('Node.js'), `Expected Node.js in detectedTechnologies: ${JSON.stringify(json.detectedTechnologies)}`);
    assert.ok((json.analyzedFiles as string[]).includes('package.json'), `Expected package.json in analyzedFiles: ${JSON.stringify(json.analyzedFiles)}`);
    // Wazuh was declared by member without concrete evidence -> must NOT be in detectedTechnologies, MUST be flagged in humanReviewPoints
    assert.equal((json.detectedTechnologies as string[]).includes('Wazuh'), false);
    assert.ok((json.humanReviewPoints as string[]).some((p) => p.includes('Wazuh')), 'Expected unverified declared tech Wazuh in humanReviewPoints');
    assert.ok(['completed', 'requires_review'].includes(String(json.analysisStatus)));
    console.log(
      `   ↳ Live expressjs/express | status=${json.analysisStatus} | langs=${JSON.stringify(json.languages)} | backend=${JSON.stringify(json.backendTechnologies)} | filesScanned=${json.filesScanned} | analyzedFiles=${(json.analyzedFiles as string[]).length}`
    );
  });

  // 8. Real GitHub API Live Test #2: Pallets Flask (Python / Flask / Pytest)
  await runTest('Real GitHub API static analysis: pallets/flask (Back-end Python/Pytest)', async () => {
    const { code, json } = await execPythonAnalyzer('https://github.com/pallets/flask', {
      projectTitle: 'Serviço Web Flask',
      projectRequirements: ['README completo', 'pyproject.toml configurado', 'Testes automatizados'],
      declaredTechnologies: ['Python', 'Pytest'],
    });

    if (code === 3 && String(json.error || '').includes('Limite de requisições')) {
      console.log('INFO | GitHub public API rate limit reached; handled cleanly.');
      return;
    }

    assert.equal(code, 0, `Expected exit code 0, got ${code}: ${JSON.stringify(json)}`);
    assert.equal(json.codeExecuted, false);
    assert.equal(json.repositoryFullName, 'pallets/flask');
    assert.ok((json.languages as string[]).includes('Python'), `Expected Python in languages: ${JSON.stringify(json.languages)}`);
    assert.ok((json.backendTechnologies as string[]).includes('Python'), `Expected Python in backendTechnologies`);
    assert.ok((json.dataAnalyticsTechnologies as string[]).includes('Python'), `Expected Python in dataAnalyticsTechnologies`);
    assert.ok((json.analyzedFiles as string[]).includes('pyproject.toml'), `Expected pyproject.toml in analyzedFiles: ${JSON.stringify(json.analyzedFiles)}`);
    assert.ok((json.demonstratedSkills as string[]).includes('Testes Automatizados e Garantia de Qualidade'));
    console.log(
      `   ↳ Live pallets/flask | status=${json.analysisStatus} | langs=${JSON.stringify(json.languages)} | tools=${JSON.stringify(json.tools)} | deps=${(json.dependencies as string[]).slice(0, 6).join(', ')} | filesScanned=${json.filesScanned}`
    );
  });

  // 9. Real GitHub API Live Test #3: Non-existent repository fails cleanly with GITHUB_API_ERROR
  await runTest('Real GitHub API handles non-existent/inaccessible repository cleanly (GITHUB_API_ERROR)', async () => {
    const { code, json } = await execPythonAnalyzer(
      'https://github.com/focus-comunidade-nonexistent-org-999999/repo-does-not-exist-404'
    );
    assert.equal(code, 3, `Expected exit code 3 for 404 repo, got ${code}: ${JSON.stringify(json)}`);
    assert.equal(json.code, 'GITHUB_API_ERROR');
    assert.equal(typeof json.error, 'string');
  });

  // 10. Server Gamification Engine deterministic XP, level, badges & bounds
  await runTest('Gamification Engine calculates XP, quality bonuses, level-up, and prevents duplicate badges', () => {
    const eval1 = evaluateProjectApproval({
      submissionId: 'sub-test-001',
      projectTitle: 'Scanner Estático de Segurança',
      difficulty: 'avancado',
      projectXpReward: 500,
      currentXp: 250,
      completedProjectsCount: 0,
      existingBadges: [],
      existingTechnologies: ['Python', 'Docker', 'GitHub Actions'],
      existingSkills: [],
      reportDetectedTechnologies: ['Python', 'Pytest', 'TypeScript', 'Node.js'],
      reportDemonstratedSkills: ['Testes Automatizados e Garantia de Qualidade'],
      reportReadmePresent: true,
      reportHasTestsOrCi: true,
      categorySlug: 'cybersecurity',
    });

    assert.equal(eval1.baseXp, 500);
    assert.equal(eval1.bonusXp, 75);
    assert.equal(eval1.xpAwarded, 575);
    assert.equal(eval1.newTotalXp, 825);
    assert.equal(eval1.previousLevel, 1);
    assert.equal(eval1.newLevel, 3);
    assert.equal(eval1.leveledUp, true);
    assert.equal(eval1.newlyUnlockedBadges.includes('badge-first-deploy'), true);
    assert.equal(eval1.newlyUnlockedBadges.includes('badge-clean-engineering'), true);
    assert.equal(eval1.newlyUnlockedBadges.includes('badge-security-guardian'), true);
    assert.equal(eval1.newlyUnlockedBadges.includes('badge-polyglot-stack'), true);

    const eval2 = evaluateProjectApproval({
      submissionId: 'sub-test-002',
      difficulty: 'iniciante',
      projectXpReward: 150,
      currentXp: eval1.newTotalXp,
      completedProjectsCount: 1,
      existingBadges: eval1.allBadges,
      existingTechnologies: eval1.mergedTechnologies,
      existingSkills: eval1.mergedSkills,
      reportDetectedTechnologies: ['Python'],
      reportDemonstratedSkills: [],
      reportReadmePresent: false,
      reportHasTestsOrCi: false,
      categorySlug: 'cybersecurity',
    });

    assert.equal(eval2.newlyUnlockedBadges.length, 0);
    assert.equal(calculateLevelInfo(eval2.newTotalXp).level, eval2.newLevel);
  });

  // 11. Adversarial Security Rules Spec coverage (18 scenarios)
  await runTest('Security rules test specification covers all 18 adversarial scenarios', () => {
    assert.ok(DIRTY_DOZEN_TESTS.length >= 18, `Expected >= 18 adversarial tests, got ${DIRTY_DOZEN_TESTS.length}`);
    for (const tc of DIRTY_DOZEN_TESTS) {
      assert.equal(tc.expectedOutcome, 'PERMISSION_DENIED');
      assert.ok(tc.mitigatingRule.length > 10);
    }
  });

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.length - passedCount;
  console.log(`\nSummary: ${passedCount}/${results.length} tests passed, ${failedCount} failed.\n`);
  if (failedCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Unhandled test runner error:', err);
  process.exit(1);
});
