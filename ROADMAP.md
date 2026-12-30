# ROADMAP — ManutCar (`> init --dev`)

- **Status atual:** Fase 4 concluída — MVP Completo pronto para virada oficial em `manutcar.initdevbr.com.br`
- **Última atualização:** 19/12/26
- **Decisão arquitetural:** Cenário C — Migração Web-First para Cloudflare Workers + D1 + HTML5/Alpine.js (`3.13.3`)/CSS puro + Fila Offline Idempotente (vide `AUDITORIA_MIGRACAO_INITDEV.md`).
- **Escopo comercial definido no `/grill-me`:**
  - Domínio: `manutcar.initdevbr.com.br`
  - Plano Pro: R$ 24,90/mês | Anual -35% (R$ 194,22/ano) — Cartão + PIX via Stripe
  - Plano Free (servidor): 1 veículo, 5 importações de ganhos/mês, bloqueio de Relatório Contador/Pro
  - Indique e Ganhe (+30 dias Pro): 1 veículo cadastrado + 1 abastecimento registrado (com antifraude `ip_hash` e teto anual)
  - Fora de escopo: Frente de Balcão / TV (`/balcao.html`)

---

## Fase 0 — Fundação do Projeto (DNA `> init --dev`)
- [x] Auditoria de viabilidade e `/grill-me` concluídos (`18/12/26`)
- [x] Governança (`GEMINI.md`, `ROADMAP.md`, `DESIGN_SYSTEM.md`, `.contexto/`, `.gemini/skills/`, `.gitignore`, `.aiderignore`) (`18/12/26`)
- [x] Schema D1 completo (`schema.sql` + `migrations/001_inicial.sql`), `wrangler.toml`, `configurar-secrets.ps1` e `envia.ps1` (`18/12/26`)
- [x] Backend base: `src/worker.js`, `src/lib/db.js`, `src/lib/auth.js`, `src/lib/plano.js`, `src/routes/auth.js` (`18/12/26`)
- [x] Shell PWA sem build: `public/css/base.css` (Esmeralda `#10b981`), `public/css/tour.css`, `public/icons/logo.svg`, ícones PNG, `manifest.json`, `sw.js`, `public/js/utils.js`, `public/js/api.js` (com base da fila offline idempotente), `public/js/app.js` e `public/index.html` (`18/12/26`)
- [x] Provisionar D1 (`manutcar-db`) + secrets (`JWT_SECRET`) + primeiro deploy em `manutcar.initdevbr.com.br` (`18/12/26`)

## Fase 1 — Core Automotivo + Fila Offline Idempotente
- [x] Garagem / Veículos (`src/routes/veiculos.js` + `public/js/veiculos.js` + catálogo de veículos): CRUD com UF, FIPE e trava server-side Free (1 veículo) (`18/12/26`)
- [x] Abastecimentos (`src/routes/abastecimentos.js` + `public/js/abastecer.js`): lançamento rápido em milésimos (litros e R$/L com 3 casas), tanque cheio, consumo km/L e atualização automática de hodômetro (`18/12/26`)
- [x] Manutenções e Documentos (`src/routes/manutencoes.js` + `public/js/manutencao.js`): revisões, alertas por km/data, documentos/parcelas com coluna nativa `pago`/`pago_em`/`origem` (fim das tags `[PAGO]`/`[AUTO-DOC]`) (`18/12/26`)
- [x] Ganhos Diários (`src/routes/ganhos.js` + `public/js/ganhos.js`): registro rápido por plataforma (Uber, 99, iFood, Particular, etc.) e km rodados (`18/12/26`)
- [x] Dashboard + Motor TCO (`public/js/tco.js` + `public/js/dashboard.js`): resumo mensal, custo real/km, lucro líquido, alertas de vencimento e sincronização da fila offline idempotente (`offline_queue` com `client_id`) (`18/12/26`)

## Fase 2 — Motores Inteligentes (Importações, Impostos, FIPE e Relatórios)
- [x] Consulta FIPE (BrasilAPI + cascata `/api/fipe/*`) + Motor IPVA/Licenciamento 27 UFs (`public/js/impostos-dados.js` + `public/js/impostos-uf.js`) com agendamento automático de vencimentos em lote (`POST /api/manutencoes/lote`) (`18/12/26`)
- [x] Importador de Ganhos CSV / PDF (`public/js/importador-ganhos.js` + `POST /api/ganhos/importar`) com cota mensal server-side (`importacoes_uso`, limite 5/mês no Free) (`18/12/26`)
- [x] Importador CRLV/CNH PDF (`public/js/importador-docs.js` + `public/js/pdf-loader.js` + `pdf.js` lazy-load em `public/vendor/`) (`18/12/26`)
- [x] Importação/Exportação CSV RFC 4180 (`public/js/csv-utils.js`) + Relatório Contador / Pro em HTML imprimível e CSV (`src/routes/relatorios.js` + `public/js/relatorio-pro.js`, protegido no servidor por `exigirPlanoPro`) (`18/12/26`)
- [x] Localizador de Postos por GPS (`public/js/postos-gps.js`: Geolocation Web + Photon/Nominatim + favoritos em `localStorage`) (`18/12/26`)
- [ ] Opcionais pós-MVP (conforme `/grill-me`): Login com Google OAuth 2.0 + OCR de fotos (`tesseract.js` enxuto em `public/vendor/`)

## Fase 3 — Monetização, Indicações e Gamificação (`> init --dev`)
- [x] Stripe Checkout + Webhook idempotente (`src/routes/billing.js`): Cartão Mensal/Anual (-35%) e PIX 30d/Anual (-35%) (`18/12/26`)
- [x] Indique e Ganhe + Cupons Promocionais (`src/routes/indicacoes.js`): gatilho `1 veículo + 1 abastecimento`, antifraude `ip_hash`, teto 12 prêmios/ano, link/QR Code e resgate de cupom (`18/12/26`)
- [x] Gamificação Operacional Leve (`src/routes/gamificacao.js`): trilha "Motorista no Controle" + dias ativos na semana sem punição (`18/12/26`)
- [x] Interface de Crescimento e Plano (`public/js/crescimento.js`) + pílula `⚡ Seja Pro` / `★ PRO` no cabeçalho (`18/12/26`)

## Fase 4 — Super-Admin, Onboarding Spotlight e Polimento Final
- [x] Painel Super-Admin (`/admin.html` + `src/routes/admin.js` + `src/lib/admin-auth.js`): TOTP 6 dígitos + fallback `ADMIN_SECRET`, KPIs, funil de ativação, ranking *Quem Compartilhou Mais*, árvore *Quem Indicou Quem* e gestão de cupons (`18/12/26`)
- [x] Onboarding Interativo Spotlight (`public/js/onboarding.js` + botão `?`): tour guiado nas abas reais via `data-tour` com auto-disparo no primeiro acesso (`18/12/26`)
- [x] Validação E2E completa (TOTP/JWT, APIs Super-Admin, bundle `wrangler deploy --dry-run`, SW `manutcar-v6`) e preparação para virada oficial em `manutcar.initdevbr.com.br` (`18/12/26`)
- [x] Recuperação de senha por e-mail via Resend (`migrations/002_reset_senha.sql` + `src/lib/email.js` + `src/routes/auth-reset.js` + telas Esqueci/Nova senha no PWA, SW `manutcar-v7`) (`19/12/26`)

- [x] Cartão Digital do Motorista/Entregador (`/c/<slug>` com capas Free `motorista`/`entregas`, personalização Pro + editor em canvas, cooldown 7d + Cron 30d e OG dinâmico para WhatsApp) (29/12/26)
- [x] Login com Digital / Face ID (WebAuthn / Passkeys multi-tenant zero dependências) (29/12/26)
