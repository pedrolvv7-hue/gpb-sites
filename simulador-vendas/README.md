# Simulador de notificações de vendas (Cakto)

PWA responsiva em português para simular notificações de vendas em demonstrações e testes.
As notificações têm o nome **Cakto**, o ícone fornecido, o título **"Venda aprovada!"** e a mensagem **"Venda de R$ {valor} realizada."**

## O que tem

- **Três modos de envio**
  - **Prévia no site**: notificações desenhadas dentro da página. Não pede permissão. Aceita até 50.000 com velocidade 1×, 10×, 100× ou máxima (50.000 em cerca de 1 segundo).
  - **Aparelho (site aberto)**: notificações reais do sistema via service worker, enquanto a página estiver aberta. Não precisa de servidor.
  - **Web Push (site fechado)**: o servidor guarda o envio numa fila persistente e dispara as notificações mesmo com o site e o navegador fechados (onde o sistema permitir).
- Configuração de quantidade (1 a 50.000), intervalo em segundos ou minutos e valor em reais com máscara brasileira.
- Prévia da notificação atualizada em tempo real.
- Iniciar, pausar, continuar e cancelar. Contador de enviadas e restantes, barra de progresso, contagem até a próxima e duração estimada.
- Histórico das 200 últimas notificações, salvo no aparelho.
- Configurações salvas no aparelho (`localStorage`).
- A permissão de notificações só é pedida quando o usuário toca em **"Ativar notificações"**.
- Instalável (manifest + service worker), funciona offline nos modos que não dependem do servidor.

## Limites de frequência

- Intervalo mínimo: **10 ms em todos os modos** (aceita ms, segundos ou minutos).
- Web Push: o servidor entrega no máximo `MAX_PUSH_PER_SECOND` notificações por segundo por aparelho (padrão 10). Com intervalos menores, elas saem nesse ritmo. O servidor processa em lotes de 5 s, sem um temporizador por notificação.
- Som: o arquivo `public/sounds/venda.mp3` toca a cada notificação enquanto o site está aberto (no máximo um a cada 150 ms). Nas notificações do sistema (tela inicial e tela bloqueada) o celular usa o som padrão; navegadores não permitem som personalizado.

Intervalo máximo: 1440 minutos. Valor: R$ 0,01 a R$ 1.000.000,00. Os limites são validados no navegador **e** no servidor (`public/shared/rules.js` é o mesmo arquivo nos dois lados).

**O sistema operacional pode atrasar, agrupar, silenciar ou bloquear notificações** (economia de bateria, "Não perturbe", modo foco, limites do Android, iOS, Windows e macOS). Os serviços de push (Google, Apple, Mozilla, Microsoft) também podem limitar a frequência. O site não controla isso, e a interface avisa o usuário.

## Como funciona por dentro

**Navegador.** Nos modos locais existe um único `setTimeout` para o próximo envio e um único `setInterval` de 250 ms para a contagem regressiva. Na prévia, quando o intervalo é menor que o ciclo do navegador, o mesmo temporizador processa em lote todas as notificações vencidas. Nenhum modo cria um temporizador por notificação.

**Servidor** (`server/`):
- `db.js`: SQLite embutido no Node (`node:sqlite`). A tabela `jobs` é a fila: um envio de 50.000 notificações ocupa **uma linha**, com `sent`, `total` e `next_at`.
- `dispatcher.js`: um único laço por segundo busca os envios com `next_at` vencido (até `MAX_SENDS_PER_SECOND`), adia o `next_at` antes de enviar (evita duplicidade) e registra o resultado. Se o servidor ficar parado, ao voltar envia uma e continua do intervalo normal, sem rajada.
- Falhas: 404/410 desativam a inscrição e encerram o envio; 429 respeita `Retry-After`; erros temporários usam espera crescente (2 s, 4 s, 8 s… até 5 min) e o envio é interrompido após 5 falhas seguidas; 400/403/413 encerram com mensagem sobre as chaves VAPID.
- `service.js`: inscrições, token por aparelho (guardado só como hash SHA-256), um envio ativo por aparelho, pausar/continuar/cancelar.
- `app.js`: API REST, CORS opcional, limite de requisições por IP, arquivos estáticos.

### API

Todas as rotas, exceto `/api/config` e o cadastro, exigem `Authorization: Bearer <token>`.

| Método | Rota | Função |
|---|---|---|
| GET | `/api/config` | Chave VAPID pública e limites |
| POST | `/api/subscriptions` | Cadastra a inscrição de push, devolve o token |
| POST | `/api/subscriptions/renew` | Atualiza o endpoint (troca feita pelo navegador) |
| DELETE | `/api/subscriptions` | Remove a inscrição e os envios |
| POST | `/api/test` | Envia uma notificação de teste |
| POST | `/api/jobs` | Cria um envio `{ total, intervalValue, intervalUnit, amountCents }` |
| GET | `/api/jobs/current` | Envio atual + histórico recente |
| POST | `/api/jobs/:id/pause` \| `resume` \| `cancel` | Controle |
| POST | `/api/jobs/cancel-all` | Cancela todos os pendentes do aparelho |
| GET | `/healthz` | Verificação de saúde |

## Instalação local

Requisito: **Node.js 22.13 ou superior**.

```bash
cd simulador-vendas
```

```bash
npm install
```

```bash
npm run vapid
```

Copie `.env.example` para `.env`, cole as duas chaves geradas em `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY` e preencha `VAPID_SUBJECT` com um e-mail de contato. Depois:

```bash
node --env-file=.env --disable-warning=ExperimentalWarning server/index.js
```

Abra http://localhost:3000. Em `localhost` o service worker funciona sem HTTPS. Em qualquer outro endereço é obrigatório HTTPS.

Testes automatizados (regras, fila, falhas, API):

```bash
npm test
```

Sem as chaves VAPID o servidor sobe normalmente, com o Web Push desativado. A prévia e o modo "Aparelho" continuam funcionando.

## Configuração do Web Push

1. Gere o par de chaves uma única vez com `npm run vapid`. **Não troque as chaves depois de publicar**: todas as inscrições existentes deixam de funcionar e os usuários precisam ativar de novo.
2. A chave privada é segredo: coloque apenas nas variáveis de ambiente do servidor, nunca no código ou no repositório.
3. `VAPID_SUBJECT` deve ser `mailto:seu-email` ou a URL do site.
4. No aparelho: abra o site em HTTPS, toque em **Ativar notificações**, aceite a permissão e use **Enviar teste**.

Compatibilidade:
- **Android** (Chrome, Edge, Firefox, Samsung Internet): funciona no navegador ou instalado.
- **iPhone/iPad**: iOS/iPadOS 16.4 ou superior, **somente** depois de "Compartilhar → Adicionar à Tela de Início" e abrir o app pela tela inicial.
- **Desktop** (Chrome, Edge, Firefox, Safari 16+): funciona; com o navegador totalmente fechado, Chrome e Edge só entregam se estiverem rodando em segundo plano.
- Janelas anônimas normalmente não aceitam Web Push.
- No desktop, o sistema costuma mostrar o domínio do site em vez de "Cakto". O nome "Cakto" aparece como nome do app quando a PWA está instalada (vem do `manifest.webmanifest`).

## Publicação atual (Vercel + Supabase)

- Interface: https://simulador-vendas-cakto.vercel.app (projeto Vercel `simulador-vendas-cakto`, arquivos de `public/`).
- Backend: Edge Function `simulador` no Supabase (projeto `xjzobdhgdztihgdbxfgc`), código em `supabase/functions/simulador/index.ts`.
- Fila: tabelas no schema `simulador` (`supabase/migrations/001_simulador.sql`), não expostas pela API pública.
- Agendamento: `pg_cron` roda `simulador.kick()` a cada 5 s. A função só aciona a Edge Function quando existe envio vencendo nos próximos 5 s; a Edge Function espera o horário exato de cada notificação, então o intervalo é respeitado com precisão.
- Segredos da Edge Function (Supabase → Edge Functions → Secrets): `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `DISPATCH_SECRET`, `ALLOWED_ORIGINS`, `PUSH_MIN_INTERVAL_SEC`. O mesmo `DISPATCH_SECRET` fica em `simulador.settings` para o `pg_cron`.
- `public/config.js` usa o servidor Node local em `localhost` e a Edge Function no endereço publicado.

Para montar em outro projeto Supabase:
1. Rode `supabase/migrations/001_simulador.sql` no SQL Editor.
2. Cadastre os segredos acima e publique a função: `SUPABASE_PROJECT_REF=<ref> SUPABASE_ACCESS_TOKEN=<token> node scripts/deploy-supabase.mjs` (ou `supabase functions deploy simulador --no-verify-jwt` depois de copiar `public/shared/rules.js` para a pasta da função).
3. No SQL Editor:
   ```sql
   insert into simulador.settings (key, value) values
     ('dispatch_url', 'https://<ref>.supabase.co/functions/v1/simulador/dispatch'),
     ('dispatch_secret', '<mesmo DISPATCH_SECRET>')
   on conflict (key) do update set value = excluded.value;
   ```
4. Troque o endereço em `public/config.js` e republique a interface.

Atenção: no plano gratuito o Supabase pausa projetos sem uso por cerca de uma semana. Pausado, o Web Push para; reative no painel.

## Outras formas de publicar o servidor Node

O backend precisa de um **processo contínuo** (o agendador roda a cada segundo) e de **disco persistente** para o SQLite. Por isso não use funções serverless (Vercel Functions, Netlify Functions) para o servidor.

### Opção 1: Render, Railway ou Fly.io (site e API juntos)

1. Crie um serviço web apontando para este repositório, com diretório raiz `simulador-vendas`.
2. Build: `npm ci`. Start: `npm start`. (Ou use o `Dockerfile`.)
3. Crie um **disco/volume persistente** montado em `/data` e defina `DATABASE_PATH=/data/simulador.db`.
4. Defina `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT`.
5. Use **uma única instância** (o agendador foi feito para um processo só; duas instâncias com o mesmo banco poderiam duplicar envios).
6. O HTTPS é fornecido pela plataforma.

### Opção 2: VPS com Docker

```bash
docker build -t simulador-vendas .
```

```bash
docker run -d --name simulador --restart unless-stopped -p 3000:3000 -v simulador-data:/data --env-file .env simulador-vendas
```

Coloque um proxy com HTTPS na frente (Caddy, Nginx + Let's Encrypt). Exemplo com Caddy:

```
simulador.seudominio.com.br {
  reverse_proxy localhost:3000
}
```

### Opção 3: interface separada do backend

A pasta `public/` é estática e pode ir para Vercel, Netlify ou Cloudflare Pages (sem build). O `vercel.json` desta pasta já serve `public/` sem build: na Vercel, importe o repositório com **Root Directory** = `simulador-vendas`.

Publicação atual (só a interface): https://simulador-vendas-cakto.vercel.app

Para ligar o Web Push nela:
1. Em `public/config.js`, coloque `apiBase: 'https://endereco-do-backend'`.
2. No backend, defina `ALLOWED_ORIGINS=https://endereco-da-interface`.
3. Publique o backend como na opção 1 ou 2.

Sem backend, a interface sozinha já oferece a prévia e o modo "Aparelho".

## Ícone

`public/icons/cakto-*.png` foram gerados a partir da imagem enviada (200×200 px). As versões de 512 px são ampliações; para melhor nitidez na tela inicial, substitua por um arquivo original em 512×512 ou maior. `badge-96.png` é a silhueta branca usada na barra de status do Android. Se o ícone da Cakto não carregar, a interface usa `generic-192.png`.

## Estrutura

```
simulador-vendas/
├── public/                 PWA (HTML, CSS, JS sem build)
│   ├── index.html
│   ├── styles.css
│   ├── app.js              interface, motor local, integração com a API
│   ├── sw.js               service worker (cache, push, clique, renovação)
│   ├── config.js           endereço da API
│   ├── manifest.webmanifest
│   ├── shared/rules.js     limites, validação e formatação (usado também pelo servidor)
│   └── icons/
├── server/
│   ├── index.js            inicialização e variáveis de ambiente
│   ├── app.js              rotas HTTP
│   ├── service.js          regras de negócio
│   ├── dispatcher.js       agendador e tratamento de falhas
│   └── db.js               SQLite (fila persistente)
├── test/                   testes (node:test)
├── Dockerfile
└── .env.example
```
