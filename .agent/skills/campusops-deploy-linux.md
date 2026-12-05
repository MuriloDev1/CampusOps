---
name: campusops-deploy-linux
description: Empacotamento Docker multi-stage, variáveis de ambiente e configuração de servidor local Linux + navegador Kiosk.
---

# Skill: Deploy Docker & Modo Kiosk (Servidor Linux Local)

## 1. Estrutura de Containers (`docker-compose.prod.yml`)
- **postgres:** `postgres:16-alpine` com volume persistente (`campusops_pgdata`), `TZ=America/Sao_Paulo` e healthcheck ativo.
- **api:** Build multi-stage Node 20 Alpine compilando `@campusops/shared` e `@campusops/api`, executando `prisma migrate deploy` (ou `db push`) na inicialização e expondo a porta `3001`.
- **web:** Build multi-stage gerando o bundle estático do Vite (`VITE_API_URL` e `VITE_WS_URL` apontando para o IP/hostname local do servidor) servido via Nginx Alpine na porta `80` (com fallback SPA `try_files $uri /index.html` para a rota `/kiosk`).

## 2. Segurança de Rede Interna
- Nunca versione arquivos `.env` reais nem credenciais do `centroapoio.com.br`.
- Configure `CORS_ORIGIN` na API aceitando o endereço IP da rede local da escola/faculdade para acesso dos celulares dos técnicos e da TV.
- Configure `restart: unless-stopped` em todos os serviços para recuperação automática após quedas de energia no prédio.

## 3. Configuração da Tela da Parede (Modo Kiosk)
- Documente no `README.md` de deploy o comando para abrir a TV automaticamente na inicialização do Linux:
  `chromium --kiosk --noerrdialogs --disable-infobars --incognito http://<IP_SERVIDOR>/kiosk`