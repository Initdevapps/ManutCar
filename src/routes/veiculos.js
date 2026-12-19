// Rotas da Garagem / Veiculos (multi-tenant por conta_id + trava Free server-side).

import * as db from '../lib/db.js';
import { LIMITES_FREE, obterPlanoConta, verificarLimiteVeiculos } from '../lib/plano.js';
import { cleanText, json, readJson, UFS_VALIDAS } from '../lib/http.js';

const COMBUSTIVEIS_VALIDOS = new Set([
  'flex', 'gasolina', 'etanol', 'diesel', 'gnv', 'eletrico', 'hibrido'
]);

const FIPE_FONTES_VALIDAS = new Set(['manual', 'brasilapi']);

export async function veiculosRoutes(request, path, env, session) {
  const database = env && env.DB;
  if (!database) return json({ error: 'Banco de dados indisponivel' }, 500);

  if (path === '/api/veiculos') {
    if (request.method === 'GET') return listarVeiculos(request, database, env, session);
    if (request.method === 'POST') return criarVeiculo(request, database, env, session);
    return json({ error: 'Method Not Allowed' }, 405, { allow: 'GET, POST' });
  }

  const match = path.match(/^\/api\/veiculos\/([^/]+)$/);
  if (match) {
    const id = decodeURIComponent(match[1]);
    if (request.method === 'PUT') return atualizarVeiculo(request, database, session, id);
    if (request.method === 'DELETE') return removerVeiculo(database, session, id);
    return json({ error: 'Method Not Allowed' }, 405, { allow: 'PUT, DELETE' });
  }

  return null;
}

async function listarVeiculos(request, database, env, session) {
  const url = new URL(request.url);
  const incluirInativos = url.searchParams.get('incluir_inativos') === '1';

  const sql = incluirInativos
    ? 'SELECT * FROM veiculos WHERE conta_id = ? ORDER BY ativo DESC, criado_em ASC'
    : 'SELECT * FROM veiculos WHERE ativo = 1 AND conta_id = ? ORDER BY criado_em ASC';

  const { results } = await db.allScoped(database, sql, [], session.contaId);
  const plano = await obterPlanoConta(env, session.contaId);

  return json({
    veiculos: results || [],
    plano,
    limite_veiculos: plano === 'pro' ? null : LIMITES_FREE.veiculos_ativos
  });
}

async function criarVeiculo(request, database, env, session) {
  const bloqueio = await verificarLimiteVeiculos(env, session.contaId);
  if (bloqueio) return bloqueio;

  const body = await readJson(request);
  if (!body) return json({ error: 'Body JSON invalido' }, 400);

  let dados;
  try {
    dados = validarPayloadVeiculo(body, true);
  } catch (err) {
    return json({ error: err.message }, 400);
  }

  const id = crypto.randomUUID();
  const agora = db.toUtcIsoZ();

  await database.batch([
    database
      .prepare(
        `INSERT INTO veiculos
         (id, conta_id, nome, marca, modelo, ano, placa, uf, hodometro_atual,
          tipo_combustivel, fipe_centavos, fipe_fonte, fipe_atualizado_em, ativo, criado_em, atualizado_em)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
      )
      .bind(
        id,
        session.contaId,
        dados.nome,
        dados.marca,
        dados.modelo,
        dados.ano,
        dados.placa,
        dados.uf,
        dados.hodometro_atual,
        dados.tipo_combustivel,
        dados.fipe_centavos,
        dados.fipe_fonte,
        dados.fipe_centavos !== null ? agora : null,
        agora,
        agora
      ),
    database
      .prepare('INSERT INTO eventos_uso (id, conta_id, tipo, criado_em) VALUES (?, ?, ?, ?)')
      .bind(crypto.randomUUID(), session.contaId, 'veiculo_cadastrado', agora)
  ]);

  const veiculo = await db.firstScoped(
    database,
    'SELECT * FROM veiculos WHERE id = ? AND conta_id = ?',
    [id],
    session.contaId
  );

  return json({ veiculo }, 201);
}

async function atualizarVeiculo(request, database, session, id) {
  const existente = await db.firstScoped(
    database,
    'SELECT * FROM veiculos WHERE id = ? AND ativo = 1 AND conta_id = ?',
    [id],
    session.contaId
  );
  if (!existente) return json({ error: 'Veiculo nao encontrado' }, 404);

  const body = await readJson(request);
  if (!body) return json({ error: 'Body JSON invalido' }, 400);

  let dados;
  try {
    dados = validarPayloadVeiculo(body, false, existente);
  } catch (err) {
    return json({ error: err.message }, 400);
  }

  const agora = db.toUtcIsoZ();
  const fipeMudou = dados.fipe_centavos !== existente.fipe_centavos;

  await db.runScoped(
    database,
    `UPDATE veiculos
        SET nome = ?, marca = ?, modelo = ?, ano = ?, placa = ?, uf = ?,
            hodometro_atual = ?, tipo_combustivel = ?, fipe_centavos = ?,
            fipe_fonte = ?, fipe_atualizado_em = ?, atualizado_em = ?
      WHERE id = ? AND conta_id = ?`,
    [
      dados.nome,
      dados.marca,
      dados.modelo,
      dados.ano,
      dados.placa,
      dados.uf,
      dados.hodometro_atual,
      dados.tipo_combustivel,
      dados.fipe_centavos,
      dados.fipe_fonte,
      fipeMudou && dados.fipe_centavos !== null ? agora : existente.fipe_atualizado_em,
      agora,
      id
    ],
    session.contaId
  );

  const veiculo = await db.firstScoped(
    database,
    'SELECT * FROM veiculos WHERE id = ? AND conta_id = ?',
    [id],
    session.contaId
  );

  return json({ veiculo });
}

async function removerVeiculo(database, session, id) {
  const existente = await db.firstScoped(
    database,
    'SELECT id FROM veiculos WHERE id = ? AND ativo = 1 AND conta_id = ?',
    [id],
    session.contaId
  );
  if (!existente) return json({ error: 'Veiculo nao encontrado' }, 404);

  const agora = db.toUtcIsoZ();
  await db.runScoped(
    database,
    'UPDATE veiculos SET ativo = 0, atualizado_em = ? WHERE id = ? AND conta_id = ?',
    [agora, id],
    session.contaId
  );

  return json({ ok: true, id });
}

function validarPayloadVeiculo(body, isCreate, atual = {}) {
  const nome = body.nome !== undefined ? cleanText(body.nome, 80) : atual.nome;
  if (!nome) throw new Error('nome do veiculo e obrigatorio');

  const marca = body.marca !== undefined ? cleanText(body.marca, 60) : (atual.marca ?? null);
  const modelo = body.modelo !== undefined ? cleanText(body.modelo, 80) : (atual.modelo ?? null);

  let ano = atual.ano ?? null;
  if (body.ano !== undefined) {
    if (body.ano === null || body.ano === '') {
      ano = null;
    } else {
      const n = Number(body.ano);
      if (!Number.isInteger(n) || n < 1950 || n > 2035) {
        throw new Error('ano deve ser inteiro entre 1950 e 2035');
      }
      ano = n;
    }
  }

  let placa = atual.placa ?? null;
  if (body.placa !== undefined) {
    const rawPlaca = cleanText(body.placa, 12);
    placa = rawPlaca ? rawPlaca.toUpperCase().replace(/[^A-Z0-9-]/g, '') : null;
  }

  let uf = atual.uf ?? null;
  if (body.uf !== undefined) {
    const rawUf = cleanText(body.uf, 2);
    if (!rawUf) {
      uf = null;
    } else {
      const upper = rawUf.toUpperCase();
      if (!UFS_VALIDAS.has(upper)) throw new Error('uf invalida');
      uf = upper;
    }
  }

  const hodometro_atual =
    body.hodometro_atual !== undefined
      ? db.assertIntNaoNegativo(body.hodometro_atual, 'hodometro_atual', 'km')
      : (isCreate ? 0 : atual.hodometro_atual);

  let tipo_combustivel = atual.tipo_combustivel || 'flex';
  if (body.tipo_combustivel !== undefined && body.tipo_combustivel !== '') {
    const tc = String(body.tipo_combustivel).trim().toLowerCase();
    if (!COMBUSTIVEIS_VALIDOS.has(tc)) {
      throw new Error('tipo_combustivel invalido');
    }
    tipo_combustivel = tc;
  }

  let fipe_centavos = atual.fipe_centavos ?? null;
  if (body.fipe_centavos !== undefined) {
    if (body.fipe_centavos === null || body.fipe_centavos === '') {
      fipe_centavos = null;
    } else {
      fipe_centavos = db.assertIntCentavos(body.fipe_centavos, 'fipe_centavos');
    }
  }

  let fipe_fonte = atual.fipe_fonte ?? (fipe_centavos !== null ? 'manual' : null);
  if (body.fipe_fonte !== undefined && body.fipe_fonte !== null && body.fipe_fonte !== '') {
    const ff = String(body.fipe_fonte).trim().toLowerCase();
    if (!FIPE_FONTES_VALIDAS.has(ff)) throw new Error('fipe_fonte invalida');
    fipe_fonte = ff;
  }

  return {
    nome,
    marca,
    modelo,
    ano,
    placa,
    uf,
    hodometro_atual,
    tipo_combustivel,
    fipe_centavos,
    fipe_fonte
  };
}
