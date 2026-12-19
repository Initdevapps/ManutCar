// Rotas de Relatorios:
// - GET /api/relatorios/contador (protegido no servidor por exigirPlanoPro)
// - GET /api/relatorios/exportar (dados estruturados do periodo para CSV RFC 4180)

import * as db from '../lib/db.js';
import { exigirPlanoPro } from '../lib/plano.js';
import { json, monthBoundsBr } from '../lib/http.js';

const TIPOS_DOC = new Set(['ipva', 'licenciamento', 'seguro', 'cnh']);

export async function relatoriosRoutes(request, path, env, session) {
  const database = env && env.DB;
  if (!database) return json({ error: 'Banco de dados indisponivel' }, 500);

  if (request.method !== 'GET') {
    return json({ error: 'Method Not Allowed' }, 405, { allow: 'GET' });
  }

  if (path === '/api/relatorios/contador') {
    const bloqueio = await exigirPlanoPro(env, session.contaId, 'Relatorio Contador / Pro');
    if (bloqueio) return bloqueio;
    return gerarRelatorioContador(request, database, session);
  }

  if (path === '/api/relatorios/exportar') {
    return exportarPeriodo(request, database, session);
  }

  return null;
}

function resolverPeriodo(url) {
  const mes = url.searchParams.get('mes');
  const de = url.searchParams.get('de');
  const ate = url.searchParams.get('ate');

  if (de && ate) {
    db.assertDateBr(de, 'de');
    db.assertDateBr(ate, 'ate');
    if (de > ate) throw new Error('Data inicial nao pode ser maior que a final');
    return {
      label: `${de} a ${ate}`,
      de,
      ate,
      ini: db.dayBoundsBr(de).ini,
      fim: db.dayBoundsBr(ate).fim
    };
  }

  const mesRef = mes || db.currentMonthBr();
  const bounds = monthBoundsBr(mesRef);
  return {
    label: mesRef,
    mes: mesRef,
    ini: bounds.ini,
    fim: bounds.fim
  };
}

async function buscarDadosPeriodo(database, contaId, periodo, veiculoId) {
  const veiculosRes = await db.allScoped(
    database,
    'SELECT * FROM veiculos WHERE ativo = 1 AND conta_id = ? ORDER BY criado_em ASC',
    [],
    contaId
  );
  const veiculos = veiculosRes.results || [];
  const filtroV = veiculoId ? ' AND veiculo_id = ?' : '';
  const extraV = veiculoId ? [veiculoId] : [];

  const [abastRes, manutRes, ganhosRes] = await Promise.all([
    database
      .prepare(
        `SELECT a.*, v.nome AS veiculo_nome
           FROM abastecimentos a
           JOIN veiculos v ON v.id = a.veiculo_id AND v.conta_id = a.conta_id
          WHERE a.conta_id = ? AND a.data_em >= ? AND a.data_em <= ?${filtroV.replace('veiculo_id', 'a.veiculo_id')}
          ORDER BY a.data_em ASC`
      )
      .bind(contaId, periodo.ini, periodo.fim, ...extraV)
      .all(),
    database
      .prepare(
        `SELECT m.*, v.nome AS veiculo_nome
           FROM manutencoes m
           JOIN veiculos v ON v.id = m.veiculo_id AND v.conta_id = m.conta_id
          WHERE m.conta_id = ? AND m.data_em >= ? AND m.data_em <= ?${filtroV.replace('veiculo_id', 'm.veiculo_id')}
          ORDER BY m.data_em ASC`
      )
      .bind(contaId, periodo.ini, periodo.fim, ...extraV)
      .all(),
    database
      .prepare(
        `SELECT g.*, v.nome AS veiculo_nome
           FROM ganhos_diarios g
           JOIN veiculos v ON v.id = g.veiculo_id AND v.conta_id = g.conta_id
          WHERE g.conta_id = ? AND g.data_em >= ? AND g.data_em <= ?${filtroV.replace('veiculo_id', 'g.veiculo_id')}
          ORDER BY g.data_em ASC`
      )
      .bind(contaId, periodo.ini, periodo.fim, ...extraV)
      .all()
  ]);

  return {
    veiculos: veiculoId ? veiculos.filter((v) => v.id === veiculoId) : veiculos,
    abastecimentos: abastRes.results || [],
    manutencoes: manutRes.results || [],
    ganhos: ganhosRes.results || []
  };
}

async function gerarRelatorioContador(request, database, session) {
  const url = new URL(request.url);
  const veiculoId = url.searchParams.get('veiculo_id') || '';

  let periodo;
  try {
    periodo = resolverPeriodo(url);
  } catch (err) {
    return json({ error: err.message }, 400);
  }

  const dados = await buscarDadosPeriodo(database, session.contaId, periodo, veiculoId);

  const receitasPorPlataforma = {};
  let totalReceitasCentavos = 0;
  let totalKmGanhosMilesimos = 0;
  for (const g of dados.ganhos) {
    const val = Number(g.valor_centavos || 0);
    totalReceitasCentavos += val;
    totalKmGanhosMilesimos += Number(g.km_rodados_milesimos || 0);
    const plat = g.plataforma || 'outro';
    receitasPorPlataforma[plat] = (receitasPorPlataforma[plat] || 0) + val;
  }

  let totalCombustivelCentavos = 0;
  let totalLitrosMilesimos = 0;
  for (const a of dados.abastecimentos) {
    totalCombustivelCentavos += Number(a.valor_total_centavos || 0);
    totalLitrosMilesimos += Number(a.litros_milesimos || 0);
  }

  let totalManutencaoPagaCentavos = 0;
  let totalDocsPagosCentavos = 0;
  let totalPendenteCentavos = 0;
  for (const m of dados.manutencoes) {
    const val = Number(m.custo_centavos || 0);
    if (m.pago === 0) {
      totalPendenteCentavos += val;
    } else if (TIPOS_DOC.has(m.tipo_servico)) {
      totalDocsPagosCentavos += val;
    } else {
      totalManutencaoPagaCentavos += val;
    }
  }

  const totalDespesasDedutiveisCentavos =
    totalCombustivelCentavos + totalManutencaoPagaCentavos + totalDocsPagosCentavos;
  const lucroLiquidoCentavos = totalReceitasCentavos - totalDespesasDedutiveisCentavos;

  const kmsPorVeiculo = new Map();
  for (const a of dados.abastecimentos) {
    const km = Number(a.hodometro || 0);
    if (km <= 0) continue;
    if (!kmsPorVeiculo.has(a.veiculo_id)) kmsPorVeiculo.set(a.veiculo_id, []);
    kmsPorVeiculo.get(a.veiculo_id).push(km);
  }
  let kmHodometro = 0;
  for (const kms of kmsPorVeiculo.values()) {
    if (kms.length >= 2) {
      kmHodometro += Math.max(...kms) - Math.min(...kms);
    }
  }
  const kmConsiderados = Math.max(Math.round(totalKmGanhosMilesimos / 1000), kmHodometro);
  const custoPorKmCentavos = kmConsiderados > 0
    ? Math.round(totalDespesasDedutiveisCentavos / kmConsiderados)
    : 0;
  const ganhoPorKmCentavos = kmConsiderados > 0
    ? Math.round(totalReceitasCentavos / kmConsiderados)
    : 0;

  let depreciacaoEstimadaCentavos = 0;
  for (const v of dados.veiculos) {
    if (v.fipe_centavos > 0) {
      depreciacaoEstimadaCentavos += Math.round(Number(v.fipe_centavos) * 0.01);
    }
  }

  const conta = await database
    .prepare('SELECT nome FROM contas WHERE id = ?')
    .bind(session.contaId)
    .first();

  return json({
    gerado_em: db.toUtcIsoZ(),
    conta_nome: conta?.nome || 'Minha Garagem',
    periodo,
    veiculos: dados.veiculos,
    resumo: {
      total_receitas_centavos: totalReceitasCentavos,
      receitas_por_plataforma: receitasPorPlataforma,
      total_combustivel_centavos: totalCombustivelCentavos,
      total_litros_milesimos: totalLitrosMilesimos,
      total_manutencao_paga_centavos: totalManutencaoPagaCentavos,
      total_docs_pagos_centavos: totalDocsPagosCentavos,
      total_despesas_dedutiveis_centavos: totalDespesasDedutiveisCentavos,
      total_pendente_centavos: totalPendenteCentavos,
      lucro_liquido_centavos: lucroLiquidoCentavos,
      km_considerados: kmConsiderados,
      custo_por_km_centavos: custoPorKmCentavos,
      ganho_por_km_centavos: ganhoPorKmCentavos,
      depreciacao_estimada_centavos: depreciacaoEstimadaCentavos
    },
    lancamentos: {
      abastecimentos: dados.abastecimentos,
      manutencoes: dados.manutencoes,
      ganhos: dados.ganhos
    }
  });
}

async function exportarPeriodo(request, database, session) {
  const url = new URL(request.url);
  const veiculoId = url.searchParams.get('veiculo_id') || '';

  let periodo;
  try {
    periodo = resolverPeriodo(url);
  } catch (err) {
    return json({ error: err.message }, 400);
  }

  const dados = await buscarDadosPeriodo(database, session.contaId, periodo, veiculoId);
  return json({
    gerado_em: db.toUtcIsoZ(),
    periodo,
    ...dados
  });
}
