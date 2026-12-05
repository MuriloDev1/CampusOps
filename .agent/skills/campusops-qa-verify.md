---
name: campusops-qa-verify
description: Checklist obrigatório de validação de tipos, compilação, banco de dados e testes antes de concluir qualquer tarefa.
---

# Skill: Gate de Qualidade & Verificação

Antes de declarar qualquer implementação como concluída, execute e valide:

1. **Schema Prisma:** `npm run db:generate` (garantindo consistência entre `schema.prisma` e tipos TypeScript).
2. **Checagem de Tipos (Monorepo):** `npm run typecheck` deve passar com **0 erros** em `@campusops/shared`, `@campusops/api` e `@campusops/web`.
3. **Build de Produção:** `npm run build` deve compilar todos os workspaces sem erros.
4. **Testes Automatizados:** Sempre que alterar regras de negócio (`spawnSlotIndex`, `TI_PREP_KEYWORDS`, transições de `ShiftHandoff` ou parsing HTML), execute/atualize os testes unitários correspondentes para garantir zero regressão.