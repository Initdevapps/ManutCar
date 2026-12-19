# ManutCar — `> init --dev`

PWA Web-First para motoristas de aplicativo e proprietários de veículos controlarem garagem, abastecimentos, manutenções/documentos, ganhos diários e custo real por km (TCO), com isolamento multi-tenant por `conta_id`.

- **Subdomínio oficial:** `manutcar.initdevbr.com.br`
- **Organização GitHub:** `Initdevapps/ManutCar`
- **Backup da versão anterior (Expo + Supabase):** branch `legacy/expo-supabase` / tag `v1-legacy-expo-supabase`

## Stack
- **Backend:** Cloudflare Workers (ES Modules) em `src/worker.js`, `src/lib/` e `src/routes/`
- **Banco de Dados:** Cloudflare D1 (`schema.sql` e `migrations/`)
- **Frontend:** HTML5, Alpine.js (`3.13.3`) e CSS puro em `public/` (sem etapa de build), seguindo [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md)
- **Offline:** App Shell via `public/sw.js` + snapshot local + fila offline idempotente (`client_id` UUID v4)

## Documentação do Projeto
- [`GEMINI.md`](./GEMINI.md) — Regras, arquitetura e convenções do projeto
- [`ROADMAP.md`](./ROADMAP.md) — Histórico e progresso das entregas
- [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) — Padrão visual `> init --dev`
- [`AUDITORIA_MIGRACAO_INITDEV.md`](./AUDITORIA_MIGRACAO_INITDEV.md) — Registro da migração de arquitetura

## Desenvolvimento e Deploy
- Desenvolvimento local: `npx wrangler dev`
- Deploy e envio (script local ignorado pelo Git): `.\envia.ps1`
- Configuração de secrets (script local ignorado pelo Git): `.\configurar-secrets.ps1`
