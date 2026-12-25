# Kit de Marketing & Ficha Técnica — ManutCar (`> init --dev`)

> **Domínio oficial:** `https://manutcar.initdevbr.com.br`  
> **Público-alvo:** Motoristas de aplicativo (Uber, 99, iFood, Indrive), taxistas, entregadores e proprietários de veículos que querem saber seu custo real por km e lucro líquido.  
> **Identidade visual:** Tema escuro automotivo com destaque **Verde Esmeralda** (`#10b981` → `#06b6d4`).

---

## 1. Proposta de Valor (Criativa)

### Em 1 frase
**Descubra seu custo real por km e seu lucro líquido de verdade — controlando abastecimentos, manutenções, IPVA, ganhos por app e tabela FIPE em um só lugar, até offline.**

### Pitch curto (Site / Portfólio / Apresentação)
O **ManutCar** é o painel financeiro e automotivo feito para motoristas de aplicativo e donos de veículos que não querem trabalhar no escuro. Ele cruza seus ganhos diários (Uber, 99, iFood, particular) com abastecimentos, revisões, pneus, seguro e impostos para calcular o **TCO (Custo Total por Quilômetro)** e o **lucro líquido real** — além de importar extratos CSV/PDF, ler CRLV/CNH, consultar a tabela FIPE, localizar postos por GPS e gerar relatório pronto para o contador.

---

## 2. Funcionalidades Completas do Produto

### Garagem, Abastecimentos e Manutenções
- **Garagem Multi-Veículos:** cadastre carros ou motos com placa, hodômetro, UF e valor atualizado pela **Tabela FIPE** (1 veículo no Free; ilimitados no Pro).
- **Abastecimentos de Precisão:** lançamento rápido em milésimos (litros e R$/L com 3 casas decimais), controle de tanque cheio, cálculo automático de **consumo (km/L)** e atualização automática do hodômetro.
- **Manutenções & Documentos:** registre revisões, trocas de óleo, pneus e documentos/parcelas com alertas inteligentes por **quilometragem** e **data de vencimento**.

### Ganhos, TCO e Motores Inteligentes
- **Ganhos Diários por Plataforma:** registre corridas e entregas por app (Uber, 99, iFood, Particular, etc.) + km rodados.
- **Dashboard & Motor TCO:** visão mensal clara do **custo real por km**, faturamento bruto, despesas e **lucro líquido real**.
- **Motor IPVA & Licenciamento (27 UFs):** consulta de calendário oficial por estado e final de placa com agendamento automático de vencimentos em lote.
- **Importador de Ganhos (CSV / PDF):** importe extratos de aplicativos sem digitar um por um (até 5 importações/mês no Free; ilimitadas no Pro).
- **Importador de CRLV / CNH (PDF):** extração automática de dados do documento direto no navegador (via `pdf.js` sob demanda).
- **Localizador de Postos por GPS:** encontre postos próximos pela geolocalização do celular e salve seus favoritos.
- **Relatório Contador / Pro (HTML Imprimível & CSV RFC 4180):** exportação completa para declaração de IR e controle contábil.

### Offline Real, Recuperação e Crescimento
- **Fila Offline Idempotente:** registre abastecimentos e ganhos mesmo sem sinal na estrada; o app sincroniza automaticamente quando a internet volta (com `client_id` UUID v4 para nunca duplicar).
- **Onboarding Interativo (Spotlight):** tour guiado no primeiro acesso.
- **Indique & Ganhe com QR Code + Gamificação Leve:** compartilhe seu link ou QR Code na tela, ganhe `+30 dias Pro` por colega ativado (até 12 prêmios/ano) e acompanhe a trilha *"Motorista no Controle"*.
- **Recuperação de Senha por E-mail:** fluxo seguro via Resend.

---

## 3. Descrição Técnica & Arquitetura (`> init --dev`)

- **Backend Serverless:** Cloudflare Workers (ES Modules) modularizado em `src/worker.js`, `src/lib/` e `src/routes/` (`auth`, `auth-reset`, `veiculos`, `abastecimentos`, `manutencoes`, `ganhos`, `fipe`, `relatorios`, `billing`, `indicacoes`, `gamificacao`).
- **Banco de Dados:** Cloudflare D1 (SQLite multi-tenant) com isolamento obrigatório por `conta_id`, queries `.bind()` e migrações versionadas (`migrations/`).
- **Integridade Numérica e Offline:** valores monetários em centavos (`INTEGER`), litros e preços por litro em milésimos (`INTEGER`), datas em UTC ISO `Z` (`America/Sao_Paulo` na exibição) e fila offline idempotente (`offline_queue` com `client_id` UUID v4) + App Shell via `sw.js`.
- **Integrações Externas:** consulta FIPE em cascata (BrasilAPI `/api/fipe/*`), geolocalização + Photon/Nominatim para postos, `pdf.js` lazy-load em `public/vendor/` para leitura local de PDFs, Resend para reset de senha e Stripe Checkout (Cartão/PIX mensal e anual -35%) com webhook idempotente (`stripe_events`).
- **Segurança:** JWT + PBKDF2, RBAC *default-deny*, antifraude `ip_hash` em indicações, Alpine.js local (`/vendor/alpine.min.js`), Security Headers/CSP (`_headers` + Worker) e limite de payload JSON (100 KB).

---

## 4. Planos — Free vs. Pro

| Recurso | Plano Free (R$ 0) | Plano Pro (Mensal ou Anual -35%) |
| :--- | :---: | :---: |
| Veículos na garagem | 1 veículo | **Ilimitados** |
| Abastecimentos (km/L), Manutenções e Ganhos | ✅ | ✅ |
| Dashboard TCO (Custo/km e Lucro Líquido) | ✅ | ✅ |
| Consulta FIPE + Calendário IPVA 27 UFs + GPS Postos | ✅ | ✅ |
| Importador de Ganhos CSV / PDF | Até 5/mês | **Ilimitado** |
| Relatório Contador (HTML imprimível & CSV) | — | **Liberado** |
| Fila Offline Idempotente | ✅ | ✅ |
| Indique & Ganhe com QR Code (+30 dias Pro) | ✅ | ✅ (até 12 prêmios/ano) |

---

## 5. Copys Prontas

### Bio do Instagram / Perfil do WhatsApp Business
> 🚗 Descubra seu lucro líquido e custo real por km rodando nos apps  
> ⛽ Abastecimentos • Manutenções • FIPE • IPVA 27 UFs • Relatório IR  
> ⚡ Funciona até offline — comece grátis:  
> 👇 `manutcar.initdevbr.com.br`

### Mensagem Direta para Grupos de Motoristas de App (WhatsApp)
> Fala pessoal! Criei um app feito pra quem roda na **Uber, 99, iFood** ou quer controlar o carro na ponta do lápis: o **ManutCar**.
>
> Ele calcula seu **custo real por km** e mostra quanto sobrou de **lucro líquido de verdade** depois de gasolina, óleo, pneu e IPVA. Ainda consulta **Tabela FIPE**, agenda o calendário de **IPVA do seu estado**, lê **CRLV/CNH em PDF**, funciona **offline** na rua e gera **relatório pro contador**.
>
> Dá pra usar **grátis** com 1 veículo direto no navegador (e instalar na tela inicial):  
> 👉 https://manutcar.initdevbr.com.br

### Post Carrossel (Instagram / LinkedIn — 5 slides)
1. **Capa:** "Você sabe quanto custa cada km que você roda — ou só vê o bruto no app?"
2. **Dor:** "Quando chega a troca de pneu, óleo ou IPVA, o lucro do mês inteiro desaparece."
3. **Solução:** "O **ManutCar** cruza ganhos, abastecimentos e manutenções pra mostrar seu **lucro líquido real**."
4. **Diferenciais:** "Tabela FIPE, IPVA das 27 UFs, importador de extratos CSV/PDF, postos por GPS e funcionamento offline."
5. **CTA:** "Comece grátis agora em `manutcar.initdevbr.com.br`."

---

## 6. Roteiro Curto de Vídeo (Reels / TikTok / Shorts — 30s)

- **0–5s (Gancho):** *(Tela do celular no painel do carro)* "Motorista de app, você sabe quanto sobra de verdade por km rodado?"
- **5–15s (Demo):** "No ManutCar, eu lanço meus ganhos do dia e o abastecimento em 10 segundos — funciona até sem sinal. Ele já calcula meu km/L e atualiza o hodômetro."
- **15–23s (Momento uau):** "No painel, ele mostra meu custo real por km, avisa a próxima revisão, consulta a FIPE e ainda gera relatório pronto pro contador."
- **23–30s (CTA):** "Comece grátis em `manutcar.initdevbr.com.br`!"
