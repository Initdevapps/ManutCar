# Skill: QA Reviewer (ManutCar)

Use esta skill antes de finalizar qualquer fase ou entrega para auditar qualidade, segurança e aderência às regras do projeto.

## Checklist de Revisão
1. **Sintaxe e limites**: rodar `node --check` em todos os arquivos `.js` (`src/` e `public/js/`) e validar que nenhum `.js` ou `.css` ultrapassa **500 linhas**.
2. **Segurança multi-tenant**: verificar se toda query SQL em `src/routes/` e `src/lib/` usa `.bind()` e filtra por `conta_id`.
3. **Precisão numérica e datas**: confirmar ausência de `FLOAT`/`REAL` no schema e uso de `INTEGER` (centavos/milésimos), além de datas UTC ISO `Z` com exibição `-03:00`.
4. **Autoridade do Servidor**: validar que travas do Plano Free (1 veículo, 5 importações/mês, Relatório Pro) retornam HTTP 403 `PRO_REQUIRED` no backend, não apenas no cliente.
5. **Offline & Idempotência**: confirmar que a fila offline aceita apenas criação de abastecimento, ganho e manutenção com `client_id` e não duplica registros ao reenviar.
6. **DNA Visual**: verificar ausência de `box-shadow` e `backdrop-filter`, presença de `theme-color: #0b1120`, inputs `>= 16px` e escada `z-index`.
7. **Governança**: `ROADMAP.md` atualizado (`[x]` + `DD/MM/AA`) e `envia.ps1` pronto com commit no padrão `" - Antigravity - DD/MM/AA - HH:MM"`.
