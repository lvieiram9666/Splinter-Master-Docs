# Splinter Master Docs

O Splinter Master Docs transforma templates e informações de origem em documentos organizados. A experiência tem duas áreas: uma página pública com apresentação e planos, e um workspace protegido por login Google, com editor limpo e pré-visualização.

## Fluxo do editor

1. Entre com sua conta Google.
2. Escolha um template local (DOCX, PDF, TXT, Markdown ou HTML) ou selecione um Google Docs no Drive. O template define a estrutura e os campos do documento.
3. Opcionalmente, adicione anotações digitadas/coladas ou envie arquivos de texto, áudio ou vídeo. A IA pode organizar transcrições, tópicos e informações fora de ordem para sugerir o preenchimento dos campos.
4. Revise o conteúdo, ajuste o que for necessário e exporte para TXT, PDF ou LaTeX, ou salve uma cópia no Google Drive.

**As anotações são opcionais.** Sem elas, você ainda pode preencher os campos manualmente. Para usar o preenchimento por IA, forneça alguma informação de origem nas anotações ou nos campos.

## Importação e mídia

- **Template local:** TXT, MD, HTML, DOCX e PDF com texto selecionável. DOCX e PDF são convertidos em texto no navegador; a formatação e o layout do arquivo original não são preservados. PDFs digitalizados como imagem precisam de OCR, que não está implementado.
- **Google Drive:** o seletor importa Google Docs. Ao salvar, a aplicação cria uma cópia e preserva a formatação do documento Google original.
- **Anotações:** TXT, MD, HTML, DOCX e PDF com texto selecionável são lidos no navegador e adicionados ao campo de anotações.
- **Áudio:** MP3, WAV, M4A, AAC, OGG, WEBM e MPGA são enviados para o endpoint de transcrição configurado. Tamanho máximo: 25 MB por áudio.
- **Vídeo:** MP4, MOV, M4V e MPEG. O navegador extrai a faixa de áudio localmente com Web Audio/MediaRecorder e envia somente o áudio extraído para transcrição. A reprodução ocorre sem conectar o áudio aos alto-falantes. É necessário um navegador moderno com suporte a AudioContext e MediaRecorder, e o vídeo precisa conter áudio. O arquivo de áudio resultante deve respeitar o limite de 25 MB.
- **Privacidade do upload:** arquivos de texto/DOCX/PDF/HTML são lidos localmente no navegador. Áudio e áudio extraído de vídeo são enviados ao servidor quando o usuário pede a transcrição. O conteúdo de anotações só é enviado ao modelo de geração quando o usuário aciona o preenchimento por IA.

A extração de texto não é OCR. O editor trabalha com o conteúdo textual e não tenta reproduzir a diagramação de um PDF/DOCX importado.

## Login e planos

A página inicial apresenta os recursos e os planos Essencial, Pro e Equipe. O login atual é feito por Google OAuth. O plano Essencial apresenta o limite experimental de duas ações de IA por dia (transcrição ou geração). Os planos Pro e Equipe são apenas informativos e aparecem como "Em breve". **Não existe integração de cobrança, assinatura ou gestão de planos pagos neste estágio.**

## Configurar Google e IA

1. Copie \`env.example\` para \`.env\` na raiz do projeto. Nunca publique o arquivo \`.env\`.
2. No Google Cloud, ative Google Drive API, Google Docs API e Google Picker API.
3. Configure a tela de consentimento e um cliente OAuth do tipo Aplicativo da Web.
4. Durante desenvolvimento, cadastre a origem \`http://localhost:3000\` e o callback \`http://localhost:3000/callback\`.
5. Preencha \`GOOGLE_CLIENT_ID\`, \`GOOGLE_CLIENT_SECRET\`, \`GOOGLE_APP_ID\` e \`GOOGLE_PICKER_KEY\`.
6. Preencha \`AI_KEY\`, \`AI_URL\` e \`AI_MODEL\` para geração de conteúdo.
7. Configure \`AI_TRANSCRIPTION_URL\` e \`AI_TRANSCRIPTION_MODEL\` para um endpoint compatível com transcrição de áudio no formato multipart. O padrão é \`https://api.openai.com/v1/audio/transcriptions\` com o modelo \`whisper-1\`. A chave da IA é usada no servidor.

O segredo OAuth e a chave da IA nunca devem estar no frontend. Restrinja a chave do Google Picker às APIs e origens necessárias.

## Executar localmente

Requer Node.js 24 ou superior.

\`\`\`bash
npm start
\`\`\`

Abra http://localhost:3000. No Windows, também é possível iniciar pelo \`iniciar.cmd\`. Para conferir os testes:

\`\`\`bash
npm test
\`\`\`

## Publicação

O projeto usa Node.js, SQLite e sessões em memória. Não é uma aplicação estática: publicar apenas os arquivos HTML/CSS/JS em hospedagem estática não ativa OAuth, IA, transcrição nem rotas Google. Use um serviço que execute Node.js 24 e mantenha armazenamento persistente, ou adapte o backend para a plataforma escolhida. Para escala horizontal, substitua sessões em memória por armazenamento compartilhado.

Há um Dockerfile incluído. Configure o \`.env\`, construa a imagem e preserve o volume:

\`\`\`bash
docker build -t splinter-master-docs .
docker run -d --name splinter-master-docs --env-file .env -e HOST=0.0.0.0 -e DB=/data/usage.sqlite -p 127.0.0.1:3000:3000 -v splinter-dados:/data splinter-master-docs
\`\`\`

Use HTTPS em produção e atualize \`ORIGIN\`, as origens OAuth, o callback e as restrições da chave do Picker. Antes de abrir ao público, configure privacidade, suporte, limites de despesas e limites de requisições.

## Limites e dados

- Duas ações de IA por conta Google por dia civil em \`America/Sao_Paulo\`. Tanto transcrição quanto geração de conteúdo consomem uma ação.
- SQLite guarda identificador Google, dia e contagem. Preserve o banco em backups protegidos.
- Sessões e tokens ficam na memória por até cerca de 58 minutos. Reiniciar o servidor encerra as sessões.
- A IA só é acionada por ação do usuário. Revise sempre o texto transcrito e os campos gerados.
- Não use o resultado da IA como fonte factual sem revisão. Não envie informações sensíveis sem avaliar a necessidade.

## Estrutura principal

- \`index.html\`, \`style.css\`, \`landing.js\`: página pública, recursos e planos.
- \`editor.html\`, \`editor.css\`, \`app.js\`: workspace do editor.
- \`server.js\`: sessões, OAuth, rotas da IA, transcrição e integração Google.
- \`model.js\`, \`detect.js\`, \`drive.js\`: templates, detecção de campos e integração Docs.
- \`quota.js\`: limite diário de uso de IA.
