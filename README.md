# SolMar Docs • versão 2

Editor independente inspirado no módulo de documentos de SolMar.IA. Adapta as orientações de POP, ata e relatório de src/features/workspace/SolmariaWorkspace.tsx do Team Celeris. Não se conecta ao banco, às contas nem às chaves do sistema original.

## Reconhecimento de campos

Abra um Google Docs ou use Modelo → Importar modelo de texto. Ao colar texto na guia Modelo, clique em Detectar campos ou Campos. A identificação é local, sem consumir a cota da IA. Confira a prévia antes de gerar ou salvar.

- Com asteriscos, use Nome: *, *Nome*, *Nome ou um asterisco sozinho abaixo de um título. Um asterisco sozinho sem rótulo recebe um nome genérico. Rótulos repetidos ganham números independentes. Para repetir o mesmo valor use {{Nome}} em todos os pontos.
- Sem asteriscos, o app procura espaços como _____, ...., [INFORMAR], DD/MM/AAAA, rótulos vazios com dois-pontos, títulos conhecidos e seções vazias com ##. Experimente exemplo-automatico.txt e exemplo-asteriscos.txt.
- Se não houver nenhuma pista, o app preserva o texto e acrescenta um campo Conteúdo ao final. Não substitui automaticamente parágrafos preenchidos. A detecção é uma sugestão baseada em padrões. Um trecho entre asteriscos pode ser interpretado como campo em vez de ênfase. Confira o resultado em Modelo e ajuste os marcadores {{Nome}} quando necessário.
- Restaurar original exibe o texto anterior à detecção. Ao voltar para Campos, a análise será executada de novo. Ao editar a estrutura manualmente, o documento passa a ser um modelo local. Para preservar o layout original após correções, edite as marcações no Google Docs e reabra o arquivo.
- No Drive, o servidor confere a estrutura antes de preencher uma cópia. Evite alterar o arquivo durante o uso. Os marcadores em texto corrido e nas tabelas simples são tratados por posição. Confira a formatação final no Docs.

## Testar no computador

1. Extraia o ZIP inteiro. Instale Node.js 24 atualizado em https://nodejs.org/.
2. No Windows, dê dois cliques em iniciar.cmd. Em qualquer sistema, abra um terminal nesta pasta e execute npm start. Não precisa instalar pacotes.
3. Abra http://localhost:3000 e mantenha o terminal aberto. Para parar, pressione Ctrl+C.
4. Escolha um modelo e digite nos campos. Na guia Modelo, experimente importar exemplo.txt. Clique em PDF e selecione Salvar como PDF no diálogo de impressão. Para conferir os testes, execute npm test.

A edição manual e a exportação funcionam sem login. O editor separa estrutura e conteúdo, com prévia textual instantânea. Aceita # para título, ## para seção e {{nome_do_campo}} para variáveis, inclusive repetidas. Os nomes começam com letra e aceitam letras, espaços, números, hífen e sublinhado. São até 40 campos e 30 mil caracteres no modelo. Use texto simples em UTF-8. A exportação .tex gera um artigo para compilar externamente, por exemplo no Overleaf. O editor não interpreta comandos LaTeX arbitrários. Para textos com alfabetos diversos ou símbolos especiais, confira a compatibilidade no compilador.

## Ativar Google e IA

Copie .env.example para .env na mesma pasta. No PowerShell use Copy-Item .env.example .env. Nunca publique esse arquivo. Reinicie o servidor após cada alteração.

1. Crie um projeto próprio em https://console.cloud.google.com/. Ative Google Drive API, Google Docs API e Google Picker API. Configure a tela de consentimento e inclua os usuários de teste enquanto estiver em testes. Os escopos são openid, email e https://www.googleapis.com/auth/drive.file.
2. Crie um cliente OAuth do tipo Aplicativo da Web. Cadastre http://localhost:3000 como origem JavaScript e http://localhost:3000/callback como URI de redirecionamento. Preencha GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET.
3. Em GOOGLE_APP_ID, use o número numérico do projeto Google Cloud. Crie uma chave de API para GOOGLE_PICKER_KEY, restrita ao Google Picker e aos sites autorizados, incluindo http://localhost:3000/* em desenvolvimento. Essa chave é usada no navegador. O segredo OAuth e a chave da IA ficam no servidor.
4. Configure AI_KEY, AI_URL e AI_MODEL. O exemplo usa Chat Completions com resposta JSON, com modelo configurável. O provedor precisa aceitar response_format json_object e max_completion_tokens. A API pode gerar custos. A aplicação não usa os créditos nem a API Manus do Team Celeris.
5. Entre com Google. Para testar, escolha Ata e cole nas notas “Reunião de planejamento em 12/03. Ana e João decidiram revisar o orçamento. João enviará a planilha até 15/03.” Clique em Preencher com IA, confira as lacunas e revise os dados antes de salvar.

## Usar um modelo no Drive

Crie um Google Docs nativo com uma única guia. Cole o conteúdo de exemplo.txt, remova os sinais # e formate os títulos no Docs. Mantenha cada marcador inteiro, sem quebrar linhas nem misturar estilos. Use o corpo do documento ou tabelas simples. Cabeçalhos, rodapés, desenhos e abas adicionais não são lidos pela prévia. Converta DOCX em Google Docs antes de selecionar.

Use Abrir do Drive e escolha esse modelo. Preencha os campos e clique em Salvar no Drive. O servidor copia o original e substitui os marcadores na cópia, mantendo o layout do Docs. Cada clique cria outro arquivo. Confira a pasta e suas permissões de compartilhamento, inclusive as herdadas. Para uma impressão fiel, abra a cópia no Docs. A prévia local mostra texto. Modelos locais ou modificados na guia Modelo são enviados como novo documento de texto simples. Não edite o original no Drive durante o preenchimento.

## Publicação independente

Use um servidor Node 24 com armazenamento persistente e uma única instância. O ZIP não roda em hospedagem apenas estática, como Cloudflare Pages sem backend. Há um Dockerfile opcional. Exemplo para Docker com volume persistente, depois de configurar o .env para produção:

    docker build -t solmar-docs .
    docker run -d --name solmar-docs --env-file .env -e HOST=0.0.0.0 -e DB=/data/usage.sqlite -p 127.0.0.1:3000:3000 -v solmar-dados:/data solmar-docs

Use proxy reverso com HTTPS para a porta local 3000. Ajuste ORIGIN para o domínio HTTPS sem barra final. Atualize a origem, o callback e as restrições do Picker no Google. Antes de abrir ao público, configure as páginas de privacidade e suporte, o consentimento e a verificação que o Google solicitar. Defina limites de gastos no provedor e de requisições no proxy. Teste com contas reais separadas e documentos descartáveis antes do lançamento.

## Cota, sessões e dados

- Duas gerações por conta Google por dia civil em America/Sao_Paulo. O servidor reserva uma vaga antes da chamada, devolve em caso de erro tratado e recusa a terceira com HTTP 429. Desfazer ou descartar uma resposta válida não devolve a cota. Uma queda abrupta durante a geração pode manter a reserva. Atualize a página após salvar se o contador estiver desatualizado.
- SQLite guarda identificador Google, dia e contagem. Preserve o arquivo DB entre reinícios e controle o acesso aos backups. Sessões e tokens duram até cerca de 58 minutos na memória. Reiniciar encerra sessões. O login usa armazenamento temporário da aba para restaurar o rascunho após o redirecionamento. Salve antes de sair, atualizar ou fechar a janela.
- A IA recebe texto do modelo, campos e notas quando o usuário solicita preenchimento. Evite dados sensíveis. A cota é por conta, sem limite global de despesas. Não há cadastro local, sincronização automática ou histórico no servidor.
- Referências de integração: https://developers.google.com/workspace/drive/picker/guides/overview e https://developers.google.com/workspace/docs/api/how-tos/merge
