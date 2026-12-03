# PRD — CampusOps (ApoioLive)
**Versão:** 1.0 (MVP)  
**Repositório:** `https://github.com/MuriloDev1/CampusOps.git`  
**Contexto:** Plataforma Web & Kiosk de Visibilidade Operacional, Passagem de Turno e Integração de Agendamentos em Tempo Real para o Setor de Apoio Técnico de TI (escola e faculdade com 3 andares, múltiplos blocos, laboratórios de informática, salas de aula e auditório).

---

## 1. Dores Resolvidas & Princípios Culturais
1. **Visibilidade Espacial:** Eliminar a dependência de calls no Discord ou mensagens para saber em qual andar/bloco cada técnico está atuando.
2. **Passagem de Turno (Handoff):** Estruturar a transferência de chamados inacabados entre turnos (manhã → tarde → noite) com histórico claro do que já foi testado e próximo passo.
3. **Agendamentos Fragmentados:** Transformar a grade densa do sistema externo (`centroapoio.com.br`) em alertas visuais acionáveis com destaque automático para demandas de TI (ex: ligar 20 PCs, abrir softwares, testar áudio/projetor).
4. **Privacidade e Cultura (Regra Rígida):** Rastrear apenas a **operação**, nunca a pessoa. Status neutros (`Pausa / Indisponível`), **proibido** cronômetros de ociosidade, logs invasivos ou métricas punitivas.

---

## 2. Stack Técnica & Arquitetura
* **Infraestrutura & Deploy:** Servidor local Linux (máquina reaproveitada do setor) rodando `Docker + Docker Compose` na rede interna. Tela fixa na parede da sala de TI em Modo Kiosk (`/kiosk`) e acesso responsivo via celular pelos técnicos.
* **Estrutura do Repositório (Monorepo):**
  * `apps/api`: Node.js + TypeScript + Fastify + Socket.io + Prisma ORM.
  * `apps/web`: React + TypeScript + Vite + Tailwind CSS + PixiJS (renderização isométrica 2.5D).
  * `packages/shared`: Tipos TypeScript compartilhados (DTOs, payloads de WebSocket, enums).
* **Banco de Dados:** PostgreSQL + Prisma ORM.
* **Coleta de Agendamentos:** Worker/Cron Job isolado em `apps/api` fazendo parsing periódico da agenda do `centroapoio.com.br` (com tolerância a falhas para nunca derrubar o mapa caso o scraper falhe).

---

## 3. Direção de Arte & Regras do Mapa Isométrico (PixiJS)
* **Projeção:** Isométrica 2:1 (losango base de `64x32 px`).
* **Renderização Híbrida Otimizada:**
  * **Cenário Procedural:** Pisos, paredes, carteiras, bancadas de PC, lousas e TVs são desenhados via primitivas/texturas procedurais no PixiJS a partir dos metadados da sala no banco (Data-Driven).
  * **Avatares em Pixel Art:** Sprite PNG transparente importado de `apps/web/public/sprites/` (estilo Habbo, ancoragem nos pés `(0.5, 0.9)`), com ordenação de profundidade (`zIndex = isoX + isoY`).
* **Informação Visual nas Salas:**
  * Ícone/objeto visual na parede diferenciando `TV`, `LOUSA` ou `PROJETOR`.
  * Layout interno diferenciando `Laboratório de Informática` (bancadas com monitores) vs. `Sala de Aula` (carteiras) vs. `Auditório` vs. `Base TI`.
  * Contorno/brilho dinâmico no piso da sala: Verde (Livre), Âmbar (Preparo de TI pendente), Azul (Técnico atuando no local), Vermelho pulsante (Alerta de Passagem de Turno aberto).
* **Movimentação em 1 Clique (Regra Rígida):** Clicar na sala teletransporta/desliza suavemente o avatar do técnico para uma coordenada livre (`spawnOffsets`) dentro daquela sala. **Não** implementar caminhada por teclado nem algoritmos complexos de *pathfinding* (A*).

---

## 4. Escopo Fechado do MVP (4 Pilares)

### Pilar 1: Mapa Isométrico por Andares (1º, 2º e 3º Andar)
* Seletor rápido de andar (Andar 1, Andar 2, Andar 3) + contador de técnicos por andar.
* Exibição dos avatares com nome acima da cabeça e balão rápido de contexto (opcional, ex: *"Formatando PCs"*).
* Painel lateral/modal ao clicar em uma sala mostrando: capacidade, equipamento (TV/Lousa), técnico(s) no local, chamados de turno abertos e agendamentos do dia.

### Pilar 2: Controle de Status Rápido (Mobile-First)
* 5 status com botões grandes para uso no celular:
  1. `AVAILABLE` — Livre na Base (Verde)
  2. `IN_TICKET` — Em Chamado (Azul)
  3. `WORKBENCH` — Bancada (Roxo)
  4. `ROUTINE` — Rotina (Ciano)
  5. `UNAVAILABLE` — Pausa / Indisponível (Cinza neutro)
* Campo rápido para atualizar o texto do balão de status (máx. 40 caracteres).

### Pilar 3: Mural de Passagem de Turno (Handoff)
* Criação rápida de card vinculado a uma sala:
  * **Sala** (faz a sala pulsar alerta no mapa).
  * **Problema / O que aconteceu**.
  * **O que JÁ foi feito / testado**.
  * **Próximo passo recomendado**.
* Ações: *"Assumir"* e *"Concluir"* (arquiva o card com histórico de quem resolveu).

### Pilar 4: Timeline de Agendamentos do Dia (`centroapoio.com.br`)
* Lista limpa do dia atual com filtro por andar.
* Destaque visual automático (badge de alerta) quando a descrição contiver palavras-chave de TI (`informática`, `lab`, `som`, `microfone`, `projetor`, `tv`, `notebook`, `evento`, `auditório`, `internet`, `software`).
* Botão **"Assumir Preparo"**: marca o preparo como assumido pelo técnico e atualiza sua localização para aquela sala.

### Rota Especial: Modo Kiosk (`/kiosk`)
* Tela limpa sem botões de edição, otimizada para TV 1080p na parede da sala de TI, com auto-reconexão WebSocket, exibindo o mapa do andar ativo, lista de técnicos e status, cards abertos de passagem de turno e próximos preparos das próximas 2 horas.

---

## 5. O que FICA FORA DO MVP (Escopo v2)
* Customização modular de roupas/cabelos do avatar estilo Habbo (usar apenas sprite base + variação de cor/nome no MVP).
* Relatórios analíticos mensais ou dashboards gerenciais.
* Notificações push nativas no celular.