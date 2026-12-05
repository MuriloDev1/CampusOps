---
name: campusops-architect
description: Regras arquiteturais, limites culturais e contratos do monorepo CampusOps. Ativar em qualquer alteração estrutural ou nova feature.
---

# Diretrizes Arquiteturais — CampusOps

## 1. Verdade Única & Escopo
- Consulte sempre `PRD_CAMPUSOPS.md` e os contratos compartilhados em `packages/shared/src/` antes de alterar modelos, endpoints ou eventos Socket.io.
- **Privacidade e Cultura (Regra Rígida):** Rastreie apenas a operação, nunca a pessoa. É estritamente proibido adicionar cronômetros de ociosidade, logs de tempo parado, rankings ou métricas punitivas no banco ou na interface.
- **Mapa Isométrico (Regra Rígida):** Projeção 2:1 (`64x32 px`), data-driven via PixiJS v8. A movimentação dos técnicos ocorre exclusivamente em **1 clique** para a sala (`spawnOffsets`), sem caminhada por teclado e sem algoritmos de pathfinding (A*).

## 2. Organização do Monorepo
- `packages/shared`: Enums, DTOs, constantes (`TI_PREP_KEYWORDS`, status, limites) e contratos de eventos `WS_EVENTS`. Toda alteração de payload deve começar aqui.
- `apps/api`: Fastify + Zod + Prisma ORM + Socket.io. Valide todas as entradas na borda com Zod e emita os eventos Socket.io correspondentes após mutações no PostgreSQL.
- `apps/web`: React + Tailwind + PixiJS v8. Mantenha a rota `/kiosk` 100% somente leitura, sem botões de edição e otimizada para TV 1080p (`#1E242B`).