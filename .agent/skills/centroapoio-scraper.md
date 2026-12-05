---
name: centroapoio-scraper
description: Regras de parsing HTML, detecção de palavras-chave de TI e resiliência do worker de sincronização da agenda (centroapoio.com.br).
---

# Skill: Parser & Worker da Agenda (`centroapoio.com.br`)

## 1. Objetivo
Extrair os agendamentos do dia a partir da página HTML/JSON do portal `centroapoio.com.br` (ou amostras salvas em `../CampusOps_Docs`), convertendo-os em registros idempotentes de `ScheduleEvent`.

## 2. Regras de Extração e Matching
- **Isolamento:** Todo código de requisição HTTP e parsing deve residir exclusivamente em `apps/api/src/services/centroapoio-parser.service.ts` e ser orquestrado pelo `schedule-sync.worker.ts`.
- **Idempotência:** Gere um `externalId` determinístico (ex: hash/combinação de data + horário + código da sala + título normalizado) para evitar duplicatas a cada ciclo do cron.
- **Preservação de Estado Operacional:** No `upsert` do Prisma, **nunca** sobrescreva `prepStatus` ou `preparedById` de eventos que já estejam marcados como `ASSUMED` ou `DONE` por um técnico.
- **Detecção de Demandas de TI:** Normalize acentos e caixa (`toLowerCase()`) e faça matching por fronteira de palavra (`\b`) contra `TI_PREP_KEYWORDS` (de `packages/shared`) para evitar falsos positivos (ex: `"atividade"` não pode disparar `"tv"`).
- **Matching de Sala:** Mapeie o nome/código da sala do portal externo para o `Room.code` correspondente no banco (ex: `"Lab. Cobra"` → `"LAB-COBRA"`).

## 3. Tolerância a Falhas
- Se o portal externo estiver fora do ar, retornar erro HTTP, exigir login expirado ou apresentar HTML vazio/alterado, registre o erro no status do worker (`ScheduleSyncStatusDTO`) **sem lançar exceção não tratada** e **sem apagar** os agendamentos já salvos no banco.