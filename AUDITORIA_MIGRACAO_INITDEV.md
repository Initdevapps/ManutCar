# Auditoria de Impacto e Viabilidade de Migração — ManutCar V3 para o DNA `> init --dev`

- **Data da auditoria:** 18/12/2026
- **Base auditada:** `ManutCar_V3` (~14.500 linhas em 44 arquivos ativos)
- **Referências normativas:** [gabarito-novo-projeto.md](file:///C:/Users/renan/Documents/ManutCar_V3/gabarito-novo-projeto.md) e pacote [export-meusalao/README.md](file:///C:/Users/renan/Documents/ManutCar_V3/export-meusalao/README.md)
- **Premissas confirmadas pelo produto:**
  1. **Canal 100% Web/PWA** (sem intenção de publicar na Play Store / App Store).
  2. **Ambiente ainda em testes** (sem bloqueio de downtime ou migração de base pagante em produção).
  3. **Arquivos complementares do gabarito** (`DESIGN_SYSTEM.md`, `public/css/base.css`, `admin.js`/`admin.html`, `gamificacao.js`, `configurar-secrets.ps1`, `envia.ps1`) serão importados do repositório de referência em etapa posterior.

---

## 1. Resumo Executivo (Veredito)

> **Recomendação Go/No-Go:** **GO para o Cenário C — Migração Web-First para Cloudflare Workers + D1 + HTML5/Alpine.js/CSS puro com Fila Offline Idempotente**, reaproveitando os motores automotivos já construídos (~4.300 linhas de JS puro) e preservando o ManutCar V3 intacto até a validação completa da nova base.

### Por que migrar agora faz sentido (sob a ótica do `project-guardian`)
1. **A única justificativa arquitetural do Expo/React Native caiu:** sem meta de Play Store/App Store, manter Expo 50 + React Native 0.73 + NativeWind v4 + Metro + Babel + polyfills Node (`node-libs-browser`, `os-browserify`, `tty-browserify`) + WatermelonDB/LokiJS + Vercel + Supabase + Deno Edge Functions + GitHub Actions gera um custo de manutenção desproporcional para entregar um **PWA Web**.
2. **Alinhamento integral de portfólio:** migrar unifica o ManutCar no mesmo motor dos demais produtos `> init --dev` (Forno & Fila, MeuSalão), permitindo reaproveitar 100% de `base.css`, `billing.js`, `plano.js`, `indicacoes.js`, `gamificacao.js`, `admin.js`/`admin.html`, `onboarding.js`, `configurar-secrets.ps1` e `envia.ps1`.
3. **Fim da dívida técnica acumulada do Schema v4 congelado:** hoje o app usa **12+ chaves paralelas em `AsyncStorage`/`localStorage`** e tags mágicas em texto (`[PAGO]`, `[AUTO-DOC]` dentro de `notes`) que não sincronizam corretamente entre dispositivos ou permitem bypass client-side do Plano Free.
4. **Altíssimo reaproveitamento do coração de negócio:** os diferenciais reais do ManutCar (Catálogo de Veículos, Motor TCO, IPVA/Licenciamento 27 UFs, Parser CRLV/CNH PDF/OCR, Parser Ganhos Uber/99, CSV RFC 4180 e Relatório Contador) têm dependência quase nula de React Native e podem ser portados para módulos JS puros (`< 350–500` linhas).
5. **Cuidado crítico identificado:** **não** adotar o bloqueio total de escrita offline do gabarito "cego". Motoristas registram abastecimentos e turnos na rua/subsolo sem sinal; por isso o **Cenário C** inclui uma **fila idempotente enxuta** (já autorizada em [export-meusalao/governanca/GEMINI.md](file:///C:/Users/renan/Documents/ManutCar_V3/export-meusalao/governanca/GEMINI.md#L12)) apenas para os 3 lançamentos rápidos de rua.

```mermaid
flowchart TD
    V3["ManutCar V3 Atual\nExpo + WatermelonDB + Supabase + Vercel\n(~14.500 linhas | 10 arquivos > 500L)"]
    P1["Motores Puros Reaproveitáveis (~4.300L)\nTCO, IPVA 27 UFs, Catálogo, Parsers PDF/CSV/OCR"]
    P2["Camada Substituída\nExpo/RNW + WatermelonDB + Supabase + Vercel"]
    DNA["DNA > init --dev\nCloudflare Workers + D1 + HTML5/Alpine.js/CSS\n+ Fila Offline Idempotente (Abastecer/Ganho/Manut)"]

    V3 --> P1
    V3 --> P2
    P1 -->|Port + fatiamento < 500L| DNA
    P2 -->|Reconstrução enxuta com base.css + pacote export| DNA
```

---

## 2. Auditoria Detalhada por Eixo (7 Dimensões)

### Eixo 1 — Arquitetura, Stack, Offline-First e Recursos Pesados de Cliente

#### 1.1 Dependência Real de React Native / Expo vs. Web Puro
Inventário de imports em todo o código ativo (`app/`, `src/`, `contexts/`, `lib/`, `utils/`, `database/`):
- **Camada de UI e Infra:** `react-native` (23 arquivos), `@nozbe/watermelondb` (15), `AsyncStorage` (9), `expo-router` (8), `expo-constants` (2), `expo-font` (1), `expo-splash-screen` (1), `@react-native-community/netinfo` (1).
- **Camada de Domínio (`src/utils/`, `constants/`, `utils/`):** quase **zero acoplamento nativo**.

| Módulo de Domínio | Linhas | Acoplamento RN/Expo | Portabilidade para Cloudflare/JS Puro |
| :--- | ---: | :--- | :--- |
| [constants/vehicleCatalog.ts](file:///C:/Users/renan/Documents/ManutCar_V3/constants/vehicleCatalog.ts) | 313 | Nenhum | **100% direta** |
| [src/utils/tcoEngine.ts](file:///C:/Users/renan/Documents/ManutCar_V3/src/utils/tcoEngine.ts) | 109 | Nenhum | **100% direta** |
| [src/utils/csvImporter.ts](file:///C:/Users/renan/Documents/ManutCar_V3/src/utils/csvImporter.ts) | 247 | Nenhum | **100% direta** |
| [src/utils/dateMask.ts](file:///C:/Users/renan/Documents/ManutCar_V3/src/utils/dateMask.ts) | 63 | Nenhum | **100% direta** |
| [src/utils/earningsParser.ts](file:///C:/Users/renan/Documents/ManutCar_V3/src/utils/earningsParser.ts) | 554 | Nenhum | **Direta** (fatiar para `< 500` linhas) |
| [src/utils/vehicleTaxes.ts](file:///C:/Users/renan/Documents/ManutCar_V3/src/utils/vehicleTaxes.ts) | 678 | Apenas `AsyncStorage` (cache UF/FIPE) | **Alta** (UF/FIPE viram colunas D1; fatiar tabela UFs vs cálculo) |
| [src/utils/documentParser.ts](file:///C:/Users/renan/Documents/ManutCar_V3/src/utils/documentParser.ts) | 1.017 | Apenas `Platform` + `pdfjs-dist`/`tesseract.js` | **Alta** (fatiar em 3 arquivos: `pdf-loader.js`, `crlv-parser.js`, `cnh-parser.js`) |
| [src/utils/advancedReport.ts](file:///C:/Users/renan/Documents/ManutCar_V3/src/utils/advancedReport.ts) | 605 | Apenas `Platform`/`Share` (no Web já usa HTML/print/Blob) | **Alta** (remover branch nativo; fatiar HTML print vs CSV contador) |
| [src/utils/gasStationFinder.ts](file:///C:/Users/renan/Documents/ManutCar_V3/src/utils/gasStationFinder.ts) | 219 | Apenas `Platform`/`AsyncStorage` (usa Geolocation Web + Photon/Nominatim) | **Alta** (trocar `AsyncStorage` por `localStorage`) |
| [src/utils/notifications.ts](file:///C:/Users/renan/Documents/ManutCar_V3/src/utils/notifications.ts) | 204 | Apenas `Platform`/`AsyncStorage` (usa Web `Notification` API) | **Alta** |
| [src/utils/pwaInstall.ts](file:///C:/Users/renan/Documents/ManutCar_V3/src/utils/pwaInstall.ts) | 104 | Apenas `Platform`/`AsyncStorage` (usa `beforeinstallprompt`) | **Absorvido pelo `public/js/app.js` do gabarito** |
| [utils/exportCsv.ts](file:///C:/Users/renan/Documents/ManutCar_V3/utils/exportCsv.ts) | 171 | Modelos WatermelonDB + `Platform`/`Share` | **Alta** (trocar modelos por DTO JSON da API D1) |

#### 1.2 Impacto no Offline-First (Ponto Técnico Mais Sensível)
- **Hoje:** [database/index.web.ts](file:///C:/Users/renan/Documents/ManutCar_V3/database/index.web.ts) usa `LokiJSAdapter` + IndexedDB e [database/sync.ts](file:///C:/Users/renan/Documents/ManutCar_V3/database/sync.ts) (510 linhas) sincroniza 4 tabelas com o Supabase. Embora entregue escrita offline completa, carrega alta fragilidade operacional (vide o mecanismo de emergência `recoverMissingTable` + backup em `localStorage` + `unsafeResetDatabase` em [database/index.web.ts](file:///C:/Users/renan/Documents/ManutCar_V3/database/index.web.ts#L223-L258)).
- **No gabarito puro (Cenário A):** `public/sw.js` (App Shell) + snapshot de leitura em `localStorage` + bloqueio de escrita offline. **Risco:** motorista sem sinal no posto não consegue lançar abastecimento na hora.
- **No Cenário C (Recomendado):** manter leitura offline via snapshot em `localStorage` + adicionar **fila idempotente enxuta** (`offline_queue` em `localStorage`, ~150 linhas em `public/js/api.js`) com `idempotency_key` (UUID v4) no backend D1 **exclusivamente para criação rápida de Abastecimento, Ganho Diário e Manutenção**. Ao reconectar (`window.addEventListener('online')` + botão manual), a fila é drenada em ordem cronológica com garantia contra duplicação. Complexas operações (cadastro de veículo com trava Pro, edição de histórico, exclusão em cascata, checkout Stripe) exigem conexão.

#### 1.3 Compatibilidade de Assets Pesados (`pdfjs-dist` e `tesseract.js`) no Cloudflare Workers
Auditoria de tamanho real em `public/`:
- **Maior arquivo individual:** `public/tesseract/tesseract-core-simd.wasm.js` = **4,62 MB** (4.624 KB).
- **Total de `public/tesseract/` + `public/pdf.worker.min.js`:** **~31,5 MB** distribuídos em 15 arquivos (o `pdf.worker.min.js` tem 1,10 MB; `por.traineddata` tem 526 KB).
- **Veredito Cloudflare Workers Assets:** totalmente compatível com o limite oficial de **25 MiB por arquivo** do Cloudflare Workers Static Assets.
- **Recomendação de arquitetura zero-build:**
  - Não embutir `pdf.min.js` nem `tesseract.min.js` no carregamento inicial da página (`index.html`).
  - Servir as versões UMD/browser em `public/vendor/` com **lazy-load via `<script>` dinâmico** somente quando o motorista abrir a função de importação de PDF/print.
  - Excluir `/vendor/` e `/tesseract/` do pré-cache do `sw.js` para manter a instalação do PWA instantânea (< 300 KB de App Shell).
  - **Otimização opcional (enxugamento):** no diretório atual há 4 variantes WASM (`core`, `simd`, `lstm`, `simd-lstm`, dobrando `.wasm` e `.wasm.js`). Na migração, manter apenas o bundle necessário (`simd-lstm` + fallback `lstm`) pode cortar o peso de OCR pela metade (~12–15 MB).

---

### Eixo 2 — Modelo de Dados, Precisão Numérica, Datas e Autenticação

#### 2.1 Comparativo de Schema e "Vazamento" Fora do Schema v4
Em [database/schema.ts](file:///C:/Users/renan/Documents/ManutCar_V3/database/schema.ts), o Schema v4 congelado possui 4 tabelas (`vehicles`, `fuel_records`, `maintenance_records`, `daily_earnings`). Por estar congelado, a aplicação passou a gravar estado crítico fora do banco:

| Dado / Comportamento Atual | Onde está armazenado hoje | Problema Atual | Solução Limpa no D1 (`schema.sql`) |
| :--- | :--- | :--- | :--- |
| UF do veículo (para IPVA) | `@manutcar:vehicle_uf:<id>` (`AsyncStorage`) em [vehicleTaxes.ts](file:///C:/Users/renan/Documents/ManutCar_V3/src/utils/vehicleTaxes.ts#L102) | **Não sincroniza** entre dispositivos | Coluna `uf TEXT` em `veiculos` |
| Status quitado de documento/parcela | Tag `[PAGO]` concatenada em `notes` ([maintenance.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/maintenance.tsx#L222), [index.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/index.tsx#L609)) | Frágil para SQL, relatórios e filtros | Coluna `pago INTEGER NOT NULL DEFAULT 0` + `pago_em TEXT` em `manutencoes` |
| Agendamento automático de doc | Tag `[AUTO-DOC]` concatenada em `notes` ([vehicles.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/vehicles.tsx#L545)) | Acoplamento em texto livre | Coluna `origem TEXT NOT NULL DEFAULT 'manual'` (`manual`/`auto_doc`) |
| Contador Free de 5 importações/mês | `@manutcar_earnings_imports_<user>_<mes>` ([earnings.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/earnings.tsx#L265)) | **Bypass trivial** limpando cache ou trocando navegador | Contagem/tabela no servidor D1 (`importacoes_ganhos` ou `uso_mensal`) |
| Cache do Plano Pro | `@manutcar_referral_<user>` replicado em 3 telas | Dessincronia + sobrescrita destrutiva em [earnings.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/earnings.tsx#L237) | Fonte única `/api/billing/status` + `contas.plano`/`pro_ate` |
| Postos recentes / coordenadas | `@manutcar_recent_stations`, `@manutcar_saved_station_coords` | OK como preferência local | Manter em `localStorage` |

#### 2.2 Aderência às Regras Invioláveis de Dados do Gabarito

| Regra `> init --dev` | Estado no ManutCar V3 | Impacto da Migração para D1 |
| :--- | :--- | :--- |
| **Chave multi-tenant `conta_id`** + `.bind()` em toda query | Usa `user_id` + RLS PostgreSQL | Renomear/padronizar para `conta_id` em todas as tabelas D1 com `db.assertContaId(contaId)` e índices compostos `(conta_id, ...)` |
| **Dinheiro em centavos (`INTEGER`)** | Usa `number` (float) em `total_cost`, `price_per_liter`, `cost`, `amount`, `fipe_value` | Converter todos os valores monetários para `INTEGER` em centavos (`valor_total_centavos`, `preco_litro_centavos`, `custo_centavos`, `valor_centavos`, `fipe_centavos`). **Nota:** `preco_litro_milesimos` (ou centavos×10, ex.: R$ 5,899 = `5899`) preserva 3 casas decimais comuns em bombas de combustível no Brasil! |
| **Quantidades fracionadas em milésimos (`INTEGER`)** | Usa `number` (float) em `liters`, `km_driven`, `odometer` | `litros_milesimos INTEGER` (ex.: 42,350 L = `42350`), `km_rodados_milesimos` ou `hodometro INTEGER` (km inteiro). Elimina erros de ponto flutuante em somatórios SQL. |
| **Datas em UTC ISO `Z`** + exibição `-03:00` | Timestamps `number` (ms) no WatermelonDB convertidos para ISO no `sync.ts`; `parseDateToISO` usa `new Date().toISOString().split('T')[0]` (risco de virada de dia após 21h BRT!) | Padronizar UTC ISO `Z` (`strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`) no D1 e helpers `db.todayBr()` / `db.dayBoundsBr()` em `-03:00`. Corrige inclusive o bug latente de virada de fuso após 21h! |
| **Idempotência Stripe (`stripe_events`)** | Já existe em PostgreSQL ([20261202000000_stripe_checkout.sql](file:///C:/Users/renan/Documents/ManutCar_V3/supabase/migrations/20261202000000_stripe_checkout.sql#L41)) | Replicar tabela idêntica `stripe_events` no `schema.sql` do D1 |

#### 2.3 Impacto em Autenticação (Supabase Auth vs. `src/lib/auth.js`)
- **Hoje ([contexts/AuthContext.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/contexts/AuthContext.tsx) + [lib/supabase.ts](file:///C:/Users/renan/Documents/ManutCar_V3/lib/supabase.ts)):** E-mail/senha, **Google OAuth PKCE** e recuperação de senha via e-mail automático do Supabase.
- **No gabarito (`src/lib/auth.js`):** JWT HMAC-SHA256 + senha PBKDF2 própria no Worker.
- **Impactos mapeados:**
  1. **E-mail/senha:** migração direta, mais rápida e sem risco de pausa por inatividade do projeto Supabase Free.
  2. **Google OAuth:** deixa de vir "pronto" — se quiser manter no ManutCar V4, exige ~80 linhas em `src/routes/auth.js` (OAuth 2.0 direto com Google + `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`), ou pode ficar opcional na Fase 2 da migração.
  3. **Recuperação de senha por e-mail:** exige integrar API HTTP leve de e-mail transacional (ex.: Resend plano grátis — 3.000 e-mails/mês, 1 chamada `fetch` sem SDK) ou link de recuperação gerado pelo Super-Admin no início.
  4. **Como o ambiente está em testes:** não há migração de hashes de senhas `bcrypt` do Supabase Auth para PBKDF2 — criação limpa de contas de teste!

---

### Eixo 3 — Monetização (Stripe), Autoridade do Servidor e Indicações

#### 3.1 Comparativo Direto com `export-meusalao/stripe/`

| Recurso | ManutCar V3 Atual | `export-meusalao/stripe/` (`billing.js`, `plano.js`, `indicacoes.js`) | Gap / Ação |
| :--- | :--- | :--- | :--- |
| **Checkout Cartão + PIX (Mensal/Anual)** | Implementado em [create-checkout/index.ts](file:///C:/Users/renan/Documents/ManutCar_V3/supabase/functions/create-checkout/index.ts) (R$ 14,90/mês e R$ 119,90/ano) | Implementado em [billing.js](file:///C:/Users/renan/Documents/ManutCar_V3/export-meusalao/stripe/billing.js) com provisionamento automático via `configurar-secrets.ps1` | Compatível — ajustar preços do ManutCar no `/grill-me` |
| **Webhook HMAC + Idempotência** | Implementado em [stripe-webhook/index.ts](file:///C:/Users/renan/Documents/ManutCar_V3/supabase/functions/stripe-webhook/index.ts), mas com **2 bugs reais** (abaixo) | HMAC-SHA256 com `timingSafeEqualHex` + `INSERT OR IGNORE INTO stripe_events` | **Superior no gabarito** |
| **Autoridade do Servidor (`plano.js`)** | **Ausente** — travas de 1 veículo ([vehicles.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/vehicles.tsx#L110)), 5 importações/mês ([earnings.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/earnings.tsx#L415)) e Relatório Pro ([index.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/index.tsx#L1499)) rodam só no cliente | **100% servidor** em [plano.js](file:///C:/Users/renan/Documents/ManutCar_V3/export-meusalao/stripe/plano.js) (`exigirPlanoPro`, `verificarLimite*` retornando HTTP 403 `PRO_REQUIRED`) | **Ganho crítico de segurança** ao migrar |
| **Indique e Ganhe (+30 dias Pro)** | Triggers SQL no Supabase (`1 veículo + 1 abastecimento`) sem trava de IP e sem teto anual | [indicacoes.js](file:///C:/Users/renan/Documents/ManutCar_V3/export-meusalao/stripe/indicacoes.js): antifraude `ip_hash` (sinaliza `suspeito` com >= 2 do mesmo IP), teto de 12 prêmios/ano, lista de indicados | **Evolução direta** mantendo gatilho automotivo (`1 veículo + 1 abastecimento`) |
| **Cupons Promocionais** | **Inexistente** | `codigos_promocionais` + `resgates_promocionais` + rota `POST /api/indicacoes/cupom` | **Novo recurso pronto** |

#### 3.2 Bugs Concretos Detectados no ManutCar V3 Atual (Evidências de Código)
Independentemente de qual cenário você escolher, a auditoria encontrou **4 bugs reais em produção/testes hoje**:

1. **[CRÍTICO — Renovação de Assinatura Quebrada]** Em [create-checkout/index.ts](file:///C:/Users/renan/Documents/ManutCar_V3/supabase/functions/create-checkout/index.ts#L124-L135), o metadata enviado ao Stripe usa a chave `supabase_user_id`. Porém em [stripe-webhook/index.ts](file:///C:/Users/renan/Documents/ManutCar_V3/supabase/functions/stripe-webhook/index.ts#L152) e especialmente na renovação recorrente (`handleInvoicePaid`, [linha 177](file:///C:/Users/renan/Documents/ManutCar_V3/supabase/functions/stripe-webhook/index.ts#L177)), o webhook procura `subscriptionMetadata.user_id`! Resultado: **renovações mensais/anuais de cartão falham silenciosamente** e não estendem `pro_until`.
2. **[SEGURANÇA — Comparação HMAC não Timing-Safe]** Em [stripe-webhook/index.ts](file:///C:/Users/renan/Documents/ManutCar_V3/supabase/functions/stripe-webhook/index.ts#L95), a verificação usa `expectedSignature === v1` em vez de comparação em tempo constante (`timingSafeEqualHex`).
3. **[BUG DE ESTADO — Sobrescrita de Cache de Indicações]** Em [earnings.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/earnings.tsx#L237), ao atualizar `proUntil`, a tela grava `JSON.stringify({ proUntil })` na chave `@manutcar_referral_${user.id}` — **apagando** `code`, `total` e `active` armazenados pelo Dashboard ([index.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/index.tsx#L889)).
4. **[BUG DE JSX/UI]** Em [UpgradeProModal.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/src/components/UpgradeProModal.tsx#L135), o modal está em **Light Mode** (`bg-white`, `shadow-xl`) quebrando o tema escuro do app, e na [linha 180-182](file:///C:/Users/renan/Documents/ManutCar_V3/src/components/UpgradeProModal.tsx#L180-L182) renderiza texto cru (`{plan.badge}`) diretamente dentro de `<View>` sem `<Text>`.

---

### Eixo 4 — DNA Visual `> init --dev`, UX Mobile e Onboarding Spotlight

| Requisito Visual `> init --dev` | Estado Atual no ManutCar V3 | Distância / Esforço |
| :--- | :--- | :--- |
| **Superfícies fixas Dark Mode (`#0b1120` / `#162033` / `#0e1626`)** | [tailwind.config.js](file:///C:/Users/renan/Documents/ManutCar_V3/tailwind.config.js#L16-L17) usa `#0B1220` / `#141E3A`; [manifest.json](file:///C:/Users/renan/Documents/ManutCar_V3/public/manifest.json#L5-L6) usa `#0F172A`; [_layout.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/_layout.tsx#L71) alterna Light/Dark (`#f8f9fa` / `#1a1a1a`); `UpgradeProModal.tsx` está em Light Mode | **Baixo no Cenário C** (usa `base.css` pronto do dia 1); Médio no Cenário B |
| **Zero `box-shadow` / `elevation` / `backdrop-filter`** | **12 ocorrências** em 8 arquivos (incluindo `tabBarStyle` em [_layout.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/_layout.tsx#L76-L80) e `shadow-xl` em `UpgradeProModal.tsx`) | Baixo |
| **Escudo SVG `public/icons/logo.svg` (512×512)** | **Já muito próximo!** [public/favicon.svg](file:///C:/Users/renan/Documents/ManutCar_V3/public/favicon.svg) já é um escudo 512×512 com velocímetro interno em gradiente Esmeralda/Ciano (`#10B981` → `#06B6D4`) | **Quase pronto** (ajustar fundo `#0F172A` → `#0b1120` e mover para `public/icons/logo.svg`) |
| **Paleta de destaque do nicho (5 tokens `--accent*`)** | Hoje mistura azul `#1E3A8A` (`tailwind.config.js`) com esmeralda `#10B981` (`favicon.svg` + botões CTA) | Definir no `/grill-me` (sugestão: Esmeralda `#10b981` ou Ciano/Azul automotivo consistente) |
| **Pílula no Cabeçalho (`⚡ Seja Pro` / `★ PRO`)** | Hoje exibe pílula dourada apenas quando **já é Pro** ([index.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/index.tsx#L1647)); no Free não há pílula de upgrade no cabeçalho | Médio/Baixo |
| **Splash Animada CSS (`.app-splash`, ~0.85s) + Botão Instalar PWA** | Já tem [PwaInstallBanner.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/src/components/PwaInstallBanner.tsx) com `beforeinstallprompt` + guia iOS; falta splash animada web leve + rodapé `> init --dev` | Baixo |
| **Abas estilo pasta + Bottom Nav SVGs `24×24px` + Inputs `>= 16px` + Escada `z-index`** | Hoje usa `@expo/vector-icons` (`Ionicons`/`MaterialCommunityIcons`), abas de tela variadas e `Modal` RN sem escada de `z-index` unificada | Automático no Cenário C com `base.css`; trabalhoso no Cenário B |
| **Onboarding Interativo Spotlight (`export-meusalao/tour/`)** | **Inexistente** hoje | **Plug-and-play no Cenário C** ([onboarding.js](file:///C:/Users/renan/Documents/ManutCar_V3/export-meusalao/tour/onboarding.js) + [tour.css](file:///C:/Users/renan/Documents/ManutCar_V3/export-meusalao/tour/tour.css) dependem de DOM puro `querySelector('[data-tour="..."]')` + `getBoundingClientRect()`). No Cenário B exigiria reescrever o componente em React Native Web com `dataSet`/`testID`. |

---

### Eixo 5 — Funcionalidades Padrão do Portfólio `> init --dev`

Cruzamento entre o checklist do [gabarito-novo-projeto.md](file:///C:/Users/renan/Documents/ManutCar_V3/gabarito-novo-projeto.md#L28-L35) e o estágio real do ManutCar ([fases.md](file:///C:/Users/renan/Documents/ManutCar_V3/fases.md)):

| Bloco Padrão do Portfólio | Status no ManutCar V3 | Aplicável ao ManutCar? | Observação |
| :--- | :--- | :---: | :--- |
| **Instalar PWA + Splash Animada** | Parcial (banner pronto; falta splash CSS Web) | **Sim** | Encaixe natural |
| **Plano Pro + Stripe + Cupons + Indique e Ganhe + Pílula Header** | Parcial (Stripe/indicações existem com bugs; faltam cupons, `ip_hash` e pílula Free) | **Sim** | Alta prioridade comercial |
| **Gamificação Operacional Leve** | Planejado na Fase 6 de `fases.md` (não implementado) | **Sim** | Trilha "Motorista no Controle" (1º veículo → 1º abastecimento → 1º turno → 1ª manutenção/doc) + dias ativos na semana sem punição |
| **Onboarding Spotlight + botão `?`** | Não implementado | **Sim** | Reduz atrito inicial (passos: Garagem → Abastecer → Manutenção/Docs → Ganhos → Dashboard/Plano) |
| **Monitoramento Super-Admin (`/admin.html` TOTP 6 dígitos)** | Planejado na Fase 6 de `fases.md` (não implementado) | **Sim** | KPIs, funil de ativação, ranking *Quem Compartilhou Mais*, árvore *Quem Indicou Quem* e cupons |
| **Frente de Balcão / TV (`/balcao.html`)** | Não existe | **NÃO (Corte de Escopo)** | Não faz sentido para controle pessoal de veículo/motorista de app (aplicar filtro `project-guardian`: não portar) |

---

### Eixo 6 — Governança, Modularização, Documentação e Deploy

#### 6.1 Violação da Regra de Tamanho de Arquivo (Teto 500 linhas / Meta 200–350)
Hoje o ManutCar V3 possui **10 arquivos acima do teto de 500 linhas** (representando **82% de todo o código-fonte**!), o que infla consumo de tokens e eleva risco de regressão em edições com LLM/Aider:

| Arquivo | Linhas Atuais | Excesso sobre 500L | Causa Principal |
| :--- | ---: | ---: | :--- |
| [app/(app)/(tabs)/index.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/index.tsx) | **2.347** | +1.847 | Dashboard + TCO + CSV import/export + Relatórios Pro + Indicações + Logout + vários modais no mesmo arquivo |
| [app/(app)/(tabs)/maintenance.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/maintenance.tsx) | **1.894** | +1.394 | Manutenção + Documentos + CNH + Parcelamento + Acordeão + Quitação `[PAGO]` juntos |
| [app/(app)/(tabs)/vehicles.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/vehicles.tsx) | **1.512** | +1.012 | Garagem + Cascata Marca/Modelo + FIPE + UF/IPVA + Importador CRLV/CNH + Trava Pro |
| [app/(app)/(tabs)/earnings.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/earnings.tsx) | **1.084** | +584 | Ganhos + Importador Uber/99 + Controle de cota Free + Cache Pro |
| [src/utils/documentParser.ts](file:///C:/Users/renan/Documents/ManutCar_V3/src/utils/documentParser.ts) | **1.017** | +517 | PDF.js + Tesseract OCR + Parser CRLV + Parser CNH + Normalização DENATRAN juntos |
| [src/utils/vehicleTaxes.ts](file:///C:/Users/renan/Documents/ManutCar_V3/src/utils/vehicleTaxes.ts) | **678** | +178 | Tabela das 27 UFs + regras especiais + cálculo + persistência AsyncStorage |
| [src/utils/advancedReport.ts](file:///C:/Users/renan/Documents/ManutCar_V3/src/utils/advancedReport.ts) | **605** | +105 | Cálculo financeiro + template HTML A4 + exportação CSV contador |
| [app/(app)/(tabs)/fuel.tsx](file:///C:/Users/renan/Documents/ManutCar_V3/app/(app)/(tabs)/fuel.tsx) | **603** | +103 | Formulário rápido + GPS posto + histórico + edição |
| [src/utils/earningsParser.ts](file:///C:/Users/renan/Documents/ManutCar_V3/src/utils/earningsParser.ts) | **554** | +54 | Parser PDF Uber + Parser CSV + Parser texto livre |
| [database/sync.ts](file:///C:/Users/renan/Documents/ManutCar_V3/database/sync.ts) | **510** | +10 | Pull + Push + mappers + retry + tombstone handling (eliminado no Cenário C!) |

#### 6.2 Fragmentação de Governança e Documentação
1. **Roadmaps concorrentes e desatualizados:** existem [ROADMAP.md](file:///C:/Users/renan/Documents/ManutCar_V3/ROADMAP.md) (desatualizado — ainda descreve o plano inicial com Expo Go/TestFlight), [fases.md](file:///C:/Users/renan/Documents/ManutCar_V3/fases.md) (atualizado até 06/12/2026), [docs/IDEAS_BACKLOG.md](file:///C:/Users/renan/Documents/ManutCar_V3/docs/IDEAS_BACKLOG.md) (desatualizado — marca itens já entregues como pendentes) e 30+ arquivos históricos em `Roadmap/`. O gabarito exige **1 única fonte de verdade (`ROADMAP.md` vivo)**.
2. **Regras e Skills triplicadas:** existem `.Skills/` (com `.zip` e arquivos legados), `.agents/rules/` e `.gemini/skills/` (7 skills). O gabarito consolida em 3 skills enxutas em `.gemini/skills/` (`cloudflare-d1-architect`, `pwa-frontend-specialist`, `qa-reviewer`).
3. **Divergência factual no `GEMINI.md` atual:** [GEMINI.md](file:///C:/Users/renan/Documents/ManutCar_V3/GEMINI.md#L56) e as skills citam `NativeWind v2`, enquanto [package.json](file:///C:/Users/renan/Documents/ManutCar_V3/package.json#L32) roda `nativewind ^4.0.36`.
4. **Fluxo de deploy atual vs. gabarito:**
   - Hoje: Vercel auto-deploy (`vercel.json`) + GitHub Action [.github/workflows/deploy-supabase.yml](file:///C:/Users/renan/Documents/ManutCar_V3/.github/workflows/deploy-supabase.yml) para Supabase + 2 conjuntos de secrets.
   - No gabarito: `wrangler.toml` + `configurar-secrets.ps1` (provisiona produto/4 preços/webhook no Stripe + secrets Cloudflare + `.dev.vars` local) + `envia.ps1` (migrations D1 + `wrangler deploy` + git). Muito mais simples e centralizado.

---

## 3. Matriz Comparativa de Cenários (Go/No-Go)

| Critério | Cenário A — Migração Integral (Gabarito Puro) | Cenário B — Alinhamento Híbrido (Manter Expo + Supabase) | Cenário C — Migração Web-First + Fila Offline *(Recomendado)* |
| :--- | :--- | :--- | :--- |
| **Stack Final** | Cloudflare Workers + D1 + HTML5/Alpine.js/CSS | Expo 50 + RNW + NativeWind v4 + WatermelonDB + Supabase + Vercel | Cloudflare Workers + D1 + HTML5/Alpine.js/CSS + Fila Offline IDB/LS |
| **Aderência ao DNA `> init --dev`** | **100%** | ~55% (sempre será "estrangeiro" no portfólio) | **98%** (fila idempotente já prevista no `GEMINI.md` do pacote) |
| **Uso Offline no Posto** | **Regressão** (só leitura offline; bloqueia lançamento sem sinal) | **Completo** (WatermelonDB bidirecional) | **Preservado para o essencial** (leitura offline + fila idempotente p/ Abastecer, Ganhos e Manutenção) |
| **Reaproveitamento dos Motores Automotivos** | ~4.300 linhas JS portáveis | 100% (já estão lá) | ~4.300 linhas JS portáveis (já fatiados `< 500` linhas) |
| **OCR/PDF Local (`pdfjs` + `tesseract`)** | Viável via `public/vendor/` lazy-load | Já funciona | Viável via `public/vendor/` lazy-load (ou PDF no Bloco 1 e OCR no Bloco 2) |
| **Autoridade do Servidor (Plano Pro)** | **100% servidor (`plano.js`)** | Exige migrar validações para RLS/RPC + corrigir Edge Functions | **100% servidor (`plano.js`)** |
| **Onboarding + Admin TOTP + Cupons + Gamificação** | **Reaproveitamento direto** do portfólio | Precisa reescrever tudo em RN/Supabase/Deno | **Reaproveitamento direto** do portfólio |
| **Custo / Infra / Cold-Pause** | Cloudflare Free/Workers (sem pausa por inatividade; domínio `manutcar.initdevbr.com.br`) | Supabase Free pausa após 7 dias sem tráfego + Vercel + GitHub Actions | Cloudflare Free/Workers (sem pausa; domínio `manutcar.initdevbr.com.br`) |
| **Complexidade de Manutenção (6 meses)** | **Muito Baixa** (zero build, arquivos < 500L) | **Alta** (Expo/Metro/LokiJS/polyfills/arquivos de 2.300L) | **Baixa** (zero build, arquivos < 500L, fila simples ~150L) |
| **Esforço Estimado** | Médio-Alto (~4–5 fases bem fatiadas) | Médio (~3 fases de refatoração pesada + reescrita de Admin/Tour/Gamificação) | Médio-Alto (~4–5 fases; +1 bloco pequeno para fila offline) |
| **Risco para Usuários Atuais** | **Zero** (ambiente em testes) | Baixo | **Zero** (ambiente em testes; V3 pode ficar no ar em paralelo até virada) |
| **Veredito `project-guardian`** | Parcial (perde offline no posto) | **Não recomendado** (carrega peso RN sem Play Store) | **RECOMENDADO (GO)** |

---

## 4. Arquitetura-Alvo Proposta (Cenário C — Mapa Rápido)

Caso você aprove avançar no Cenário C, o ManutCar passaria a seguir exatamente a árvore do gabarito adaptada ao domínio automotivo:

- **Backend Cloudflare Workers (`src/`):**
  - `src/worker.js` — roteador fino
  - `src/lib/`: `auth.js`, `db.js`, `plano.js` (limites Free: 1 veículo, 5 importações/mês, bloqueio Relatório Contador)
  - `src/routes/`:
    - Padrão portfólio: `auth.js`, `billing.js`, `indicacoes.js` (gatilho: `1 veículo + 1 abastecimento`), `gamificacao.js`, `admin.js` *(sem `balcao.js`)*
    - Domínio ManutCar: `veiculos.js`, `abastecimentos.js`, `manutencoes.js`, `ganhos.js`, `relatorios.js`
- **Banco Cloudflare D1 (`schema.sql`):**
  - Core portfólio: `contas`, `stripe_events`, `indicacoes`, `codigos_promocionais`, `resgates_promocionais`
  - Domínio automotivo (tudo com `conta_id`, dinheiro em `INTEGER` centavos, litros em milésimos, datas UTC ISO `Z` e `client_id` único para idempotência da fila offline):
    - `veiculos` (incluindo `uf`, `fipe_centavos`, `fipe_fonte`, `fipe_atualizado_em`)
    - `abastecimentos` (`litros_milesimos`, `preco_litro_milesimos`, `valor_total_centavos`, `hodometro`, `tanque_cheio`, `client_id`)
    - `manutencoes` (`custo_centavos`, `pago`, `pago_em`, `origem` `manual|auto_doc`, `proximo_km`, `proxima_data`, `client_id`)
    - `ganhos_diarios` (`plataforma`, `valor_centavos`, `km_rodados_milesimos`, `client_id`)
    - `importacoes_uso` (controle server-side da cota mensal do Plano Free)
- **Frontend PWA sem Build (`public/`):**
  - `public/index.html` + `public/admin.html` + `public/css/base.css` + `public/css/tour.css`
  - `public/icons/logo.svg` (derivado do escudo já existente em [public/favicon.svg](file:///C:/Users/renan/Documents/ManutCar_V3/public/favicon.svg))
  - `public/js/`: `utils.js`, `api.js` (com fila offline idempotente), `crescimento.js`, `onboarding.js`, `app.js` + mixins de domínio (`veiculos.js`, `abastecer.js`, `manutencao.js`, `ganhos.js`, `dashboard.js`) + motores portados e fatiados (`tco.js`, `impostos-uf.js`, `catalogo-veiculos.js`, `importador-csv.js`, `importador-docs.js`, `relatorio-pro.js`)
  - `public/vendor/` (lazy-load): `pdf.min.js`, `pdf.worker.min.js` (e `tesseract/` enxuto em bloco dedicado)

---

## 5. Roteiro Sugerido Pós-Auditoria (Somente Após Sua Decisão)

1. **Decisão de Repositório / Branch:** criar um repositório limpo (ex.: `ManutCar_V4` ou pasta/branch dedicada) para não destruir o V3 em produção de testes enquanto a nova versão sobe.
2. **Importar Pacote Completo do Repositório de Referência:** trazer `DESIGN_SYSTEM.md`, `public/css/base.css`, `src/routes/admin.js`, `src/routes/gamificacao.js`, `public/admin.html`, `public/js/crescimento.js`, `configurar-secrets.ps1`, `envia.ps1` e `.gemini/skills/` (3 skills).
3. **Executar o Ritual Obrigatório `/grill-me`** (Seção 0 do [gabarito-novo-projeto.md](file:///C:/Users/renan/Documents/ManutCar_V3/gabarito-novo-projeto.md#L7-L16)) para definir antes da 1ª linha de código:
   - Subdomínio oficial (`manutcar.initdevbr.com.br`) e preço mensal/anual do Plano Pro (manter R$ 14,90/mês e R$ 119,90/ano ou ajustar para -35%).
   - Paleta de 5 tokens `--accent*` sobre `#0b1120` (ex.: Esmeralda `#10b981` alinhado ao escudo atual).
   - Se **Login com Google** e **OCR de foto (Tesseract)** entram já na Fase 1 ou na Fase 2 da migração (recomendação MVP: PDF/CSV na Fase 1, Google OAuth + OCR foto na Fase 2).
   - Limites exatos do Plano Free no servidor (`plano.js`).
4. **Execução Faseada (5 Blocos Curtos):**
   - **Fase 0:** Fundação Cloudflare Workers + D1 + `schema.sql` + Auth + `base.css` + escudo + deploy inicial.
   - **Fase 1:** Core Automotivo (Garagem + Abastecer + Manutenção/Docs + Ganhos + Dashboard TCO + Fila Offline Idempotente).
   - **Fase 2:** Motores Inteligentes (Importação CSV/CRLV/CNH PDF, FIPE BrasilAPI, IPVA 27 UFs, Relatório Pro/Contador, Postos GPS).
   - **Fase 3:** Monetização e Crescimento (`billing.js` Stripe Cartão/PIX, `plano.js` servidor, `indicacoes.js` + cupons, `gamificacao.js`, pílula no cabeçalho).
   - **Fase 4:** Polimento do Portfólio (`admin.html` TOTP, `onboarding.js` Spotlight + `?`, splash animada, botão Instalar PWA, validação E2E).

> **Nota para o ManutCar V3 caso permaneça em testes por mais tempo:** se continuar testando pagamentos no V3 atual antes de migrar, vale corrigir pontualmente o bug de `subscriptionMetadata.user_id` → `supabase_user_id` em [supabase/functions/stripe-webhook/index.ts](file:///C:/Users/renan/Documents/ManutCar_V3/supabase/functions/stripe-webhook/index.ts#L152-L177).
