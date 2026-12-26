# Splinter Master Docs

Workspace independente para criar, preencher, revisar e exportar documentos. A interface usa uma identidade visual gamer em tons de roxo e azul, com um mascote próprio em formato de rosto de rato.

## O que o aplicativo oferece

- Edição local de modelos, campos e pré-visualização, sem precisar entrar em uma conta.
- Importação de arquivos do computador: TXT, Markdown, HTML, DOCX e PDF com texto selecionável.
- Importação de modelos Google Docs pelo seletor do Google Drive.
- Reconhecimento de campos em modelos com marcadores como `{{Nome}}`, asteriscos, lacunas e rótulos vazios.
- Assistente de IA para preencher campos a partir de anotações, com revisão antes de salvar.
- Exportação local para TXT, PDF por impressão do navegador e LaTeX.
- Salvamento de cópias no Google Drive quando a conta está conectada.

## Importação local

Clique em **Enviar do computador** e selecione TXT, MD, HTML, DOCX ou PDF. DOCX e PDF são convertidos em texto no navegador; o layout original desses arquivos não é preservado no editor. O arquivo não é enviado ao servidor durante a importação. Um PDF digitalizado como imagem não terá texto extraído sem OCR. Para exportar, use Baixar texto ou PDF.

A IA só recebe o conteúdo quando o usuário aciona **Preencher com IA**. A exportação TXT é local. O PDF é gerado pelo diálogo de impressão do navegador.

## Conectar Google Drive e IA

1. Copie `.env.example` para `.env` na raiz do projeto.
2. No Google Cloud, ative Google Drive API, Google Docs API e Google Picker API.
3. Configure a tela de consentimento e um cliente OAuth do tipo Aplicativo da Web.
4. Cadastre a origem `http://localhost:3000` e o callback `http://localhost:3000/callback` durante desenvolvimento.
5. Preencha `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_APP_ID` e `GOOGLE_PICKER_KEY`.
6. Preencha `AI_KEY`, `AI_URL` e `AI_MODEL` para habilitar o assistente. A API usada precisa aceitar resposta JSON no formato Chat Completions.

Nunca publique o arquivo `.env` nem exponha segredos OAuth ou a chave da IA no frontend. A chave do Picker é usada no navegador e deve ser restringida no Google Cloud.

## Executar localmente

Requer Node.js 24 ou superior.

```bash
npm start
```

Abra http://localhost:3000. No Windows, também é possível iniciar pelo arquivo `iniciar.cmd`. Para executar os testes:

```bash
npm test
```

## Publicação

O servidor usa Node.js, SQLite e sessões em memória. Para produção, use um serviço que execute Node.js 24 com armazenamento persistente e uma única instância, ou adapte sessões e persistência antes de escalar horizontalmente. O projeto não é um site estático: publicar somente os arquivos em hospedagem estática não ativa OAuth, IA nem rotas do servidor.

Há um Dockerfile incluído. Configure o `.env`, construa a imagem e mantenha o volume de dados:

```bash
docker build -t splinter-master-docs .
docker run -d --name splinter-master-docs --env-file .env -e HOST=0.0.0.0 -e DB=/data/usage.sqlite -p 127.0.0.1:3000:3000 -v splinter-dados:/data splinter-master-docs
```

Use HTTPS em produção e atualize `ORIGIN`, as origens OAuth, callback e restrições da chave do Picker. Antes de abrir ao público, configure privacidade, suporte, limites de despesas e limites de requisições.

## Sessões e cotas

- Duas gerações por conta Google por dia civil em `America/Sao_Paulo`.
- SQLite guarda identificador Google, dia e contagem. Preserve o arquivo de banco em backups protegidos.
- Sessões e tokens ficam na memória do servidor por até cerca de 58 minutos. Reiniciar o processo encerra as sessões.
- A aplicação cria uma nova cópia no Drive ao salvar. Confira o destino e as permissões de compartilhamento do documento.
- Revise sempre os campos gerados. Não use a IA como fonte de fatos nem envie informações sensíveis sem avaliar a necessidade.

## Estrutura

Os arquivos estáticos ficam na raiz do projeto, junto dos módulos usados pelo navegador. O servidor publica esses recursos e atende as rotas de autenticação, IA e integração com Google Drive.
