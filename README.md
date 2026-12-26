# Splinter Master Docs

Editor de documentos com preenchimento assistido por IA, login Google e integração com Google Drive.

## Deploy no Cloudflare Workers

O deploy usa `worker.js` como backend e o binding `ASSETS` para servir a interface. A configuração está em `wrangler.jsonc`.

### Secrets obrigatórios no Worker

Cadastre em **Settings → Variables and Secrets**:

- `SUPABASE_URL`: URL do projeto Supabase.
- `SUPABASE_SERVICE_ROLE_KEY`: chave secreta service_role do Supabase. Nunca use no navegador.
- `SESSION_ENCRYPTION_KEY`: segredo aleatório forte usado para criptografar tokens Google guardados nas sessões.
- `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`: credenciais OAuth do Google.
- `AI_KEY`: chave da API de IA.

Variáveis opcionais: `AI_URL`, `AI_MODEL`, `AI_TRANSCRIPTION_URL`, `AI_TRANSCRIPTION_MODEL`, `GOOGLE_APP_ID`, `GOOGLE_PICKER_KEY`.

### Google OAuth

Adicione como URI de redirecionamento autorizada no cliente OAuth:
`https://SEU-DOMINIO/callback`

Use o domínio definitivo do Worker ou o domínio personalizado. O fluxo solicita acesso offline ao Google para renovar o token de Drive.

### Supabase

A migration cria a tabela privada `app_sessions` e funções RPC para consumir, consultar e devolver ações de IA. A aplicação acessa essas estruturas exclusivamente com `service_role`, no backend.

As sessões ficam persistidas no Supabase. Os tokens Google são criptografados com AES-GCM antes de serem armazenados. O limite diário de duas ações é aplicado atomicamente no banco, no fuso de São Paulo.

### Desenvolvimento

```bash
npm install
npm run dev
```

Para publicar: `npm run deploy`.

O servidor Node original permanece em `server.js`; o Worker usa `worker.js`.
