// Rotas de Manutencoes e Documentos (colunas nativas pago/pago_em/origem + idempotencia client_id).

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

const TIPOS_SERVICO_VALIDOS = new Set([
  'oleo', 'revisao', 'pneus', 'freios',
  'ipva', 'licenciamento', 'seguro', 'cnh', 'outro'
]);

const ORIGENS_VALIDAS = new Set(['manual', 'auto_doc']);

export async function manutencoesRoutes(request, path, env, session) {
  const database = env && env.DB;
  if (!database) return json({ error: 'Banco de dados indisponivel' }, 500);

  if (path === '/api/manutencoes') {
    if (request.method === 'GET') return listarManutencoes(request, database, session);
    if (request.method === 'POST') return criarManutencao(request, database, session);
    return json({ error: 'Method Not Allowed' }, 405, { allow: 'GET, POST' });
  }

  if (path === '/api/manutencoes/lote') {
    if (request.method !== 'POST') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'POST' });
    }
    return criarManutencoesLote(request, database, session);
  }

  const pagarMatch = path.match(/^\/api\/manutencoes\/([^/]+)\/pagar$/);
  if (pagarMatch) {
    if (request.method !== 'PATCH') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'PATCH' });
    }
    return alternarPagamento(request, database, session, decodeURIComponent(pagarMatch[1]));
  }

  const match = path.match(/^\/api\/manutencoes\/([^/]+)$/);
  if (match) {
    const id = decodeURIComponent(match[1]);
    if (request.method === 'PUT') return atualizarManutencao(request, database, session, id);
    if (request.method === 'DELETE') return removerManutencao(database, session, id);
    return json({ error: 'Method Not Allowed' }, 405, { allow: 'PUT, DELETE' });
  }

  return null;
}

async function listarManutencoes(request, database, session) {
  const url = new URL(request.url);
  const veiculoId = url.searchParams.get('veiculo_id');
  const mes = url.searchParams.get('mes');
  const status = url.searchParams.get('status'); // 'pendentes' | 'pagos'
  const tipoServico = url.searchParams.get('tipo_servico');
  const limite = parseLimite(url.searchParams.get('limite'), 150, 300);

  const condicoes = [];
  const params = [];

  if (veiculoId) {
    condicoes.push('m.veiculo_id = ?');
    params.push(veiculoId);
  }
  if (mes) {
    let bounds;
    try {
      bounds = monthBoundsBr(mes);
    } catch (err) {
      return json({ error: err.message }, 400);
    }
    condicoes.push('m.data_em >= ? AND m.data_em <= ?');
    params.push(bounds.ini, bounds.fim);
  }
  if (status === 'pendentes') {
    condicoes.push('m.pago = 0');
  } else if (status === 'pagos') {
    condicoes.push('m.pago = 1');
  }
  if (tipoServico && TIPOS_SERVICO_VALIDOS.has(tipoServico)) {
    condicoes.push('m.tipo_servico = ?');
    params.push(tipoServico);
  }

  const whereExtra = condicoes.length > 0 ? `${condicoes.join(' AND ')} AND ` : '';
  const sql = `
    SELECT m.*, v.nome AS veiculo_nome, v.hodometro_atual AS veiculo_hodometro
      FROM manutencoes m
      JOIN veiculos v ON v.id = m.veiculo_id AND v.conta_id = m.conta_id
     WHERE ${whereExtra}m.conta_id = ?
     ORDER BY m.pago ASC, m.data_em DESC
     LIMIT ?
  `;

  const { results } = await database
    .prepare(sql)
    .bind(...params, session.contaId, limite)
    .all();

  return json({ manutencoes: results || [] });
}

async function criarManutencao(request, database, session) {
  const body = await readJson(request);
  if (!body) return json({ error: 'Body JSON invalido' }, 400);

  let clientId;
  try {
    clientId = parseClientId(body.client_id);
  } catch (err) {
    return json({ error: err.message }, 400);
  }

  if (clientId) {
    const existente = await db.firstScoped(
      database,
      'SELECT * FROM manutencoes WHERE client_id = ? AND conta_id = ?',
      [clientId],
      session.contaId
    );
    if (existente) {
      return json({ manutencao: existente, idempotente: true }, 200);
    }
  }

  const veiculo = await obterVeiculoDaConta(database, body.veiculo_id, session.contaId);
  if (!veiculo) return json({ error: 'Veiculo nao encontrado na conta' }, 404);

  let dados;
  try {
    dados = validarPayloadManutencao(body);
  } catch (err) {
    return json({ error: err.message }, 400);
  }

  const id = crypto.randomUUID();
  const agora = db.toUtcIsoZ();

  const stmts = [
    database
      .prepare(
        `INSERT INTO manutencoes
         (id, conta_id, veiculo_id, client_id, data_em, hodometro, tipo_servico,
          descricao, custo_centavos, oficina_nome, proximo_km, proxima_data,
          pago, pago_em, origem, observacoes, criado_em, atualizado_em)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        session.contaId,
        veiculo.id,
        clientId,
        dados.data_em,
        dados.hodometro,
        dados.tipo_servico,
        dados.descricao,
        dados.custo_centavos,
        dados.oficina_nome,
        dados.proximo_km,
        dados.proxima_data,
        dados.pago,
        dados.pago_em,
        dados.origem,
        dados.observacoes,
        agora,
        agora
      )
  ];

  if (dados.hodometro > 0) {
    stmts.push(stmtAtualizarHodometro(database, veiculo.id, session.contaId, dados.hodometro, agora));
  }

  await database.batch(stmts);

  const manutencao = await db.firstScoped(
    database,
    'SELECT * FROM manutencoes WHERE id = ? AND conta_id = ?',
    [id],
    session.contaId
  );

  return json({ manutencao }, 201);
}

async function criarManutencoesLote(request, database, session) {
  const body = await readJson(request);
  if (!body || !Array.isArray(body.itens) || body.itens.length === 0) {
    return json({ error: 'Informe um array itens com pelo menos 1 registro' }, 400);
  }
  if (body.itens.length > 24) {
    return json({ error: 'Limite maximo de 24 registros por lote' }, 400);
  }

  const veiculo = await obterVeiculoDaConta(database, body.veiculo_id, session.contaId);
  if (!veiculo) return json({ error: 'Veiculo nao encontrado na conta' }, 404);

  const agora = db.toUtcIsoZ();
  const stmts = [];
  const ids = [];

  for (let i = 0; i < body.itens.length; i++) {
    let dados;
    let clientId;
    try {
      dados = validarPayloadManutencao({
        origem: 'auto_doc',
        pago: 0,
        hodometro: veiculo.hodometro_atual || 0,
        ...body.itens[i]
      });
      clientId = parseClientId(body.itens[i].client_id);
    } catch (err) {
      return json({ error: `Item ${i + 1}: ${err.message}` }, 400);
    }

    const id = crypto.randomUUID();
    ids.push(id);
    stmts.push(
      database
        .prepare(
          `INSERT OR IGNORE INTO manutencoes
           (id, conta_id, veiculo_id, client_id, data_em, hodometro, tipo_servico,
            descricao, custo_centavos, oficina_nome, proximo_km, proxima_data,
            pago, pago_em, origem, observacoes, criado_em, atualizado_em)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          id,
          session.contaId,
          veiculo.id,
          clientId,
          dados.data_em,
          dados.hodometro,
          dados.tipo_servico,
          dados.descricao,
          dados.custo_centavos,
          dados.oficina_nome,
          dados.proximo_km,
          dados.proxima_data,
          dados.pago,
          dados.pago_em,
          dados.origem,
          dados.observacoes,
          agora,
          agora
        )
    );
  }

  const results = await database.batch(stmts);
  let criados = 0;
  for (let i = 0; i < body.itens.length; i++) {
    criados += Number(results[i]?.meta?.changes || 0);
  }
  return json(
    {
      ok: true,
      criados,
      ignorados_duplicados: body.itens.length - criados,
      ids
    },
    201
  );
}

async function atualizarManutencao(request, database, session, id) {
  const existente = await db.firstScoped(
    database,
    'SELECT * FROM manutencoes WHERE id = ? AND conta_id = ?',
    [id],
    session.contaId
  );
  if (!existente) return json({ error: 'Manutencao nao encontrada' }, 404);

  const body = await readJson(request);
  if (!body) return json({ error: 'Body JSON invalido' }, 400);

  const veiculoId = body.veiculo_id || existente.veiculo_id;
  const veiculo = await obterVeiculoDaConta(database, veiculoId, session.contaId);
  if (!veiculo) return json({ error: 'Veiculo nao encontrado na conta' }, 404);

  let dados;
  try {
    dados = validarPayloadManutencao({ ...existente, ...body }, existente);
  } catch (err) {
    return json({ error: err.message }, 400);
  }

  const agora = db.toUtcIsoZ();
  const stmts = [
    db.prepareScoped(
      database,
      `UPDATE manutencoes
          SET veiculo_id = ?, data_em = ?, hodometro = ?, tipo_servico = ?,
              descricao = ?, custo_centavos = ?, oficina_nome = ?, proximo_km = ?,
              proxima_data = ?, pago = ?, pago_em = ?, origem = ?, observacoes = ?,
              atualizado_em = ?
        WHERE id = ? AND conta_id = ?`,
      [
        veiculo.id,
        dados.data_em,
        dados.hodometro,
        dados.tipo_servico,
        dados.descricao,
        dados.custo_centavos,
        dados.oficina_nome,
        dados.proximo_km,
        dados.proxima_data,
        dados.pago,
        dados.pago_em,
        dados.origem,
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

  const manutencao = await db.firstScoped(
    database,
    'SELECT * FROM manutencoes WHERE id = ? AND conta_id = ?',
    [id],
    session.contaId
  );

  return json({ manutencao });
}

async function alternarPagamento(request, database, session, id) {
  const existente = await db.firstScoped(
    database,
    'SELECT * FROM manutencoes WHERE id = ? AND conta_id = ?',
    [id],
    session.contaId
  );
  if (!existente) return json({ error: 'Manutencao nao encontrada' }, 404);

  const body = (await readJson(request)) || {};
  const novoPago =
    body.pago !== undefined
      ? (body.pago === 0 || body.pago === false ? 0 : 1)
      : (existente.pago === 1 ? 0 : 1);

  const agora = db.toUtcIsoZ();
  const pagoEm = novoPago === 1 ? agora : null;

  await db.runScoped(
    database,
    'UPDATE manutencoes SET pago = ?, pago_em = ?, atualizado_em = ? WHERE id = ? AND conta_id = ?',
    [novoPago, pagoEm, agora, id],
    session.contaId
  );

  const manutencao = await db.firstScoped(
    database,
    'SELECT * FROM manutencoes WHERE id = ? AND conta_id = ?',
    [id],
    session.contaId
  );

  return json({ manutencao });
}

async function removerManutencao(database, session, id) {
  const res = await db.runScoped(
    database,
    'DELETE FROM manutencoes WHERE id = ? AND conta_id = ?',
    [id],
    session.contaId
  );
  if (!res?.meta?.changes) return json({ error: 'Manutencao nao encontrada' }, 404);
  return json({ ok: true, id });
}

function validarPayloadManutencao(body, atual = null) {
  const data_em = parseDataEmUtc(body.data_em);
  const hodometro = db.assertIntNaoNegativo(body.hodometro ?? 0, 'hodometro', 'km');
  const tipo_servico = String(body.tipo_servico || '').trim().toLowerCase();
  if (!TIPOS_SERVICO_VALIDOS.has(tipo_servico)) {
    throw new Error('tipo_servico invalido');
  }

  const descricao = cleanText(body.descricao, 160);
  const custo_centavos = db.assertIntCentavos(body.custo_centavos ?? 0, 'custo_centavos');
  const oficina_nome = cleanText(body.oficina_nome, 100);

  let proximo_km = null;
  if (body.proximo_km !== undefined && body.proximo_km !== null && body.proximo_km !== '') {
    proximo_km = db.assertIntNaoNegativo(body.proximo_km, 'proximo_km', 'km');
  }

  let proxima_data = null;
  if (body.proxima_data !== undefined && body.proxima_data !== null && body.proxima_data !== '') {
    proxima_data = parseDataEmUtc(body.proxima_data);
  }

  const pago = body.pago === 0 || body.pago === false ? 0 : 1;
  let pago_em = null;
  if (pago === 1) {
    pago_em = body.pago_em ? parseDataEmUtc(body.pago_em) : (atual?.pago_em || db.toUtcIsoZ());
  }

  const origemRaw = String(body.origem || 'manual').trim().toLowerCase();
  const origem = ORIGENS_VALIDAS.has(origemRaw) ? origemRaw : 'manual';
  const observacoes = cleanText(body.observacoes, 300);

  return {
    data_em,
    hodometro,
    tipo_servico,
    descricao,
    custo_centavos,
    oficina_nome,
    proximo_km,
    proxima_data,
    pago,
    pago_em,
    origem,
    observacoes
  };
}
