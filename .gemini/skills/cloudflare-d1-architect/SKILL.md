# Skill: Cloudflare D1 Architect (ManutCar)

Use esta skill ao criar ou alterar tabelas, migrations, queries SQL ou rotas no Cloudflare Workers (`src/`).

## Regras Obrigatórias
1. **Isolamento multi-tenant (`conta_id`)**: toda query de leitura, atualização ou exclusão em tabelas de negócio deve filtrar explicitamente por `conta_id = ?` usando `.bind()` (ou `db.allScoped`/`db.firstScoped`/`db.runScoped`).
2. **Precisão inteira (zero float)**:
   - Dinheiro: `INTEGER` em centavos (`valor_total_centavos`, `custo_centavos`, `valor_centavos`, `fipe_centavos`).
   - Preço por litro: `INTEGER` em milésimos de real (`preco_litro_milesimos`, ex.: R$ 5,899 = `5899`).
   - Litros e km fracionados: `INTEGER` em milésimos (`litros_milesimos`, `km_rodados_milesimos`).
   - Hodômetro: `INTEGER` em km inteiros.
3. **Datas**: armazenar sempre em UTC ISO terminado em `Z` (`strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`); filtros de dia/mês calculados em `America/Sao_Paulo` (`-03:00`) com `db.todayBr()` e `db.dayBoundsBr()`.
4. **Idempotência**:
   - Fila offline: colunas `client_id TEXT` com índice único parcial `(conta_id, client_id) WHERE client_id IS NOT NULL` em `abastecimentos`, `manutencoes` e `ganhos_diarios`. Ao receber `client_id` já existente na conta, retornar o registro existente (HTTP 200) sem duplicar.
   - Stripe: tabela `stripe_events` (`INSERT OR IGNORE`) + verificação HMAC timing-safe.
5. **Autoridade do Servidor**: limites do Plano Free (`src/lib/plano.js`) sempre aplicados no Worker antes de persistir ou retornar dados Pro (HTTP 403 com `code: 'PRO_REQUIRED'`).
6. **Modularização**: manter arquivos `.js` entre 200–350 linhas (teto 500 linhas). Toda alteração de schema deve atualizar `schema.sql` e criar migration numerada em `migrations/`.
