import 'dotenv/config';
import { config as loadDotenv } from 'dotenv';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createHash } from 'crypto';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  isVerifiedBootstrapAdmin,
  verifyFirebaseBearerToken,
} from './src/server/firebaseAdmin.ts';
import {
  calculateLevelInfo,
  evaluateProjectApproval,
} from './src/server/gamificationEngine.ts';
import { containsDangerousObjectKeys } from './src/lib/security.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
loadDotenv({ path: path.resolve(__dirname, '.env.local'), override: true });

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const SERVER_STARTED_AT = Date.now();
const MAX_SUBMISSION_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_SUBMISSION_IMAGES = 3;
const APP_SCRIPT_URL_PATTERN = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
const APPS_SCRIPT_ENDPOINT = (process.env.VITE_GOOGLE_APPS_SCRIPT_URL || '').trim();
const submissionImageSchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  data: z.string().min(4).max(2_796_204).regex(/^[A-Za-z0-9+/]+={0,2}$/),
}).strict();
const sheetsSubmissionSchema = z.object({
  participantName: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(180),
  team: z.string().trim().min(1).max(80),
  project: z.string().trim().min(1).max(200),
  githubUrl: z.string().trim().max(300).regex(/^https:\/\/github\.com\/[^/\s]+\/[^/\s#?]+\/?$/i),
  description: z.string().trim().min(1).max(5000),
  images: z.array(submissionImageSchema).max(MAX_SUBMISSION_IMAGES).default([]),
}).strict();

interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
}

type SecurityEventCategory =
  | 'auth_failed'
  | 'auth_suspicious'
  | 'auth_logout'
  | 'rbac_denied'
  | 'cors_blocked'
  | 'injection_blocked'
  | 'ssrf_blocked'
  | 'rate_limited'
  | 'admin_action'
  | 'system_error';

interface ProcessingLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  module: string;
  category?: SecurityEventCategory;
  actorUid: string;
  clientIp?: string;
  message: string;
}

const serverProcessingLogs: ProcessingLogEntry[] = [];
const securityAuditEvents: ProcessingLogEntry[] = [];

function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  const raw =
    (typeof xff === 'string' ? xff.split(',')[0]?.trim() : undefined) ||
    req.socket.remoteAddress ||
    'unknown';
  return raw.slice(0, 64);
}

function hashIdentifier(value: string): string {
  return createHash('sha256')
    .update(value.trim().toLowerCase())
    .digest('hex')
    .slice(0, 12);
}

function stripSensitiveTokens(message: string, userToken = ''): string {
  let clean = message || '';
  const serverToken = (process.env.GITHUB_TOKEN || '').trim();
  if (serverToken && serverToken.length >= 8) {
    clean = clean.split(serverToken).join('[REDACTED]');
  }
  if (userToken && userToken.length >= 8) {
    clean = clean.split(userToken).join('[REDACTED]');
  }
  return clean
    .replace(/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g, '[REDACTED]')
    .replace(/\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, '[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[REDACTED_JWT]');
}

function recordServerLog(
  level: 'info' | 'warn' | 'error',
  module: string,
  actorUid: string,
  message: string,
  options?: { category?: SecurityEventCategory; clientIp?: string }
) {
  const safeMessage = stripSensitiveTokens(message).slice(0, 280);
  const entry: ProcessingLogEntry = {
    id: `srv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    level,
    module,
    category: options?.category,
    actorUid: actorUid.slice(0, 128),
    clientIp: options?.clientIp,
    message: safeMessage,
  };
  serverProcessingLogs.unshift(entry);
  if (serverProcessingLogs.length > 250) {
    serverProcessingLogs.pop();
  }
  if (options?.category) {
    securityAuditEvents.unshift(entry);
    if (securityAuditEvents.length > 250) {
      securityAuditEvents.pop();
    }
  }
  const logFn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.info;
  logFn(`[${entry.timestamp}] [${module}] (${entry.actorUid}) ${entry.message}`);
}

// Generic sliding-window rate limiter factory with bounded memory cleanup
function createSlidingWindowLimiter(maxRequests: number, windowMs: number) {
  const store = new Map<string, number[]>();
  const check = (key: string, consume = true): { allowed: boolean; remaining: number; retryAfterSec: number } => {
    const now = Date.now();
    const recent = (store.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      store.set(key, recent);
      const oldest = recent[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
      return { allowed: false, remaining: 0, retryAfterSec };
    }
    if (consume) {
      recent.push(now);
      store.set(key, recent);
    }
    if (store.size > 2000) {
      for (const [k, vals] of store.entries()) {
        if (vals.every((ts) => now - ts >= windowMs)) {
          store.delete(k);
        }
      }
    }
    return { allowed: true, remaining: Math.max(0, maxRequests - recent.length), retryAfterSec: 0 };
  };
  const reset = (key: string) => {
    store.delete(key);
  };
  return { check, reset };
}

const globalApiLimiter = createSlidingWindowLimiter(120, 60_000);
const sheetsSubmissionLimiter = createSlidingWindowLimiter(8, 60_000);
const analyzerLimiter = createSlidingWindowLimiter(10, 60_000);
const repoValidateLimiter = createSlidingWindowLimiter(25, 60_000);
// OWASP Auth Cheat Sheet: brute-force & recovery abuse protection
const loginFailureByAccountLimiter = createSlidingWindowLimiter(5, 15 * 60_000);
const loginFailureByIpLimiter = createSlidingWindowLimiter(15, 15 * 60_000);
const passwordResetLimiter = createSlidingWindowLimiter(5, 15 * 60_000);
const registerLimiter = createSlidingWindowLimiter(6, 15 * 60_000);

// In-flight / short-TTL idempotency guard for approval evaluation per submissionId
const approvalIdempotencyMap = new Map<string, { evaluatedAt: number; payload: unknown }>();
const IDEMPOTENCY_TTL_MS = 10 * 60_000;

function isVerifiedAdminToken(decoded: DecodedIdToken): boolean {
  return (
    isVerifiedBootstrapAdmin(decoded) ||
    (decoded.email_verified === true && decoded.admin === true)
  );
}

// Build explicit CORS allowlist (never wildcard on API endpoints)
function buildAllowedOrigins(req: Request): Set<string> {
  const allowed = new Set<string>([
    `http://localhost:${PORT}`,
    `http://127.0.0.1:${PORT}`,
  ]);

  const envAppUrl = (process.env.APP_URL || '').trim();
  if (envAppUrl) {
    try {
      allowed.add(new URL(envAppUrl).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }

  const extraOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const item of extraOrigins) {
    try {
      allowed.add(new URL(item).origin);
    } catch {
      // Ignore malformed origin
    }
  }

  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0]?.trim();
  if (host) {
    const proto =
      (req.headers['x-forwarded-proto'] || '').toString().split(',')[0]?.trim() ||
      (IS_PRODUCTION ? 'https' : 'http');
    allowed.add(`${proto}://${host}`);
    allowed.add(`https://${host}`);
  }

  return allowed;
}

// Middleware: Defense-in-depth HTTP security headers (CSP, HSTS, anti-sniff, clickjacking protection)
const applySecurityHeaders = (req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');

  // HSTS in production or HTTPS reverse-proxy deployments
  const forwardedProto = (req.headers['x-forwarded-proto'] || '').toString().toLowerCase();
  if (IS_PRODUCTION || forwardedProto === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }

  // Content Security Policy:
  // Protects against script injection and third-party clickjacking (frame-ancestors)
  // while remaining compatible with Firebase Auth popups, Google Fonts, Vite dev, and AI Studio preview iframe.
  const scriptSrc = IS_PRODUCTION
    ? "'self' https://apis.google.com https://accounts.google.com https://www.gstatic.com"
    : "'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://accounts.google.com https://www.gstatic.com";

  const cspDirectives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' https: data: blob:",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://securetoken.googleapis.com https://identitytoolkit.googleapis.com https://firestore.googleapis.com wss://*.firebaseio.com",
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://apis.google.com",
    "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com",
  ];
  res.setHeader('Content-Security-Policy', cspDirectives.join('; '));

  if (req.path.startsWith('/api')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  }

  next();
};

// Middleware: Restricted CORS on /api/* (blocks untrusted cross-origin callers)
const enforceRestrictedApiCors = (req: Request, res: Response, next: NextFunction) => {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (!origin) {
    return next();
  }

  const allowedOrigins = buildAllowedOrigins(req);
  if (!allowedOrigins.has(origin)) {
    recordServerLog(
      'warn',
      'cors',
      'anonymous',
      `Blocked cross-origin API request from ${origin} to ${req.method} ${req.originalUrl}`,
      { category: 'cors_blocked', clientIp: getClientIp(req) }
    );
    return res.status(403).json({ error: 'Origem não autorizada pela política de CORS.' });
  }

  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Max-Age', '600');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  next();
};

// Middleware: Enforce JSON Content-Type on state-changing API requests (anti-CSRF simple-request defense)
const enforceJsonContentType = (req: Request, res: Response, next: NextFunction) => {
  if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
    const contentType = (req.headers['content-type'] || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return res.status(415).json({
        error: 'Tipo de conteúdo não suportado. Utilize application/json.',
      });
    }
  }
  next();
};

// Middleware: Block NoSQL operator injection ($...) and prototype pollution keys globally on /api/*
const enforceNoSqlAndPrototypeGuard = (req: Request, res: Response, next: NextFunction) => {
  if (containsDangerousObjectKeys(req.body) || containsDangerousObjectKeys(req.query)) {
    recordServerLog(
      'warn',
      'security',
      'anonymous',
      `Blocked dangerous NoSQL/prototype payload on ${req.method} ${req.originalUrl}`,
      { category: 'injection_blocked', clientIp: getClientIp(req) }
    );
    return res.status(400).json({
      error: 'Payload rejeitado pela validação de segurança de esquema.',
    });
  }
  next();
};

// Middleware: global API rate limiting by client IP
const enforceGlobalApiRateLimit = (req: Request, res: Response, next: NextFunction) => {
  const ip = getClientIp(req);
  const verdict = globalApiLimiter.check(ip, true);
  if (!verdict.allowed) {
    res.setHeader('Retry-After', String(verdict.retryAfterSec));
    recordServerLog('warn', 'rate-limit', 'anonymous', `Global API rate limit hit for ${req.originalUrl}`, {
      category: 'rate_limited',
      clientIp: ip,
    });
    return res.status(429).json({
      error: 'Muitas requisições em sequência. Aguarde alguns segundos e tente novamente.',
    });
  }
  next();
};

// Middleware: verifies Firebase ID Token cryptographically via Firebase Admin SDK
const requireFirebaseAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  const decoded = await verifyFirebaseBearerToken(req.headers.authorization);
  if (!decoded) {
    recordServerLog(
      'warn',
      'auth',
      'anonymous',
      `Rejected unauthenticated/invalid token on ${req.method} ${req.originalUrl}`,
      { category: 'auth_failed', clientIp: getClientIp(req) }
    );
    return res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
  }
  if (!decoded.email_verified) {
    recordServerLog(
      'warn',
      'auth',
      decoded.uid,
      `Blocked unverified email account on ${req.method} ${req.originalUrl}`,
      { category: 'auth_failed', clientIp: getClientIp(req) }
    );
    return res.status(403).json({
      error: 'Verifique seu endereço de e-mail antes de executar operações autenticadas.',
    });
  }
  req.user = decoded;
  next();
};

// Middleware: verifies Firebase ID Token allowing unverified accounts only for session inspection
const requireFirebaseTokenAnyVerification = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  const decoded = await verifyFirebaseBearerToken(req.headers.authorization);
  if (!decoded) {
    recordServerLog(
      'warn',
      'auth',
      'anonymous',
      `Rejected missing/invalid session token on ${req.method} ${req.originalUrl}`,
      { category: 'auth_failed', clientIp: getClientIp(req) }
    );
    return res.status(401).json({ error: 'Token de autenticação ausente ou inválido.' });
  }
  req.user = decoded;
  next();
};

// Middleware: enforces Admin RBAC strictly on the server
const requireVerifiedAdmin = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.user || !isVerifiedAdminToken(req.user)) {
    recordServerLog(
      'warn',
      'rbac',
      req.user?.uid || 'anonymous',
      `Blocked unauthorized admin request to ${req.method} ${req.originalUrl}`,
      { category: 'rbac_denied', clientIp: getClientIp(req) }
    );
    return res.status(403).json({ error: 'Acesso restrito a administradores verificados.' });
  }
  next();
};

const GITHUB_SEGMENT_REGEX = /^[A-Za-z0-9](?:[A-Za-z0-9_.-]{0,98}[A-Za-z0-9])?$|^[A-Za-z0-9]$/;
const ALLOWED_GITHUB_HOSTS = new Set(['github.com', 'www.github.com']);

function parseSafeGithubUrl(rawUrl: string): { owner: string; repo: string; normalizedUrl: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 300 || /[\x00-\x1f\\@]/.test(trimmed)) {
    throw new Error('URL rejeitada pela política de segurança.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Informe uma URL válida no formato https://github.com/usuario/repositorio');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Apenas URLs HTTPS do domínio github.com são permitidas.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credenciais embutidas na URL não são permitidas.');
  }
  if (parsed.port && parsed.port !== '443') {
    throw new Error('Portas personalizadas não são permitidas.');
  }
  if (parsed.search || parsed.hash) {
    throw new Error('Informe apenas a URL limpa do repositório sem parâmetros.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !ALLOWED_GITHUB_HOSTS.has(host) ||
    host === 'localhost' ||
    /^(\d{1,3}\.){3}\d{1,3}$/.test(host) ||
    host.includes(':')
  ) {
    throw new Error('Domínio bloqueado. Utilize exclusivamente repositórios em github.com.');
  }
  const rawPath = parsed.pathname || '';
  if (rawPath.includes('..') || /%2e|%2f|%5c/i.test(rawPath)) {
    throw new Error('Tentativa de path traversal bloqueada.');
  }
  const parts = rawPath.split('/').filter(Boolean);
  if (parts.length !== 2) {
    throw new Error('Informe a URL exata no formato https://github.com/usuario/repositorio');
  }
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');
  if (
    owner === '.' ||
    owner === '..' ||
    repo === '.' ||
    repo === '..' ||
    !GITHUB_SEGMENT_REGEX.test(owner) ||
    !GITHUB_SEGMENT_REGEX.test(repo)
  ) {
    throw new Error('Identificador de organização ou repositório inválido.');
  }
  return { owner, repo, normalizedUrl: `https://github.com/${owner}/${repo}` };
}

const githubUrlSchema = z
  .string()
  .trim()
  .min(19)
  .max(300)
  .superRefine((val, ctx) => {
    try {
      parseSafeGithubUrl(val);
    } catch (err) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          err instanceof Error
            ? err.message
            : 'Informe uma URL válida no formato https://github.com/usuario/repositorio',
      });
    }
  });

const optionalGithubTokenSchema = z
  .string()
  .trim()
  .max(255)
  .regex(/^[A-Za-z0-9_.-]*$/, 'Formato de token GitHub inválido.')
  .optional()
  .default('');

const authGuardSchema = z
  .object({
    action: z.enum(['login', 'register', 'password_reset']),
    outcome: z.enum(['attempt', 'failed', 'succeeded']),
    identifier: z.string().trim().min(3).max(254),
  })
  .strict();

const analyzeRequestSchema = z
  .object({
    githubUrl: githubUrlSchema,
    projectTitle: z.string().trim().max(120).optional().default(''),
    projectRequirements: z.array(z.string().trim().min(1).max(220)).max(20).optional().default([]),
    declaredTechnologies: z.array(z.string().trim().min(1).max(60)).max(20).optional().default([]),
    githubAccessToken: optionalGithubTokenSchema,
  })
  .strict();

const validateRepoSchema = z
  .object({
    githubUrl: githubUrlSchema,
    githubAccessToken: optionalGithubTokenSchema,
  })
  .strict();

const approvalEvalSchema = z
  .object({
    submissionId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/).optional(),
    projectTitle: z.string().trim().min(1).max(120).optional(),
    difficulty: z.enum(['iniciante', 'intermediario', 'avancado', 'especialista']),
    projectXpReward: z.number().min(50).max(5000),
    currentXp: z.number().min(0).max(1_000_000),
    completedProjectsCount: z.number().int().min(0).max(5000),
    existingBadges: z.array(z.string().max(64)).max(30),
    existingTechnologies: z.array(z.string().max(80)).max(40),
    existingSkills: z.array(z.string().max(100)).max(40),
    reportDetectedTechnologies: z.array(z.string().max(80)).max(40),
    reportDemonstratedSkills: z.array(z.string().max(100)).max(30),
    reportReadmePresent: z.boolean(),
    reportHasTestsOrCi: z.boolean(),
    categorySlug: z.string().min(2).max(80),
  })
  .strict();

const levelCalcSchema = z
  .object({
    xp: z.number().min(0).max(1_000_000),
  })
  .strict();

function runPythonTechAnalyzer(
  githubUrl: string,
  context: {
    projectTitle: string;
    projectRequirements: string[];
    declaredTechnologies: string[];
    githubAccessToken?: string;
  }
): Promise<Record<string, unknown>> {
  const { normalizedUrl } = parseSafeGithubUrl(githubUrl);
  const userToken = (context.githubAccessToken || '').trim();

  return new Promise((resolve, reject) => {
    const scriptPath = path.resolve(__dirname, 'analyzer', 'tech_analyzer.py');
    const child = spawn('python3', [scriptPath, normalizedUrl, '--context-stdin'], {
      shell: false,
      env: {
        PATH: process.env.PATH || '/usr/bin:/bin',
        GITHUB_TOKEN: process.env.GITHUB_TOKEN || '',
      },
    });

    let stdout = '';
    let stderr = '';

    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('Tempo limite excedido ao consultar a API do GitHub.'));
    }, 28_000);

    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < 512_000) {
        stdout += chunk.toString('utf-8');
      }
    });

    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 16_384) {
        stderr += chunk.toString('utf-8');
      }
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`Falha ao iniciar o analisador Python: ${stripSensitiveTokens(err.message, userToken)}`));
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      try {
        const parsed = JSON.parse(stdout.trim() || '{}') as Record<string, unknown>;
        if (code === 0 && !parsed.error) {
          parsed.codeExecuted = false;
          resolve(parsed);
        } else {
          const rawErr =
            typeof parsed.error === 'string'
              ? parsed.error
              : stderr.trim() || 'Erro ao analisar o repositório GitHub.';
          reject(new Error(stripSensitiveTokens(rawErr, userToken)));
        }
      } catch {
        reject(
          new Error(
            stripSensitiveTokens(
              stderr.trim() || 'Resposta inesperada do serviço Tech Analyzer Python.',
              userToken
            )
          )
        );
      }
    });

    // Pass analysis context + optional private repo token strictly via stdin (never CLI args)
    try {
      child.stdin.write(
        JSON.stringify({
          projectTitle: context.projectTitle,
          projectRequirements: context.projectRequirements,
          declaredTechnologies: context.declaredTechnologies,
          githubAccessToken: userToken,
        })
      );
      child.stdin.end();
    } catch {
      // Ignore broken pipe if child exited immediately
    }
  });
}

async function validateGithubRepoAvailability(githubUrl: string, userToken = '') {
  const { owner, repo } = parseSafeGithubUrl(githubUrl);

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'FocusComunidadeTech-Validator/2.0',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const token = (userToken || process.env.GITHUB_TOKEN || '').trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const resp = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
      { headers, signal: controller.signal, redirect: 'error' }
    );
    if (resp.status === 404) {
      return {
        valid: false,
        reason: 'Repositório não encontrado ou privado no GitHub. Certifique-se de que está público.',
      };
    }
    if (resp.status === 403) {
      return {
        valid: false,
        reason: 'Limite de consultas à GitHub API atingido temporariamente. Tente novamente em instantes.',
      };
    }
    if (!resp.ok) {
      return {
        valid: false,
        reason: `Não foi possível verificar o repositório no GitHub (HTTP ${resp.status}).`,
      };
    }
    const meta = (await resp.json()) as Record<string, unknown>;
    return {
      valid: true,
      repository: {
        fullName: String(meta.full_name || `${owner}/${repo}`),
        htmlUrl: String(meta.html_url || `https://github.com/${owner}/${repo}`),
        defaultBranch: String(meta.default_branch || 'main'),
        primaryLanguage: meta.language ? String(meta.language) : null,
        isPrivate: Boolean(meta.private),
        archived: Boolean(meta.archived),
        updatedAt: meta.pushed_at ? String(meta.pushed_at) : null,
      },
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(applySecurityHeaders);
  app.use('/api', enforceRestrictedApiCors);
  app.use('/api', enforceGlobalApiRateLimit);
  app.use('/api', enforceJsonContentType);

  app.post('/api/submissions', express.json({ limit: '10mb' }), async (req, res) => {
    console.info('[sheets] Server received a submission request.');
    if (!APP_SCRIPT_URL_PATTERN.test(APPS_SCRIPT_ENDPOINT)) {
      console.error('[sheets] Apps Script endpoint is missing or invalid.');
      return res.status(503).json({
        ok: false,
        error: 'A integração com o Google Sheets não está configurada corretamente.',
      });
    }

    if (containsDangerousObjectKeys(req.body)) {
      console.warn('[sheets] Submission rejected by the server security guard.');
      return res.status(400).json({ ok: false, error: 'Os dados enviados foram rejeitados pela validação de segurança.' });
    }

    const parsed = sheetsSubmissionSchema.safeParse(req.body);
    if (!parsed.success) {
      const fieldLabels: Record<string, string> = {
        participantName: 'Nome do participante',
        email: 'E-mail',
        team: 'Equipe',
        project: 'Projeto',
        githubUrl: 'Link do GitHub',
        description: 'Descrição / README',
        images: 'Imagens',
      };
      const issueMessages = parsed.error.issues.map((issue) => {
        const path = issue.path.map(String);
        const field = fieldLabels[path[0] || ''] || path[0] || 'Dados';
        const imageIndex = path[0] === 'images' && /^\d+$/.test(path[1] || '')
          ? ` ${Number(path[1]) + 1}`
          : '';
        const imageField = path[0] === 'images' && path[2] === 'data'
          ? ' (conteúdo Base64)'
          : path[0] === 'images' && path[2] === 'type'
            ? ' (formato)'
            : path[0] === 'images' && path[2] === 'name'
              ? ' (nome do arquivo)'
              : '';
        const reason = issue.code === 'invalid_type'
          ? 'tem formato inválido'
          : issue.code === 'invalid_format'
            ? 'tem formato inválido'
            : issue.code === 'too_small'
              ? 'é obrigatório'
              : issue.code === 'too_big'
                ? 'excede o limite permitido'
                : 'não passou na validação';
        return `${field}${imageIndex}${imageField}: ${reason}.`;
      });
      console.warn('[sheets] Submission rejected by server-side validation.', {
        issueCount: issueMessages.length,
        fields: [...new Set(parsed.error.issues.map((issue) => String(issue.path[0] || 'Dados')))],
      });
      return res.status(400).json({
        ok: false,
        error: issueMessages.join(' '),
      });
    }

    const invalidImage = parsed.data.images.some((image) => {
      const decoded = Buffer.from(image.data, 'base64');
      return decoded.length > MAX_SUBMISSION_IMAGE_BYTES || decoded.toString('base64') !== image.data;
    });
    if (invalidImage) {
      console.warn('[sheets] Submission rejected because an image exceeded size limits or had invalid Base64.');
      return res.status(400).json({
        ok: false,
        error: 'Uma imagem excede o limite de 2 MB ou está em formato inválido.',
      });
    }

    const submissionLimit = sheetsSubmissionLimiter.check(getClientIp(req));
    if (!submissionLimit.allowed) {
      res.setHeader('Retry-After', String(submissionLimit.retryAfterSec));
      console.warn('[sheets] Submission rejected by the rate limit.');
      return res.status(429).json({
        ok: false,
        error: 'Muitas submissões em pouco tempo. Aguarde um minuto e tente novamente.',
      });
    }

    console.info('[sheets] Forwarding validated submission to Apps Script.', {
      imageCount: parsed.data.images.length,
    });
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 90_000);

    try {
      const upstreamResponse = await fetch(APPS_SCRIPT_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
        redirect: 'follow',
        signal: controller.signal,
      });
      const finalHost = new URL(upstreamResponse.url).hostname;
      console.info('[sheets] Apps Script response received.', {
        status: upstreamResponse.status,
        finalHost,
      });

      if (!['script.google.com', 'script.googleusercontent.com'].includes(finalHost)) {
        console.error('[sheets] Apps Script redirect ended at an unexpected host.');
        return res.status(502).json({
          ok: false,
          error: 'O Google Apps Script redirecionou para um endereço inesperado.',
        });
      }

      const responseText = await upstreamResponse.text();
      let result: { ok?: unknown; id?: unknown; error?: unknown };
      try {
        result = JSON.parse(responseText) as typeof result;
      } catch {
        console.error('[sheets] Apps Script returned a non-JSON response.', {
          status: upstreamResponse.status,
        });
        return res.status(502).json({
          ok: false,
          error: 'O Apps Script não retornou uma resposta válida. Verifique a implantação do Web App.',
        });
      }

      if (!upstreamResponse.ok) {
        return res.status(502).json({
          ok: false,
          error: `O Apps Script respondeu com HTTP ${upstreamResponse.status}. Verifique se o Web App está acessível.`,
        });
      }
      if (result.ok !== true || typeof result.id !== 'string' || !result.id) {
        const upstreamError = typeof result.error === 'string' ? result.error.slice(0, 300) : '';
        console.warn('[sheets] Apps Script did not confirm the submission.', {
          ok: result.ok === true,
          hasSubmissionId: typeof result.id === 'string' && Boolean(result.id),
        });
        return res.status(422).json({
          ok: false,
          error: upstreamError || 'O Apps Script não confirmou o registro da submissão.',
        });
      }

      console.info('[sheets] Submission confirmed by Apps Script.');
      return res.json({ ok: true, id: result.id });
    } catch (error) {
      const fetchError = error as Error & { cause?: { code?: string; message?: string } };
      const errorCode = fetchError.cause?.code || fetchError.name || 'UnknownError';
      console.error('[sheets] Apps Script request failed.', {
        errorCode,
        networkMessage: fetchError.cause?.message?.slice(0, 160),
      });
      return res.status(502).json({
        ok: false,
        error: controller.signal.aborted
          ? 'O Apps Script excedeu o tempo limite. Verifique se o registro foi concluído antes de tentar novamente.'
          : 'Não foi possível conectar ao Google Apps Script. Confira a implantação e tente novamente.',
      });
    } finally {
      clearTimeout(timeoutId);
    }
  });

  app.use(express.json({ limit: '256kb' }));
  app.use('/api', enforceNoSqlAndPrototypeGuard);

  // Public health check (never exposes secrets)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'focus-comunidade-tech-api',
      analyzerEngine: 'python3-static',
      analyzerVersion: '2.0.0-py-static',
      authMode: 'firebase-admin-jwt',
      githubAuthMode: process.env.GITHUB_TOKEN?.trim() ? 'authenticated' : 'public-api',
      securityHeadersActive: true,
      corsPolicy: 'allowlist',
      uptimeSeconds: Math.floor((Date.now() - SERVER_STARTED_AT) / 1000),
      timestamp: new Date().toISOString(),
    });
  });

  // Public (rate-limited): Brute-force & suspicious auth telemetry guard (never logs passwords or raw emails)
  app.post('/api/auth/guard', (req, res) => {
    const parsed = authGuardSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Parâmetros de proteção de autenticação inválidos.' });
    }

    const { action, outcome, identifier } = parsed.data;
    const ip = getClientIp(req);
    const idHash = hashIdentifier(identifier);
    const accountKey = `${ip}:${idHash}`;

    if (action === 'password_reset') {
      const verdict = passwordResetLimiter.check(accountKey, outcome === 'attempt');
      if (!verdict.allowed) {
        res.setHeader('Retry-After', String(verdict.retryAfterSec));
        recordServerLog(
          'warn',
          'auth-guard',
          `acct:${idHash}`,
          `Password reset rate limit exceeded (retry=${verdict.retryAfterSec}s)`,
          { category: 'auth_suspicious', clientIp: ip }
        );
        return res.status(429).json({
          allowed: false,
          error: 'Muitas solicitações de recuperação de senha. Aguarde alguns minutos antes de tentar novamente.',
        });
      }
      return res.json({ allowed: true, remaining: verdict.remaining });
    }

    if (action === 'register') {
      const verdict = registerLimiter.check(ip, outcome === 'attempt');
      if (!verdict.allowed) {
        res.setHeader('Retry-After', String(verdict.retryAfterSec));
        recordServerLog(
          'warn',
          'auth-guard',
          `acct:${idHash}`,
          `Registration rate limit exceeded (retry=${verdict.retryAfterSec}s)`,
          { category: 'auth_suspicious', clientIp: ip }
        );
        return res.status(429).json({
          allowed: false,
          error: 'Muitas tentativas de cadastro recentes. Aguarde alguns minutos.',
        });
      }
      return res.json({ allowed: true, remaining: verdict.remaining });
    }

    // Login brute-force protection
    if (outcome === 'succeeded') {
      loginFailureByAccountLimiter.reset(accountKey);
      return res.json({ allowed: true });
    }

    if (outcome === 'failed') {
      const accCheck = loginFailureByAccountLimiter.check(accountKey, true);
      const ipCheck = loginFailureByIpLimiter.check(ip, true);
      recordServerLog(
        'warn',
        'auth-guard',
        `acct:${idHash}`,
        `Failed login recorded (remainingAccount=${accCheck.remaining}, remainingIp=${ipCheck.remaining})`,
        { category: 'auth_suspicious', clientIp: ip }
      );
      if (!accCheck.allowed || !ipCheck.allowed) {
        const retryAfter = Math.max(accCheck.retryAfterSec, ipCheck.retryAfterSec);
        res.setHeader('Retry-After', String(retryAfter));
        return res.status(429).json({
          allowed: false,
          error: 'Muitas tentativas inválidas consecutivas. Por segurança, aguarde alguns minutos antes de tentar novamente.',
        });
      }
      return res.json({ allowed: true, remaining: accCheck.remaining });
    }

    // Pre-check login attempt without consuming failure counter
    const accPre = loginFailureByAccountLimiter.check(accountKey, false);
    const ipPre = loginFailureByIpLimiter.check(ip, false);
    if (!accPre.allowed || !ipPre.allowed) {
      const retryAfter = Math.max(accPre.retryAfterSec, ipPre.retryAfterSec);
      res.setHeader('Retry-After', String(retryAfter));
      recordServerLog(
        'warn',
        'auth-guard',
        `acct:${idHash}`,
        `Blocked locked login attempt during cooldown (retry=${retryAfter}s)`,
        { category: 'auth_suspicious', clientIp: ip }
      );
      return res.status(429).json({
        allowed: false,
        error: 'Muitas tentativas inválidas recentes. Por segurança, aguarde alguns minutos antes de tentar novamente.',
      });
    }
    return res.json({ allowed: true, remaining: accPre.remaining });
  });

  // Protected: Server-authoritative session & role resolution
  app.get(
    '/api/auth/session',
    requireFirebaseTokenAnyVerification,
    (req: AuthenticatedRequest, res) => {
      const user = req.user!;
      const isBootstrapAdmin = isVerifiedBootstrapAdmin(user);
      const isAdmin = isVerifiedAdminToken(user);
      return res.json({
        session: {
          uid: user.uid,
          email: user.email || '',
          emailVerified: Boolean(user.email_verified),
          isBootstrapAdmin,
          role: isAdmin ? 'admin' : 'member',
        },
      });
    }
  );

  // Protected: Session logout security telemetry
  app.post(
    '/api/auth/logout-audit',
    requireFirebaseTokenAnyVerification,
    (req: AuthenticatedRequest, res) => {
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 64) : 'manual';
      recordServerLog(
        'info',
        'auth',
        req.user!.uid,
        `Session terminated cleanly (reason=${reason})`,
        { category: 'auth_logout', clientIp: getClientIp(req) }
      );
      return res.json({ ok: true });
    }
  );

  // Protected: Pre-submission GitHub repository validation (public or authorized private)
  app.post(
    '/api/submissions/validate-repo',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      const uid = req.user!.uid;
      const limitVerdict = repoValidateLimiter.check(uid, true);
      if (!limitVerdict.allowed) {
        res.setHeader('Retry-After', String(limitVerdict.retryAfterSec));
        recordServerLog('warn', 'submissions', uid, 'Repository validation rate limit exceeded', {
          category: 'rate_limited',
          clientIp: getClientIp(req),
        });
        return res.status(429).json({
          error: 'Limite de validações de repositório atingido. Aguarde um minuto.',
        });
      }

      const parsed = validateRepoSchema.safeParse(req.body);
      if (!parsed.success) {
        recordServerLog('warn', 'submissions', uid, 'Blocked invalid/SSRF repository validation URL', {
          category: 'ssrf_blocked',
          clientIp: getClientIp(req),
        });
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'URL do GitHub inválida.',
        });
      }

      try {
        const result = await validateGithubRepoAvailability(
          parsed.data.githubUrl,
          parsed.data.githubAccessToken
        );
        if (!result.valid) {
          return res.status(422).json({ valid: false, error: result.reason });
        }
        recordServerLog(
          'info',
          'submissions',
          uid,
          `Validated GitHub repo ${result.repository?.fullName} (private=${Boolean(result.repository?.isPrivate)})`
        );
        return res.json(result);
      } catch (err) {
        const message = stripSensitiveTokens(
          err instanceof Error ? err.message : 'Erro ao validar disponibilidade do repositório.',
          parsed.data.githubAccessToken
        );
        recordServerLog('error', 'submissions', uid, message, {
          category: 'system_error',
          clientIp: getClientIp(req),
        });
        return res.status(502).json({ valid: false, error: message });
      }
    }
  );

  const handleAnalyzeExecution = async (
    req: AuthenticatedRequest,
    res: Response,
    isReprocess: boolean
  ) => {
    const uid = req.user!.uid;
    const limitVerdict = analyzerLimiter.check(uid, true);
    if (!limitVerdict.allowed) {
      res.setHeader('Retry-After', String(limitVerdict.retryAfterSec));
      recordServerLog('warn', 'tech-analyzer', uid, 'Rate limit exceeded for repository analysis', {
        category: 'rate_limited',
        clientIp: getClientIp(req),
      });
      return res.status(429).json({
        error:
          'Limite temporário de análises atingido. Aguarde um minuto antes de tentar novamente.',
      });
    }

    const parsed = analyzeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      recordServerLog('warn', 'tech-analyzer', uid, 'Blocked invalid/SSRF analyzer URL payload', {
        category: 'ssrf_blocked',
        clientIp: getClientIp(req),
      });
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'URL do GitHub inválida.',
      });
    }

    try {
      recordServerLog(
        'info',
        'tech-analyzer',
        uid,
        `${isReprocess ? 'Reprocessing' : 'Static analysis'} started for ${parsed.data.githubUrl}`
      );
      const report = await runPythonTechAnalyzer(parsed.data.githubUrl, {
        projectTitle: parsed.data.projectTitle,
        projectRequirements: parsed.data.projectRequirements,
        declaredTechnologies: parsed.data.declaredTechnologies,
        githubAccessToken: parsed.data.githubAccessToken,
      });
      recordServerLog(
        'info',
        'tech-analyzer',
        uid,
        `${isReprocess ? 'Reprocessing' : 'Static analysis'} finished (${String(report.analysisStatus || 'completed')}) for ${String(report.repositoryFullName || parsed.data.githubUrl)}`
      );
      return res.json({ report, reprocessed: isReprocess });
    } catch (err) {
      const message = stripSensitiveTokens(
        err instanceof Error ? err.message : 'Falha na análise estática do repositório.',
        parsed.data.githubAccessToken
      );
      recordServerLog('error', 'tech-analyzer', uid, message, {
        category: 'system_error',
        clientIp: getClientIp(req),
      });
      return res.status(422).json({ error: message, analysisStatus: 'failed' });
    }
  };

  // Protected: Run real Python static GitHub Tech Analyzer
  app.post('/api/analyzer/run', requireFirebaseAuth, (req: AuthenticatedRequest, res) =>
    handleAnalyzeExecution(req, res, false)
  );

  // Protected: Safe Reprocessing of a GitHub repository analysis
  app.post('/api/analyzer/reprocess', requireFirebaseAuth, (req: AuthenticatedRequest, res) =>
    handleAnalyzeExecution(req, res, true)
  );

  // Protected: Deterministic level calculation
  app.post('/api/gamification/calculate-level', requireFirebaseAuth, (req, res) => {
    const parsed = levelCalcSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valor de XP inválido.' });
    }
    return res.json({ levelInfo: calculateLevelInfo(parsed.data.xp) });
  });

  // Protected (ADMIN ONLY): Server-side deterministic gamification & approval evaluation
  app.post(
    '/api/gamification/evaluate-approval',
    requireFirebaseAuth,
    requireVerifiedAdmin,
    (req: AuthenticatedRequest, res) => {
      const parsed = approvalEvalSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Dados inválidos para cálculo de aprovação e gamificação.',
          details: parsed.error.issues.map((i) => i.message),
        });
      }

      const submissionKey = parsed.data.submissionId
        ? `${req.user!.uid}:${parsed.data.submissionId}`
        : null;
      if (submissionKey) {
        const cached = approvalIdempotencyMap.get(submissionKey);
        if (cached && Date.now() - cached.evaluatedAt < IDEMPOTENCY_TTL_MS) {
          recordServerLog(
            'info',
            'gamification',
            req.user!.uid,
            `Returned idempotent evaluation for submission ${parsed.data.submissionId}`,
            { category: 'admin_action', clientIp: getClientIp(req) }
          );
          return res.json({ evaluation: cached.payload, idempotentReplay: true });
        }
      }

      const evaluation = evaluateProjectApproval(parsed.data);
      if (submissionKey) {
        approvalIdempotencyMap.set(submissionKey, {
          evaluatedAt: Date.now(),
          payload: evaluation,
        });
      }

      recordServerLog(
        'info',
        'gamification',
        req.user!.uid,
        `Evaluated approval${parsed.data.submissionId ? ` (${parsed.data.submissionId})` : ''}: +${evaluation.xpAwarded} XP (Lv ${evaluation.previousLevel} -> ${evaluation.newLevel})`,
        { category: 'admin_action', clientIp: getClientIp(req) }
      );
      return res.json({ evaluation, idempotentReplay: false });
    }
  );

  // Protected (ADMIN ONLY): Server processing logs
  app.get(
    '/api/admin/logs',
    requireFirebaseAuth,
    requireVerifiedAdmin,
    (_req: AuthenticatedRequest, res) => {
      return res.json({ logs: serverProcessingLogs.slice(0, 80) });
    }
  );

  // Protected (ADMIN ONLY): Dedicated Security Audit Events feed
  app.get(
    '/api/admin/security-events',
    requireFirebaseAuth,
    requireVerifiedAdmin,
    (_req: AuthenticatedRequest, res) => {
      return res.json({ events: securityAuditEvents.slice(0, 100) });
    }
  );

  // Protected (ADMIN ONLY): Safe operational status (booleans only, never raw secrets)
  app.get(
    '/api/admin/system-status',
    requireFirebaseAuth,
    requireVerifiedAdmin,
    (_req: AuthenticatedRequest, res) => {
      return res.json({
        system: {
          githubTokenConfigured: Boolean(process.env.GITHUB_TOKEN?.trim()),
          bootstrapAdminConfigured: Boolean(BOOTSTRAP_ADMIN_EMAIL),
          analyzerEngine: 'python3-static',
          rateLimitingActive: true,
          atomicTransactionsActive: true,
          securityHeadersActive: true,
          corsRestricted: true,
          uptimeSeconds: Math.floor((Date.now() - SERVER_STARTED_AT) / 1000),
          recentLogCount: serverProcessingLogs.length,
          securityEventCount: securityAuditEvents.length,
        },
      });
    }
  );

  // API 404 fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint não encontrado.' });
  });

  // Global safe error handler for malformed JSON, oversized payloads (413), and unexpected errors
  app.use((err: Error & { status?: number; type?: string }, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api')) {
      if (err.type === 'entity.too.large' || err.status === 413) {
        recordServerLog('warn', 'http', 'anonymous', `Rejected oversized payload on ${req.originalUrl}`, {
          category: 'rate_limited',
          clientIp: getClientIp(req),
        });
        return res.status(413).json({ error: 'Payload excede o limite máximo permitido para este envio.' });
      }
      recordServerLog('error', 'http', 'system', err.message || 'Unhandled API error', {
        category: 'system_error',
        clientIp: getClientIp(req),
      });
      return res.status(400).json({ error: 'Requisição inválida ou erro interno no servidor.' });
    }
    next(err);
  });

  // Static serving in production or Vite middleware in development
  if (IS_PRODUCTION) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.info('[sheets] Apps Script endpoint configured:', APP_SCRIPT_URL_PATTERN.test(APPS_SCRIPT_ENDPOINT));
    console.info(`Focus Comunidade Tech server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
