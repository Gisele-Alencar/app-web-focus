#!/usr/bin/env python3
"""
Focus Comunidade Tech — Static GitHub Repository Tech Analyzer (v2.0.0)
Performs hardened, read-only static inspection via the GitHub REST API.
NEVER clones or executes user-submitted code.
"""

import base64
import ipaddress
import json
import os
import posixpath
import re
import socket
import sys
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional, Set, Tuple

ANALYZER_VERSION = "2.0.0-py-static"
GITHUB_API_HOST = "api.github.com"
GITHUB_API_BASE = f"https://{GITHUB_API_HOST}"
ALLOWED_REPO_HOSTS = {"github.com", "www.github.com"}

TIMEOUT_SECONDS = 15
MAX_TREE_FILES = 1500
MAX_FETCHED_FILES = 25
MAX_FILE_BYTES = 100_000
MAX_TOTAL_BYTES = 1_000_000

SAFE_SEGMENT_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9_.-]{0,98}[A-Za-z0-9])?$|^[A-Za-z0-9]$")

BINARY_OR_SKIP_EXTENSIONS = {
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp", ".tiff", ".svg",
    ".mp4", ".mp3", ".wav", ".avi", ".mov", ".pdf", ".zip", ".tar", ".gz",
    ".bz2", ".7z", ".rar", ".woff", ".woff2", ".ttf", ".eot", ".otf",
    ".exe", ".dll", ".so", ".dylib", ".bin", ".msi", ".apk", ".ipa", ".dmg",
    ".class", ".jar", ".war", ".pyc", ".o", ".a", ".pbix", ".pbit",
    ".pcap", ".pcapng", ".cap", ".sqlite", ".db",
}

SUSPICIOUS_EXECUTABLE_EXTENSIONS = {
    ".exe", ".dll", ".bat", ".cmd", ".vbs", ".scr", ".ps1", ".msi", ".com",
}

SENSITIVE_SECRET_FILENAMES = {
    ".env", ".env.local", ".env.production", ".env.development", ".env.staging",
    "id_rsa", "id_ed25519", "id_ecdsa", "credentials.json", "service-account.json",
    "secrets.json", "secrets.yaml", "secrets.yml", ".npmrc", ".pypirc",
}

SENSITIVE_SECRET_EXTENSIONS = {".pem", ".key", ".p12", ".pfx", ".jks", ".keystore"}

SECRET_PATTERNS = [
    re.compile(r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"\bASIA[0-9A-Z]{16}\b"),
    re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b"),
    re.compile(r"\bgithub_pat_[A-Za-z0-9_]{20,}\b"),
    re.compile(r"\bAIza[0-9A-Za-z\-_]{35}\b"),
    re.compile(r"\bsk_(?:live|test)_[0-9A-Za-z]{16,}\b"),
    re.compile(r"\bxox[baprs]-[0-9A-Za-z\-]{10,}\b"),
    re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b"),
    re.compile(r"(?i)\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp)://[^:\s/@]+:[^@\s/]+@[^\s]+"),
    re.compile(
        r"(?i)\b(?:api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key|client[_-]?secret|password|passwd|db_pass)\s*[:=]\s*['\"]?([A-Za-z0-9/+=._\-]{10,})['\"]?"
    ),
]

# --- Technology Dictionaries ---

NPM_FRAMEWORKS = {
    "react": "React",
    "next": "Next.js",
    "vue": "Vue",
    "nuxt": "Nuxt",
    "@angular/core": "Angular",
    "svelte": "Svelte",
    "express": "Express",
    "@nestjs/core": "NestJS",
    "fastify": "Fastify",
    "hono": "Hono",
    "astro": "Astro",
    "remix": "Remix",
    "gatsby": "Gatsby",
    "electron": "Electron",
}

NPM_LIBRARIES = {
    "tailwindcss": "Tailwind CSS",
    "@tailwindcss/vite": "Tailwind CSS",
    "zod": "Zod",
    "prisma": "Prisma",
    "@prisma/client": "Prisma",
    "drizzle-orm": "Drizzle ORM",
    "mongoose": "Mongoose",
    "sequelize": "Sequelize",
    "typeorm": "TypeORM",
    "pg": "PostgreSQL",
    "postgres": "PostgreSQL",
    "mysql": "MySQL",
    "mysql2": "MySQL",
    "firebase": "Firebase SDK",
    "firebase-admin": "Firebase Admin SDK",
    "@supabase/supabase-js": "Supabase",
    "axios": "Axios",
    "@tanstack/react-query": "TanStack Query",
    "redux": "Redux",
    "@reduxjs/toolkit": "Redux Toolkit",
    "zustand": "Zustand",
    "graphql": "GraphQL",
    "@apollo/client": "Apollo GraphQL",
    "socket.io": "Socket.IO",
    "three": "Three.js",
    "recharts": "Recharts",
    "chart.js": "Chart.js",
    "d3": "D3.js",
    "motion": "Motion",
    "framer-motion": "Framer Motion",
    "lucide-react": "Lucide Icons",
    "jsonwebtoken": "JWT",
    "bcryptjs": "bcrypt",
    "passport": "Passport.js",
    "helmet": "Helmet Security",
}

NPM_TOOLS = {
    "typescript": "TypeScript",
    "vite": "Vite",
    "webpack": "Webpack",
    "esbuild": "esbuild",
    "eslint": "ESLint",
    "prettier": "Prettier",
    "jest": "Jest",
    "vitest": "Vitest",
    "cypress": "Cypress",
    "@playwright/test": "Playwright",
    "playwright": "Playwright",
    "storybook": "Storybook",
    "turbo": "Turborepo",
    "husky": "Husky",
    "snyk": "Snyk",
}

PY_FRAMEWORKS = {
    "django": "Django",
    "fastapi": "FastAPI",
    "flask": "Flask",
    "tornado": "Tornado",
    "starlette": "Starlette",
    "streamlit": "Streamlit",
    "gradio": "Gradio",
    "scrapy": "Scrapy",
    "celery": "Celery",
}

PY_LIBRARIES = {
    "pandas": "Pandas",
    "numpy": "NumPy",
    "scikit-learn": "Scikit-learn",
    "sklearn": "Scikit-learn",
    "torch": "PyTorch",
    "tensorflow": "TensorFlow",
    "keras": "Keras",
    "matplotlib": "Matplotlib",
    "seaborn": "Seaborn",
    "plotly": "Plotly",
    "sqlalchemy": "SQLAlchemy",
    "pydantic": "Pydantic",
    "psycopg2": "PostgreSQL",
    "psycopg2-binary": "PostgreSQL",
    "psycopg": "PostgreSQL",
    "asyncpg": "PostgreSQL",
    "pymysql": "MySQL",
    "mysqlclient": "MySQL",
    "mysql-connector-python": "MySQL",
    "aiomysql": "MySQL",
    "pymongo": "MongoDB",
    "redis": "Redis",
    "requests": "Requests",
    "httpx": "HTTPX",
    "beautifulsoup4": "BeautifulSoup4",
    "cryptography": "Cryptography",
    "scapy": "Scapy",
    "pyshark": "Wireshark",
    "python-nmap": "Nmap",
    "splunk-sdk": "Splunk",
    "python-owasp-zap-v2.4": "OWASP ZAP",
    "zaproxy": "OWASP ZAP",
}

PY_TOOLS = {
    "pytest": "Pytest",
    "black": "Black",
    "ruff": "Ruff",
    "flake8": "Flake8",
    "mypy": "MyPy",
    "poetry": "Poetry",
    "alembic": "Alembic",
    "jupyter": "Jupyter",
    "jupyterlab": "Jupyter",
    "notebook": "Jupyter",
    "ipykernel": "Jupyter",
    "bandit": "Bandit",
    "semgrep": "Semgrep",
    "safety": "Safety",
}

PHP_FRAMEWORKS = {
    "laravel/framework": "Laravel",
    "symfony/framework-bundle": "Symfony",
    "slim/slim": "Slim",
    "cakephp/cakephp": "CakePHP",
}

CONFIG_SIGNATURES = {
    "package.json",
    "tsconfig.json",
    "vite.config.ts",
    "vite.config.js",
    "next.config.js",
    "next.config.mjs",
    "next.config.ts",
    "angular.json",
    "vue.config.js",
    "nuxt.config.ts",
    "nuxt.config.js",
    "tailwind.config.js",
    "tailwind.config.ts",
    "tailwind.config.cjs",
    "eslint.config.js",
    "eslint.config.mjs",
    ".eslintrc.json",
    ".eslintrc.js",
    ".prettierrc",
    "requirements.txt",
    "pyproject.toml",
    "setup.py",
    "pipfile",
    "manage.py",
    "dockerfile",
    "docker-compose.yml",
    "docker-compose.yaml",
    "makefile",
    "go.mod",
    "cargo.toml",
    "pom.xml",
    "build.gradle",
    "build.gradle.kts",
    "composer.json",
    "firebase.json",
    "firestore.rules",
    "vercel.json",
    "netlify.toml",
    ".env.example",
    "nginx.conf",
    "ossec.conf",
    "local_rules.xml",
    "local_decoder.xml",
    "props.conf",
    "transforms.conf",
    "savedsearches.conf",
    "inputs.conf",
    ".semgrep.yml",
    ".gitleaks.toml",
    "trivy.yaml",
}

FRONTEND_TECH_SET = {
    "HTML", "CSS", "SCSS", "JavaScript", "TypeScript", "React", "Next.js",
    "Vue", "Nuxt", "Angular", "Svelte", "Astro", "Tailwind CSS", "Vite", "Webpack",
}

BACKEND_TECH_SET = {
    "Node.js", "Express", "NestJS", "Fastify", "Hono", "Python", "Django",
    "Flask", "FastAPI", "Java", "Spring Boot", "PHP", "Laravel", "Symfony",
    "Go", "Rust", "C#", "Ruby", "GraphQL",
}

DATA_ANALYTICS_TECH_SET = {
    "Python", "Pandas", "NumPy", "SQL", "PostgreSQL", "MySQL", "Jupyter",
    "Power BI", "Scikit-learn", "PyTorch", "TensorFlow", "Matplotlib",
    "Seaborn", "Plotly", "SQLAlchemy", "R",
}

CYBERSECURITY_TECH_SET = {
    "Nmap", "Wireshark", "Splunk", "Wazuh", "OWASP ZAP", "Burp Suite",
    "Bandit", "Semgrep", "Trivy", "Gitleaks", "Snyk", "Suricata",
    "Snort", "Scapy", "Nuclei", "Safety", "Helmet Security", "Cryptography",
}

# Tools that MUST NOT be credited solely because of README text mentions
STRICT_EVIDENCE_ONLY_TOOLS = {
    "Power BI", "Nmap", "Wireshark", "Splunk", "Wazuh", "OWASP ZAP", "Burp Suite",
    "Semgrep", "Trivy", "Bandit", "Gitleaks", "Snyk", "Suricata", "Snort", "Nuclei",
    "Kubernetes", "Terraform", "Docker", "PostgreSQL", "MySQL",
}


class FetchBudget:
    """Bounds outbound file fetches and decoded bytes to prevent resource exhaustion."""

    def __init__(self, max_files: int = MAX_FETCHED_FILES, max_total_bytes: int = MAX_TOTAL_BYTES) -> None:
        self.max_files = max_files
        self.max_total_bytes = max_total_bytes
        self.files_fetched = 0
        self.bytes_read = 0
        self.analyzed_files: List[str] = []
        self.budget_exceeded = False

    def can_fetch(self) -> bool:
        if self.files_fetched >= self.max_files or self.bytes_read >= self.max_total_bytes:
            self.budget_exceeded = True
            return False
        return True

    def record(self, file_path: str, size_bytes: int) -> None:
        self.files_fetched += 1
        self.bytes_read += max(0, size_bytes)
        if file_path not in self.analyzed_files and len(self.analyzed_files) < 40:
            self.analyzed_files.append(file_path)


def is_ip_private_or_restricted(host: str) -> bool:
    """Returns True if host is an IP literal or resolves to loopback/private/link-local/reserved IP."""
    cleaned = host.strip().strip("[]").lower()
    if cleaned in ("localhost", "localhost.localdomain", "0.0.0.0", "::1", "127.0.0.1"):
        return True
    try:
        ip_obj = ipaddress.ip_address(cleaned)
        return (
            ip_obj.is_private
            or ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_multicast
            or ip_obj.is_reserved
            or ip_obj.is_unspecified
        )
    except ValueError:
        return False


def verify_github_api_dns_safe() -> None:
    """Ensures api.github.com does not resolve to any loopback/private/link-local address."""
    try:
        infos = socket.getaddrinfo(GITHUB_API_HOST, 443, type=socket.SOCK_STREAM)
    except socket.gaierror as err:
        raise RuntimeError(f"Falha ao resolver DNS para api.github.com: {err}")
    for info in infos:
        sockaddr = info[4]
        ip_str = sockaddr[0]
        if is_ip_private_or_restricted(ip_str):
            raise ValueError("Destino de rede bloqueado pela política anti-SSRF.")


class SafeGitHubRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Only permits HTTPS redirects that stay strictly on api.github.com."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        parsed = urllib.parse.urlparse(newurl)
        host = (parsed.hostname or "").lower()
        if parsed.scheme != "https" or host != GITHUB_API_HOST or parsed.username or parsed.password:
            raise urllib.error.URLError("Redirecionamento externo bloqueado pela política de segurança.")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


SAFE_OPENER = urllib.request.build_opener(SafeGitHubRedirectHandler())


def validate_safe_repo_path(file_path: str) -> bool:
    """Prevents path traversal, null bytes, control chars, and overly long paths."""
    if not file_path or len(file_path) > 300:
        return False
    if "\x00" in file_path or "\\" in file_path:
        return False
    if any(ord(ch) < 32 for ch in file_path):
        return False
    if file_path.startswith("/") or file_path.startswith("~"):
        return False
    low = file_path.lower()
    if "%2e" in low or "%2f" in low or "%5c" in low:
        return False
    segments = file_path.split("/")
    if any(seg in ("", ".", "..") for seg in segments):
        return False
    normalized = posixpath.normpath(file_path)
    if normalized.startswith("..") or normalized.startswith("/") or normalized != file_path:
        return False
    return True


def parse_github_url(url: str) -> Tuple[str, str]:
    """Strict URL parser blocking SSRF, localhost, private IPs, credentials, ports, and path traversal."""
    clean_url = (url or "").strip()
    if not clean_url or len(clean_url) > 300:
        raise ValueError(
            "URL inválida. Informe um repositório GitHub no formato https://github.com/usuario/repositorio"
        )
    if any(ord(ch) < 32 for ch in clean_url) or "\\" in clean_url or "@" in clean_url:
        raise ValueError("URL rejeitada pela política de validação de domínio e segurança.")

    parsed = urllib.parse.urlparse(clean_url)
    if parsed.scheme != "https":
        raise ValueError("Apenas endereços HTTPS do domínio github.com são permitidos.")
    if parsed.username or parsed.password:
        raise ValueError("Credenciais embutidas na URL não são permitidas.")
    if parsed.port is not None and parsed.port != 443:
        raise ValueError("Portas personalizadas não são permitidas na URL do repositório.")
    if parsed.query or parsed.fragment:
        raise ValueError("Informe apenas a URL limpa do repositório sem parâmetros extras.")

    host = (parsed.hostname or "").lower()
    if is_ip_private_or_restricted(host):
        raise ValueError("Endereços IP privados, localhost ou metadados internos são bloqueados.")
    if host not in ALLOWED_REPO_HOSTS:
        raise ValueError("Domínio não permitido. Utilize exclusivamente repositórios hospedados em github.com.")

    raw_path = parsed.path or ""
    if "%2e" in raw_path.lower() or "%2f" in raw_path.lower() or ".." in raw_path:
        raise ValueError("Tentativa de path traversal detectada na URL do repositório.")

    parts = [p for p in raw_path.strip("/").split("/") if p]
    if len(parts) != 2:
        raise ValueError(
            "URL inválida. Informe o formato exato https://github.com/usuario/repositorio"
        )

    owner = parts[0]
    repo = parts[1][:-4] if parts[1].lower().endswith(".git") else parts[1]

    if owner in (".", "..") or repo in (".", ".."):
        raise ValueError("Identificador de repositório inválido.")
    if not SAFE_SEGMENT_RE.match(owner) or not SAFE_SEGMENT_RE.match(repo):
        raise ValueError("Nome de organização ou repositório contém caracteres inválidos.")

    return owner, repo


def redact_secrets(text: str, active_token: str = "") -> Tuple[str, int]:
    """Scans and redacts secrets/credentials so reports never persist sensitive data."""
    if not text:
        return "", 0
    redacted_count = 0
    sanitized = text
    if active_token and len(active_token) >= 8 and active_token in sanitized:
        sanitized = sanitized.replace(active_token, "[REDACTED_TOKEN]")
        redacted_count += 1
    for pattern in SECRET_PATTERNS:
        matches = pattern.findall(sanitized)
        if matches:
            redacted_count += len(matches)
            sanitized = pattern.sub("[REDACTED_SECRET]", sanitized)
    # Strip ASCII control characters except standard whitespace
    sanitized = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", sanitized)
    return sanitized, redacted_count


def github_get_json(
    path: str,
    access_token: str = "",
) -> Tuple[Optional[Any], Optional[int], Optional[str]]:
    if not path.startswith("/repos/"):
        raise ValueError("Caminho de API GitHub não permitido.")
    verify_github_api_dns_safe()

    url = f"{GITHUB_API_BASE}{path}"
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": f"FocusComunidadeTech-Analyzer/{ANALYZER_VERSION}",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    token = (access_token or os.environ.get("GITHUB_TOKEN", "")).strip()
    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(url, headers=headers, method="GET")
    try:
        with SAFE_OPENER.open(req, timeout=TIMEOUT_SECONDS) as resp:
            raw = resp.read(MAX_TOTAL_BYTES).decode("utf-8", errors="replace")
            return json.loads(raw), resp.status, None
    except urllib.error.HTTPError as err:
        body = ""
        try:
            body = err.read(4096).decode("utf-8", errors="replace")
        except Exception:
            pass
        safe_body, _ = redact_secrets(body, token)
        return None, err.code, safe_body
    except urllib.error.URLError as err:
        safe_reason, _ = redact_secrets(str(err.reason), token)
        return None, 502, safe_reason
    except Exception as err:
        safe_err, _ = redact_secrets(str(err), token)
        return None, 500, safe_err


def fetch_file_text(
    owner: str,
    repo: str,
    file_path: str,
    budget: FetchBudget,
    access_token: str = "",
) -> Optional[str]:
    if not validate_safe_repo_path(file_path):
        return None
    if not budget.can_fetch():
        return None

    low = file_path.lower()
    base = low.rsplit("/", 1)[-1]
    _, ext = posixpath.splitext(base)
    if ext in BINARY_OR_SKIP_EXTENSIONS or ext in SENSITIVE_SECRET_EXTENSIONS:
        return None
    if base in SENSITIVE_SECRET_FILENAMES:
        return None

    encoded_path = "/".join(urllib.parse.quote(seg, safe="") for seg in file_path.split("/"))
    data, status, _ = github_get_json(f"/repos/{owner}/{repo}/contents/{encoded_path}", access_token)
    if status != 200 or not isinstance(data, dict):
        return None
    if data.get("type") != "file":
        return None
    declared_size = int(data.get("size") or 0)
    if declared_size > MAX_FILE_BYTES * 2:
        return None

    content = data.get("content")
    encoding = data.get("encoding")
    if isinstance(content, str) and encoding == "base64":
        try:
            decoded_bytes = base64.b64decode(content)[:MAX_FILE_BYTES]
            budget.record(file_path, len(decoded_bytes))
            return decoded_bytes.decode("utf-8", errors="replace")
        except Exception:
            return None
    return None


# --- Deterministic Parsers (Never Execute Untrusted Code) ---

def parse_requirements_txt(content: str) -> List[str]:
    deps: List[str] = []
    for line in content.splitlines()[:400]:
        cleaned = line.split("#", 1)[0].strip()
        if not cleaned or cleaned.startswith("-"):
            continue
        pkg = re.split(r"[=<>!~;\[\s]", cleaned, maxsplit=1)[0].strip().lower()
        if pkg:
            deps.append(pkg)
    return list(dict.fromkeys(deps))


def parse_pyproject_toml(content: str) -> List[str]:
    deps: List[str] = []
    known = set(PY_FRAMEWORKS) | set(PY_LIBRARIES) | set(PY_TOOLS)
    for match in re.finditer(r'["\']([A-Za-z0-9_.\-]+)(?:\[[^\]]+\])?(?:\s*[=<>!~^][^"\']*)?["\']', content):
        candidate = match.group(1).lower()
        if candidate in known:
            deps.append(candidate)
    for match in re.finditer(r"^([A-Za-z0-9_\-]+)\s*=\s*[\"{]", content, re.MULTILINE):
        candidate = match.group(1).lower()
        if candidate in known:
            deps.append(candidate)
    return list(dict.fromkeys(deps))


def parse_pipfile(content: str) -> List[str]:
    deps: List[str] = []
    known = set(PY_FRAMEWORKS) | set(PY_LIBRARIES) | set(PY_TOOLS)
    for match in re.finditer(r'^([A-Za-z0-9_.\-]+)\s*=', content, re.MULTILINE):
        candidate = match.group(1).lower()
        if candidate in known:
            deps.append(candidate)
    return list(dict.fromkeys(deps))


def parse_java_manifest(content: str) -> Tuple[Set[str], Set[str], Set[str], List[str]]:
    frameworks: Set[str] = set()
    libraries: Set[str] = set()
    tools: Set[str] = set()
    deps: List[str] = []
    low = content.lower()
    if "spring-boot" in low or "org.springframework.boot" in low:
        frameworks.add("Spring Boot")
        deps.append("spring-boot")
    if "postgresql" in low:
        libraries.add("PostgreSQL")
        deps.append("postgresql")
    if "mysql-connector" in low or "com.mysql" in low:
        libraries.add("MySQL")
        deps.append("mysql-connector")
    if "junit" in low:
        tools.add("JUnit")
        deps.append("junit")
    if "owasp" in low and "dependency-check" in low:
        tools.add("OWASP Dependency-Check")
        deps.append("owasp-dependency-check")
    if "burp" in low and ("montoya" in low or "burp-extender-api" in low):
        tools.add("Burp Suite")
        deps.append("burp-extender-api")
    return frameworks, libraries, tools, deps


def parse_composer_json(content: str) -> Tuple[Set[str], Set[str], List[str]]:
    frameworks: Set[str] = set()
    libraries: Set[str] = set()
    deps: List[str] = []
    try:
        parsed = json.loads(content)
    except Exception:
        return frameworks, libraries, deps
    if not isinstance(parsed, dict):
        return frameworks, libraries, deps
    merged: Dict[str, Any] = {}
    if isinstance(parsed.get("require"), dict):
        merged.update(parsed["require"])
    if isinstance(parsed.get("require-dev"), dict):
        merged.update(parsed["require-dev"])
    for dep_name in merged.keys():
        d_low = str(dep_name).lower()
        if d_low != "php" and not d_low.startswith("ext-"):
            deps.append(d_low[:80])
        if d_low in PHP_FRAMEWORKS:
            frameworks.add(PHP_FRAMEWORKS[d_low])
        if "phpunit" in d_low:
            libraries.add("PHPUnit")
    return frameworks, libraries, deps


def parse_notebook_imports(content: str) -> Tuple[Set[str], Set[str]]:
    """Safely inspects Jupyter .ipynb JSON source cells for data library imports without executing code."""
    libraries: Set[str] = set()
    tools: Set[str] = {"Jupyter"}
    try:
        nb = json.loads(content)
    except Exception:
        return libraries, tools
    if not isinstance(nb, dict) or not isinstance(nb.get("cells"), list):
        return libraries, tools
    code_blob_parts: List[str] = []
    for cell in nb["cells"][:60]:
        if isinstance(cell, dict) and cell.get("cell_type") == "code":
            src = cell.get("source", [])
            if isinstance(src, list):
                code_blob_parts.append("".join(str(x) for x in src[:80]))
            elif isinstance(src, str):
                code_blob_parts.append(src[:4000])
    code_blob = "\n".join(code_blob_parts)
    import_map = {
        r"\b(?:import|from)\s+pandas\b": "Pandas",
        r"\b(?:import|from)\s+numpy\b": "NumPy",
        r"\b(?:import|from)\s+sklearn\b": "Scikit-learn",
        r"\b(?:import|from)\s+matplotlib\b": "Matplotlib",
        r"\b(?:import|from)\s+seaborn\b": "Seaborn",
        r"\b(?:import|from)\s+plotly\b": "Plotly",
        r"\b(?:import|from)\s+torch\b": "PyTorch",
        r"\b(?:import|from)\s+tensorflow\b": "TensorFlow",
        r"\b(?:import|from)\s+sqlalchemy\b": "SQLAlchemy",
        r"\b(?:import|from)\s+psycopg2?\b": "PostgreSQL",
        r"\b(?:import|from)\s+pymysql\b": "MySQL",
    }
    for pattern, label in import_map.items():
        if re.search(pattern, code_blob):
            libraries.add(label)
    return libraries, tools


def inspect_operational_file_for_tools(
    file_path: str,
    content: str,
) -> Tuple[Set[str], Set[str], Set[str], List[str]]:
    """
    Inspects concrete operational files (docker-compose, CI workflows, Makefiles, shell scripts,
    security configs) for database, infrastructure, and cybersecurity tool usage.
    NEVER runs on README or Markdown docs.
    """
    tools: Set[str] = set()
    libraries: Set[str] = set()
    infrastructure: Set[str] = set()
    evidences: List[str] = []
    low = content.lower()
    base = file_path.lower().rsplit("/", 1)[-1]

    # Databases in docker-compose / infra
    if re.search(r"(?i)\b(?:image:\s*postgres|postgresql://|postgres:\d)", content):
        libraries.add("PostgreSQL")
        evidences.append(f"Serviço PostgreSQL configurado em {file_path}.")
    if re.search(r"(?i)\b(?:image:\s*(?:mysql|mariadb)|mysql://|mysql:\d)", content):
        libraries.add("MySQL")
        evidences.append(f"Serviço MySQL/MariaDB configurado em {file_path}.")
    if re.search(r"(?i)\bimage:\s*redis", content):
        libraries.add("Redis")

    # Cybersecurity concrete invocations/configs (never README!)
    if re.search(r"(?m)(?:^|\s|&&|\|)nmap\s+-", content) or "python-nmap" in low:
        tools.add("Nmap")
        evidences.append(f"Execução/automação de Nmap identificada em {file_path}.")
    if re.search(r"(?i)\b(?:tshark|wireshark|pyshark)\b", content) and not base.endswith(".md"):
        tools.add("Wireshark")
        evidences.append(f"Integração Wireshark/TShark detectada em {file_path}.")
    if (
        "wazuh/wazuh" in low
        or "wazuh-manager" in low
        or "wazuh-agent" in low
        or ("wazuh" in low and (base.startswith("docker-compose") or base in ("ossec.conf", "local_rules.xml", "local_decoder.xml") or "wazuh" in file_path.lower()))
    ):
        tools.add("Wazuh")
        evidences.append(f"Configuração Wazuh SIEM/XDR identificada em {file_path}.")
    if ("splunk/splunk" in low or "splunkd" in low or base in ("props.conf", "transforms.conf", "savedsearches.conf", "inputs.conf")):
        tools.add("Splunk")
        evidences.append(f"Configuração Splunk identificada em {file_path}.")
    if any(k in low for k in ("zaproxy", "owasp/zap2docker", "zap-baseline.py", "zap-full-scan.py", "ghcr.io/zaproxy")):
        tools.add("OWASP ZAP")
        evidences.append(f"Pipeline/container OWASP ZAP configurado em {file_path}.")
    if "iburpextender" in low or "montoyaapi" in low or ("burp" in base and base.endswith(".json")):
        tools.add("Burp Suite")
        evidences.append(f"Extensão/configuração Burp Suite identificada em {file_path}.")
    if re.search(r"(?i)\bsemgrep\b", content):
        tools.add("Semgrep")
        evidences.append(f"Análise estática Semgrep configurada em {file_path}.")
    if re.search(r"(?i)\btrivy\b", content):
        tools.add("Trivy")
        evidences.append(f"Varredura de vulnerabilidades Trivy configurada em {file_path}.")
    if re.search(r"(?i)\bbandit\b", content):
        tools.add("Bandit")
        evidences.append(f"Análise de segurança Bandit configurada em {file_path}.")
    if re.search(r"(?i)\bgitleaks\b", content):
        tools.add("Gitleaks")
        evidences.append(f"Detecção de segredos Gitleaks configurada em {file_path}.")
    if re.search(r"(?i)\bsnyk\b", content):
        tools.add("Snyk")
        evidences.append(f"Verificação de dependências Snyk configurada em {file_path}.")
    if re.search(r"(?i)\bnuclei\b", content) and ("-t " in low or "templates" in low or "projectdiscovery" in low):
        tools.add("Nuclei")
        evidences.append(f"Templates/scan Nuclei identificados em {file_path}.")
    if re.search(r"(?i)\bsuricata\b", content):
        tools.add("Suricata")
        evidences.append(f"Regras/configuração Suricata IDS detectadas em {file_path}.")
    if re.search(r"(?i)\bsnort\b", content) and ("alert " in low or "snort.conf" in low):
        tools.add("Snort")
        evidences.append(f"Regras/configuração Snort IDS detectadas em {file_path}.")

    return tools, libraries, infrastructure, evidences


def inspect_readme(content: Optional[str], active_token: str = "") -> Tuple[bool, int, List[str], int, List[str]]:
    """
    Inspects README structure & redacts secrets.
    Also detects unverified tool mentions strictly for flagging human review (NEVER credited as detected).
    """
    if not content:
        return False, 0, [], 0, []
    sanitized, redacted_count = redact_secrets(content, active_token)
    headings = re.findall(r"^#{1,3}\s+(.+)$", sanitized, re.MULTILINE)
    normalized_sections: List[str] = []
    for h in headings[:20]:
        clean = re.sub(r"[`*_#]", "", h).strip()
        if clean:
            normalized_sections.append(clean[:80])

    readme_mentions: List[str] = []
    low = sanitized.lower()
    for tool_name in sorted(STRICT_EVIDENCE_ONLY_TOOLS):
        if re.search(rf"\b{re.escape(tool_name.lower())}\b", low):
            readme_mentions.append(tool_name)

    return True, len(content), normalized_sections, redacted_count, readme_mentions


def evaluate_project_requirements(
    requirements: List[str],
    detected_techs: List[str],
    demonstrated_skills: List[str],
    config_files: List[str],
    readme_present: bool,
    readme_length: int,
    has_tests: bool,
    has_ci_cd: bool,
    has_docker: bool,
    has_env_example: bool,
    has_modular_src: bool,
) -> Tuple[List[str], List[str]]:
    """Deterministically checks project requirements against concrete static repository evidence."""
    met: List[str] = []
    missing: List[str] = []
    lower_techs = {t.lower() for t in detected_techs}
    lower_skills = " ".join(s.lower() for s in demonstrated_skills)
    lower_configs = {c.lower().rsplit("/", 1)[-1] for c in config_files}

    for req in requirements[:20]:
        clean = str(req).strip()[:220]
        if not clean:
            continue
        low = clean.lower()
        satisfied = False

        if any(k in low for k in ("readme", "documenta", "guia")):
            satisfied = readme_present and readme_length >= 200
        elif any(k in low for k in ("teste", "test", "pytest", "vitest", "jest")):
            satisfied = has_tests
        elif any(k in low for k in ("docker", "container", "dockerfile", "compose")):
            satisfied = has_docker
        elif any(k in low for k in ("ci/cd", "workflow", "github actions", "pipeline")):
            satisfied = has_ci_cd
        elif any(k in low for k in (".env", "variáve", "variave", "segredo", "secret")):
            satisfied = has_env_example
        elif any(k in low for k in ("requirements.txt", "pyproject.toml", "package.json", "tsconfig", "pom.xml", "composer.json")):
            satisfied = any(
                cfg in lower_configs
                for cfg in ("requirements.txt", "pyproject.toml", "package.json", "tsconfig.json", "pom.xml", "composer.json")
            )
        elif any(k in low for k in ("modular", "arquitetura", "camada", "componentes")):
            satisfied = has_modular_src
        elif any(k in low for k in ("typescript", "tipagem")):
            satisfied = "typescript" in lower_techs
        elif any(k in low for k in ("terraform", "kubernetes", "iac")):
            satisfied = "terraform" in lower_techs or "kubernetes" in lower_techs
        elif any(k in low for k in ("zod", "pydantic", "valida", "schema")):
            satisfied = "zod" in lower_techs or "pydantic" in lower_techs
        elif any(k in low for k in ("api", "rest", "endpoint", "auth", "rbac", "header", "cors")):
            satisfied = "engenharia de apis" in lower_skills or "segurança" in lower_skills or len(detected_techs) >= 3
        else:
            satisfied = any(tech in low for tech in lower_techs if len(tech) >= 3)

        if satisfied:
            met.append(clean)
        else:
            missing.append(clean)

    return met[:20], missing[:20]


def classify_technologies_by_area(detected_techs: List[str]) -> Dict[str, List[str]]:
    frontend: List[str] = []
    backend: List[str] = []
    data_analytics: List[str] = []
    cybersecurity: List[str] = []

    for tech in detected_techs:
        if tech in FRONTEND_TECH_SET and tech not in frontend:
            frontend.append(tech)
        if tech in BACKEND_TECH_SET and tech not in backend:
            backend.append(tech)
        if tech in DATA_ANALYTICS_TECH_SET and tech not in data_analytics:
            data_analytics.append(tech)
        if tech in CYBERSECURITY_TECH_SET and tech not in cybersecurity:
            cybersecurity.append(tech)

    return {
        "frontend": frontend[:20],
        "backend": backend[:20],
        "dataAnalytics": data_analytics[:20],
        "cybersecurity": cybersecurity[:20],
    }


def analyze_repository(
    github_url: str,
    project_title: str = "",
    project_requirements: Optional[List[str]] = None,
    declared_technologies: Optional[List[str]] = None,
    access_token: str = "",
) -> Dict[str, Any]:
    owner, repo = parse_github_url(github_url)
    effective_token = (access_token or os.environ.get("GITHUB_TOKEN", "")).strip()

    repo_meta, status, err_body = github_get_json(f"/repos/{owner}/{repo}", effective_token)
    if status == 401:
        raise RuntimeError(
            "Token de acesso do GitHub inválido ou expirado para este repositório."
        )
    if status == 404:
        raise RuntimeError(
            "Repositório não encontrado ou privado no GitHub. Para repositórios privados, forneça um token autorizado."
        )
    if status == 403:
        raise RuntimeError(
            "Limite de requisições da GitHub API atingido ou acesso negado. Configure GITHUB_TOKEN ou tente novamente em breve."
        )
    if status != 200 or not isinstance(repo_meta, dict):
        raise RuntimeError(f"Não foi possível consultar a GitHub API (HTTP {status}). {err_body or ''}".strip())

    default_branch = str(repo_meta.get("default_branch") or "main")
    full_name = str(repo_meta.get("full_name") or f"{owner}/{repo}")
    html_url = str(repo_meta.get("html_url") or f"https://github.com/{full_name}")
    is_private_repo = bool(repo_meta.get("private", False))

    budget = FetchBudget(max_files=MAX_FETCHED_FILES, max_total_bytes=MAX_TOTAL_BYTES)
    secrets_redacted_count = 0

    # 1. Languages via GitHub API
    langs_data, langs_status, _ = github_get_json(f"/repos/{owner}/{repo}/languages", effective_token)
    languages: List[str] = []
    if langs_status == 200 and isinstance(langs_data, dict):
        sorted_langs = sorted(langs_data.items(), key=lambda kv: kv[1], reverse=True)
        for lang_name, _ in sorted_langs[:20]:
            norm = "Jupyter" if str(lang_name) == "Jupyter Notebook" else str(lang_name)
            if norm not in languages:
                languages.append(norm)

    # 2. Recursive Tree (bounded to MAX_TREE_FILES)
    tree_data, tree_status, _ = github_get_json(
        f"/repos/{owner}/{repo}/git/trees/{urllib.parse.quote(default_branch, safe='')}?recursive=1",
        effective_token,
    )
    file_paths: List[str] = []
    tree_truncated = False
    if tree_status == 200 and isinstance(tree_data, dict) and isinstance(tree_data.get("tree"), list):
        tree_truncated = bool(tree_data.get("truncated", False))
        for item in tree_data["tree"][:MAX_TREE_FILES]:
            if isinstance(item, dict) and item.get("type") == "blob" and isinstance(item.get("path"), str):
                candidate_path = item["path"]
                if validate_safe_repo_path(candidate_path):
                    file_paths.append(candidate_path)

    frameworks: Set[str] = set()
    libraries: Set[str] = set()
    tools: Set[str] = set()
    infrastructure: Set[str] = set()
    config_files: List[str] = []
    dependencies: List[str] = []
    evidence_summary: List[str] = []
    human_review_points: List[str] = []

    has_tests = False
    has_ci_cd = False
    has_docker = False
    has_iac = False
    has_notebooks = False
    has_powerbi = False
    has_security_rules = False
    has_env_example = False
    has_modular_src = False
    has_api_structure = False
    has_sql_files = False
    sensitive_files_found: List[str] = []
    suspicious_binaries_found: List[str] = []

    readme_path: Optional[str] = None
    package_json_paths: List[str] = []
    requirements_paths: List[str] = []
    pyproject_paths: List[str] = []
    pipfile_paths: List[str] = []
    java_manifest_paths: List[str] = []
    composer_paths: List[str] = []
    notebook_paths: List[str] = []
    operational_paths: List[str] = []

    for path in file_paths:
        lower = path.lower()
        base = lower.rsplit("/", 1)[-1]
        _, ext = posixpath.splitext(base)

        if base in SENSITIVE_SECRET_FILENAMES or ext in SENSITIVE_SECRET_EXTENSIONS:
            if len(sensitive_files_found) < 5:
                sensitive_files_found.append(path)
            continue

        if ext in SUSPICIOUS_EXECUTABLE_EXTENSIONS:
            if len(suspicious_binaries_found) < 5:
                suspicious_binaries_found.append(path)
            continue

        if base in CONFIG_SIGNATURES and len(config_files) < 30:
            config_files.append(path)

        if base in ("readme.md", "readme.rst", "readme.txt"):
            if readme_path is None or path.count("/") < readme_path.count("/"):
                readme_path = path

        if base == "package.json" and "node_modules/" not in lower:
            package_json_paths.append(path)
        if base == "requirements.txt":
            requirements_paths.append(path)
        if base == "pyproject.toml":
            pyproject_paths.append(path)
        if base == "pipfile":
            pipfile_paths.append(path)
        if base in ("pom.xml", "build.gradle", "build.gradle.kts"):
            java_manifest_paths.append(path)
        if base == "composer.json":
            composer_paths.append(path)
        if ext == ".ipynb":
            notebook_paths.append(path)

        # Structural evidence signals (never README)
        if (
            ".test." in base
            or ".spec." in base
            or base.startswith("test_")
            or base.endswith("_test.go")
            or "/tests/" in f"/{lower}"
            or "/__tests__/" in f"/{lower}"
        ):
            has_tests = True

        if lower.startswith(".github/workflows/") and ext in (".yml", ".yaml"):
            has_ci_cd = True
            infrastructure.add("GitHub Actions")
            if len(operational_paths) < 8:
                operational_paths.append(path)

        if base == "dockerfile" or base.startswith("dockerfile.") or base in ("docker-compose.yml", "docker-compose.yaml"):
            has_docker = True
            infrastructure.add("Docker")
            if "compose" in base:
                infrastructure.add("Docker Compose")
            if len(operational_paths) < 8:
                operational_paths.append(path)

        if base == "makefile" or ext == ".sh":
            if len(operational_paths) < 8:
                operational_paths.append(path)

        if ext in (".tf", ".tfvars"):
            has_iac = True
            infrastructure.add("Terraform")

        if "/k8s/" in f"/{lower}" or "/kubernetes/" in f"/{lower}" or base in ("helmfile.yaml", "chart.yaml"):
            has_iac = True
            infrastructure.add("Kubernetes")

        if base in ("firebase.json", "firestore.rules"):
            infrastructure.add("Firebase")
            if base == "firestore.rules":
                has_security_rules = True

        if base == "vercel.json":
            infrastructure.add("Vercel")
        if base == "nginx.conf":
            infrastructure.add("Nginx")
        if base == ".env.example":
            has_env_example = True

        # Front-end config files
        if base == "angular.json":
            frameworks.add("Angular")
        if base in ("next.config.js", "next.config.mjs", "next.config.ts"):
            frameworks.add("Next.js")
        if base in ("vue.config.js", "nuxt.config.js", "nuxt.config.ts") or ext == ".vue":
            frameworks.add("Vue")
        if base.startswith("tailwind.config."):
            libraries.add("Tailwind CSS")
        if base == "tsconfig.json":
            tools.add("TypeScript")

        # Back-end structural files
        if base == "manage.py":
            frameworks.add("Django")
        if base == "go.mod":
            tools.add("Go Modules")
        if base == "cargo.toml":
            tools.add("Cargo")

        # Data & Analytics concrete artifacts
        if ext == ".ipynb":
            has_notebooks = True
            tools.add("Jupyter")
        if ext == ".sql" or (
            ext not in (".md", ".mdx", ".rst", ".txt")
            and ("/migrations/" in f"/{lower}" or "/drizzle/" in f"/{lower}" or "/prisma/" in f"/{lower}")
        ):
            has_sql_files = True
            if "SQL" not in languages:
                languages.append("SQL")
        if ext in (".pbix", ".pbit", ".pbip", ".tmdl", ".bim") or base in ("definition.pbir", "model.bim"):
            has_powerbi = True
            tools.add("Power BI")
            budget.analyzed_files.append(path) if path not in budget.analyzed_files and len(budget.analyzed_files) < 40 else None

        # Cybersecurity concrete artifacts (strictly non-README)
        if ext in (".nse", ".gnmap", ".nmap") or (base.startswith("nmap") and ext == ".xml"):
            tools.add("Nmap")
            if path not in budget.analyzed_files and len(budget.analyzed_files) < 40:
                budget.analyzed_files.append(path)
        if ext in (".pcap", ".pcapng", ".cap"):
            tools.add("Wireshark")
            if path not in budget.analyzed_files and len(budget.analyzed_files) < 40:
                budget.analyzed_files.append(path)
        if base in ("props.conf", "transforms.conf", "savedsearches.conf", "inputs.conf") or ext == ".spl":
            tools.add("Splunk")
            if len(operational_paths) < 8 and ext != ".spl":
                operational_paths.append(path)
        if base in ("ossec.conf", "local_rules.xml", "local_decoder.xml") or "/wazuh/" in f"/{lower}":
            tools.add("Wazuh")
            if len(operational_paths) < 8 and ext in (".conf", ".xml", ".yml", ".yaml"):
                operational_paths.append(path)
        if "/.zap/" in f"/{lower}" or base == "zap.yaml" or base == "zap.yml":
            tools.add("OWASP ZAP")
        if ext == ".bapp" or (base.startswith("burp") and ext in (".json", ".xml")):
            tools.add("Burp Suite")
        if base in (".semgrep.yml", ".semgrep.yaml"):
            tools.add("Semgrep")
        if base == ".gitleaks.toml":
            tools.add("Gitleaks")
        if base in ("trivy.yaml", "trivy.yml", ".trivyignore"):
            tools.add("Trivy")
        if base == "suricata.yaml" or ext == ".rules" and "suricata" in lower:
            tools.add("Suricata")
        if base == "snort.conf" or (ext == ".rules" and "snort" in lower):
            tools.add("Snort")

        if lower.startswith("src/") and path.count("/") >= 2:
            has_modular_src = True
        if any(seg in f"/{lower}/" for seg in ("/api/", "/routes/", "/controllers/", "/services/", "/server/")):
            has_api_structure = True

    # Prioritize root-level manifests and configs before nested examples/subpackages
    package_json_paths = sorted(package_json_paths, key=lambda p: (p.count("/"), p))[:2]
    requirements_paths = sorted(requirements_paths, key=lambda p: (p.count("/"), p))[:2]
    pyproject_paths = sorted(pyproject_paths, key=lambda p: (p.count("/"), p))[:2]
    pipfile_paths = sorted(pipfile_paths, key=lambda p: (p.count("/"), p))[:1]
    java_manifest_paths = sorted(java_manifest_paths, key=lambda p: (p.count("/"), p))[:2]
    composer_paths = sorted(composer_paths, key=lambda p: (p.count("/"), p))[:1]
    notebook_paths = sorted(notebook_paths, key=lambda p: (p.count("/"), p))[:3]
    operational_paths = sorted(dict.fromkeys(operational_paths), key=lambda p: (p.count("/"), p))[:8]

    # 3. Inspect package.json
    for pkg_path in package_json_paths:
        raw_pkg = fetch_file_text(owner, repo, pkg_path, budget, effective_token)
        if not raw_pkg:
            continue
        _, sec_hits = redact_secrets(raw_pkg, effective_token)
        secrets_redacted_count += sec_hits
        try:
            pkg_json = json.loads(raw_pkg)
        except Exception:
            continue
        if not isinstance(pkg_json, dict):
            continue
        all_deps: Dict[str, Any] = {}
        if isinstance(pkg_json.get("dependencies"), dict):
            all_deps.update(pkg_json["dependencies"])
        if isinstance(pkg_json.get("devDependencies"), dict):
            all_deps.update(pkg_json["devDependencies"])
        for dep_name in all_deps.keys():
            clean_dep = str(dep_name)[:80]
            if len(dependencies) < 40 and clean_dep not in dependencies:
                dependencies.append(clean_dep)
            dep_l = clean_dep.lower()
            if dep_l in NPM_FRAMEWORKS:
                frameworks.add(NPM_FRAMEWORKS[dep_l])
            if dep_l in NPM_LIBRARIES:
                libraries.add(NPM_LIBRARIES[dep_l])
            if dep_l in NPM_TOOLS:
                tools.add(NPM_TOOLS[dep_l])
        if all_deps:
            infrastructure.add("Node.js")

    # 4. Inspect Python manifests
    py_deps_all: List[str] = []
    for req_path in requirements_paths:
        raw_req = fetch_file_text(owner, repo, req_path, budget, effective_token)
        if raw_req:
            _, sec_hits = redact_secrets(raw_req, effective_token)
            secrets_redacted_count += sec_hits
            py_deps_all.extend(parse_requirements_txt(raw_req))
    for pp_path in pyproject_paths:
        raw_pp = fetch_file_text(owner, repo, pp_path, budget, effective_token)
        if raw_pp:
            _, sec_hits = redact_secrets(raw_pp, effective_token)
            secrets_redacted_count += sec_hits
            py_deps_all.extend(parse_pyproject_toml(raw_pp))
    for pf_path in pipfile_paths:
        raw_pf = fetch_file_text(owner, repo, pf_path, budget, effective_token)
        if raw_pf:
            py_deps_all.extend(parse_pipfile(raw_pf))

    for dep in py_deps_all:
        if len(dependencies) < 40 and dep not in dependencies:
            dependencies.append(dep[:80])
        if dep in PY_FRAMEWORKS:
            frameworks.add(PY_FRAMEWORKS[dep])
        if dep in PY_LIBRARIES:
            mapped = PY_LIBRARIES[dep]
            if mapped in CYBERSECURITY_TECH_SET and mapped not in ("Cryptography", "Scapy"):
                tools.add(mapped)
            else:
                libraries.add(mapped)
        if dep in PY_TOOLS:
            tools.add(PY_TOOLS[dep])

    # 5. Inspect Java (Maven / Gradle) & PHP (Composer) manifests
    for j_path in java_manifest_paths:
        raw_java = fetch_file_text(owner, repo, j_path, budget, effective_token)
        if raw_java:
            j_fw, j_lib, j_tools, j_deps = parse_java_manifest(raw_java)
            frameworks.update(j_fw)
            libraries.update(j_lib)
            tools.update(j_tools)
            for d in j_deps:
                if len(dependencies) < 40 and d not in dependencies:
                    dependencies.append(d)

    for c_path in composer_paths:
        raw_comp = fetch_file_text(owner, repo, c_path, budget, effective_token)
        if raw_comp:
            c_fw, c_lib, c_deps = parse_composer_json(raw_comp)
            frameworks.update(c_fw)
            libraries.update(c_lib)
            for d in c_deps:
                if len(dependencies) < 40 and d not in dependencies:
                    dependencies.append(d)

    # 6. Inspect Jupyter Notebooks safely (JSON only, no code execution)
    for nb_path in notebook_paths:
        raw_nb = fetch_file_text(owner, repo, nb_path, budget, effective_token)
        if raw_nb:
            nb_libs, nb_tools = parse_notebook_imports(raw_nb)
            libraries.update(nb_libs)
            tools.update(nb_tools)

    # 7. Inspect Operational Files (CI workflows, Docker Compose, Makefiles, Security Configs)
    for op_path in operational_paths:
        raw_op = fetch_file_text(owner, repo, op_path, budget, effective_token)
        if raw_op:
            sanitized_op, sec_hits = redact_secrets(raw_op, effective_token)
            secrets_redacted_count += sec_hits
            op_tools, op_libs, op_infra, op_evs = inspect_operational_file_for_tools(op_path, sanitized_op)
            tools.update(op_tools)
            libraries.update(op_libs)
            infrastructure.update(op_infra)
            for ev in op_evs:
                if ev not in evidence_summary and len(evidence_summary) < 25:
                    evidence_summary.append(ev)

    # 8. Inspect README.md (for documentation quality & secret redaction — NEVER for crediting tools!)
    readme_text = fetch_file_text(owner, repo, readme_path, budget, effective_token) if readme_path else None
    readme_present, readme_length, readme_sections, readme_redactions, readme_tool_mentions = inspect_readme(
        readme_text, effective_token
    )
    secrets_redacted_count += readme_redactions

    # 9. Aggregate Detected Technologies (strictly from concrete evidence)
    detected_techs: List[str] = []
    for group in (languages, sorted(frameworks), sorted(libraries), sorted(tools), sorted(infrastructure)):
        for item in group:
            if item not in detected_techs and len(detected_techs) < 40:
                detected_techs.append(item)

    areas = classify_technologies_by_area(detected_techs)

    # 10. Derive Demonstrated Skills strictly from concrete static evidence
    demonstrated_skills: List[str] = []

    if readme_present and readme_length >= 300 and len(readme_sections) >= 2:
        demonstrated_skills.append("Documentação Técnica Estruturada")
        evidence_summary.append(
            f"README identificado ({readme_length} caracteres, {len(readme_sections)} seções estruturadas)."
        )
    elif readme_present:
        evidence_summary.append(
            f"README básico presente ({readme_length} caracteres) — pode ser expandido com arquitetura e uso."
        )
        human_review_points.append(
            "README curto ou com poucas seções: validar manualmente instruções de instalação e arquitetura."
        )
    else:
        evidence_summary.append("Nenhum arquivo README encontrado na raiz do repositório.")
        human_review_points.append(
            "Repositório sem README: revisar manualmente o propósito do projeto e como executá-lo."
        )

    if has_tests:
        demonstrated_skills.append("Testes Automatizados e Garantia de Qualidade")
        evidence_summary.append("Arquivos de teste unitário/integração detectados na estrutura do projeto.")
    else:
        human_review_points.append(
            "Nenhum arquivo de teste automatizado detectado: verificar cobertura funcional manualmente."
        )

    if has_docker:
        demonstrated_skills.append("Containerização e Empacotamento de Serviços")
        evidence_summary.append("Configuração Docker (Dockerfile/Compose) encontrada no repositório.")

    if has_ci_cd:
        demonstrated_skills.append("Integração e Entrega Contínua (CI/CD)")
        evidence_summary.append("Workflows automatizados detectados em .github/workflows.")

    if has_iac:
        demonstrated_skills.append("Infraestrutura como Código (IaC)")
        evidence_summary.append("Manifestos Terraform ou Kubernetes identificados no código.")

    if "TypeScript" in languages or "TypeScript" in tools:
        if "tsconfig.json" in [c.lower().rsplit("/", 1)[-1] for c in config_files]:
            demonstrated_skills.append("Tipagem Estática com TypeScript")
            evidence_summary.append("Configuração tsconfig.json ativa com código TypeScript.")

    if has_modular_src:
        demonstrated_skills.append("Arquitetura Modular de Código")
        evidence_summary.append("Separação em módulos e subdiretórios sob src/.")

    if has_api_structure and any(
        fw in frameworks for fw in ("Express", "NestJS", "Fastify", "FastAPI", "Django", "Flask", "Spring Boot", "Laravel", "Next.js")
    ):
        demonstrated_skills.append("Engenharia de APIs e Back-end")
        evidence_summary.append("Estrutura de rotas/serviços acompanhada de framework back-end no manifesto.")

    if any(fw in frameworks for fw in ("React", "Next.js", "Vue", "Angular", "Svelte", "Astro")):
        demonstrated_skills.append("Desenvolvimento de Interfaces Web Modernas")
        evidence_summary.append("Framework front-end configurado no manifesto do repositório.")

    if has_notebooks or has_powerbi or any(lib in libraries for lib in ("Pandas", "NumPy", "Scikit-learn", "PyTorch", "TensorFlow")):
        demonstrated_skills.append("Análise de Dados e Modelagem Computacional")
        evidence_summary.append("Notebooks, artefatos BI ou bibliotecas analíticas (Pandas/NumPy/ML) presentes no repositório.")

    if has_powerbi:
        evidence_summary.append("Artefato Power BI (.pbix/.pbit/.pbip/.tmdl) encontrado na árvore do projeto.")
        human_review_points.append(
            "Artefato Power BI detectado: avaliar manualmente modelagem DAX, visualizações e storytelling dos dados."
        )

    if has_sql_files or any(lib in libraries for lib in ("Prisma", "Drizzle ORM", "SQLAlchemy", "PostgreSQL", "MySQL")):
        demonstrated_skills.append("Modelagem e Persistência de Dados")
        evidence_summary.append("ORM, driver SQL (PostgreSQL/MySQL) ou arquivos .sql identificados.")

    if areas["cybersecurity"] or has_security_rules or has_env_example:
        demonstrated_skills.append("Práticas de Segurança e Análise Defensiva")
        evidence_summary.append("Evidências concretas de ferramentas/regras de segurança ou proteção de ambiente detectadas.")

    # 11. README-only mentions vs concrete evidence guard
    detected_lower = {t.lower() for t in detected_techs}
    for mentioned in readme_tool_mentions:
        if mentioned.lower() not in detected_lower:
            human_review_points.append(
                f"{mentioned} foi citado apenas no README sem artefatos/configurações no código — não contabilizado automaticamente; requer validação humana."
            )

    clean_declared = [
        str(item).strip()[:60]
        for item in (declared_technologies or [])
        if str(item).strip()
    ][:20]

    for dec in clean_declared:
        if dec.lower() not in detected_lower and len(human_review_points) < 20:
            human_review_points.append(
                f"Tecnologia declarada pelo membro sem evidência estática direta: {dec} — validar durante a revisão."
            )

    # 12. Security & Hygiene Human Review Notices (never storing raw secrets)
    if sensitive_files_found:
        human_review_points.append(
            f"Atenção de segurança: arquivos potencialmente sensíveis no repositório ({', '.join(sensitive_files_found[:3])}) foram ignorados na leitura e requerem revisão."
        )
    if secrets_redacted_count > 0:
        human_review_points.append(
            f"Padrões compatíveis com segredos/chaves ({secrets_redacted_count} ocorrência(s)) foram detectados e removidos do relatório por segurança."
        )
    if suspicious_binaries_found:
        human_review_points.append(
            f"Arquivos executáveis/binários não confiáveis ignorados ({', '.join(suspicious_binaries_found[:3])}) — nenhum código foi executado."
        )
    if tree_truncated or budget.budget_exceeded:
        human_review_points.append(
            "Repositório extenso atingiu o limite seguro de leitura estática — revisar manualmente diretórios adicionais."
        )

    # Always include core architectural review note if list is still short
    if len(human_review_points) < 2:
        human_review_points.append(
            "Qualidade da regra de negócio, legibilidade do código e aderência funcional devem ser confirmadas na revisão humana."
        )

    # 13. Evaluate project requirements
    req_met, req_missing = evaluate_project_requirements(
        requirements=project_requirements or [],
        detected_techs=detected_techs,
        demonstrated_skills=demonstrated_skills,
        config_files=config_files,
        readme_present=readme_present,
        readme_length=readme_length,
        has_tests=has_tests,
        has_ci_cd=has_ci_cd,
        has_docker=has_docker,
        has_env_example=has_env_example,
        has_modular_src=has_modular_src,
    )

    # 14. Determine Processing Status: completed vs requires_review
    needs_review_signals = (
        len(req_missing) > 0
        or secrets_redacted_count > 0
        or len(sensitive_files_found) > 0
        or len(suspicious_binaries_found) > 0
        or len(file_paths) == 0
        or any("apenas no README" in p for p in human_review_points)
    )
    analysis_status = "requires_review" if needs_review_signals else "completed"

    # Final safety pass: ensure zero secrets leak into any returned text list
    safe_evidence: List[str] = []
    for item in evidence_summary[:25]:
        s, c = redact_secrets(item, effective_token)
        secrets_redacted_count += c
        safe_evidence.append(s[:260])

    safe_human_points: List[str] = []
    for item in human_review_points[:20]:
        s, c = redact_secrets(item, effective_token)
        secrets_redacted_count += c
        safe_human_points.append(s[:260])

    return {
        "projectTitle": (project_title or full_name).strip()[:120],
        "repositoryFullName": full_name[:160],
        "repositoryUrl": html_url[:300],
        "defaultBranch": default_branch[:80],
        "isPrivateRepo": is_private_repo,
        "analyzerVersion": ANALYZER_VERSION,
        "languages": languages[:20],
        "frameworks": sorted(frameworks)[:20],
        "libraries": sorted(libraries)[:30],
        "tools": sorted(tools)[:20],
        "infrastructure": sorted(infrastructure)[:20],
        "frontendTechnologies": areas["frontend"],
        "backendTechnologies": areas["backend"],
        "dataAnalyticsTechnologies": areas["dataAnalytics"],
        "cybersecurityTechnologies": areas["cybersecurity"],
        "configFiles": config_files[:30],
        "analyzedFiles": budget.analyzed_files[:40],
        "dependencies": dependencies[:40],
        "readmePresent": readme_present,
        "readmeLength": readme_length,
        "readmeSections": readme_sections[:20],
        "detectedTechnologies": detected_techs[:40],
        "demonstratedSkills": demonstrated_skills[:30],
        "evidenceSummary": safe_evidence,
        "requirementsMet": req_met,
        "requirementsMissing": req_missing,
        "humanReviewPoints": safe_human_points,
        "declaredTechnologies": clean_declared,
        "analysisStatus": analysis_status,
        "secretsRedactedCount": min(1000, secrets_redacted_count),
        "filesScanned": len(file_paths),
        "codeExecuted": False,
    }


def main() -> int:
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Informe a URL do repositório GitHub como argumento."}))
        return 1

    project_title = ""
    project_requirements: List[str] = []
    declared_technologies: List[str] = []
    access_token = ""

    if len(sys.argv) >= 3 and sys.argv[2] == "--context-stdin":
        try:
            raw_stdin = sys.stdin.read(200_000)
            if raw_stdin.strip():
                ctx = json.loads(raw_stdin)
                if isinstance(ctx, dict):
                    if isinstance(ctx.get("projectTitle"), str):
                        project_title = ctx["projectTitle"][:120]
                    if isinstance(ctx.get("projectRequirements"), list):
                        project_requirements = [str(x) for x in ctx["projectRequirements"][:20]]
                    if isinstance(ctx.get("declaredTechnologies"), list):
                        declared_technologies = [str(x) for x in ctx["declaredTechnologies"][:20]]
                    if isinstance(ctx.get("githubAccessToken"), str):
                        access_token = ctx["githubAccessToken"].strip()[:255]
        except Exception:
            pass

    try:
        result = analyze_repository(
            sys.argv[1],
            project_title=project_title,
            project_requirements=project_requirements,
            declared_technologies=declared_technologies,
            access_token=access_token,
        )
        print(json.dumps(result, ensure_ascii=False))
        return 0
    except ValueError as err:
        safe_msg, _ = redact_secrets(str(err), access_token)
        print(json.dumps({"error": safe_msg, "code": "INVALID_URL"}, ensure_ascii=False))
        return 2
    except RuntimeError as err:
        safe_msg, _ = redact_secrets(str(err), access_token)
        print(json.dumps({"error": safe_msg, "code": "GITHUB_API_ERROR"}, ensure_ascii=False))
        return 3
    except Exception as err:
        safe_msg, _ = redact_secrets(str(err), access_token)
        print(json.dumps({"error": f"Erro interno na análise estática: {safe_msg}", "code": "INTERNAL_ERROR"}, ensure_ascii=False))
        return 4


if __name__ == "__main__":
    sys.exit(main())
