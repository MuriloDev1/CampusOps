---
name: campusops-map-editor
description: Como adicionar, remover ou reposicionar salas, laboratórios e equipamentos no mapa isométrico 2:1 do CampusOps.
---

# Skill: Editor de Planta & Salas Isométricas

## 1. Regras do Grid Isométrico (2:1)
- Cada unidade do grid equivale a um losango de `64x32 px`.
- Antes de inserir ou mover uma sala em `apps/api/prisma/seed.ts`, verifique se o retângulo `[isoX, isoX + isoWidth]` × `[isoY, isoY + isoHeight]` **não sobrepõe** nenhuma outra sala no mesmo `floorNumber` e respeita os limites `gridCols` e `gridRows` do andar.

## 2. Configuração de Sala (`Room`)
- **Tipos (`RoomType`):** `CLASSROOM` (carteiras), `COMPUTER_LAB` (bancadas com monitores), `AUDITORIUM` (palco e poltronas), `TI_BASE` (bancada de manutenção e rack).
- **Equipamentos (`RoomEquipment`):** `TV`, `WHITEBOARD`, `PROJECTOR` ou `NONE`.
- **Pontos de Spawn (`spawnOffsets`):** Defina pelo menos 3 a 4 coordenadas relativas `{ x, y }` dentro da área útil da sala (longe das paredes e móveis) para que múltiplos técnicos na mesma sala não fiquem sobrepostos no mesmo pixel.