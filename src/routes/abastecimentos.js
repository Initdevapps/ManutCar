// Rotas de Abastecimentos (multi-tenant, milesimos, consumo km/L e idempotencia client_id).

import * as db from '../lib/db.js';
import {
  cleanText,
  json,
  monthBoundsBr,
  obterVeiculoDaConta,
  parseClientId,
  parseDataEmUtc,
  parseLimite,
  readJson,
  stmtAtualizarHodometro
} from '../lib/http.js';

import { avaliarGatilhoIndicacao } from './indicacoes.js';

const COMBUSTIVEIS_VALIDOS = new Set([
  'gasolina', 'gasolina_aditivada', 'etanol', 'diesel', 'gnv', 'eletrico', 'flex'
]);

export async function abastecimentosRoutes(request, path, env, session) {
  const database = env && env.DB;
  if (!database) return json({ error: 'Banco de dados indisponivel' }, 500);

  if (path === '/api/abastecimentos') {
    if (request.method === 'GET') return listarAbastecimentos(request, database, session);
    if (request.method === 'POST') return criarAbastecimento(request, env, database, session);
    return json({ error: 'Method Not Allowed' }, 405, { allow: 'GET, POST' });
  }

  const match = path.match(/^\/api\/abastecimentos\/([^/]+)$/);
  if (match) {
    const id = decodeURIComponent(match[1]);
    if (request.method === 'PUT') return atualizarAbastecimento(request, database, session, id);
    if (request.method === 'DELETE') return removerAbastecimento(database, session, id);
    return json({ error: 'Method Not Allowed' }, 405, { allow: 'PUT, DELETE' });
  }

  return null;
}

async function listarAbastecimentos(request, database, session) {
  const url = new URL(request.url);
  const veiculoId = url.searchParams.get('veiculo_id');
  const mes = url.searchParams.get('mes');
  const limite = parseLimite(url.searchParams.get('limite'), 100, 300);

  const condicoes = [];
  const params = [];

  if (veiculoId) {
    condicoes.push('a.veiculo_id = ?');
    params.push(veiculoId);
  }

  if (mes) {
    let bounds;
    try {
      bounds = monthBoundsBr(mes);
    } catch (err) {
      return json({ error: err.message }, 400);
    }
    condicoes.push('a.data_em >= ? AND a.data_em <= ?');
    params.push(bounds.ini, bounds.fim);
  }

  const whereExtra = condicoes.length > 0 ? `${condicoes.join(' AND ')} AND ` : '';
  const sql = `
    SELECT a.*, v.nome AS veiculo_nome
      FROM abastecimentos a
      JOIN veiculos v ON v.id = a.veiculo_id AND v.conta_id = a.conta_id
     WHERE ${whereExtra}a.conta_id = ?
     ORDER BY a.data_em DESC, a.hodometro DESC
     LIMIT ?
  `;

  const { results } = await database
    .prepare(sql)
    .bind(...params, session.contaId, limite)
    .all();

  const lista = calcularConsumos(results || []);
  return json({ abastecimentos: lista });
}

async function criarAbastecimento(request, env, database, session) {
  const body = await readJson(request);
  if (!body) return json({ error: 'Body JSON invalido' }, 400);

  let clientId;
  try {
    clientId = parseClientId(body.client_id);
  } catch (err) {
    return json({ error: err.message }, 400);
  }

  // Idempotencia da fila offline: retorna registro existente sem duplicar
  if (clientId) {
    const existente = await db.firstScoped(
      database,
      'SELECT * FROM abastecimentos WHERE client_id = ? AND conta_id = ?',
      [clientId],
      session.contaId
    );
    if (existente) {
      return json({ abastecimento: existente, idempotente: true }, 200);
    }
  }

  const veiculo = await obterVeiculoDaConta(database, body.veiculo_id, session.contaId);
  if (!veiculo) return json({ error: 'Veiculo nao encontrado na conta' }, 404);

  let dados;
  try {
    dados = validarPayloadAbastecimento(body);
  } catch (err) {
    return json({ error: err.message }, 400);
  }

  const id = crypto.randomUUID();
  const agora = db.toUtcIsoZ();

  const stmts = [
    database
      .prepare(
        `INSERT INTO abastecimentos
         (id, conta_id, veiculo_id, client_id, data_em, hodometro, litros_milesimos,
          preco_litro_milesimos, valor_total_centavos, tipo_combustivel, tanque_cheio,
          posto_nome, observacoes, criado_em, atualizado_em)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        session.contaId,
        veiculo.id,
        clientId,
        dados.data_em,
        dados.hodometro,
        dados.litros_milesimos,
        dados.preco_litro_milesimos,
        dados.valor_total_centavos,
        dados.tipo_combustivel,
        dados.tanque_cheio,
        dados.posto_nome,
        dados.observacoes,
        agora,
        agora
      )
  ];

  if (dados.hodometro > 0) {
    stmts.push(stmtAtualizarHodometro(database, veiculo.id, session.contaId, dados.hodometro, agora));
  }

  await database.batch(stmts);

  // Gatilho Indique e Ganhe (1 veiculo + 1 abastecimento)
  await avaliarGatilhoIndicacao(env, session.contaId).catch(() => {});

  const abastecimento = await db.firstScoped(
    database,
    'SELECT * FROM abastecimentos WHERE id = ? AND conta_id = ?',
    [id],
    session.contaId
  );

  return json({ abastecimento }, 201);
}

async function atualizarAbastecimento(request, database, session, id) {
  const existente = await db.firstScoped(
    database,
    'SELECT * FROM abastecimentos WHERE id = ? AND conta_id = ?',
    [id],
    session.contaId
  );
  if (!existente) return json({ error: 'Abastecimento nao encontrado' }, 404);

  const body = await readJson(request);
  if (!body) return json({ error: 'Body JSON invalido' }, 400);

  const veiculoId = body.veiculo_id || existente.veiculo_id;
  const veiculo = await obterVeiculoDaConta(database, veiculoId, session.contaId);
  if (!veiculo) return json({ error: 'Veiculo nao encontrado na conta' }, 404);

  let dados;
  try {
    dados = validarPayloadAbastecimento({ ...existente, ...body });
  } catch (err) {
    return json({ error: err.message }, 400);
  }

  const agora = db.toUtcIsoZ();
  const stmts = [
    db.prepareScoped(
      database,
      `UPDATE abastecimentos
          SET veiculo_id = ?, data_em = ?, hodometro = ?, litros_milesimos = ?,
              preco_litro_milesimos = ?, valor_total_centavos = ?, tipo_combustivel = ?,
              tanque_cheio = ?, posto_nome = ?, observacoes = ?, atualizado_em = ?
        WHERE id = ? AND conta_id = ?`,
      [
        veiculo.id,
        dados.data_em,
        dados.hodometro,
        dados.litros_milesimos,
        dados.preco_litro_milesimos,
        dados.valor_total_centavos,
        dados.tipo_combustivel,
        dados.tanque_cheio,
        dados.posto_nome,
        dados.observacoes,
        agora,
        id
      ],
      session.contaId
    )
  ];

  if (dados.hodometro > 0) {
    stmts.push(stmtAtualizarHodometro(database, veiculo.id, session.contaId, dados.hodometro, agora));
  }

  await database.batch(stmts);

  const abastecimento = await db.firstScoped(
    database,
    'SELECT * FROM abastecimentos WHERE id = ? AND conta_id = ?',
    [id],
    session.contaId
  );

  return json({ abastecimento });
}

async function removerAbastecimento(database, session, id) {
  const res = await db.runScoped(
    database,
    'DELETE FROM abastecimentos WHERE id = ? AND conta_id = ?',
    [id],
    session.contaId
  );
  if (!res?.meta?.changes) return json({ error: 'Abastecimento nao encontrado' }, 404);
  return json({ ok: true, id });
}

function validarPayloadAbastecimento(body) {
  const data_em = parseDataEmUtc(body.data_em);
  const hodometro = db.assertIntNaoNegativo(body.hodometro ?? 0, 'hodometro', 'km');

  let litros_milesimos = body.litros_milesimos !== undefined && body.litros_milesimos !== null
    ? db.assertIntMilesimos(body.litros_milesimos, 'litros_milesimos')
    : 0;
  let preco_litro_milesimos = body.preco_litro_milesimos !== undefined && body.preco_litro_milesimos !== null
    ? db.assertIntMilesimos(body.preco_litro_milesimos, 'preco_litro_milesimos')
    : 0;
  let valor_total_centavos = body.valor_total_centavos !== undefined && body.valor_total_centavos !== null
    ? db.assertIntCentavos(body.valor_total_centavos, 'valor_total_centavos')
    : 0;

  // Completa 3o valor inteiro automaticamente se 2 foram informados
  if (valor_total_centavos === 0 && litros_milesimos > 0 && preco_litro_milesimos > 0) {
    valor_total_centavos = Math.round((litros_milesimos * preco_litro_milesimos) / 10000);
  } else if (litros_milesimos === 0 && valor_total_centavos > 0 && preco_litro_milesimos > 0) {
    litros_milesimos = Math.round((valor_total_centavos * 10000) / preco_litro_milesimos);
  } else if (preco_litro_milesimos === 0 && valor_total_centavos > 0 && litros_milesimos > 0) {
    preco_litro_milesimos = Math.round((valor_total_centavos * 10000) / litros_milesimos);
  }

  if (valor_total_centavos <= 0 && litros_milesimos <= 0) {
    throw new Error('Informe ao menos valor total ou litros');
  }

  const tc = String(body.tipo_combustivel || 'gasolina').trim().toLowerCase();
  if (!COMBUSTIVEIS_VALIDOS.has(tc)) {
    throw new Error('tipo_combustivel invalido');
  }

  const tanque_cheio = body.tanque_cheio === 0 || body.tanque_cheio === false ? 0 : 1;
  const posto_nome = cleanText(body.posto_nome, 100);
  const observacoes = cleanText(body.observacoes, 300);

  return {
    data_em,
    hodometro,
    litros_milesimos,
    preco_litro_milesimos,
    valor_total_centavos,
    tipo_combustivel: tc,
    tanque_cheio,
    posto_nome,
    observacoes
  };
}

/**
 * Calcula consumo km/L entre abastecimentos consecutivos com tanque cheio por veiculo.
 */
function calcularConsumos(rows) {
  const porVeiculo = new Map();
  for (const r of rows) {
    if (!porVeiculo.has(r.veiculo_id)) porVeiculo.set(r.veiculo_id, []);
    porVeiculo.get(r.veiculo_id).push(r);
  }

  const consumoPorId = new Map();
  for (const lista of porVeiculo.values()) {
    const ordenada = [...lista].sort((a, b) => a.hodometro - b.hodometro || a.data_em.localeCompare(b.data_em));
    let ultimoCheioKm = null;
    let litrosAcumulados = 0;

    for (const item of ordenada) {
      if (ultimoCheioKm !== null) {
        litrosAcumulados += item.litros_milesimos;
      }
      if (item.tanque_cheio === 1 && item.hodometro > 0) {
        if (ultimoCheioKm !== null && item.hodometro > ultimoCheioKm && litrosAcumulados > 0) {
          const deltaKm = item.hodometro - ultimoCheioKm;
          const kmPorLitro = Number(((deltaKm * 1000) / litrosAcumulados).toFixed(2));
          consumoPorId.set(item.id, kmPorLitro);
        }
        ultimoCheioKm = item.hodometro;
        litrosAcumulados = 0;
      }
    }
  }

  return rows.map((r) => ({
    ...r,
    consumo_km_l: consumoPorId.has(r.id) ? consumoPorId.get(r.id) : null
  }));
}
