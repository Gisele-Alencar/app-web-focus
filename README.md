<p align="center">
</p>

<h1 align="center"> Plataforma de Desafios Técnicos</h1>

<p align="center">
  Plataforma web da comunidade Focus criada para transformar aprendizado em prática, conectar talentos e impulsionar o desenvolvimento de habilidades reais na área de tecnologia.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express" />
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

### 1. Página Inicial 

<img width="1240" height="941" alt="Captura de tela_14-12-2026_22429_focus-comunidade-dzls onrender com" src="https://github.com/user-attachments/assets/ecc6859f-c42a-4d29-8726-8038a0529a16" />

*Apresentação da plataforma em tema escuro com identidade visual da Focus Comunidade e seleção das trilhas técnicas (Cibersegurança, Front-end, Back-end e Dados).*

---

### 2. Quiz de Nivelamento 

<img width="1240" height="720" alt="Captura de tela_14-12-2026_224242_focus-comunidade-dzls onrender com" src="https://github.com/user-attachments/assets/f3752de7-f3b7-4452-99b0-67f95378d0cf" />

*Avaliação interativa de conhecimentos com questões práticas por trilha e nível para direcionar os desafios mais adequados ao participante.*

---

### 3. Especificação do Desafio 

<img width="1354" height="595" alt="image" src="https://github.com/user-attachments/assets/960b086e-9a3f-4967-b429-b60b342c004e" />


*Página interna do desafio técnico apresentando o cenário real do problema, objetivo principal, stack de ferramentas recomendadas e pontuação em XP.*

---

### 4. Submissão de Projeto 

<img width="1240" height="951" alt="image" src="https://github.com/user-attachments/assets/eb5bf4c2-7d4a-4ded-a1f3-205072ead4fa" />

*Formulário de entrega onde o participante informa seus dados, vincula o repositório GitHub, descreve sua solução e anexa imagens de demonstração para avaliação da comunidade.*

---
---

### 5. Integração e Automação 

<img width="1209" height="602" alt="image" src="https://github.com/user-attachments/assets/20331831-6d82-447d-99a0-2c32a8fe96f9" />

*Script serverless em Google Apps Script responsável por receber as submissões da plataforma, validar limites e formatos das imagens (até 3 arquivos JPEG, PNG ou WebP de 2 MB) e estruturar automaticamente os registros na planilha.*

---

### 6. Painel de Avaliação 

<img width="947" height="497" alt="image" src="https://github.com/user-attachments/assets/3f178c87-65cf-4f8e-9684-ce2fddb5b932" />


*Dashboard automatizado no Google Sheets conectado às submissões, exibindo métricas em tempo real (total de entregas, status de análise, média geral das notas) e gráficos de distribuição por equipe e status.*
## Funcionalidades

| Módulo | Descrição |
| :--- | :--- |
| **Trilhas Técnicas** | Organização por áreas: Cibersegurança, Front-end, Back-end e Dados. |
| **Quiz de Avaliação** | Perguntas práticas por trilha para identificar o nível técnico do participante. |
| **Catálogo de Desafios** | Projetos baseados em cenários reais com objetivos claros, XP e tecnologias sugeridas. |
| **Submissões** | Envio integrado de repositórios GitHub, descrição técnica e prints de demonstração. |
| **Tech Analyzer** | Análise automatizada de projetos e repositórios submetidos. |
---

## Segurança e validação

A plataforma utiliza o Google Apps Script como camada de processamento das informações, com mecanismos para validar os dados recebidos e proteger os arquivos enviados.

- **Validação de dados:** verificação dos campos obrigatórios e das informações recebidas nas submissões.
- **Validação de arquivos:** limite de até 3 imagens por submissão, nos formatos JPEG, PNG e WebP, com tamanho máximo de 2 MB por arquivo.
- **Armazenamento de arquivos:** imagens armazenadas no Google Drive em pasta privada, sem compartilhamento público por link.
- **Integridade das submissões:** geração de identificadores únicos e utilização de bloqueio de concorrência durante a gravação dos registros.
- **Organização dos registros:** armazenamento das submissões no Google Sheets, permitindo acompanhar status, avaliações e feedbacks.

 Acessse a plataforma: https://focus-comunidade-dzls.onrender.com/

 ---
<p align="center">
  © 2026 Gisele Alencar
</p>

