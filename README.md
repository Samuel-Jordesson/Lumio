# Lumio

Rede social com cadastro aberto. Reúne feed de publicações, mensagens privadas, salas de chat público e chamadas de voz e vídeo em um só lugar.

---

## Como rodar o sistema

Resumo rápido para rodar o Lumio no seu computador. O passo a passo completo está em **Instalação para desenvolvimento**, mais abaixo.

Você precisa de **Node.js 18+** e de um banco **MySQL 8+** (pode ser no seu computador ou um MySQL remoto).

```bash
# 1. Baixar e instalar as dependências
git clone https://github.com/Samuel-Jordesson/Lumio.git
cd Lumio
npm run install:all

# 2. Configurar o backend (troque usuario, senha, servidor e banco pelos do seu MySQL)
cd backend
cat > .env <<EOF
DATABASE_URL="mysql://usuario:senha@servidor:3306/lumio"
JWT_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
PORT=5000
NODE_ENV=development
EOF

cd ..

# 3. Ligar tudo com um comando só
npm run dev
```

O `npm run dev` faz tudo de uma vez: prepara as tabelas do banco (`prisma migrate deploy` e `prisma generate`) e depois liga o backend e o frontend juntos, no mesmo terminal. Na primeira vez, ele cria sozinho todas as tabelas no MySQL. O banco (`lumio`, no exemplo) precisa já existir e o usuário precisa ter permissão para criar tabelas nele.

Depois abra **http://localhost:3000** no navegador e clique em **Criar conta**. O backend roda em http://localhost:5000.

Se o arquivo `frontend/.env` tiver `VITE_API_URL` apontando para um servidor online, troque para `VITE_API_URL=http://localhost:5000`. Senão, o frontend local vai usar o servidor de produção.

Para parar, aperte `Ctrl + C` no terminal.

---

## Como funciona o aplicativo

O Lumio é dividido em duas partes que rodam separadas:

- **Frontend** (pasta `frontend`) — o site em si, o que você vê no navegador. Feito em React.
- **Backend** (pasta `backend`) — o servidor que guarda os dados, verifica quem é você e entrega as mensagens. Feito em Node.js, com banco MySQL. As imagens, vídeos e arquivos enviados também ficam guardados no banco.

As duas conversam de dois jeitos ao mesmo tempo:

- Por **requisições HTTP**, para coisas que acontecem quando você pede: abrir o feed, publicar, seguir alguém.
- Por **WebSocket** (Socket.io), para coisas que precisam chegar sozinhas: uma mensagem nova, alguém entrando numa chamada, uma notificação.

As chamadas de voz e vídeo usam **WebRTC**. O servidor só apresenta os participantes uns aos outros; o áudio e o vídeo trafegam direto entre os navegadores, sem passar pelo servidor.

---

## Como criar uma conta

O cadastro é **aberto**: qualquer pessoa pode criar uma conta.

1. Abra o Lumio e clique em **Criar conta** (ou vá direto para `/register`).
2. Preencha:
   - **Nome** — como as pessoas vão te ver.
   - **Usuário** — seu identificador único, usado no endereço do seu perfil. Não pode repetir o de outra pessoa.
   - **Email** — precisa ser um email válido e ainda não cadastrado.
   - **Senha** — mínimo de **6 caracteres**.
3. Clique em **Criar conta**. Você já entra logado, sem etapa de confirmação por email.

Para entrar depois, use `/login` com email e senha. A sessão fica salva no navegador, então você não precisa logar toda vez.

---

## Administração

### Criar o primeiro administrador

A conta de administrador é criada pela linha de comando:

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

Além disso, só administradores criam e apagam salas do chat geral.

O administrador também pode **apagar publicações de qualquer pessoa**: no feed, o ícone de lixeira aparece no canto dos posts alheios.

### Administrador principal

Uma conta pode ser marcada como **administrador principal**, definindo o email dela em `ROOT_ADMIN_EMAIL` no `backend/.env`:

```
ROOT_ADMIN_EMAIL=voce@exemplo.com
```

Essa conta:

- **não aparece** na lista de usuários do painel, nem em buscas por nome, usuário ou email — nem para ela mesma;
- **não pode** ser rebaixada, bloqueada, silenciada nem apagada por ninguém, incluindo outros administradores;
- **é sempre administradora**, mesmo que o banco de dados diga o contrário.

Os demais administradores continuam aparecendo e sendo gerenciáveis normalmente. Promover alguém a administrador não torna essa pessoa invisível.

O status fica numa variável de ambiente, e não numa coluna do banco, de propósito: assim nenhuma rota da API tem como concedê-lo ou retirá-lo, nem por engano nem por falha de validação. Para mudar quem é o administrador principal é preciso ter acesso ao servidor.

Um cuidado: o vínculo é pelo **email**. Trocar o email da conta em Configurações faz perder o status até a variável ser atualizada no servidor.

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

Para publicar, use a caixa no topo. Você pode escrever um texto e anexar imagens, vídeos, áudios ou arquivos. Em cada publicação dá para curtir, comentar e compartilhar; o comentário abre num modal, sem sair da página.

**Links são reconhecidos automaticamente.** Enquanto você escreve, o compositor avisa quais trechos vão virar link, e na publicação eles ficam clicáveis. Funciona com ou sem `https://` na frente. Nomes de arquivo como `relatorio.pdf` não viram link.

**Compartilhar** abre uma janela com duas abas: *Contatos*, com as pessoas com quem você já conversa, e *Chat geral*, com as salas de texto. Dá para mandar para vários destinos seguidos sem fechar a janela.

No chat a publicação chega como um **card**: foto, nome, nível e @ de quem publicou, e abaixo o conteúdo — texto, imagem ou vídeo. O card guarda uma referência à publicação, não uma cópia do texto, então acompanha edições do autor. Se a publicação for apagada, o card passa a dizer que ela foi removida.

### Explorar

Busca no topo e abas para filtrar o resultado entre **Posts**, **Usuários**, **Fotos** e **Vídeos**. A busca não diferencia maiúsculas de minúsculas.

**Assuntos (#).** Escreva `#carro` numa publicação e o assunto vira pesquisável. Buscar por `carro` — com ou sem o `#` — traz as publicações marcadas, mesmo que a palavra não apareça solta no texto. As tags ficam clicáveis dentro das publicações e das mensagens.

Ao lado dos resultados há o painel **Em alta**, com os assuntos do momento. O ranking usa as publicações dos últimos 7 dias, com as buscas como sinal secundário — publicar pesa mais que buscar, porque cria conteúdo e custa mais. Cada publicação pode ter até 10 assuntos, para ninguém empurrar um post para dezenas de tags de uma vez.

### Perfil

Em `/profile/seu-usuario` ficam sua foto, capa, bio, link e suas publicações, além da contagem de seguidores e de quem você segue. O botão de editar (o ícone de lápis) abre a edição do seu próprio perfil.

Quem não tem foto aparece com um círculo colorido e a inicial do nome — a cor é sempre a mesma para a mesma pessoa.

### Mensagens

Conversas privadas, uma a uma. Digitando aparece o indicador para a outra pessoa, e as mensagens chegam na hora.

A lista fica ordenada pela conversa mais recente: mandar ou receber mensagem sobe a conversa para o topo. O número vermelho mostra quantas mensagens chegaram desde a última vez que você abriu aquela conversa, e some ao abri-la.

O mesmo número aparece sobre o ícone **Mensagens** no menu lateral, somando todas as conversas — inclusive com o menu recolhido, quando o rótulo some.

**Responder a uma mensagem**, como no WhatsApp: no computador, passe o mouse pela mensagem e clique no ícone de responder; no celular, **arraste a mensagem para a direita**. A citação aparece acima do campo de texto e, depois de enviada, dentro da própria resposta. Se a mensagem original for apagada, a citação deixa de existir.

Clicar no nome ou na foto no topo da conversa abre o perfil da pessoa. O menu de três pontos ao lado das chamadas oferece:

- **Limpar conversa** — apaga as mensagens e mantém o contato na lista.
- **Apagar contato** — tira a conversa da lista e apaga as mensagens.
- **Bloquear** / **Desbloquear** — veja abaixo.

As duas primeiras valem para os dois lados: o Lumio guarda uma única cópia da conversa, não uma por pessoa.

O botão **+** ao lado do campo de texto abre um menu para enviar imagem, vídeo, áudio ou arquivo.

O botão de carinha abre as **figurinhas**, num painel parecido com o do WhatsApp: grade larga, com o botão **Criar** sempre na primeira posição. Aceita PNG, JPG, **GIF** e WebP, então figurinha animada funciona. As figurinhas aparecem menores que as fotos; clicar numa que outra pessoa mandou permite adicioná-la às suas. Fotos abrem em tela cheia ao clicar.

No topo da conversa há dois botões de chamada: **voz** e **vídeo**. O botão de conversar no perfil de alguém já abre a conversa aberta ao lado, em vez de só adicioná-la à lista.

### Bloqueio

Bloquear alguém faz vocês dois pararem de trocar mensagens — nos dois sentidos, para que bloquear não sirva apenas para silenciar a si mesmo. Também desfaz o vínculo de seguir dos dois lados.

A lista de quem você bloqueou fica em **Configurações > Bloqueados**, com o botão de desbloquear.

### Chat geral

Salas públicas: qualquer pessoa lê e escreve em qualquer sala. A lista fica na lateral, com busca.

**Criar salas é exclusivo dos administradores** — para as demais pessoas o botão de criar nem aparece. Ao criar, o administrador escolhe o tipo:

- **Sala de mensagens** — conversa em texto, como um grupo.
- **Sala de chamada** — sala de voz e vídeo no estilo do Discord: as pessoas entram e saem quando quiserem.

Administradores também apagam salas, inclusive as criadas por outro administrador. A sala padrão não tem dono e não pode ser apagada por ninguém.

### Chamadas

Funcionam em dois formatos:

- **Um para um**, a partir do topo de uma conversa privada. Quem recebe vê um aviso com opção de aceitar ou recusar.
- **Em grupo**, nas salas de chamada do chat geral. Limite de **8 pessoas** por sala. Na lista de salas aparecem os rostos de quem está na chamada, ao lado da quantidade.

Assim que a chamada é atendida, um cronômetro mostra há quanto tempo ela dura — inclusive com a chamada minimizada. Enquanto está apenas tocando, nada é contado.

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
- **Bloqueados** — quem você bloqueou, com a opção de desbloquear.
- **Sair** — encerra a sessão, com confirmação antes.

### No celular

O layout se adapta: a caixa de publicar vai para o topo e a navegação fica numa barra embaixo, com acesso ao feed, explorar, chat geral, mensagens e perfil. O topo não tem campo de busca — o espaço é curto, e a busca fica na aba Explorar.

Transmitir a tela é a única função que não funciona no celular, porque praticamente nenhum navegador móvel oferece esse recurso.

---

## Limites de arquivo

Cada arquivo pode ter até **50 MB**. Todos os arquivos (fotos de perfil, capas, imagens e vídeos dos posts, anexos e figurinhas) são guardados dentro do banco MySQL, na tabela `media`, e aparecem na página pelo endereço `/media/<id>`.

Para aceitar arquivos maiores, defina `MEDIA_MAX_MB` no `backend/.env` e aumente também o `max_allowed_packet` do servidor MySQL, que limita o tamanho de cada envio ao banco.

Formatos aceitos: JPEG, PNG, GIF e WebP; MP4, WebM e MOV; MP3, WAV, OGG e WebM; PDF, ZIP, TXT, CSV, Word e Excel.

A lista é fechada de propósito. SVG ficou de fora porque é XML e pode conter scripts.

---

## Tecnologias

**Frontend:** React 18 com TypeScript, Vite, React Router, Tailwind CSS, React Query, React Hook Form, Lucide React, Socket.io Client.

**Backend:** Node.js com Express, Prisma como ORM, MySQL, JWT para autenticação, bcryptjs para senhas, Multer para upload, Socket.io para tempo real.

---

## Instalação para desenvolvimento

### Pré-requisitos

- Node.js 18 ou superior
- MySQL 8 ou superior (local ou remoto)

### 1. Clonar e instalar

```bash
git clone https://github.com/Samuel-Jordesson/Lumio.git
cd Lumio
npm run install:all
```

### 2. Criar o banco

Crie um banco vazio no seu MySQL (por exemplo `lumio`). As tabelas são criadas pelo próprio sistema.

### 3. Configurar o backend

Crie o arquivo `backend/.env`:

```bash
cd backend

cat > .env <<EOF
DATABASE_URL="mysql://usuario:senha@servidor:3306/lumio"
JWT_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
PORT=5000
NODE_ENV=development
EOF
```

Ajuste `usuario`, `senha`, `servidor` e o nome do banco para os do seu MySQL. Se a senha tiver caracteres especiais (`@`, `#`, `/`...), escreva-os codificados (por exemplo `@` vira `%40`).

O servidor recusa iniciar se `DATABASE_URL` ou `JWT_SECRET` estiverem faltando, ou se o `JWT_SECRET` ainda for um valor de exemplo. É proposital: falhar no boot é melhor do que descobrir o problema depois, em produção.

Variáveis opcionais:

- `CORS_ORIGINS` — endereços extras autorizados, separados por vírgula.
- `ROOT_ADMIN_EMAIL` — email do administrador principal (veja **Administração**).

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

- Frontend: http://localhost:3000
- Backend: http://localhost:5000

### 6. Criar o administrador

Para ter acesso ao painel de administração, crie um admin:

```bash
cd backend
npm run create-admin -- admin@lumio.dev umaSenhaBoa admin "Administrador"
```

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
| `blocks` | bloqueios entre pessoas |
| `hashtags` | assuntos marcados com # |
| `post_hashtags` | ligação entre publicações e assuntos |

---

## API

### Autenticação

- `POST /api/auth/register` — criar conta (cadastro aberto)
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
- `GET /api/posts/trending` — publicações em alta
- `GET /api/posts/hashtags/trending` — assuntos (#) em alta

### Conversas

- `GET /api/conversations` — lista
- `GET /api/conversations/unread-count` — total de mensagens não lidas
- `POST /api/conversations/:id/read` — marcar como lida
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
- `DELETE /api/admin/posts/:id` — apagar publicação de qualquer pessoa

### Outros

- `GET /api/notifications` — notificações
- `GET /api/stickers` — figurinhas
- `GET /api/health` — estado do servidor e do banco

O feed usa paginação por cursor, e não por número de página: cada resposta traz um ponteiro para continuar de onde parou.

---

## Segurança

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

O Lumio inteiro (site e backend) roda **num único projeto na Vercel**, usando o MySQL remoto. A configuração está no [vercel.json](vercel.json) da raiz: o site é gerado em `frontend/dist` e o backend roda como função da Vercel em [api/index.js](api/index.js), respondendo em `/api` e `/media` no mesmo endereço do site.

Na Vercel:

1. **Settings → General → Root Directory:** deixe vazio (a raiz do repositório). Em *Framework Preset*, escolha **Other**.
2. **Settings → Environment Variables:** crie `DATABASE_URL` (o endereço do MySQL), `JWT_SECRET` (mínimo 32 caracteres) e `NODE_ENV=production`. Apague a `VITE_API_URL`, se existir.
3. Faça um novo deploy. A cada deploy, as tabelas do banco são atualizadas sozinhas.

Limites da versão na Vercel:

- **Sem tempo real:** a Vercel não mantém conexões abertas (Socket.io). Mensagens, chat geral e notificações se atualizam sozinhos a cada poucos segundos, e **chamadas de voz e vídeo ficam desativadas**.
- **Arquivos de até 4,5 MB por envio:** a Vercel recusa envios maiores que isso.

Rodando com `npm run dev` (no computador ou num servidor comum, como o Railway), o tempo real e as chamadas continuam funcionando normalmente.

Um ponto a resolver antes de usar em produção para valer:

1. **As chamadas usam apenas servidores STUN.** Em redes mais fechadas, como de empresas e algumas operadoras móveis, a conexão direta não se estabelece e a chamada falha. Resolver isso exige um servidor TURN.

---

## Licença

MIT. Veja o arquivo `LICENSE`.
