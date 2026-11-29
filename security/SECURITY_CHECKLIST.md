# Checklist de Segurança — Focus Comunidade Tech

Status baseado em implementação verificada em código e testes automatizados em ambiente de desenvolvimento.

## 1. Controle de Acesso e RBAC
- [x] Separação formal entre `member` e `admin` no servidor (`server.ts`) e no Firestore (`firestore.rules`).
- [x] Rotas administrativas (`/api/admin/*`, `/api/gamification/evaluate-approval`) protegidas por `requireFirebaseAuth` + `requireVerifiedAdmin`.
- [x] Prevenção de IDOR/BOLA: isolamento por `request.auth.uid` em `/users/{uid}`, `/submissions`, `/analysisReports`, `/activities`, `/xp_history` e `/user_achievements`.
- [x] Imutabilidade de campos privilegiados (`role`, `xp`, `level`, `badges`, `completedProjectsCount`) para membros em `publicProfiles` e `users`.
- [x] Trava de estado terminal (Terminal State Lock) em submissões aprovadas e relatórios de análise finalizados.

## 2. Firebase Security
- [x] Regra global `allow read, write: if false` (Default Deny).
- [x] Exigência de `email_verified == true` para operações autenticadas e privilégios administrativos.
- [x] Sincronização obrigatória de `users.emailVerified == request.auth.token.email_verified`.
- [x] Validação estrita de chaves (`hasAll` + `hasOnly` + `affectedKeys().hasOnly(...)`) e tipos/limites de tamanho em todas as coleções.
- [x] Validação de esquemas de URL (`isSafePhotoUrl`, `isSafeGithubRepoUrl`) diretamente nas regras do Firestore.
- [x] Criação de documentos em `/auditLogs` restrita exclusivamente a administradores (`isAdmin()`).
- [x] Validação estática com `@firebase/eslint-plugin-security-rules` (0 erros) e implantação ativa no projeto Firebase.

## 3. Autenticação e Sessões
- [x] Verificação criptográfica de Bearer JWT via Firebase Admin SDK (`verifyIdToken`).
- [x] Proteção contra força bruta em login e abuso de recuperação de senha (`POST /api/auth/guard` com bloqueio `429` + `Retry-After`).
- [x] Política de senha alinhada ao OWASP ASVS no cadastro (mínimo 8 caracteres, combinação de letras e números, limite de 128 caracteres).
- [x] Mensagens genéricas anti-enumeração em erros de login e recuperação de senha.
- [x] Controle de persistência de sessão (`browserLocalPersistence` vs `browserSessionPersistence`) e expiração automática por inatividade (2h).
- [x] Registro de auditoria ao encerrar sessões (`POST /api/auth/logout-audit`).

## 4. Injeção e Validação
- [x] Validação de esquema estrita com Zod (`.strict()`) em todas as rotas de escrita do back-end.
- [x] Middleware global de bloqueio de operadores NoSQL (`$...`) e poluição de protótipo (`__proto__`, `constructor`, `prototype`).
- [x] Zero uso de `dangerouslySetInnerHTML`, `innerHTML`, `eval` ou `spawn(..., { shell: true })`.
- [x] Sanitização e codificação segura de todas as URLs dinâmicas em `href` e `src` no front-end e antes de gravar no Firestore.

## 5. Configuração Segura HTTP
- [x] `Content-Security-Policy` (com `object-src 'none'`, `base-uri 'self'`, `form-action 'self'` e `frame-ancestors` restrito).
- [x] `Strict-Transport-Security` (HSTS) ativo em produção e tráfego HTTPS via proxy.
- [x] `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`.
- [x] `Cache-Control: no-store` em todos os endpoints `/api/*` e remoção do cabeçalho `X-Powered-By`.
- [x] CORS restrito por allowlist de origens (sem wildcard `*`) e validação de `Content-Type: application/json` (`415`).
- [x] Rate limiting global e por endpoint + limite máximo de payload JSON (`256 KB` -> `413`).

## 6. Proteção do Tech Analyzer
- [x] Allowlist exclusiva para `https://github.com/owner/repo`.
- [x] Bloqueio de SSRF, `localhost`, IPv4/IPv6 loopback, RFC1918, metadados de nuvem (`169.254.169.254`, `metadata.google.internal`) e verificação DNS.
- [x] Bloqueio de redirecionamentos fora de `api.github.com` (`SafeGitHubRedirectHandler` + `redirect: 'error'`).
- [x] Bloqueio de path traversal (`..`, `%2e`, `%2f`, null bytes) e limite rígido de arquivos (25) e bytes lidos (100 KB/arquivo, 1 MB total).
- [x] Execução estritamente estática (`codeExecuted: false`) com bloqueio de binários/executáveis e redação de segredos.

## 7. Pendências / Recomendações para Produção
- [ ] Executar varredura dinâmica OWASP ZAP Baseline/Full autorizada em ambiente de homologação/staging (ferramenta não instalada neste contêiner de desenvolvimento).
- [ ] Habilitar Firebase App Check (reCAPTCHA Enterprise) no console do Firebase para proteção adicional contra abuso automatizado direto ao SDK Web.
- [ ] Migrar o armazenamento de rate limiting e eventos de segurança em memória para Redis/Memorystore caso a aplicação escale para múltiplas instâncias horizontais.
- [ ] Acompanhar atualização upstream do pacote `firebase` para eliminar o pino transitivo `@grpc/grpc-js@1.9.16`.
