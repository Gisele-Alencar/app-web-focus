# Integracao de Submissoes com Google Sheets

Esta integracao utiliza o Google Apps Script como intermediario entre a plataforma e uma planilha Google Sheets. Nao usa Google Forms e nao grava dados no banco Firebase.

## 1. Criar a planilha

1. Acesse o Google Sheets e crie uma planilha vazia.
2. Dê um nome, por exemplo `Submissoes Focus Comunidade`.
3. O script cria automaticamente a aba `Submissoes` e os seguintes cabeçalhos:

`ID | Data | Participante | E-mail | Equipe | Projeto | GitHub | Demonstracao | Descricao | Status | Avaliacao | Feedback`

O status inicial de cada envio será `Recebido`.

## 2. Configurar o Apps Script

1. Na planilha, abra **Extensoes > Apps Script**.
2. Apague o conteudo inicial e cole o arquivo [`google-apps-script/Code.gs`](./google-apps-script/Code.gs).
3. Salve o projeto.
4. Execute uma vez a funcao `setupSheet` e autorize o acesso a Sheets e Drive.
5. Se o Web App ja estiver implantado, edite a implantacao existente para usar a versao nova do script; nao e necessario criar outra URL.

## 3. Publicar o Web App

1. Clique em **Implantar > Nova implantacao**.
2. Selecione **Aplicativo da Web**.
3. Configure:
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
4. Implante e copie a URL gerada, que termina em `/exec`.

As imagens sao armazenadas na pasta `Focus Comunidade - Submissoes` sem permissao de compartilhamento publico. Elas mantem as permissoes herdadas da pasta e da conta que executa o script. Confira as permissoes dessa pasta caso ela ja existisse antes da integracao.

## 4. Inserir a URL no projeto

Crie um arquivo `.env.local` na raiz do projeto e adicione:

```env
VITE_GOOGLE_APPS_SCRIPT_URL="https://script.google.com/macros/s/SEU_ID/exec"
```

Reinicie o servidor apos alterar a variavel. O servidor Express le a URL e encaminha os envios para o Apps Script; o navegador chama apenas `/api/submissions`, sem receber a URL do Web App. Nao coloque credenciais ou tokens nesse arquivo.

## 5. Testar

1. Inicie a plataforma.
2. Complete um quiz, abra os detalhes de um projeto e selecione **Submeter Entrega**.
3. Preencha nome, e-mail, URL GitHub e descricao; imagens sao opcionais (ate tres arquivos de demonstracao, maximo 2 MB cada).
4. Envie o formulario.
5. Confirme que uma nova linha foi adicionada na aba `Submissoes` com Status `Recebido`.

A URL do Web App precisa estar configurada no `.env.local` antes do envio. Uma submissao só é confirmada quando o Apps Script retorna `ok: true` e um ID; para validar a gravação final, confira a nova linha na planilha apos o teste manual.
