# CampusOps

Sistema interno para operação de suporte técnico presencial em campus com vários prédios e andares.

A ideia nasceu da rotina real de TI escolar/universitária: saber rapidamente em qual sala cada técnico está, registrar o que ficou pendente na troca de turno, filtrar quais reservas de sala precisam de preparo técnico e manter um painel visível na TV da base.

## Demonstração em vídeo

https://github.com/user-attachments/assets/662e2e7b-c8b0-46d9-ba1a-e74f15bf00b9

![Mapa operacional](./docs/screenshots/desktop-map.png)

## Capturas de tela

| Visão Mobile (Campo) | Modo Kiosk (TV 1080p) | Customização de Avatar |
| :---: | :---: | :---: |
| ![Mobile](./docs/screenshots/mobile-view.png) | ![Kiosk](./docs/screenshots/kiosk-tv.png) | ![Avatar](./docs/screenshots/avatar-customizer.png) |

## O que resolve no dia a dia

- **Localização da equipe:** cada técnico marca a sala em que está com um toque no celular, sem depender de mensagens soltas no WhatsApp.
- **Passagem de turno:** defeitos abertos ficam vinculados à sala com três campos objetivos (*o que quebrou*, *o que já foi testado* e *próximo passo*).
- **Triagem da agenda:** puxa a programação diária do portal institucional (`centroapoio.com.br`), separa automaticamente o que exige preparo de TI (projetor, som, laboratório, abertura de software) e ignora reservas de limpeza/bem-estar.
- **Base de conhecimento:** runbooks rápidos com checklist interativo (formatação de lab, áudio do auditório, HDMI sem sinal) ligados diretamente às salas.
- **TV da base (`/kiosk`):** tela somente leitura para monitor 1080p na sala de apoio, com foco automático nos andares que têm alerta ou preparo próximo.

## Funcionalidades

- **Mapa isométrico por andar (Térreo ao 3º andar):** feito em PixiJS v8 com placas por prédio, busca rápida de sala/técnico, zoom por pinça no celular e filtro por bloco.
- **Tempo real com Socket.io:** mudanças de sala, status (`Livre - apoio`, `Em Chamado`, `Bancada`, `Rotina`, `Pausa`), alertas e preparos atualizam na hora no celular e no `/kiosk`.
- **Modo Kiosk (`/kiosk`):** acesso público sem login, rotação automática priorizando andares com ocorrência, modo noturno (23h–06h) exibindo os primeiros eventos do dia seguinte e controles discretos de zoom/avanço manual.
- **Agenda operacional:** abre filtrada em `Requer TI`, mostra divisor `AGORA`, recolhe eventos encerrados e de longa duração, e oferece visão por horário ou grade por sala.
- **Avatares pixel art & acesso por PIN:** avatares modulares baseados em spritesheets Universal LPC com customização no modal *Meu Avatar* e entrada rápida por perfil + PIN de 4 dígitos (com gestão de equipe e cargos `Admin TI` / `Técnico TI`).

## Estrutura do projeto

Monorepo TypeScript com workspaces npm:

```text
CampusOps/
├── packages/
│   └── shared/              # Tipos, enums, contratos da API e eventos Socket.io
├── apps/
│   ├── api/                 # Fastify, Prisma, PostgreSQL, Socket.io e worker da agenda
│   └── web/                 # React 19, Tailwind CSS v4, PixiJS v8 e Vite
├── scripts/
│   └── slice-lpc-avatars.mjs # Recorte dos spritesheets 256x64 dos avatares
├── docker-compose.yml       # PostgreSQL para desenvolvimento local
└── docker-compose.prod.yml  # Stack completa (PostgreSQL + API + Nginx)
```

### Escolhas técnicas

- **PixiJS v8 + overlay HTML:** o mapa e os bonecos rodam em WebGL com `scaleMode: 'nearest'`, enquanto os rótulos das salas e balões ficam em camada HTML sobreposta para manter o texto nítido em qualquer zoom.
- **Fastify + Zod + Prisma:** leve o suficiente para rodar em servidor local reaproveitado na rede da escola, com validação de entrada nas rotas e migração simples.
- **Sync da agenda isolado:** o scraper HTTP (`iso-8859-1`) roda em background com timeout e fallback; se o portal externo cair ou mudar o HTML, a operação local continua funcionando sem apagar os dados já carregados.

## Rodando em desenvolvimento

### Pré-requisitos

- Node.js 20+
- Docker (ou PostgreSQL 16 instalado localmente)

### Passo a passo

```bash
# 1. Clone o repositório
git clone https://github.com/MuriloDev1/CampusOps.git
cd CampusOps

# 2. Crie o .env a partir do exemplo
cp .env.example .env

# 3. Suba o PostgreSQL
docker compose up -d

# 4. Instale dependências, sincronize o schema e popule o banco
npm install
npm run db:push
npm run db:seed
```

Em dois terminais separados, suba a API e o frontend:

```bash
# Terminal 1 — API (porta 3001)
npm run dev:api

# Terminal 2 — Web (porta 5173, exposto na rede local)
npm run dev:web
```

Acessos locais:

- Operação: `http://localhost:5173`
- Modo Kiosk (TV): `http://localhost:5173/kiosk`
- Celular na mesma rede Wi-Fi: `http://<IP_DA_MAQUINA>:5173`

> No primeiro acesso com qualquer perfil, o sistema pede para criar um PIN de 4 dígitos. A rota `/kiosk` abre direto sem autenticação.

## Produção (Servidor Linux com Docker)

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

Para abrir o painel automaticamente na TV da sala de apoio em modo Kiosk no Linux:

```bash
chromium --kiosk --noerrdialogs --disable-infobars --incognito http://<IP_SERVIDOR>/kiosk
```

## Scripts úteis

```bash
npm run typecheck         # Checagem TypeScript nos 3 workspaces
npm run build             # Build de shared, api e web
npm run db:studio         # Abre o Prisma Studio
node scripts/slice-lpc-avatars.mjs  # Regera os spritesheets 256x64 dos avatares
```

## Autor

Murilo Carvalho — [LinkedIn](https://www.linkedin.com/in/murilo-antunes-da-silva-galhardo-de-carvalho-145085319)
