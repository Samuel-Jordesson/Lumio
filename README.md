# Lumio

Rede social da comunidade de Barcarena. Reúne feed de publicações, mensagens privadas, salas de chat público e chamadas de voz e vídeo em um só lugar.

---

## Como funciona o aplicativo

O Lumio é dividido em duas partes que rodam separadas:

- **Frontend** (pasta `frontend`) — o site em si, o que você vê no navegador. Feito em React.
- **Backend** (pasta `backend`) — o servidor que guarda os dados, verifica quem é você e entrega as mensagens. Feito em Node.js, com banco PostgreSQL.

As duas conversam de dois jeitos ao mesmo tempo:

- Por **requisições HTTP**, para coisas que acontecem quando você pede: abrir o feed, publicar, seguir alguém.
- Por **WebSocket** (Socket.io), para coisas que precisam chegar sozinhas: uma mensagem nova, alguém entrando numa chamada, uma notificação.

As chamadas de voz e vídeo usam **WebRTC**. O servidor só apresenta os participantes uns aos outros; o áudio e o vídeo trafegam direto entre os navegadores, sem passar pelo servidor.

---

## Como criar uma conta

O Lumio é **fechado por convite**. Não existe cadastro aberto: para criar uma conta é preciso ter um código gerado por um administrador.

1. Abra o Lumio e clique em **Criar conta** (ou vá direto para `/register`).
2. Digite o **código de convite** que você recebeu, no formato `XXXX-XXXX-XXXX`. Pode colar com ou sem hífen, em maiúscula ou minúscula.
3. Clique em **Verificar código**. Se estiver certo, aparece *"Código válido! Faça seu cadastro."* e o formulário se abre.
4. Preencha:
   - **Nome** — como as pessoas vão te ver.
   - **Usuário** — seu identificador único, usado no endereço do seu perfil. Não pode repetir o de outra pessoa.
   - **Email** — precisa ser um email válido e ainda não cadastrado.
   - **Senha** — mínimo de **6 caracteres**.
5. Clique em cadastrar. Você já entra logado, sem etapa de confirmação por email.

Cada código serve para **uma única conta**. Depois de usado ele não funciona mais, nem se a conta criada por ele for apagada depois.

Para entrar depois, use `/login` com email e senha. A sessão fica salva no navegador, então você não precisa logar toda vez.

---

## Administração

### Criar o primeiro administrador

Como o cadastro exige convite, a primeira conta de admin precisa ser criada por fora — é ela que gera o primeiro convite:

```bash
cd backend
npm run create-admin -- <email> <senha> [usuario] [nome]
```

Exemplo:

```bash
npm run create-admin -- admin@lumio.dev umaSenhaBoa admin "Administrador"
```

Se o email já existir, a conta é promovida a administrador e a senha é atualizada. Serve também para recuperar o acesso caso a senha do admin se perca.

### O que o administrador vê

Ao entrar, aparecem duas abas a mais no menu lateral, sob o título **Administração**:

**Usuários** — lista todas as contas, com busca por nome, usuário ou email. Em cada pessoa há quatro ações:

| Ação | O que faz |
|---|---|
| Tornar administrador | Dá acesso ao painel. Pode ser desfeito. |
| Impedir de enviar mensagens | A pessoa continua usando o Lumio, mas não envia nada nas conversas privadas nem no chat geral. |
| Bloquear acesso | A conta para de funcionar imediatamente, mesmo se a pessoa já estiver logada. |
| Apagar usuário | Remove a conta e tudo que é dela. Não dá para desfazer. |

**Convites** — o botão **Convidar** gera um código novo. A lista tem duas abas, *Disponíveis* e *Utilizados*; nos utilizados aparece quem entrou com cada código e quando. Um código ainda não usado pode ser copiado ou cancelado.

O administrador também pode **apagar publicações de qualquer pessoa**: no feed, o ícone de lixeira aparece no canto dos posts alheios.

### Proteções

Algumas ações são recusadas de propósito, para evitar perder o acesso por engano:

- O admin não altera nem apaga a própria conta pelo painel.
- Uma conta de administrador não pode ser apagada direto: é preciso remover o cargo antes.
- Cargo, bloqueio e silenciamento são conferidos no servidor a cada requisição, não gravados no token. Rebaixar ou bloquear alguém tem efeito imediato, sem esperar a sessão de sete dias expirar.

---

## Como usar

### Feed

A página inicial tem duas abas:

- **Feed** — todas as publicações da rede.
- **Seguindo** — só de quem você segue.

Para publicar, use a caixa no topo. Você pode escrever um texto e anexar imagens, vídeos, áudios ou arquivos. Em cada publicação dá para curtir e comentar; o comentário abre num modal, sem sair da página.

### Explorar

Busca no topo e abas para filtrar o resultado entre **Posts**, **Usuários**, **Fotos** e **Vídeos**. A busca não diferencia maiúsculas de minúsculas.

### Perfil

Em `/profile/seu-usuario` ficam sua foto, capa, bio, link e suas publicações, além da contagem de seguidores e de quem você segue. O botão de editar (o ícone de lápis) abre a edição do seu próprio perfil.

Quem não tem foto aparece com um círculo colorido e a inicial do nome — a cor é sempre a mesma para a mesma pessoa.

### Mensagens

Conversas privadas, uma a uma. Digitando aparece o indicador para a outra pessoa, e as mensagens chegam na hora.

O botão **+** ao lado do campo de texto abre um menu para enviar imagem, vídeo, áudio ou arquivo. Também dá para mandar figurinhas, que aparecem menores que as fotos; clicar numa figurinha permite adicioná-la às suas. Fotos abrem em tela cheia ao clicar.

No topo da conversa há dois botões de chamada: **voz** e **vídeo**.

### Chat geral

Salas públicas, abertas a qualquer pessoa. A lista fica na lateral, com busca e um botão para criar sala nova. Ao criar, você escolhe o tipo:

- **Sala de mensagens** — conversa em texto, como um grupo.
- **Sala de chamada** — sala de voz e vídeo no estilo do Discord: as pessoas entram e saem quando quiserem.

### Chamadas

Funcionam em dois formatos:

- **Um para um**, a partir do topo de uma conversa privada. Quem recebe vê um aviso com opção de aceitar ou recusar.
- **Em grupo**, nas salas de chamada do chat geral. Limite de **8 pessoas** por sala.

Durante a chamada você pode:

- Ligar e desligar o microfone.
- Ligar e desligar a câmera.
- **Transmitir a tela** para todos os participantes.
- **Minimizar** a chamada e continuar usando o aplicativo — ela fica num canto e o áudio continua.

A grade de vídeo se ajusta sozinha: uma pessoa ocupa a tela inteira, duas ficam lado a lado, quatro formam um quadrado de dois por dois, e assim por diante conforme o formato da janela.

**Você pode entrar em chamadas mesmo sem câmera ou microfone.** Nesse caso você vê e ouve os outros, sem ser visto ou ouvido. Se tiver só um dos dois, o Lumio usa o que existe em vez de falhar.

Na primeira chamada o navegador vai pedir permissão de câmera e microfone. Se você negar sem querer, o navegador guarda essa decisão e não pergunta de novo — vá em **Configurações > Chamadas** para liberar, ou clique no cadeado ao lado do endereço.

### Notificações

O sino no topo mostra curtidas, comentários, seguidores novos e mensagens. Para receber avisos com o navegador fechado, ative as notificações em **Configurações**.

### Configurações

Página própria, com menu lateral:

- **Conta** — alterar email, usuário e senha.
- **Notificações** — ligar ou desligar os avisos do navegador.
- **Tema** — claro ou escuro. A escolha fica salva no seu perfil, então acompanha você em qualquer dispositivo onde entrar.
- **Chamadas** — conceder e conferir as permissões de câmera e microfone.
- **Sair** — encerra a sessão, com confirmação antes.

### No celular

O layout se adapta: a caixa de publicar vai para o topo e a navegação fica numa barra embaixo, com acesso ao feed, explorar, chat geral, mensagens e perfil.

Transmitir a tela é a única função que não funciona no celular, porque praticamente nenhum navegador móvel oferece esse recurso.

---

## Limites de arquivo

| Tipo | Tamanho máximo |
|---|---|
| Imagem | 10 MB |
| Vídeo | 100 MB |
| Áudio | 25 MB |
| Documento | 25 MB |

Formatos aceitos: JPEG, PNG, GIF e WebP; MP4 e WebM; MP3, WAV, OGG e WebM; PDF, ZIP, TXT, CSV, Word e Excel.

A lista é fechada de propósito. SVG ficou de fora porque é XML e pode conter scripts.

---

## Tecnologias

**Frontend:** React 18 com TypeScript, Vite, React Router, Tailwind CSS, React Query, React Hook Form, Lucide React, Socket.io Client.

**Backend:** Node.js com Express, Prisma como ORM, PostgreSQL, JWT para autenticação, bcryptjs para senhas, Multer para upload, Socket.io para tempo real.

---

## Instalação para desenvolvimento

### Pré-requisitos

- Node.js 18 ou superior
- PostgreSQL 14 ou superior, rodando localmente

### 1. Clonar e instalar

```bash
git clone https://github.com/Samuel-Jordesson/Lumio.git
cd Lumio
npm run install:all
```

### 2. Criar o banco

```bash
sudo -u postgres createdb lumio
```

### 3. Configurar o backend

Crie o arquivo `backend/.env`:

```bash
cd backend

cat > .env <<EOF
DATABASE_URL="postgresql://usuario:senha@localhost:5432/lumio"
JWT_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
PORT=5000
NODE_ENV=development
EOF
```

Ajuste `usuario` e `senha` para os do seu PostgreSQL.

O servidor recusa iniciar se `DATABASE_URL` ou `JWT_SECRET` estiverem faltando, ou se o `JWT_SECRET` ainda for um valor de exemplo. É proposital: falhar no boot é melhor do que descobrir o problema depois, em produção.

Variáveis opcionais:

- `CORS_ORIGINS` — endereços extras autorizados, separados por vírgula.

### 4. Preparar o banco

```bash
cd backend
npx prisma generate
npx prisma migrate deploy
```

### 5. Rodar

```bash
# na raiz do projeto
npm run dev
```

### 6. Criar o administrador

Sem isso não é possível criar nenhuma conta, já que o cadastro exige convite:

```bash
cd backend
npm run create-admin -- admin@lumio.dev umaSenhaBoa admin "Administrador"
```

- Frontend: http://localhost:3000
- Backend: http://localhost:5000

### Testes

```bash
cd backend && npm test          # testes do servidor
cd frontend && npx tsc --noEmit # checagem de tipos
cd frontend && npm run build    # build de produção
```

---

## Estrutura do banco

| Tabela | Guarda |
|---|---|
| `users` | contas, perfil, cargo, bloqueios, tema escolhido, inscrição de notificação push |
| `posts` | publicações e suas mídias |
| `likes` | curtidas |
| `comments` | comentários |
| `follows` | quem segue quem |
| `conversations` | conversas privadas |
| `messages` | mensagens das conversas |
| `chat_rooms` | salas do chat geral (texto ou chamada) |
| `global_messages` | mensagens das salas |
| `stickers` | figurinhas |
| `notifications` | notificações |
| `conversation_participants` | quem participa de cada conversa |
| `invite_codes` | convites gerados, usados e disponíveis |

---

## API

### Autenticação

- `POST /api/auth/verify-invite` — conferir um código de convite
- `POST /api/auth/register` — criar conta (exige convite)
- `POST /api/auth/login` — entrar
- `GET /api/auth/me` — dados de quem está logado

### Usuários

- `GET /api/users/search` — buscar
- `GET /api/users/:username` — perfil
- `GET /api/users/:username/posts` — publicações da pessoa
- `PUT /api/users/profile` — atualizar perfil
- `POST /api/users/:username/follow` — seguir
- `DELETE /api/users/:username/follow` — deixar de seguir

### Posts

- `GET /api/posts` — feed
- `POST /api/posts` — publicar
- `POST /api/posts/:id/like` — curtir ou descurtir
- `GET /api/posts/trending` — em alta

### Conversas

- `GET /api/conversations` — lista
- `POST /api/conversations` — iniciar
- `GET /api/conversations/:id/messages` — mensagens
- `POST /api/conversations/:id/messages` — enviar

### Chat geral

- `GET /api/global-chat/rooms` — salas
- `POST /api/global-chat/rooms` — criar sala
- `GET /api/global-chat/rooms/:roomId/messages` — mensagens da sala
- `POST /api/global-chat/rooms/:roomId/messages` — enviar na sala

### Administração

Todas exigem uma conta com papel de administrador.

- `GET /api/admin/users` — listar contas
- `PATCH /api/admin/users/:id` — mudar cargo, bloqueio ou permissão de mensagem
- `DELETE /api/admin/users/:id` — apagar conta
- `GET /api/admin/invites` — listar convites
- `POST /api/admin/invites` — gerar convite
- `DELETE /api/admin/invites/:id` — cancelar convite não usado
- `DELETE /api/admin/posts/:id` — apagar publicação de qualquer pessoa

### Outros

- `GET /api/notifications` — notificações
- `GET /api/stickers` — figurinhas
- `GET /api/health` — estado do servidor e do banco

O feed usa paginação por cursor, e não por número de página: cada resposta traz um ponteiro para continuar de onde parou.

---

## Segurança

- Cadastro fechado por convite, com código gerado por CSPRNG. O código é consumido na mesma transação que cria a conta, então dois cadastros simultâneos com o mesmo código não passam os dois.
- Cargo e bloqueios lidos do banco a cada requisição, nunca do token.
- Senhas guardadas como hash bcrypt, nunca em texto puro.
- Autenticação por JWT.
- Rate limiting nas rotas da API, mais restrito no login e no cadastro.
- Upload com lista fechada de tipos aceitos. A extensão do arquivo salvo vem de uma tabela interna, nunca do nome enviado pelo cliente.
- Arquivos servidos com `X-Content-Type-Options: nosniff`. Só imagem, vídeo e áudio abrem no navegador; o resto é baixado.
- Links de perfil validados: `javascript:` e `data:` são bloqueados, e links externos abrem com `rel="noopener noreferrer"`.
- Toda operação de editar ou apagar confere a posse do conteúdo na própria consulta ao banco.
- CORS com lista explícita de origens.

---

## Deploy

- **Backend**: Railway, com PostgreSQL. Configure `DATABASE_URL`, `JWT_SECRET` e `NODE_ENV=production`.
- **Frontend**: Vercel, com a pasta raiz apontando para `frontend` e a variável `VITE_API_URL` com o endereço do backend.

Dois pontos a resolver antes de usar em produção para valer:

1. **Os arquivos enviados ficam em disco local.** No Railway esse disco é temporário e se perde a cada deploy. Antes de abrir ao público, migre para um armazenamento externo (S3, R2 ou Cloudinary) ou configure um volume persistente.
2. **As chamadas usam apenas servidores STUN.** Em redes mais fechadas, como de empresas e algumas operadoras móveis, a conexão direta não se estabelece e a chamada falha. Resolver isso exige um servidor TURN.

---

## Licença

MIT. Veja o arquivo `LICENSE`.
