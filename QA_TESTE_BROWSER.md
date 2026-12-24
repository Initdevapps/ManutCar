# Roteiro de Teste QA (`/browser`)

Use este arquivo para rodar uma bateria de testes ponta a ponta (funcional + visual) no navegador.
Ao acionar `/browser`, basta pedir: *"Leia e execute o roteiro de testes em `QA_TESTE_BROWSER.md`."*

---

## 1. Acesso
- **App:** `[NOME DO APP]`
- **URL:** `[https://...]`
- **Entrada:** `[Modo Demo / Login: email e senha]`
- **Viewport / Dispositivo:** `[Desktop e/ou Mobile]`

## 2. Fluxo real para simular
Execute um cenário completo de uso real do dia a dia:
- [ ] `[Ex.: cadastrar 1 item principal (produto/serviço/tarefa)]`
- [ ] `[Ex.: cadastrar 1 cliente/registro relacionado]`
- [ ] `[Ex.: criar 1 movimentação/pedido e avançar o status]`
- [ ] `[Ex.: lançar 1 registro financeiro ou ação secundária]`
- [ ] Navegar por todas as abas e sub-abas principais do sistema.

## 3. O que validar obrigatoriamente
- **Persistência:** recarregar a página (`F5`) após salvar e confirmar se os dados, status e totais permaneceram corretos.
- **Cálculos e consistência:** conferir totais, saldos, filtros por data e contadores/badges entre telas.
- **Visual e UX:** procurar modais vazando fundo/`z-index` quebrado, desalinhamentos, barras de rolagem indesejadas, textos cortados, ícones quebrados e acentuação incorreta.
- **Erros:** reportar qualquer erro visível na tela, toast inesperado ou falha ao salvar.

## 4. Formato do laudo
Responder de forma objetiva com:
1. **Resumo dos fluxos executados** (o que passou e o que falhou).
2. **Persistência pós-reload** (validado / falhou).
3. **Bugs encontrados**, ordenados por impacto (**Alto**, **Médio**, **Baixo**), informando em qual tela/modal ocorreu.
4. **Pontos de atenção ou melhorias leves** (separados dos bugs reais).
