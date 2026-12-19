// Autoridade do Servidor para regras de Plano Free vs Pro do ManutCar.

import * as db from './db.js';

export const LIMITES_FREE = {
  veiculos_ativos: 1,
  importacoes_ganhos_mes: 5
};

export async function obterPlanoConta(env, contaId) {
  db.assertContaId(contaId);
  const conta = await env.DB.prepare('SELECT plano, pro_ate FROM contas WHERE id = ?')
    .bind(contaId)
    .first();

  if (conta?.plano === 'pro') return 'pro';
  if (conta?.pro_ate && conta.pro_ate > new Date().toISOString()) return 'pro';
  return 'free';
}

export async function concederDiasPro(env, contaId, dias) {
  db.assertContaId(contaId);
  const qtdDias = Math.max(1, Math.min(365, Math.trunc(Number(dias) || 30)));
  const conta = await env.DB.prepare('SELECT pro_ate FROM contas WHERE id = ?')
    .bind(contaId)
    .first();

  const agora = Date.now();
  const baseMs = conta?.pro_ate && Date.parse(conta.pro_ate) > agora
    ? Date.parse(conta.pro_ate)
    : agora;
  const novoProAte = new Date(baseMs + qtdDias * 86400000).toISOString();

  await env.DB.prepare('UPDATE contas SET pro_ate = ? WHERE id = ?')
    .bind(novoProAte, contaId)
    .run();

  return novoProAte;
}

export async function exigirPlanoPro(env, contaId, recurso = 'Este recurso') {
  const plano = await obterPlanoConta(env, contaId);
  if (plano === 'pro') return null;

  return proRequiredResponse(`${recurso} esta disponivel no Plano Pro.`, recurso);
}

export async function contarVeiculosAtivos(env, contaId) {
  db.assertContaId(contaId);
  const row = await env.DB.prepare(
    'SELECT COUNT(*) AS total FROM veiculos WHERE conta_id = ? AND ativo = 1'
  )
    .bind(contaId)
    .first();

  return Number(row?.total || 0);
}

export async function contarImportacoesGanhosMes(env, contaId, mesRef = db.currentMonthBr()) {
  db.assertContaId(contaId);
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS total
       FROM importacoes_uso
      WHERE conta_id = ? AND tipo = 'ganhos' AND mes_ref = ?`
  )
    .bind(contaId, mesRef)
    .first();

  return Number(row?.total || 0);
}

export async function verificarLimiteVeiculos(env, contaId) {
  const plano = await obterPlanoConta(env, contaId);
  if (plano === 'pro') return null;

  const total = await contarVeiculosAtivos(env, contaId);
  if (total >= LIMITES_FREE.veiculos_ativos) {
    return proRequiredResponse(
      `O Plano Free permite ate ${LIMITES_FREE.veiculos_ativos} veiculo ativo. Faca upgrade para o Plano Pro.`,
      'multiplos_veiculos'
    );
  }
  return null;
}

export async function verificarLimiteImportacoesGanhos(env, contaId) {
  const plano = await obterPlanoConta(env, contaId);
  if (plano === 'pro') return null;

  const total = await contarImportacoesGanhosMes(env, contaId);
  if (total >= LIMITES_FREE.importacoes_ganhos_mes) {
    return proRequiredResponse(
      `Limite de ${LIMITES_FREE.importacoes_ganhos_mes} importacoes/mes do Plano Free atingido. Faca upgrade para o Plano Pro.`,
      'importacoes_ilimitadas'
    );
  }
  return null;
}

function proRequiredResponse(error, recurso) {
  return new Response(
    JSON.stringify({
      error,
      code: 'PRO_REQUIRED',
      recurso
    }),
    { status: 403, headers: { 'content-type': 'application/json; charset=utf-8' } }
  );
}
