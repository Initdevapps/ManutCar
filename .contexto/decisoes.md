# Decisões Arquiteturais — ManutCar

## 2026-12-18 — Alinhamento `/grill-me` e Migração (Cenário C)
1. **Stack oficial (`> init --dev`):** Cloudflare Workers (ES Modules) + Cloudflare D1 + HTML5/Alpine.js (`3.13.3`)/CSS puro sem build.
2. **Canal 100% Web/PWA:** sem publicação em Play Store/App Store. Subdomínio oficial: `manutcar.initdevbr.com.br`.
3. **Estratégia Offline (Cenário C):**
   - Leitura offline via App Shell (`public/sw.js`) + snapshot em `localStorage`.
   - Escrita offline permitida **exclusivamente** via fila idempotente (`offline_queue` com `client_id` UUID v4) para criação rápida de **Abastecimento**, **Ganho Diário** e **Manutenção**.
   - Operações complexas (cadastro de veículo com trava Pro, edições, exclusões, checkout Stripe) exigem conexão.
4. **Identidade Visual:**
   - Superfícies fixas `#0b1120` / `#162033` / `#0e1626`, zero `box-shadow` e zero `backdrop-filter`.
   - Paleta de destaque Esmeralda (`--accent: #10b981`, `--accent-end: #06b6d4`, `--accent-text: #06131c`).
   - Escudo SVG `public/icons/logo.svg` com velocímetro preservado do V3.
5. **Modelagem D1 limpa (fim do Schema v4 congelado):**
   - Multi-tenant obrigatório por `conta_id` em todas as tabelas de negócio.
   - Dinheiro em `INTEGER` centavos; preço por litro em `preco_litro_milesimos` (`INTEGER`, fator 1000 para preservar 3 casas decimais de bombas BR); litros e km fracionados em `INTEGER` milésimos.
   - Campos antes guardados em `AsyncStorage`/`notes` promovidos a colunas nativas: `veiculos.uf`, `manutencoes.pago`, `manutencoes.pago_em`, `manutencoes.origem` (`manual`/`auto_doc`), tabela `importacoes_uso` para cota Free no servidor.
   - Datas sempre em UTC ISO `Z` no banco; exibição e filtros diários em `America/Sao_Paulo` (`-03:00`).
6. **Preços e Crescimento:**
   - Plano Pro: R$ 24,90/mês (`2490` centavos) e Anual -35% (`19422` centavos = R$ 194,22/ano), Cartão e PIX provisionados via `configurar-secrets.ps1`.
   - Limites Free (servidor): 1 veículo, 5 importações/mês, bloqueio de Relatório Contador/Pro.
   - Gatilho Indique e Ganhe (+30 dias Pro): 1 veículo + 1 abastecimento.
7. **Cortes de Escopo:**
   - **Fora do produto:** Frente de Balcão / TV (`/balcao.html`, `src/routes/balcao.js`, tabela `dispositivos_balcao`).
   - **Adiado para Fase 2+:** Login com Google OAuth 2.0 e OCR de fotos (`tesseract.js`). Fase 1/2 inicial foca em E-mail/senha + PDF/CSV.
