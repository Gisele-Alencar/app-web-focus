# Modelo de Ameaças (Threat Model) — Focus Comunidade Tech

Metodologia: **STRIDE** aplicada aos pontos de entrada, fronteiras de confiança e fluxos de dados sensíveis da aplicação.

## 1. Ativos Críticos
1. **Credenciais e Sessões Firebase**: Tokens JWT de autenticação e contas de administradores verificados.
2. **Integridade do Sistema de Gamificação**: XP, níveis, badges, `xp_history`, `user_achievements` e `user_skills` (`demonstrated`).
3. **Dados Pessoais (PII)**: Endereços de e-mail em `/users/{uid}` e perfis marcados como privados.
4. **Integridade do Tech Analyzer**: Isolamento do servidor contra SSRF, execução remota de código (RCE) e vazamento de `GITHUB_TOKEN` ou segredos presentes em repositórios analisados.
5. **Trilha de Auditoria**: Documentos em `/auditLogs` e feed de eventos de segurança do servidor.

## 2. Fronteiras de Confiança e Pontos de Entrada
- **B1 (Navegador → Express API `/api/*`)**: Entradas HTTP/JSON não confiáveis (`githubUrl`, `githubAccessToken`, `identifier`, payloads de avaliação).
- **B2 (Navegador → Cloud Firestore)**: Leituras e escritas diretas autenticadas pelo Firebase Web SDK, integralmente mediadas pelas Firestore Security Rules.
- **B3 (Express API → Subprocesso Python → GitHub REST API)**: Fluxo de saída de rede com potencial de SSRF, redirecionamento malicioso e exaustão de recursos por repositórios gigantes ou maliciosos.

## 3. Análise STRIDE e Mitigações

| Categoria STRIDE | Ameaça Identificada | Superfície | Mitigação Implementada |
|---|---|---|---|
| **Spoofing** | Forja de token JWT (`alg: none`), uso de e-mail admin não verificado ou força bruta no login | `/api/*`, Auth, Firestore | `adminAuth.verifyIdToken()`, exigência estrita de `email_verified == true` no servidor e nas regras, rate limit/bloqueio `429` em `/api/auth/guard`. |
| **Tampering** | Alteração manual de XP/nível/badges/role, modificação de submissão já aprovada ou injeção de URL `javascript:` | Firestore, UI, API | Regras `affectedKeys().hasOnly(...)`, Terminal State Lock em `submissions` e `analysisReports`, validação de esquema Zod `.strict()`, guarda NoSQL/prototype pollution e validação `https://` em `firestore.rules` + `src/lib/security.ts`. |
| **Repudiation** | Membro forjar ou apagar registros administrativos de auditoria ou executar ações sem trilha | `/auditLogs`, `/api/admin/*` | `/auditLogs` com `create: if isAdmin()`, `update: if false`, `delete: if false`; trilha estruturada de falhas de auth, RBAC, CORS, SSRF e logout no servidor. |
| **Information Disclosure** | Leitura cruzada de `/users/{outroUid}`, exposição de `GITHUB_TOKEN`, segredos em repositórios ou erros verbosos | Firestore, API, Tech Analyzer | Isolamento estrito de PII em `/users/{uid}`, `stripSensitiveTokens()` no servidor, `redact_secrets()` no Python (bloqueio de `.env`/`.pem`/`.key`), `Cache-Control: no-store` em `/api/*` e mensagens de erro genéricas. |
| **Denial of Service** | Flood de análises pesadas, payloads JSON gigantes ou repositórios com milhares de arquivos | `/api/*`, `tech_analyzer.py` | Rate limit global (120 req/min) e por endpoint (10 análises/min), limite de JSON `256 KB` (`413`), timeout de 28s, `FetchBudget` (máx. 1500 entradas na árvore, 25 arquivos lidos, 100 KB/arquivo, 1 MB total). |
| **Elevation of Privilege** | Auto-promoção para `admin`, aprovação da própria submissão ou acesso a endpoints `/api/admin/*` | RBAC API & Firestore | `requireVerifiedAdmin` no Express; criação em `/admins`, `/xp_history`, `/user_achievements` e aprovação em `/submissions` bloqueadas a não-administradores no Firestore. |
| **SSRF / RCE (Específico do Analyzer)** | Direcionar servidor para `169.254.169.254`, `localhost`, IPs internos ou executar código de repositório | `/api/analyzer/*`, `tech_analyzer.py` | Allowlist estrita `https://github.com/owner/repo`, validação DNS anti-IP privado, `SafeGitHubRedirectHandler`, `fetch(..., { redirect: 'error' })`, `spawn(..., { shell: false })` e inspeção 100% estática (`codeExecuted: false`). |
