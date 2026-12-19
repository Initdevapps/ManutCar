// Rotas do Painel Super-Admin (/api/admin/*):
// Login TOTP 6 digitos + fallback ADMIN_SECRET, KPIs, funil de ativacao,
// ranking "Quem Compartilhou Mais", arvore "Quem Indicou Quem" e gestao de cupons.

import * as db from '../lib/db.js';
import { json, readJson } from '../lib/http.js';
import {
  adminAuthMiddleware,
  signAdminToken,
  verifyAdminSecret,
  verifyTotp
} from '../lib/admin-auth.js';

export async function adminRoutes(request, path, env) {
  if (path === '/api/admin/login') {
    if (request.method !== 'POST') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'POST' });
    }
    return handleAdminLogin(request, env);
  }

  const sessao = await adminAuthMiddleware(request, env);
  if (sessao instanceof Response) {
    return sessao;
  }

  const database = env && env.DB;
  if (!database) {
    return json({ error: 'Banco de dados indisponivel' }, 500);
  }

  if (path === '/api/admin/kpis') {
    if (request.method !== 'GET') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'GET' });
    }
    return obterKpis(database);
  }

  if (path === '/api/admin/funil') {
    if (request.method !== 'GET') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'GET' });
    }
    return obterFunil(database);
  }

  if (path === '/api/admin/indicacoes') {
    if (request.method !== 'GET') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'GET' });
    }
    return obterIndicacoesAdmin(database);
  }

  if (path === '/api/admin/cupons') {
    if (request.method === 'GET') return listarCupons(database);
    if (request.method === 'POST') return criarCupom(request, database);
    return json({ error: 'Method Not Allowed' }, 405, { allow: 'GET, POST' });
  }

  const cupomMatch = /^\/api\/admin\/cupons\/([A-Za-z0-9_-]+)$/.exec(path);
  if (cupomMatch) {
    if (request.method === 'PATCH') {
      return atualizarCupom(request, database, cupomMatch[1]);
    }
    return json({ error: 'Method Not Allowed' }, 405, { allow: 'PATCH' });
  }

  return json({ error: 'Not Found' }, 404);
}

async function handleAdminLogin(request, env) {
  if (!env?.JWT_SECRET) {
    return json({ error: 'JWT_SECRET nao configurado' }, 500);
  }
  if (!env?.ADMIN_TOTP_SECRET && !env?.ADMIN_SECRET) {
    return json(
      { error: 'ADMIN_TOTP_SECRET e ADMIN_SECRET nao configurados. Rode configurar-secrets.ps1.' },
      503
    );
  }

  const body = await readJson(request);
  if (!body) {
    return json({ error: 'Corpo JSON invalido' }, 400);
  }

  const codigo = typeof body.codigo === 'string' ? body.codigo.trim() : '';
  const secret = typeof body.secret === 'string' ? body.secret.trim() : '';
  let autenticado = false;
  let modoUsado = '';

  if (codigo) {
    if (!env.ADMIN_TOTP_SECRET) {
      return json({ error: 'Autenticador TOTP nao configurado neste ambiente.' }, 400);
    }
    autenticado = await verifyTotp(codigo, env.ADMIN_TOTP_SECRET, 1);
    modoUsado = 'totp';
  } else if (secret) {
    if (!env.ADMIN_SECRET) {
      return json({ error: 'Chave de emergencia ADMIN_SECRET nao configurada.' }, 400);
    }
    autenticado = verifyAdminSecret(secret, env.ADMIN_SECRET);
    modoUsado = 'secret';
  } else {
    return json({ error: 'Informe o codigo de 6 digitos ou a chave de emergencia.' }, 400);
  }

  if (!autenticado) {
    return json({ error: 'Credencial Super-Admin invalida.' }, 401);
  }

  const { token, expiraEm } = await signAdminToken(env.JWT_SECRET);
  return json({
    ok: true,
    token,
    expira_em: expiraEm,
    modo: modoUsado
  });
}

async function obterKpis(database) {
  const agoraIso = db.toUtcIsoZ();
  const ha7d = new Date(Date.now() - 7 * 86400000).toISOString();
  const ha30d = new Date(Date.now() - 30 * 86400000).toISOString();
  const mesAtual = db.currentMonthBr();

  const [contasRow, veicRow, abastRow, manutRow, ganhoRow, impRow, indRow, cupomRow, resgateRow] =
    await Promise.all([
      database
        .prepare(
          `SELECT
             COUNT(*) AS total,
             SUM(CASE WHEN plano = 'pro' OR (pro_ate IS NOT NULL AND pro_ate > ?) THEN 1 ELSE 0 END) AS pro_ativos,
             SUM(CASE WHEN stripe_subscription_id IS NOT NULL AND plano = 'pro' THEN 1 ELSE 0 END) AS pro_assinaturas,
             SUM(CASE WHEN criado_em >= ? THEN 1 ELSE 0 END) AS novas_7d,
             SUM(CASE WHEN criado_em >= ? THEN 1 ELSE 0 END) AS novas_30d
           FROM contas`
        )
        .bind(agoraIso, ha7d, ha30d)
        .first(),
      database.prepare('SELECT COUNT(*) AS total FROM veiculos WHERE ativo = 1').first(),
      database.prepare('SELECT COUNT(*) AS total FROM abastecimentos').first(),
      database.prepare('SELECT COUNT(*) AS total FROM manutencoes').first(),
      database.prepare('SELECT COUNT(*) AS total FROM ganhos_diarios').first(),
      database
        .prepare('SELECT COUNT(*) AS total FROM importacoes_uso WHERE mes_ref = ?')
        .bind(mesAtual)
        .first(),
      database
        .prepare(
          `SELECT
             COUNT(*) AS total,
             SUM(CASE WHEN status = 'validada' THEN 1 ELSE 0 END) AS validadas,
             SUM(CASE WHEN status = 'pendente' THEN 1 ELSE 0 END) AS pendentes,
             SUM(CASE WHEN status = 'suspeito' THEN 1 ELSE 0 END) AS suspeitas,
             COALESCE(SUM(CASE WHEN status = 'validada' THEN dias_concedidos ELSE 0 END), 0) AS dias_concedidos
           FROM indicacoes`
        )
        .first(),
      database
        .prepare(
          `SELECT
             COUNT(*) AS total,
             SUM(CASE WHEN ativo = 1 THEN 1 ELSE 0 END) AS ativos
           FROM codigos_promocionais`
        )
        .first(),
      database.prepare('SELECT COUNT(*) AS total FROM resgates_promocionais').first()
    ]);

  const totalContas = Number(contasRow?.total || 0);
  const proAtivos = Number(contasRow?.pro_ativos || 0);
  const proAssinaturas = Number(contasRow?.pro_assinaturas || 0);
  const proBonus = Math.max(0, proAtivos - proAssinaturas);

  return json({
    gerado_em: agoraIso,
    contas: {
      total: totalContas,
      free: Math.max(0, totalContas - proAtivos),
      pro_ativos: proAtivos,
      pro_assinaturas: proAssinaturas,
      pro_bonus: proBonus,
      novas_7d: Number(contasRow?.novas_7d || 0),
      novas_30d: Number(contasRow?.novas_30d || 0)
    },
    operacao: {
      veiculos_ativos: Number(veicRow?.total || 0),
      abastecimentos: Number(abastRow?.total || 0),
      manutencoes: Number(manutRow?.total || 0),
      ganhos_diarios: Number(ganhoRow?.total || 0),
      importacoes_mes: Number(impRow?.total || 0),
      mes_ref: mesAtual
    },
    crescimento: {
      indicacoes_total: Number(indRow?.total || 0),
      indicacoes_validadas: Number(indRow?.validadas || 0),
      indicacoes_pendentes: Number(indRow?.pendentes || 0),
      indicacoes_suspeitas: Number(indRow?.suspeitas || 0),
      dias_indicacao_concedidos: Number(indRow?.dias_concedidos || 0),
      cupons_total: Number(cupomRow?.total || 0),
      cupons_ativos: Number(cupomRow?.ativos || 0),
      cupons_resgates: Number(resgateRow?.total || 0)
    }
  });
}

async function obterFunil(database) {
  const agoraIso = db.toUtcIsoZ();

  const [totalRow, veicRow, abastRow, ganhoRow, manutRow, shareRow, proRow] = await Promise.all([
    database.prepare('SELECT COUNT(*) AS total FROM contas').first(),
    database.prepare('SELECT COUNT(DISTINCT conta_id) AS total FROM veiculos WHERE ativo = 1').first(),
    database.prepare('SELECT COUNT(DISTINCT conta_id) AS total FROM abastecimentos').first(),
    database.prepare('SELECT COUNT(DISTINCT conta_id) AS total FROM ganhos_diarios').first(),
    database.prepare('SELECT COUNT(DISTINCT conta_id) AS total FROM manutencoes').first(),
    database
      .prepare(
        `SELECT COUNT(*) AS total FROM (
           SELECT indicador_conta_id AS conta_id FROM indicacoes
           UNION
           SELECT conta_id FROM eventos_uso WHERE tipo = 'link_indicacao_compartilhado'
         )`
      )
      .first(),
    database
      .prepare(
        "SELECT COUNT(*) AS total FROM contas WHERE plano = 'pro' OR (pro_ate IS NOT NULL AND pro_ate > ?)"
      )
      .bind(agoraIso)
      .first()
  ]);

  const base = Number(totalRow?.total || 0);
  const pct = (n) => (base > 0 ? Math.round((n / base) * 1000) / 10 : 0);

  const etapas = [
    { id: 'cadastro', label: 'Contas cadastradas', total: base },
    { id: 'veiculo', label: 'Com 1+ veículo ativo', total: Number(veicRow?.total || 0) },
    { id: 'abastecimento', label: 'Com 1+ abastecimento (ativadas)', total: Number(abastRow?.total || 0) },
    { id: 'ganho', label: 'Com 1+ ganho diário', total: Number(ganhoRow?.total || 0) },
    { id: 'manutencao', label: 'Com 1+ manutenção/doc', total: Number(manutRow?.total || 0) },
    { id: 'compartilhou', label: 'Compartilharam indicação', total: Number(shareRow?.total || 0) },
    { id: 'pro', label: 'Plano Pro ativo', total: Number(proRow?.total || 0) }
  ].map((e) => ({ ...e, percentual: pct(e.total) }));

  return json({ base_contas: base, etapas });
}

async function obterIndicacoesAdmin(database) {
  const [rankingRes, arvoreRes] = await Promise.all([
    database
      .prepare(
        `SELECT
           c.id AS conta_id,
           c.nome AS conta_nome,
           c.codigo_indicacao,
           (SELECT u.email FROM usuarios u WHERE u.conta_id = c.id ORDER BY u.criado_em ASC LIMIT 1) AS email,
           COUNT(i.id) AS total_indicacoes,
           SUM(CASE WHEN i.status = 'validada' THEN 1 ELSE 0 END) AS validadas,
           SUM(CASE WHEN i.status = 'pendente' THEN 1 ELSE 0 END) AS pendentes,
           SUM(CASE WHEN i.status = 'suspeito' THEN 1 ELSE 0 END) AS suspeitas,
           COALESCE(SUM(CASE WHEN i.status = 'validada' THEN i.dias_concedidos ELSE 0 END), 0) AS dias_ganhos,
           (SELECT COUNT(*) FROM eventos_uso e WHERE e.conta_id = c.id AND e.tipo = 'link_indicacao_compartilhado') AS compartilhamentos
         FROM contas c
         LEFT JOIN indicacoes i ON i.indicador_conta_id = c.id
         GROUP BY c.id
         HAVING total_indicacoes > 0 OR compartilhamentos > 0
         ORDER BY validadas DESC, total_indicacoes DESC, compartilhamentos DESC
         LIMIT 30`
      )
      .all(),

    database
      .prepare(
        `SELECT
           i.id,
           i.indicador_conta_id,
           ci.nome AS indicador_nome,
           ci.codigo_indicacao AS indicador_codigo,
           i.indicado_conta_id,
           cd.nome AS indicado_nome,
           (SELECT u.email FROM usuarios u WHERE u.conta_id = cd.id ORDER BY u.criado_em ASC LIMIT 1) AS indicado_email,
           i.status,
           i.dias_concedidos,
           i.ip_hash,
           i.criado_em,
           i.validado_em
         FROM indicacoes i
         JOIN contas ci ON ci.id = i.indicador_conta_id
         JOIN contas cd ON cd.id = i.indicado_conta_id
         ORDER BY i.criado_em DESC
         LIMIT 200`
      )
      .all()
  ]);

  const ranking = (rankingRes?.results || []).map((r) => ({
    conta_id: r.conta_id,
    conta_nome: r.conta_nome,
    email: r.email || '',
    codigo_indicacao: r.codigo_indicacao || '',
    total_indicacoes: Number(r.total_indicacoes || 0),
    validadas: Number(r.validadas || 0),
    pendentes: Number(r.pendentes || 0),
    suspeitas: Number(r.suspeitas || 0),
    dias_ganhos: Number(r.dias_ganhos || 0),
    compartilhamentos: Number(r.compartilhamentos || 0)
  }));

  const grupos = new Map();
  for (const row of arvoreRes?.results || []) {
    if (!grupos.has(row.indicador_conta_id)) {
      grupos.set(row.indicador_conta_id, {
        indicador_conta_id: row.indicador_conta_id,
        indicador_nome: row.indicador_nome,
        indicador_codigo: row.indicador_codigo || '',
        validadas: 0,
        indicados: []
      });
    }
    const no = grupos.get(row.indicador_conta_id);
    if (row.status === 'validada') no.validadas += 1;
    no.indicados.push({
      id: row.id,
      indicado_conta_id: row.indicado_conta_id,
      indicado_nome: row.indicado_nome,
      indicado_email: row.indicado_email || '',
      status: row.status,
      dias_concedidos: Number(row.dias_concedidos || 0),
      ip_prefix: row.ip_hash ? String(row.ip_hash).slice(0, 8) : null,
      criado_em: row.criado_em,
      validado_em: row.validado_em
    });
  }

  return json({
    ranking,
    arvore: Array.from(grupos.values())
  });
}

async function listarCupons(database) {
  const [cuponsRes, resgatesRes] = await Promise.all([
    database
      .prepare(
        `SELECT id, codigo, dias_pro, limite_usos, usos_atuais, ativo, valido_ate, criado_em
           FROM codigos_promocionais
          ORDER BY criado_em DESC
          LIMIT 100`
      )
      .all(),
    database
      .prepare(
        `SELECT r.id, r.dias_concedidos, r.resgatado_em, cp.codigo, c.nome AS conta_nome
           FROM resgates_promocionais r
           JOIN codigos_promocionais cp ON cp.id = r.codigo_id
           JOIN contas c ON c.id = r.conta_id
          ORDER BY r.resgatado_em DESC
          LIMIT 25`
      )
      .all()
  ]);

  return json({
    cupons: cuponsRes?.results || [],
    resgates_recentes: resgatesRes?.results || []
  });
}

async function criarCupom(request, database) {
  const body = await readJson(request);
  if (!body) return json({ error: 'Corpo JSON invalido' }, 400);

  const codigo = typeof body.codigo === 'string' ? body.codigo.trim().toUpperCase() : '';
  if (!/^[A-Z0-9_-]{3,40}$/.test(codigo)) {
    return json({ error: 'Codigo deve ter 3 a 40 caracteres (A-Z, 0-9, _ ou -).' }, 400);
  }

  const diasPro = Number(body.dias_pro ?? 30);
  if (!Number.isInteger(diasPro) || diasPro < 1 || diasPro > 365) {
    return json({ error: 'dias_pro deve ser inteiro entre 1 e 365.' }, 400);
  }

  const limiteUsos = Number(body.limite_usos ?? 100);
  if (!Number.isInteger(limiteUsos) || limiteUsos < 1 || limiteUsos > 100_000) {
    return json({ error: 'limite_usos deve ser inteiro entre 1 e 100000.' }, 400);
  }

  let validoAte = null;
  if (body.valido_ate) {
    try {
      const s = String(body.valido_ate).trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        db.assertDateBr(s, 'valido_ate');
        validoAte = new Date(`${s}T23:59:59.999${db.OFFSET_BR}`).toISOString();
      } else {
        validoAte = db.toUtcIsoZ(s);
      }
    } catch (e) {
      return json({ error: e.message || 'valido_ate invalida' }, 400);
    }
  }

  const existente = await database
    .prepare('SELECT id FROM codigos_promocionais WHERE codigo = ?')
    .bind(codigo)
    .first();
  if (existente) {
    return json({ error: 'Ja existe um cupom com este codigo.' }, 409);
  }

  const id = crypto.randomUUID();
  const agoraIso = db.toUtcIsoZ();

  await database
    .prepare(
      `INSERT INTO codigos_promocionais (id, codigo, dias_pro, limite_usos, usos_atuais, ativo, valido_ate, criado_em)
       VALUES (?, ?, ?, ?, 0, 1, ?, ?)`
    )
    .bind(id, codigo, diasPro, limiteUsos, validoAte, agoraIso)
    .run();

  return json(
    {
      cupom: {
        id,
        codigo,
        dias_pro: diasPro,
        limite_usos: limiteUsos,
        usos_atuais: 0,
        ativo: 1,
        valido_ate: validoAte,
        criado_em: agoraIso
      }
    },
    201
  );
}

async function atualizarCupom(request, database, id) {
  const body = await readJson(request);
  if (!body) return json({ error: 'Corpo JSON invalido' }, 400);

  const cupom = await database
    .prepare('SELECT id, ativo, limite_usos, valido_ate FROM codigos_promocionais WHERE id = ?')
    .bind(id)
    .first();
  if (!cupom) return json({ error: 'Cupom nao encontrado' }, 404);

  const ativo = body.ativo !== undefined ? (body.ativo ? 1 : 0) : Number(cupom.ativo);
  let limiteUsos = Number(cupom.limite_usos);
  if (body.limite_usos !== undefined) {
    const n = Number(body.limite_usos);
    if (!Number.isInteger(n) || n < 1 || n > 100_000) {
      return json({ error: 'limite_usos invalido' }, 400);
    }
    limiteUsos = n;
  }

  let validoAte = cupom.valido_ate;
  if (body.valido_ate !== undefined) {
    if (body.valido_ate === null || body.valido_ate === '') {
      validoAte = null;
    } else {
      try {
        const s = String(body.valido_ate).trim();
        validoAte = /^\d{4}-\d{2}-\d{2}$/.test(s)
          ? new Date(`${db.assertDateBr(s, 'valido_ate')}T23:59:59.999${db.OFFSET_BR}`).toISOString()
          : db.toUtcIsoZ(s);
      } catch (e) {
        return json({ error: e.message || 'valido_ate invalida' }, 400);
      }
    }
  }

  await database
    .prepare(
      'UPDATE codigos_promocionais SET ativo = ?, limite_usos = ?, valido_ate = ? WHERE id = ?'
    )
    .bind(ativo, limiteUsos, validoAte, id)
    .run();

  const atualizado = await database
    .prepare(
      'SELECT id, codigo, dias_pro, limite_usos, usos_atuais, ativo, valido_ate, criado_em FROM codigos_promocionais WHERE id = ?'
    )
    .bind(id)
    .first();

  return json({ cupom: atualizado });
}
