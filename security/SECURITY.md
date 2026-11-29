# Política e Arquitetura de Segurança — Focus Comunidade Tech

Este documento descreve os controles de segurança implementados seguindo os princípios de **Security by Design** e **Defense in Depth**, alinhados ao **OWASP Top 10 2025**, **OWASP ASVS**, **OWASP API Security Top 10**, **OWASP Authentication Cheat Sheet** e **Firebase Security Rules Best Practices**.

## 1. Arquitetura de Confiança e Limites de Segurança

A aplicação opera em três camadas com fronteiras de confiança explícitas:

1. **Cliente Web (React + TypeScript + Firebase Web SDK)**:
   - Renderização declarativa sem uso de `dangerouslySetInnerHTML`, `innerHTML` ou `eval`.
   - Todas as URLs dinâmicas (`photoUrl`, `githubUrl`, `repositoryUrl`, `evidenceUrls`) são validadas por `src/lib/security.ts` (`sanitizeSafeHttpsUrl`, `sanitizeGithubRepoUrl`) antes da persistência e antes da renderização no DOM, bloqueando esquemas inseguros (`javascript:`, `data:`, `vbscript:`, `http:`) e caracteres delimitadores de HTML.
   - Persistência de sessão configurável (`browserLocalPersistence` vs `browserSessionPersistence`) com expiração automática por inatividade (2 horas).
2. **Back-end Express + TypeScript (`server.ts`)**:
   - Verificação criptográfica de tokens JWT do Firebase via Firebase Admin SDK (`adminAuth.verifyIdToken()`).
   - Controle RBAC no servidor (`requireFirebaseAuth`, `requireVerifiedAdmin`) separando membros e administradores.
   - Cabeçalhos de segurança HTTP: `Content-Security-Policy`, `Strict-Transport-Security` (produção/HTTPS), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy` e `Cache-Control: no-store` em `/api/*`.
   - CORS restrito por lista explícita de origens (`APP_URL`, `ALLOWED_ORIGINS`, origem local), bloqueando origens externas não autorizadas com `403`.
   - Proteção contra força bruta e abuso de recuperação de senha (`POST /api/auth/guard`) com janela deslizante por IP e hash SHA-256 da conta (sem nunca registrar senhas ou e-mails em texto claro).
   - Validação de esquema estrita com Zod (`.strict()`), bloqueio global de operadores NoSQL (`$...`) e poluição de protótipo (`__proto__`, `constructor`, `prototype`), exigência de `Content-Type: application/json` (`415`) e limite de payload JSON de `256 KB` (`413`).
3. **Camada de Dados e Análise Estática (Cloud Firestore + Tech Analyzer Python 3)**:
   - Regras de segurança no Firestore com **Default Deny** (`allow read, write: if false`), isolamento de PII por UID (`/users/{uid}`), travas de estado terminal em submissões aprovadas e relatórios finalizados, proteção estrita de XP/nível/badges/admin e criação de `auditLogs` restrita a administradores.
   - Analisador Python (`analyzer/tech_analyzer.py`) 100% baseado em biblioteca padrão Python 3 (zero dependências pip externas), somente leitura via GitHub REST API, nunca executa código submetido (`codeExecuted: false`), bloqueia SSRF/localhost/IPs privados/metadados de nuvem/redirecionamentos externos/path traversal e aplica redação automática de segredos.

## 2. Gestão de Segredos e Dependências

- Segredos privados (`GITHUB_TOKEN`, `BOOTSTRAP_ADMIN_EMAIL`) residem exclusivamente em variáveis de ambiente do servidor (`process.env`), nunca no código do cliente.
- Tokens temporários de repositórios privados informados pelo usuário são enviados via `stdin` ao processo Python (nunca em argumentos de linha de comando), nunca são persistidos no Firestore ou gravados em logs, e são limpos do estado React imediatamente após a requisição.
- Auditoria de dependências executada com `bun audit`:
  - **Python**: 0 pacotes de terceiros instalados/utilizados pelo analisador (apenas biblioteca padrão).
  - **Node.js**: 2 alertas transitivos identificados em `@grpc/grpc-js@1.9.16` (1 High `GHSA-m9gg-hp2v-232j`, 1 Low `GHSA-f596-whhp-79r4`) via cadeia `firebase > @firebase/firestore-compat > @firebase/firestore > @grpc/grpc-js`. O pacote `firebase-admin` já utiliza `@grpc/grpc-js@1.14.7` (corrigido). Como a aplicação não expõe servidor gRPC nem utiliza `getAuthContext` em Node via SDK cliente Web, o risco operacional atual é mitigado, mantendo-se registrado como risco residual para acompanhamento de atualização upstream do Firebase JS SDK.

## 3. Monitoramento e Logs de Segurança

O servidor mantém trilha estruturada em memória (`GET /api/admin/security-events` e `GET /api/admin/logs`, restritos a administradores verificados) e trilha persistente administrativa no Firestore (`/auditLogs`), registrando:
- Falhas de autenticação (tokens ausentes, expirados, forjados ou e-mails não verificados).
- Tentativas suspeitas de login e excessos de recuperação de senha (com identificador mascarado via hash SHA-256).
- Bloqueios de autorização (RBAC), CORS, operadores NoSQL/poluição de protótipo, SSRF e rate limiting.
- Encerramento de sessão (manual ou por inatividade) e ações administrativas de aprovação/gamificação.
- **Regra absoluta**: senhas, tokens JWT e tokens do GitHub são filtrados por `stripSensitiveTokens()` e nunca são armazenados ou exibidos em logs.
