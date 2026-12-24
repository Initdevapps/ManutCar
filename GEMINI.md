# GEMINI

## Contexto do Produto
- **Nome**: ManutCar
- **Marca / Portfólio**: `> init --dev` (seguir `DESIGN_SYSTEM.md` desde o dia 1)
- **Objetivo MVP**: PWA Web-First para motoristas de aplicativo e proprietários de veículos controlarem garagem, abastecimentos, manutenções/documentos, ganhos diários e custo real por km (TCO), com isolamento por `conta_id`.
- **Chave de isolamento multi-tenant**: `conta_id`
- **Subdomínio oficial**: `manutcar.initdevbr.com.br`
- **Paleta de destaque**: Esmeralda (`#10b981` → `#06b6d4`) sobre o Dark Mode fixo (`#0b1120` / `#162033` / `#0e1626`).

## Ritual Inicial
- Antes de iniciar uma nova fase grande, conduzir um `/grill-me` para alinhar escopo, cortes de escopo e critérios de sucesso.

## Arquitetura e Stack
- Backend em `src/worker.js`, `src/lib/` e `src/routes/` (Cloudflare Workers, ES Modules) e banco em Cloudflare D1 (`schema.sql` + `migrations/`).
- Frontend em `public/` usando HTML5, Alpine.js (`3.13.3`) e CSS puro (cores hexadecimais, sem etapa de build, seguindo `DESIGN_SYSTEM.md`).
- **Offline Leve + Fila Idempotente (Cenário C)**: App Shell via `public/sw.js` (nunca intercepta `/api/*`, exclui `/vendor/` e `/tesseract/` do pré-cache) + snapshot de leitura em `localStorage` + fila offline idempotente (`offline_queue` com `client_id` UUID v4) **exclusivamente** para criação rápida de Abastecimento, Ganho Diário e Manutenção. Operações complexas exigem conexão.
- **Assets pesados sob demanda**: `pdf.js` (e `tesseract.js` em fase posterior) em `public/vendor/` com lazy-load dinâmico somente ao abrir a tela de importação.

## Guardião de Escopo / Anti-Delírio (MVP)
- **Faça apenas o que foi pedido**: não invente rotas, tabelas ou telas fora do escopo atual (ex.: Frente de Balcão/TV `/balcao.html` está explicitamente fora do escopo do ManutCar).
- **Respeite o `ROADMAP.md`**: ideias novas fora da fase atual vão para fases futuras, nunca direto para o código.
- **Zero dependências sem aprovação**: não adicionar bibliotecas ou etapa de build sem autorização explícita.
- **Não mexa no que já funciona**: prefira a solução mais simples e audite antes de editar.

## Regras Invioláveis
- **Tamanho de Arquivo (JS/CSS — Aider/LLM)**: meta **200–350 linhas**; teto máximo **500 linhas** para arquivos `.js`/`.css` (HTML declarativo sem build fica isento de quebra forçada).
- **Design System (`DESIGN_SYSTEM.md`)**: superfícies fixas `#0b1120`/`#162033`/`#0e1626`, zero `box-shadow`/`backdrop-filter`, inputs `>= 16px`, abas estilo pasta (`.tabs`/`.tab`), `.bottom-nav` com SVGs `24×24px`, rodapé `> init --dev` e escada de `z-index` (`header: 30`, `bottom-nav: 40`, `toast: 90`, `dropdown: 100`, `modal: 1000`, `seletor: 1100`, `confirmação: 1200`).
- **Roadmap Vivo (`ROADMAP.md`)**: arquivo único de histórico e progresso; atualizar no mesmo commit de toda entrega (`[x]` + `DD/MM/AA`).
- **Dinheiro**: sempre em centavos (`INTEGER`), nunca `FLOAT`/`REAL` (`valor_total_centavos`, `custo_centavos`, `valor_centavos`, `fipe_centavos`). Preço por litro usa milésimos de real (`preco_litro_milesimos INTEGER`, ex.: R$ 5,899 = `5899`) para preservar 3 casas decimais de bombas brasileiras.
- **Quantidades fracionadas**: `INTEGER` em milésimos (fator 1000) para `litros_milesimos` e `km_rodados_milesimos`; hodômetro em km inteiro (`INTEGER`); nunca `REAL`/`FLOAT`.
- **Datas**: UTC ISO terminado em `Z` no banco (`strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`); exibição e filtros por dia em `America/Sao_Paulo` (`-03:00`).
- **Segurança SQL**: toda query usa `.bind()` e filtro explícito por `conta_id`.
- **Autoridade do Servidor & RBAC (Default-Deny)**: preços, limites Free/Pro (Free: 1 veículo, 5 importações de ganhos/mês, bloqueio Relatório Contador/Pro), cupons, indicações (+30 dias Pro após 1 veículo + 1 abastecimento) e permissões decididos exclusivamente no servidor (`src/lib/plano.js`). Ao introduzir múltiplos papéis, auditar **todas** as rotas de escrita (`POST`/`PUT`/`DELETE`) garantindo `403` no servidor.
- **Cloudflare Workers Assets (Zero `307` em rotas públicas)**: nunca fazer `env.ASSETS.fetch('/pagina.html')` em rewrites públicos, pois Pretty URLs devolve `307` e descarta parâmetros; buscar sempre a rota sem `.html` ou definir `html_handling = "none"` no `wrangler.toml`.
- **Pagamentos (Stripe) & Health Check**: idempotência obrigatória via `stripe_events` e verificação HMAC timing-safe; `/api/health` expõe flags booleanas (`db`, `stripe`) sem expor segredos, e `envia.ps1` valida `200` (sem `307`) após o deploy.
- **Estado Local Sincronizado & Alpine.js Null-Safe**: separar lista de itens disponíveis vs. selecionados em filtros com checkboxes e usar optional chaining (`obj?.campo || 0`) em `x-text`/`x-bind`/`x-html`.

## Ambiente e Fluxo de Trabalho
- Ignorar `node_modules/`, `.wrangler/` e `.git/`.
- Shell Windows PowerShell 5.1: não usar `&&` ou `||` (usar `;` e checar `$LASTEXITCODE`).
- Toda mensagem de commit termina com `" - Antigravity - DD/MM/AA - HH:MM"` (`America/Sao_Paulo`).
- Secrets (`JWT_SECRET`, `ADMIN_SECRET`, `ADMIN_TOTP_SECRET`, Stripe) são gerados/enviados via `configurar-secrets.ps1` e salvos automaticamente no `.dev.vars` local (ambos ignorados pelo git).
- Ao final de cada alteração relevante, atualizar `envia.ps1` (ignorado pelo git) com migrations pendentes, `npx wrangler deploy`, `git add`, `git commit` e `git push`.
- **Lembrete ativo de economia de tokens**: avisar o usuário em 1 linha quando a conversa ficar longa (sugerir nova conversa ou `/compact`), quando mudar de assunto/módulo (sugerir nova conversa) ou quando valer ajustar o nível de *Effort* (`Low`/`Medium`/`High`) para a tarefa atual.

## Skills sob Demanda (`.gemini/skills/`)
Consultar apenas quando o tema exigir:
- `cloudflare-d1-architect`
- `pwa-frontend-specialist`
- `qa-reviewer`

## Padrão de Segurança Obrigatório (> init --dev)

Seguir integralmente a **Seção 7 de gabarito-novo-projeto.md**:
- **Sem /admin.html individual:** monitoramento centralizado em https://admin.initdevbr.com.br.
- **RBAC Default-Deny:** rotas financeiras, billing, equipe e DELETE exigem papel dmin/dono.
- **Anti-XSS:** proibido innerHTML com dados dinâmicos; usar 	extContent / DOM seguro.
- **Alpine.js local:** sempre carregar /vendor/alpine.min.js (nunca CDN externa).
- **Payload & Uploads:** limite de 100 KB em JSON (413) e validação de magic bytes em imagens.
- **Headers & Logout:** public/_headers + wrapper de Security Headers no worker.js; limpar snapshots do localStorage no logout.
- **Deploy (envia.ps1):** sempre --remote --yes nas migrations D1 + Smoke Check pós-deploy.
