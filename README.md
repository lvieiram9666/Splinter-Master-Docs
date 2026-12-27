# BuroKratos

Editor de documentos com preenchimento assistido por IA e acesso exclusivo por e-mail e senha.

## Deploy no Cloudflare Workers

O deploy usa `worker.js` como backend e o binding `ASSETS` para servir a interface. A configuração está em `wrangler.jsonc`.

### Secrets obrigatórios no Worker

Cadastre em **Settings → Variables and Secrets**:

- `SUPABASE_URL`: URL do projeto Supabase.
- `SUPABASE_SERVICE_ROLE_KEY`: chave secreta service_role do Supabase. Nunca use no navegador.
- `MANUS_API_KEY`: chave da API da Manus. Cadastre como Secret; nunca coloque o valor no repositório.

A chave é armazenada somente como Secret no Cloudflare e nunca é enviada ao navegador.

### Autenticação

A página `/entrar` oferece cadastro e login exclusivamente por e-mail e senha. O cadastro por e-mail é confirmado pelo backend do Supabase Auth na criação do usuário, portanto não depende de envio de e-mail. A senha nunca é gravada na tabela `profiles` nem nas sessões da aplicação.

### Supabase

A migration cria a tabela privada `app_sessions` e funções RPC para consumir, consultar e devolver ações de IA. A aplicação acessa essas estruturas exclusivamente com `service_role`, no backend.

As sessões ficam persistidas no Supabase. O limite diário de 10 ações é aplicado atomicamente no banco, no fuso de São Paulo. A organização e a transcrição usam tarefas assíncronas da Manus; o Worker acompanha o resultado e devolve o crédito interno quando a tarefa falha. Os créditos internos do BuroKratos são independentes do saldo variável da conta Manus.

### Desenvolvimento

```bash
npm install
npm run dev
```

Para publicar: `npm run deploy`.

O backend publicado usa `worker.js` no Cloudflare Workers.
