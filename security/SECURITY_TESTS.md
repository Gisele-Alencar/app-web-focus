# Plano e Resultados dos Testes de Segurança — Focus Comunidade Tech

## 1. Suítes Automatizadas Executadas

1. **Auditoria Automatizada de Segurança (`npm run test:security` — `tests/security.audit.test.ts`)**:
   - `SEC-01` **Configuração HTTP**: valida presença de `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store`, `Cross-Origin-Resource-Policy: same-origin` e ausência de `X-Powered-By` e CORS wildcard.
   - `SEC-02` **HSTS**: valida emissão de `Strict-Transport-Security` com `max-age=31536000; includeSubDomains` sob tráfego HTTPS/proxy.
   - `SEC-03` **CORS Restrito**: valida rejeição `403` para requisições com `Origin: https://untrusted-attacker.example.com`.
   - `SEC-04` **Proteção Anti-CSRF (`Content-Type`)**: valida rejeição `415` para `POST` com `application/x-www-form-urlencoded`.
   - `SEC-05` **Injeção NoSQL e Prototype Pollution**: valida rejeição `400` para payloads com `$ne`, `$where`, `__proto__` e `constructor.prototype`.
   - `SEC-06` **XSS e Esquemas de URL Inseguros**: valida bloqueio de `javascript:`, `data:text/html`, `vbscript:`, `http://`, credenciais em URL, `//evil`, path traversal e delimitadores `<script>`/`">`.
   - `SEC-07` **Política de Senha (OWASP ASVS)**: valida rejeição de senhas curtas, sem combinação de letras/números ou acima de 128 caracteres.
   - `SEC-08` **Bypass de Autenticação / Escalonamento de Privilégios**: valida rejeição `401` em todas as rotas protegidas de membro e admin contra tokens ausentes ou JWT forjado com `alg: none`.
   - `SEC-09` **Proteção contra Força Bruta**: valida disparo de bloqueio `429` com cabeçalho `Retry-After` após 5 falhas consecutivas de login em `/api/auth/guard` e manutenção do bloqueio no pré-check.
   - `SEC-10` **Limite de Payload (DoS)**: valida rejeição `413 Payload Too Large` para corpo JSON superior a `256 KB`.
   - `SEC-11` **SSRF e Path Traversal no Tech Analyzer**: valida bloqueio (`INVALID_URL`) de `169.254.169.254`, `metadata.google.internal`, `[::1]`, `0.0.0.0`, `127.0.0.1`, `172.16.0.1` e traversal `../` / `%2e%2e`.
   - `SEC-12` **Firestore Security Rules**: executa `eslint firestore.rules` (`@firebase/eslint-plugin-security-rules`) e valida cobertura dos 21 cenários adversariais em `firestore.rules.test.ts`.

2. **Suíte de Integração e Análise Real GitHub (`npm run test:integration` — `tests/backend.integration.test.ts`)**:
   - Valida endpoints protegidos, análise estática real de repositórios públicos (`expressjs/express`, `pallets/flask`), erro controlado em repositório inexistente (`404`), parsers nas 4 áreas técnicas, guarda anti-README-only, redação de segredos (`redact_secrets`), motor de gamificação e especificação adversarial das regras.

3. **Auditoria de Dependências (`bun audit`)**:
   - Executada em modo somente leitura sobre `bun.lock`. Resultado documentado em `security/SECURITY.md`.

## 2. Testes Dinâmicos Autorizados com OWASP ZAP

Neste ambiente de desenvolvimento em contêiner, o binário do **OWASP ZAP** (`zap.sh` / `zap-baseline.py`) não está pré-instalado (`ZAP_NOT_INSTALLED`). Para executar testes dinâmicos autorizados em ambiente de homologação/CI (apenas contra URLs sob sua propriedade/autorização), utilize a imagem oficial do OWASP ZAP Baseline:

```bash
docker run --rm -t ghcr.io/zaproxy/zaproxy:stable \
  zap-baseline.py \
  -t "https://SEU-AMBIENTE-STAGING.run.app" \
  -r zap-baseline-report.html
```

Recomenda-se incluir a etapa acima no pipeline de CI/CD apontando exclusivamente para o ambiente de homologação após cada deploy, validando alertas de cabeçalhos, CSP, cookies e exposição de endpoints.
