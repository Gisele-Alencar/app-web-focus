# Focus Comunidade Tech

Plataforma Full Stack de projetos práticos, análise estática de repositórios GitHub em Python, Tech ID compartilhável, Minha Jornada, Gamificação verificada e Painel Administrativo.

## Arquitetura

- **Front-end**: React 19 + TypeScript + Tailwind CSS (identidade visual Focus: preto predominante, laranja `#FF5A1F` de destaque, cinza escuro em superfícies e tipografia Outfit / Plus Jakarta Sans / IBM Plex Mono).
- **Back-end**: Node.js + Express + TypeScript (`server.ts`) com validação Zod, verificação criptográfica de ID Tokens do Firebase (`firebase-admin/auth`), RBAC estrito no servidor (`BOOTSTRAP_ADMIN_EMAIL`), rate limiting, proteção contra duplicidade/idempotência, motor determinístico de gamificação (`src/server/gamificationEngine.ts`) e logs estruturados.
- **Analisador Estático (Tech Analyzer)**: Python 3 (`analyzer/tech_analyzer.py`) integrado à GitHub REST API, realizando inspeção somente leitura de linguagens, frameworks, bibliotecas, infraestrutura, arquivos de configuração, dependências, README e aderência a requisitos de projeto sem nunca executar código submetido.
- **Banco de Dados e Autenticação**: Cloud Firestore + Firebase Authentication + Firestore Security Rules (`firestore.rules`), organizados sob uma camada de repositório (`src/repositories/contracts.ts`) preparada para futura migração para PostgreSQL sem alterar componentes de interface.

## Coleções do Cloud Firestore

- `users`: dados privados de conta (PII isolado, leitura restrita ao titular ou admin).
- `publicProfiles`: Tech ID público compartilhável sem PII.
- `admins`: registro de administradores delegados.
- `categories`: categorias de projetos (gerenciadas por admins).
- `technologies`: catálogo oficial de tecnologias (gerenciado por admins).
- `projects`: catálogo do Project Hub (gerenciado por admins).
- `submissions`: entregas e fluxo de revisão (`in_progress`, `pending_review`, `in_review`, `needs_changes`, `approved`).
- `analysisReports`: relatórios estáticos do Tech Analyzer Python (`codeExecuted: false`, requisitos atendidos/pendentes).
- `user_skills`: competências por membro com separação estrita entre `declared`, `in_development` e `demonstrated` (somente admin promove para `demonstrated`).
- `badges` e `missions`: conquistas e missões gerenciadas por admins.
- `user_achievements`: registro determinístico de badges desbloqueadas (`{uid}_{badgeId}`).
- `xp_history`: extrato imutável de XP (`xp_{submissionId}`) gravado atomicamente via `runTransaction()` para impedir concessão duplicada de XP.
- `activities`: linha do tempo da jornada técnica (`Minha Jornada`).
- `auditLogs`: trilha de auditoria administrativa.

## Endpoints da API REST (`server.ts`)

| Método | Rota | Acesso | Descrição |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Público | Status operacional da API e modo da GitHub API |
| `GET` | `/api/auth/session` | Autenticado (Bearer Token) | Valida token Firebase no servidor e resolve papel (`admin` / `member`) |
| `POST` | `/api/submissions/validate-repo` | Autenticado + E-mail verificado | Valida URL e disponibilidade pública do repositório no GitHub |
| `POST` | `/api/analyzer/run` | Autenticado + E-mail verificado (rate limited) | Executa análise estática Python 3 do repositório GitHub |
| `POST` | `/api/gamification/calculate-level` | Autenticado + E-mail verificado | Calcula nível e progresso a partir do XP |
| `POST` | `/api/gamification/evaluate-approval` | **Admin verificado** | Calcula XP, bônus, nível e badges de aprovação com proteção de idempotência |
| `GET` | `/api/admin/logs` | **Admin verificado** | Logs estruturados de processamento da API e Tech Analyzer |
| `GET` | `/api/admin/system-status` | **Admin verificado** | Status seguro de configuração do backend (sem expor segredos) |

## Variáveis de Ambiente (`.env.example`)

- `APP_URL`: URL pública da aplicação.
- `PORT`: Porta do servidor Express + Vite (padrão `3000`).
- `BOOTSTRAP_ADMIN_EMAIL`: E-mail verificado autorizado como administrador inicial no servidor.
- `GITHUB_TOKEN` *(opcional)*: Personal Access Token somente leitura do GitHub (server-side) para elevar o limite da GitHub REST API de 60 para 5.000 req/h.

## Execução Local e Testes

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Certifique-se de ter `python3` disponível no `PATH` (Python 3.10+).
3. Inicie o servidor de desenvolvimento (Express + Vite na porta 3000):
   ```bash
   npm run dev
   ```
4. Execute as validações e testes automatizados:
   ```bash
   npm run lint              # Checagem de tipos TypeScript
   npm run lint:rules        # Validação ESLint das regras firestore.rules
   npm run test:integration  # Suíte de testes de integração da API, Python Analyzer e Gamificação
   ```
5. Build e produção:
   ```bash
   npm run build
   npm start
   ```

## Observações de Configuração Externa

- **Login com Google** funciona imediatamente. Para habilitar **cadastro/login com E-mail e Senha** e recuperação de senha, ative o provedor *Email/Password* no *Firebase Console → Authentication → Sign-in method*.
- **`GITHUB_TOKEN`** é opcional: sem ele, o Tech Analyzer opera com a API pública do GitHub (limite de 60 requisições/hora por IP).
