// Indique e Ganhe (+30 dias Pro apos 1 veiculo + 1 abastecimento) + Cupons Promocionais.
// Antifraude: bloqueio de auto-indicacao, trava ip_hash e teto de 12 premios/ano.

import * as db from '../lib/db.js';
import { concederDiasPro } from '../lib/plano.js';
import { json, readJson } from '../lib/http.js';

const DIAS_PREMIO_INDICACAO = 30;
const LIMITE_PREMIOS_ANO = 12;
const LIMITE_IP_HASH_90D = 2;
const DOMINIO_PADRAO = 'https://manutcar.initdevbr.com.br';

export async function indicacoesRoutes(request, path, env, session) {
  const database = env && env.DB;
  if (!database) return json({ error: 'Banco de dados indisponivel' }, 500);

  if (path === '/api/indicacoes/resumo') {
    if (request.method !== 'GET') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'GET' });
    }
    return obterResumoIndicacoes(request, database, session);
  }

  if (path === '/api/indicacoes/resgatar-cupom') {
    if (request.method !== 'POST') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'POST' });
    }
    return resgatarCupom(request, env, session);
  }

  return null;
}

async function obterResumoIndicacoes(request, database, session) {
  let conta = await database
    .prepare('SELECT codigo_indicacao FROM contas WHERE id = ?')
    .bind(session.contaId)
    .first();

  let codigo = conta?.codigo_indicacao;
  if (!codigo) {
    codigo = gerarCodigoIndicacao();
    await database
      .prepare('UPDATE contas SET codigo_indicacao = ? WHERE id = ?')
      .bind(codigo, session.contaId)
      .run();
  }

  const origin = obterBaseUrl(request);
  const linkIndicacao = `${origin}/?ref=${encodeURIComponent(codigo)}`;

  const limiteAnoIso = new Date(Date.now() - 365 * 86400000).toISOString();

  const [contagemRow, premiosAnoRow, recentesRes, resgatesRes] = await Promise.all([
    database
      .prepare(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN status = 'validada' THEN 1 ELSE 0 END) AS validados,
           SUM(CASE WHEN status = 'pendente' THEN 1 ELSE 0 END) AS pendentes,
           SUM(CASE WHEN status = 'suspeito' THEN 1 ELSE 0 END) AS suspeitos,
           COALESCE(SUM(CASE WHEN status = 'validada' THEN dias_concedidos ELSE 0 END), 0) AS dias_ganhos
         FROM indicacoes
        WHERE indicador_conta_id = ?`
      )
      .bind(session.contaId)
      .first(),

    database
      .prepare(
        `SELECT COUNT(*) AS total
           FROM indicacoes
          WHERE indicador_conta_id = ?
            AND status = 'validada'
            AND dias_concedidos > 0
            AND validado_em >= ?`
      )
      .bind(session.contaId, limiteAnoIso)
      .first(),

    database
      .prepare(
        `SELECT i.id, i.status, i.dias_concedidos, i.criado_em, i.validado_em, c.nome AS indicado_nome
           FROM indicacoes i
           JOIN contas c ON c.id = i.indicado_conta_id
          WHERE i.indicador_conta_id = ?
          ORDER BY i.criado_em DESC
          LIMIT 20`
      )
      .bind(session.contaId)
      .all(),

    database
      .prepare(
        `SELECT r.id, r.dias_concedidos, r.resgatado_em, cp.codigo
           FROM resgates_promocionais r
           JOIN codigos_promocionais cp ON cp.id = r.codigo_id
          WHERE r.conta_id = ?
          ORDER BY r.resgatado_em DESC
          LIMIT 10`
      )
      .bind(session.contaId)
      .all()
  ]);

  return json({
    codigo_indicacao: codigo,
    link_indicacao: linkIndicacao,
    regra_gatilho: '1 veículo cadastrado + 1 abastecimento registrado',
    dias_por_indicacao: DIAS_PREMIO_INDICACAO,
    limite_anual: LIMITE_PREMIOS_ANO,
    resumo: {
      total: Number(contagemRow?.total || 0),
      validados: Number(contagemRow?.validados || 0),
      pendentes: Number(contagemRow?.pendentes || 0),
      suspeitos: Number(contagemRow?.suspeitos || 0),
      dias_ganhos: Number(contagemRow?.dias_ganhos || 0),
      premios_ano: Number(premiosAnoRow?.total || 0)
    },
    indicacoes: recentesRes?.results || [],
    cupons_resgatados: resgatesRes?.results || []
  });
}

async function resgatarCupom(request, env, session) {
  const body = await readJson(request);
  const codigo = typeof body?.codigo === 'string' ? body.codigo.trim().toUpperCase() : '';
  if (!codigo || codigo.length < 3 || codigo.length > 40) {
    return json({ error: 'Informe um codigo promocional valido.' }, 400);
  }

  const database = env.DB;
  const cupom = await database
    .prepare(
      'SELECT id, codigo, dias_pro, limite_usos, usos_atuais, ativo, valido_ate FROM codigos_promocionais WHERE codigo = ?'
    )
    .bind(codigo)
    .first();

  if (!cupom || Number(cupom.ativo) !== 1) {
    return json({ error: 'Cupom invalido ou inativo.' }, 404);
  }

  const agoraIso = db.toUtcIsoZ();
  if (cupom.valido_ate && cupom.valido_ate < agoraIso) {
    return json({ error: 'Este cupom promocional expirou.' }, 410);
  }

  const jaResgatou = await database
    .prepare('SELECT id FROM resgates_promocionais WHERE codigo_id = ? AND conta_id = ?')
    .bind(cupom.id, session.contaId)
    .first();

  if (jaResgatou) {
    return json({ error: 'Voce ja resgatou este cupom nesta conta.' }, 409);
  }

  // Incremento atomico respeitando limite_usos
  const upd = await database
    .prepare(
      `UPDATE codigos_promocionais
          SET usos_atuais = usos_atuais + 1
        WHERE id = ? AND ativo = 1 AND usos_atuais < limite_usos`
    )
    .bind(cupom.id)
    .run();

  if (!upd?.meta?.changes) {
    return json({ error: 'Este cupom atingiu o limite maximo de usos.' }, 409);
  }

  try {
    await database
      .prepare(
        `INSERT INTO resgates_promocionais (id, codigo_id, conta_id, dias_concedidos, resgatado_em)
         VALUES (?, ?, ?, ?, ?)`
      )
      .bind(crypto.randomUUID(), cupom.id, session.contaId, cupom.dias_pro, agoraIso)
      .run();
  } catch (_) {
    // Reverte incremento se houve corrida de resgate duplicado
    await database
      .prepare('UPDATE codigos_promocionais SET usos_atuais = MAX(0, usos_atuais - 1) WHERE id = ?')
      .bind(cupom.id)
      .run();
    return json({ error: 'Voce ja resgatou este cupom nesta conta.' }, 409);
  }

  const novoProAte = await concederDiasPro(env, session.contaId, cupom.dias_pro);

  await database
    .prepare('INSERT INTO eventos_uso (id, conta_id, tipo, criado_em) VALUES (?, ?, ?, ?)')
    .bind(crypto.randomUUID(), session.contaId, 'cupom_resgatado', agoraIso)
    .run()
    .catch(() => {});

  return json({
    ok: true,
    codigo: cupom.codigo,
    dias_concedidos: Number(cupom.dias_pro),
    pro_ate: novoProAte
  });
}

/**
 * Avalia se a conta indicada cumpriu os 2 marcos (1 veiculo ativo + 1 abastecimento).
 * Se valida e aprovada no antifraude, premia o indicador com +30 dias Pro.
 */
export async function avaliarGatilhoIndicacao(env, indicadoContaId) {
  if (!env?.DB || !indicadoContaId) return null;
  const database = env.DB;

  const indicacao = await database
    .prepare(
      `SELECT id, indicador_conta_id, indicado_conta_id, ip_hash
         FROM indicacoes
        WHERE indicado_conta_id = ? AND status = 'pendente'`
    )
    .bind(indicadoContaId)
    .first();

  if (!indicacao) return null;

  // Bloqueio de auto-indicacao
  if (indicacao.indicador_conta_id === indicadoContaId) {
    await database
      .prepare("UPDATE indicacoes SET status = 'suspeito' WHERE id = ?")
      .bind(indicacao.id)
      .run();
    return { status: 'suspeito', motivo: 'auto_indicacao' };
  }

  // Confirma os 2 marcos: >= 1 veiculo ativo e >= 1 abastecimento
  const [veicRow, abastRow] = await Promise.all([
    database
      .prepare('SELECT COUNT(*) AS total FROM veiculos WHERE conta_id = ? AND ativo = 1')
      .bind(indicadoContaId)
      .first(),
    database
      .prepare('SELECT COUNT(*) AS total FROM abastecimentos WHERE conta_id = ?')
      .bind(indicadoContaId)
      .first()
  ]);

  if (Number(veicRow?.total || 0) < 1 || Number(abastRow?.total || 0) < 1) {
    return null;
  }

  const agoraIso = db.toUtcIsoZ();

  // Antifraude ip_hash: bloqueia abuso de multiplas contas no mesmo IP em 90 dias
  if (indicacao.ip_hash) {
    const janela90d = new Date(Date.now() - 90 * 86400000).toISOString();
    const mesmoIpRow = await database
      .prepare(
        `SELECT COUNT(*) AS total
           FROM indicacoes
          WHERE indicador_conta_id = ?
            AND ip_hash = ?
            AND status = 'validada'
            AND validado_em >= ?`
      )
      .bind(indicacao.indicador_conta_id, indicacao.ip_hash, janela90d)
      .first();

    if (Number(mesmoIpRow?.total || 0) >= LIMITE_IP_HASH_90D) {
      await database
        .prepare("UPDATE indicacoes SET status = 'suspeito' WHERE id = ?")
        .bind(indicacao.id)
        .run();
      return { status: 'suspeito', motivo: 'ip_hash_duplicado' };
    }
  }

  // Teto anual de premios (12/ano = ate 360 dias)
  const limiteAnoIso = new Date(Date.now() - 365 * 86400000).toISOString();
  const premiosAnoRow = await database
    .prepare(
      `SELECT COUNT(*) AS total
         FROM indicacoes
        WHERE indicador_conta_id = ?
          AND status = 'validada'
          AND dias_concedidos > 0
          AND validado_em >= ?`
    )
    .bind(indicacao.indicador_conta_id, limiteAnoIso)
    .first();

  const diasConcedidos = Number(premiosAnoRow?.total || 0) < LIMITE_PREMIOS_ANO
    ? DIAS_PREMIO_INDICACAO
    : 0;

  const upd = await database
    .prepare(
      `UPDATE indicacoes
          SET status = 'validada',
              dias_concedidos = ?,
              validado_em = ?
        WHERE id = ? AND status = 'pendente'`
    )
    .bind(diasConcedidos, agoraIso, indicacao.id)
    .run();

  if (!upd?.meta?.changes) return null;

  if (diasConcedidos > 0) {
    await concederDiasPro(env, indicacao.indicador_conta_id, diasConcedidos);
  }

  await database
    .prepare('INSERT INTO eventos_uso (id, conta_id, tipo, criado_em) VALUES (?, ?, ?, ?)')
    .bind(crypto.randomUUID(), indicacao.indicador_conta_id, 'indicacao_validada', agoraIso)
    .run()
    .catch(() => {});

  return { status: 'validada', dias_concedidos: diasConcedidos };
}

function obterBaseUrl(request) {
  try {
    const url = new URL(request.url);
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
      return url.origin;
    }
    return DOMINIO_PADRAO;
  } catch (_) {
    return DOMINIO_PADRAO;
  }
}

function gerarCodigoIndicacao() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  let cod = 'MC';
  for (let i = 0; i < bytes.length; i++) {
    cod += chars[bytes[i] % chars.length];
  }
  return cod;
}
