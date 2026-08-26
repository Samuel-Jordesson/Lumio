# Deploy

Stack em produção: **backend no Railway**, **frontend na Vercel**, **PostgreSQL no Railway**.

Este arquivo substitui `deploy.md`, `DEPLOY_RAPIDO.md`, `DEPLOY_RENDER.md` e
`deploy-railway-vercel.md`, que descreviam tentativas em plataformas diferentes e
tinham instruções conflitantes entre si.

## 1. Banco (Railway)

Crie um serviço PostgreSQL no projeto. O Railway injeta `DATABASE_URL`
automaticamente nos outros serviços do mesmo projeto.

## 2. Backend (Railway)

Root directory: `backend/`. A configuração de build/health check está em
[railway.json](railway.json).

O `npm start` roda `wait-for-db.js` → `prisma migrate deploy` → servidor.
**Não use `prisma db push` em produção** — ele aplica o schema sem registrar
histórico, o que já deixou a pasta `prisma/migrations/` defasada uma vez.

Variáveis obrigatórias (o servidor recusa subir sem elas):

| Variável | Observação |
| --- | --- |
| `DATABASE_URL` | automático do Railway |
| `JWT_SECRET` | mínimo 32 caracteres em produção |

Opcionais:

| Variável | Para quê |
| --- | --- |
| `NODE_ENV` | use `production` |
| `PORT` | padrão 5000 |
| `CORS_ORIGINS` | domínios extras, separados por vírgula |
| `GOOGLE_CLIENT_ID` | login com Google |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | push notifications |
| `VAPID_SUBJECT` | `mailto:` do responsável |

Gerar segredos:

```bash
# JWT_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Par VAPID para push
npx web-push generate-vapid-keys
```

Sem as chaves VAPID o app funciona normalmente, apenas sem notificações push
fora da aba — o servidor loga um aviso no boot.

## 3. Frontend (Vercel)

Root directory: `frontend/`. A configuração está em
[frontend/vercel.json](frontend/vercel.json) (framework Vite, SPA rewrite,
cache imutável em `/assets`).

| Variável | Valor |
| --- | --- |
| `VITE_API_URL` | URL pública do backend no Railway |

## 4. Anexos (importante)

Imagens, vídeos, áudios e arquivos são gravados em **disco**, em `backend/uploads/`,
e servidos por `/uploads`. O banco guarda apenas a URL.

**No Railway o disco é efêmero**: sem configuração extra, os arquivos enviados
somem a cada novo deploy (o container é recriado do zero). Duas saídas:

1. **Volume persistente do Railway** — crie um volume montado em
   `/app/backend/uploads`. É a mudança menor e resolve o problema.
2. **Storage externo** (S3, R2, Cloudinary) — a troca fica contida em
   `save` e `remove` de [backend/src/lib/storage.js](backend/src/lib/storage.js);
   o resto do código só lida com a URL devolvida.

Posts antigos com imagens em Base64 continuam funcionando: o backend devolve os
dois formatos e o frontend renderiza ambos.

## 4.2 Chamadas de voz e vídeo

Áudio e vídeo trafegam **direto entre os navegadores** (WebRTC). O servidor só
encaminha a sinalização pelo Socket.io, então não há custo de banda por chamada.

Dois pontos que valem atenção:

1. **HTTPS é obrigatório.** `getUserMedia` (acesso a microfone e câmera) só
   funciona em contexto seguro. Em `localhost` funciona; em produção, sem HTTPS
   o navegador nem pede permissão. Vercel e Railway já servem por HTTPS.
2. **Só STUN configurado.** Hoje usamos STUN público, que resolve a maioria das
   redes domésticas. Em NAT mais restritivo (parte das operadoras móveis e redes
   corporativas) a conexão não se estabelece e seria preciso um servidor **TURN**,
   que retransmite a mídia. TURN consome banda e normalmente é um serviço pago
   (Twilio, Metered, ou coturn próprio). Os servidores ficam em `ICE_SERVERS`, em
   [frontend/src/contexts/CallContext.tsx](frontend/src/contexts/CallContext.tsx).

**Chamadas em grupo** (salas de voz do Chat geral) usam topologia em **malha**:
cada participante abre uma conexão direta com cada um dos outros. Não custa nada
ao servidor, mas o envio de cada pessoa é multiplicado pelo número de
participantes. Funciona bem até ~6 pessoas — por isso o limite de 8 em
[backend/src/lib/voiceRooms.js](backend/src/lib/voiceRooms.js). Para grupos
maiores o caminho é um **SFU** (servidor que recebe uma cópia e redistribui,
como LiveKit ou mediasoup).

Uma chamada não sobrevive a um **recarregamento da página** — o estado vive na
memória do navegador. Navegar dentro do app mantém a chamada ativa.

## 4.1 CORS

As origens permitidas vivem em [backend/src/lib/cors.js](backend/src/lib/cors.js):
localhost, mais os padrões `*.vercel.app`, `*.onrender.com` e `*.railway.app`.
Para liberar um domínio próprio, use `CORS_ORIGINS` em vez de editar o código.

## Health check

`GET /api/health` responde `200` com `database: "Connected"`, ou `503` se o
Postgres estiver fora. É o endpoint usado pelo health check do Railway.
