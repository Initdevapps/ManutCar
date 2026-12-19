// Rotas de Ganhos Diarios (plataformas de app, km em milesimos e idempotencia client_id).

import * as db from '../lib/db.js';
import {
  contarImportacoesGanhosMes,
  LIMITES_FREE,
  obterPlanoConta,
  verificarLimiteImportacoesGanhos
} from '../lib/plano.js';
import {
  cleanText,
  json,
  monthBoundsBr,
  obterVeiculoDaConta,
  parseClientId,
  parseDataEmUtc,
  parseLimite,
  readJson
} from '../lib/http.js';

const PLATAFORMAS_VALIDAS = new Set([
  'uber', '99', 'ifood', 'indrive', 'particular', 'outro'
]);

export async function ganhosRoutes(request, path, env, session) {
  const database = env && env.DB;
  if (!database) return json({ error: 'Banco de dados indisponivel' }, 500);

  if (path === '/api/ganhos') {
    if (request.method === 'GET') return listarGanhos(request, database, session);
    if (request.method === 'POST') return criarGanho(request, database, session);
    return json({ error: 'Method Not Allowed' }, 405, { allow: 'GET, POST' });
  }

  if (path === '/api/ganhos/cota-importacao') {
    if (request.method !== 'GET') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'GET' });
    }
    return obterCotaImportacao(env, session);
  }

  if (path === '/api/ganhos/importar') {
    if (request.method !== 'POST') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'POST' });
    }
    return importarGanhosLote(request, database, env, session);
  }

  const match = path.match(/^\/api\/ganhos\/([^/]+)$/);
  if (match) {
    const id = decodeURIComponent(match[1]);
    if (request.method === 'PUT') return atualizarGanho(request, database, session, id);
    if (request.method === 'DELETE') return removerGanho(database, session, id);
    return json({ error: 'Method Not Allowed' }, 405, { allow: 'PUT, DELETE' });
  }

  return null;
}

async function listarGanhos(request, database, session) {
  const url = new URL(request.url);
  const veiculoId = url.searchParams.get('veiculo_id');
  const mes = url.searchParams.get('mes');
  const plataforma = url.searchParams.get('plataforma');
  const limite = parseLimite(url.searchParams.get('limite'), 150, 300);

  const condicoes = [];
  const params = [];

  if (veiculoId) {
    condicoes.push('g.veiculo_id = ?');
    params.push(veiculoId);
  }
  if (mes) {
    let bounds;
    try {
      bounds = monthBoundsBr(mes);
    } catch (err) {
      return json({ error: err.message }, 400);
    }
    condicoes.push('g.data_em >= ? AND g.data_em <= ?');
    params.push(bounds.ini, bounds.fim);
  }
  if (plataforma && PLATAFORMAS_VALIDAS.has(plataforma)) {
    condicoes.push('g.plataforma = ?');
    params.push(plataforma);
  }

  const whereExtra = condicoes.length > 0 ? `${condicoes.join(' AND ')} AND ` : '';
  const sql = `
    SELECT g.*, v.nome AS veiculo_nome
      FROM ganhos_diarios g
      JOIN veiculos v ON v.id = g.veiculo_id AND v.conta_id = g.conta_id
     WHERE ${whereExtra}g.conta_id = ?
     ORDER BY g.data_em DESC, g.criado_em DESC
     LIMIT ?
  `;

  const { results } = await database
    .prepare(sql)
    .bind(...params, session.contaId, limite)
    .all();

  const lista = results || [];
  let totalCentavos = 0;
  let totalKmMilesimos = 0;
  for (const item of lista) {
    totalCentavos += Number(item.valor_centavos || 0);
    totalKmMilesimos += Number(item.km_rodados_milesimos || 0);
  }

  return json({
    ganhos: lista,
    resumo: {
      qtd: lista.length,
      total_centavos: totalCentavos,
      total_km_milesimos: totalKmMilesimos
    }
  });
}

async function criarGanho(request, database, session) {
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
      'SELECT * FROM ganhos_diarios WHERE client_id = ? AND conta_id = ?',
      [clientId],
      session.contaId
    );
    if (existente) {
      return json({ ganho: existente, idempotente: true }, 200);
    }
  }

  const veiculo = await obterVeiculoDaConta(database, body.veiculo_id, session.contaId);
  if (!veiculo) return json({ error: 'Veiculo nao encontrado na conta' }, 404);

  let dados;
  try {
    dados = validarPayloadGanho(body);
  } catch (err) {
    return json({ error: err.message }, 400);
  }

  const id = crypto.randomUUID();
  const agora = db.toUtcIsoZ();

  await database
    .prepare(
      `INSERT INTO ganhos_diarios
       (id, conta_id, veiculo_id, client_id, plataforma, valor_centavos,
        km_rodados_milesimos, data_em, observacoes, criado_em, atualizado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      session.contaId,
      veiculo.id,
      clientId,
      dados.plataforma,
      dados.valor_centavos,
      dados.km_rodados_milesimos,
      dados.data_em,
      dados.observacoes,
      agora,
      agora
    )
    .run();

  const ganho = await db.firstScoped(
    database,
    'SELECT * FROM ganhos_diarios WHERE id = ? AND conta_id = ?',
    [id],
    session.contaId
  );

  return json({ ganho }, 201);
}

async function atualizarGanho(request, database, session, id) {
  const existente = await db.firstScoped(
    database,
    'SELECT * FROM ganhos_diarios WHERE id = ? AND conta_id = ?',
    [id],
    session.contaId
  );
  if (!existente) return json({ error: 'Ganho nao encontrado' }, 404);

  const body = await readJson(request);
  if (!body) return json({ error: 'Body JSON invalido' }, 400);

  const veiculoId = body.veiculo_id || existente.veiculo_id;
  const veiculo = await obterVeiculoDaConta(database, veiculoId, session.contaId);
  if (!veiculo) return json({ error: 'Veiculo nao encontrado na conta' }, 404);

  let dados;
  try {
    dados = validarPayloadGanho({ ...existente, ...body });
  } catch (err) {
    return json({ error: err.message }, 400);
  }

  const agora = db.toUtcIsoZ();
  await db.runScoped(
    database,
    `UPDATE ganhos_diarios
        SET veiculo_id = ?, plataforma = ?, valor_centavos = ?,
            km_rodados_milesimos = ?, data_em = ?, observacoes = ?, atualizado_em = ?
      WHERE id = ? AND conta_id = ?`,
    [
      veiculo.id,
      dados.plataforma,
      dados.valor_centavos,
      dados.km_rodados_milesimos,
      dados.data_em,
      dados.observacoes,
      agora,
      id
    ],
    session.contaId
  );

  const ganho = await db.firstScoped(
    database,
    'SELECT * FROM ganhos_diarios WHERE id = ? AND conta_id = ?',
    [id],
    session.contaId
  );

  return json({ ganho });
}

async function removerGanho(database, session, id) {
  const res = await db.runScoped(
    database,
    'DELETE FROM ganhos_diarios WHERE id = ? AND conta_id = ?',
    [id],
    session.contaId
  );
  if (!res?.meta?.changes) return json({ error: 'Ganho nao encontrado' }, 404);
  return json({ ok: true, id });
}

async function obterCotaImportacao(env, session) {
  const mesRef = db.currentMonthBr();
  const plano = await obterPlanoConta(env, session.contaId);
  const usadas = await contarImportacoesGanhosMes(env, session.contaId, mesRef);
  const limite = plano === 'pro' ? null : LIMITES_FREE.importacoes_ganhos_mes;
  return json({ plano, mes_ref: mesRef, usadas, limite });
}

async function importarGanhosLote(request, database, env, session) {
  const bloqueio = await verificarLimiteImportacoesGanhos(env, session.contaId);
  if (bloqueio) return bloqueio;

  const body = await readJson(request);
  if (!body || !Array.isArray(body.itens) || body.itens.length === 0) {
    return json({ error: 'Informe um array itens com pelo menos 1 ganho' }, 400);
  }
  if (body.itens.length > 200) {
    return json({ error: 'Limite maximo de 200 ganhos por importacao' }, 400);
  }

  const veiculo = await obterVeiculoDaConta(database, body.veiculo_id, session.contaId);
  if (!veiculo) return json({ error: 'Veiculo nao encontrado na conta' }, 404);

  const agora = db.toUtcIsoZ();
  const mesRef = db.currentMonthBr();
  const stmts = [];

  for (let i = 0; i < body.itens.length; i++) {
    const raw = body.itens[i];
    let dados;
    let clientId;
    try {
      dados = validarPayloadGanho(raw);
      clientId = parseClientId(raw.client_id);
    } catch (err) {
      return json({ error: `Item ${i + 1}: ${err.message}` }, 400);
    }

    stmts.push(
      database
        .prepare(
          `INSERT OR IGNORE INTO ganhos_diarios
           (id, conta_id, veiculo_id, client_id, plataforma, valor_centavos,
            km_rodados_milesimos, data_em, observacoes, criado_em, atualizado_em)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          crypto.randomUUID(),
          session.contaId,
          veiculo.id,
          clientId,
          dados.plataforma,
          dados.valor_centavos,
          dados.km_rodados_milesimos,
          dados.data_em,
          dados.observacoes,
          agora,
          agora
        )
    );
  }

  const results = await database.batch(stmts);
  let importados = 0;
  for (let i = 0; i < body.itens.length; i++) {
    importados += Number(results[i]?.meta?.changes || 0);
  }

  if (importados > 0) {
    await database
      .prepare(
        `INSERT INTO importacoes_uso (id, conta_id, tipo, mes_ref, qtd_registros, criado_em)
         VALUES (?, ?, 'ganhos', ?, ?, ?)`
      )
      .bind(crypto.randomUUID(), session.contaId, mesRef, importados, agora)
      .run();
  }

  const plano = await obterPlanoConta(env, session.contaId);
  const usadas = await contarImportacoesGanhosMes(env, session.contaId, mesRef);

  return json(
    {
      ok: true,
      importados,
      ignorados_duplicados: body.itens.length - importados,
      cota: {
        plano,
        mes_ref: mesRef,
        usadas,
        limite: plano === 'pro' ? null : LIMITES_FREE.importacoes_ganhos_mes
      }
    },
    201
  );
}

function validarPayloadGanho(body) {
  const plataforma = String(body.plataforma || '').trim().toLowerCase();
  if (!PLATAFORMAS_VALIDAS.has(plataforma)) {
    throw new Error('plataforma invalida');
  }

  const valor_centavos = db.assertIntCentavos(body.valor_centavos, 'valor_centavos');
  if (valor_centavos <= 0) {
    throw new Error('valor_centavos deve ser maior que zero');
  }

  const km_rodados_milesimos = db.assertIntMilesimos(
    body.km_rodados_milesimos ?? 0,
    'km_rodados_milesimos'
  );
  const data_em = parseDataEmUtc(body.data_em);
  const observacoes = cleanText(body.observacoes, 300);

  return {
    plataforma,
    valor_centavos,
    km_rodados_milesimos,
    data_em,
    observacoes
  };
}
