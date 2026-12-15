<p align="center">
</p>

<h1 align="center"> Plataforma de Desafios Técnicos</h1>

<p align="center">
  Plataforma web da comunidade Focus criada para transformar aprendizado em prática, conectar talentos e impulsionar o desenvolvimento de habilidades reais na área de tecnologia.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Status-Em%20Desenvolvimento-FF5722?style=for-the-badge" alt="Status" />
  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express" />
  <img src="https://img.shields.io/badge/Firebase-FFCA28?style=for-the-badge&logo=firebase&logoColor=black" alt="Firebase" />
  <img src="https://img.shields.io/badge/Firestore-FFCA28?style=for-the-badge&logo=firebase&logoColor=black" alt="Firestore" />
  <img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python" />
  <img src="https://img.shields.io/badge/Google%20Apps%20Script-4285F4?style=for-the-badge&logo=googleappsscript&logoColor=white" alt="Google Apps Script" />
  <img src="https://img.shields.io/badge/Google%20Sheets-34A853?style=for-the-badge&logo=googlesheets&logoColor=white" alt="Google Sheets" />
  <img src="https://img.shields.io/badge/Render-46E3B7?style=for-the-badge&logo=render&logoColor=black" alt="Render" />
  <img src="https://img.shields.io/badge/Git-F05032?style=for-the-badge&logo=git&logoColor=white" alt="Git" />
  <img src="https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub" />
</p>

---

## Proposta

O **Focus Comunidade** tem como proposta tirar estudantes e profissionais em transição de carreira da teoria e levá-los para a prática por meio de desafios técnicos estruturados, trilhas de conhecimento e projetos reais.

Na plataforma, cada participante escolhe sua equipe (**Cibersegurança**, **Front-end**, **Back-end** ou **Dados**), responde a um quiz rápido de nivelamento, recebe desafios alinhados ao seu momento técnico e submete suas soluções diretamente pelo repositório do GitHub — construindo portfólio e acompanhando sua evolução contínua.

---

## Preview da Plataforma

### 1. Página Inicial (`landing-page.png`)
<!-- COLE AQUI A IMAGEM DA PÁGINA INICIAL (Captura_14-12-2026_22429) -->

*Apresentação da plataforma em tema escuro com identidade visual da Focus Comunidade e seleção das trilhas técnicas (Cibersegurança, Front-end, Back-end e Dados).*

---

### 2. Quiz de Nivelamento (`quiz.png`)
<!-- COLE AQUI A IMAGEM DO QUIZ (Captura_14-12-2026_224242) -->

*Avaliação interativa de conhecimentos com questões práticas por trilha e nível para direcionar os desafios mais adequados ao participante.*

---

### 3. Especificação do Desafio (`desafio-detalhes.png`)
<!-- COLE AQUI A IMAGEM DOS DETALHES DO DESAFIO (app1.png) -->

*Página interna do desafio técnico apresentando o cenário real do problema, objetivo principal, stack de ferramentas recomendadas e pontuação em XP.*

---

### 4. Submissão de Projeto (`submissao.png`)
<!-- COLE AQUI A IMAGEM DO FORMULÁRIO DE ENVIO (Captura_14-12-2026_224629) -->

*Formulário de entrega onde o participante informa seus dados, vincula o repositório GitHub, descreve sua solução e anexa imagens de demonstração para avaliação da comunidade.*

---
---

### 5. Integração e Automação (`apps-script.png`)
<!-- COLE AQUI A IMAGEM DO APPS SCRIPT (sp1.png) -->

*Script serverless em Google Apps Script responsável por receber as submissões da plataforma, validar limites e formatos das imagens (até 3 arquivos JPEG, PNG ou WebP de 2 MB) e estruturar automaticamente os registros na planilha.*

---

### 6. Painel de Avaliação (`painel-sheets.png`)
<!-- COLE AQUI A IMAGEM DO PAINEL NO GOOGLE SHEETS (sp3.png) -->

*Dashboard automatizado no Google Sheets conectado às submissões, exibindo métricas em tempo real (total de entregas, status de análise, média geral das notas) e gráficos de distribuição por equipe e status.*
## Funcionalidades

| Módulo | Descrição |
| :--- | :--- |
| **Trilhas Técnicas** | Organização por áreas: Cibersegurança, Front-end, Back-end e Dados. |
| **Quiz de Avaliação** | Perguntas práticas por trilha para identificar o nível técnico do participante. |
| **Catálogo de Desafios** | Projetos baseados em cenários reais com objetivos claros, XP e tecnologias sugeridas. |
| **Submissões** | Envio integrado de repositórios GitHub, descrição técnica e prints de demonstração. |
| **Tech Analyzer** | Análise automatizada de projetos e repositórios submetidos. |
| **Tech ID & Jornada** | Identificação do perfil técnico e acompanhamento da evolução na comunidade. |
| **Gamificação** | Sistema de XP, conquistas e ranking para incentivar a prática contínua. |
| **Painel Administrativo** | Gerenciamento de desafios, trilhas e acompanhamento das entregas. |

---

## Segurança e validação

A plataforma utiliza o Google Apps Script como camada de processamento das informações, com mecanismos para validar os dados recebidos e proteger os arquivos enviados.

- **Validação de dados:** verificação dos campos obrigatórios e das informações recebidas nas submissões.
- **Validação de arquivos:** limite de até 3 imagens por submissão, nos formatos JPEG, PNG e WebP, com tamanho máximo de 2 MB por arquivo.
- **Armazenamento de arquivos:** imagens armazenadas no Google Drive em pasta privada, sem compartilhamento público por link.
- **Integridade das submissões:** geração de identificadores únicos e utilização de bloqueio de concorrência durante a gravação dos registros.
- **Organização dos registros:** armazenamento das submissões no Google Sheets, permitindo acompanhar status, avaliações e feedbacks.
---

## Estrutura do Projeto

```text
app-web-focus/
├── public/
├── src/
│   └── lib/
├── analyzer/
├── security/
├── integrations/
├── tests/
├── server.ts
├── firestore.rules
├── package.json
└── vite.config.ts
