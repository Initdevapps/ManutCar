// Gamificacao Operacional Leve do ManutCar (> init --dev):
// Trilha "Motorista no Controle" + dias ativos na semana (sem punicao em folgas).

import * as db from '../lib/db.js';
import { json, readJson } from '../lib/http.js';

const OFFSET_BR_MS = 3 * 3600 * 1000;
const LABELS_SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const EVENTOS_PERMITIDOS = new Set(['link_indicacao_compartilhado']);

export async function gamificacaoRoutes(request, path, env, session) {
  const database = env && env.DB;
  if (!database) return json({ error: 'Banco de dados indisponivel' }, 500);

  if (path === '/api/gamificacao/status') {
    if (request.method !== 'GET') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'GET' });
    }
    return obterStatusGamificacao(database, session);
  }

  if (path === '/api/gamificacao/evento') {
    if (request.method !== 'POST') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'POST' });
    }
    return registrarEventoUso(request, database, session);
  }

  return null;
}

async function obterStatusGamificacao(database, session) {
  const semanaInfo = calcularSemanaAtualBr();
  const contaId = session.contaId;

  const [
    veicRow,
    abastRow,
    ganhoRow,
    manutRow,
    indicRow,
    shareRow,
    abastSemana,
    ganhoSemana,
    manutSemana,
    veicSemana
  ] = await Promise.all([
    database
      .prepare('SELECT COUNT(*) AS total FROM veiculos WHERE conta_id = ? AND ativo = 1')
      .bind(contaId)
      .first(),
    database
      .prepare('SELECT COUNT(*) AS total FROM abastecimentos WHERE conta_id = ?')
      .bind(contaId)
      .first(),
    database
      .prepare('SELECT COUNT(*) AS total FROM ganhos_diarios WHERE conta_id = ?')
      .bind(contaId)
      .first(),
    database
      .prepare('SELECT COUNT(*) AS total FROM manutencoes WHERE conta_id = ?')
      .bind(contaId)
      .first(),
    database
      .prepare('SELECT COUNT(*) AS total FROM indicacoes WHERE indicador_conta_id = ?')
      .bind(contaId)
      .first(),
    database
      .prepare(
        "SELECT COUNT(*) AS total FROM eventos_uso WHERE conta_id = ? AND tipo = 'link_indicacao_compartilhado'"
      )
      .bind(contaId)
      .first(),
    database
      .prepare(
        'SELECT data_em AS ts FROM abastecimentos WHERE conta_id = ? AND data_em >= ? AND data_em <= ?'
      )
      .bind(contaId, semanaInfo.iniUtc, semanaInfo.fimUtc)
      .all(),
    database
      .prepare(
        'SELECT data_em AS ts FROM ganhos_diarios WHERE conta_id = ? AND data_em >= ? AND data_em <= ?'
      )
      .bind(contaId, semanaInfo.iniUtc, semanaInfo.fimUtc)
      .all(),
    database
      .prepare(
        'SELECT data_em AS ts FROM manutencoes WHERE conta_id = ? AND data_em >= ? AND data_em <= ?'
      )
      .bind(contaId, semanaInfo.iniUtc, semanaInfo.fimUtc)
      .all(),
    database
      .prepare(
        'SELECT criado_em AS ts FROM veiculos WHERE conta_id = ? AND criado_em >= ? AND criado_em <= ?'
      )
      .bind(contaId, semanaInfo.iniUtc, semanaInfo.fimUtc)
      .all()
  ]);

  const missoes = [
    {
      id: 'primeiro_veiculo',
      titulo: 'Cadastrar seu 1º veículo',
      descricao: 'Adicione seu carro ou moto na Garagem com hodômetro atual.',
      concluida: Number(veicRow?.total || 0) >= 1,
      acao: 'garagem'
    },
    {
      id: 'primeiro_abastecimento',
      titulo: 'Registrar 1º abastecimento',
      descricao: 'Lance litros e R$/L para começar a medir seu consumo km/L.',
      concluida: Number(abastRow?.total || 0) >= 1,
      acao: 'abastecer'
    },
    {
      id: 'primeiro_ganho',
      titulo: 'Lançar 1º ganho diário',
      descricao: 'Registre Uber, 99, iFood ou particular para calcular o lucro líquido.',
      concluida: Number(ganhoRow?.total || 0) >= 1,
      acao: 'ganhos'
    },
    {
      id: 'primeira_manutencao',
      titulo: 'Registrar 1ª manutenção ou documento',
      descricao: 'Anote uma revisão, troca de óleo, IPVA ou licenciamento.',
      concluida: Number(manutRow?.total || 0) >= 1,
      acao: 'manutencao'
    },
    {
      id: 'compartilhar_app',
      titulo: 'Compartilhar o ManutCar com um amigo',
      descricao: 'Indique outro motorista e ganhe +30 dias Pro quando ele abastecer.',
      concluida: Number(indicRow?.total || 0) >= 1 || Number(shareRow?.total || 0) >= 1,
      acao: 'indicar'
    }
  ];

  const concluidas = missoes.filter((m) => m.concluida).length;
  const total = missoes.length;
  const percentual = Math.round((concluidas / total) * 100);

  const diasAtivosSet = new Set();
  const registrosSemana = [
    ...(abastSemana?.results || []),
    ...(ganhoSemana?.results || []),
    ...(manutSemana?.results || []),
    ...(veicSemana?.results || [])
  ];
  for (const reg of registrosSemana) {
    const dataBr = utcIsoParaDataBr(reg.ts);
    if (dataBr) diasAtivosSet.add(dataBr);
  }

  const dias = semanaInfo.dias.map((d) => ({
    ...d,
    ativo: diasAtivosSet.has(d.data)
  }));
  const diasAtivos = dias.filter((d) => d.ativo).length;

  const pendente = missoes.find((m) => !m.concluida);
  const proximaAcao = pendente
    ? {
        titulo: pendente.titulo,
        descricao: pendente.descricao,
        acao: pendente.acao
      }
    : {
        titulo: 'Você está no controle!',
        descricao: 'Mantenha seus abastecimentos em dia ou indique colegas para somar +30 dias Pro.',
        acao: 'indicar'
      };

  return json({
    trilha: {
      nome: 'Motorista no Controle',
      concluidas,
      total,
      percentual,
      completa: concluidas === total,
      missoes
    },
    semana: {
      dias_ativos: diasAtivos,
      dias,
      mensagem: mensagemSemanaGentil(diasAtivos)
    },
    proxima_acao: proximaAcao
  });
}

async function registrarEventoUso(request, database, session) {
  const body = await readJson(request);
  const tipo = typeof body?.tipo === 'string' ? body.tipo.trim() : '';
  if (!EVENTOS_PERMITIDOS.has(tipo)) {
    return json({ error: 'Tipo de evento nao permitido' }, 400);
  }

  const agoraIso = db.toUtcIsoZ();
  await database
    .prepare('INSERT INTO eventos_uso (id, conta_id, tipo, criado_em) VALUES (?, ?, ?, ?)')
    .bind(crypto.randomUUID(), session.contaId, tipo, agoraIso)
    .run();

  return json({ ok: true, tipo }, 201);
}

function calcularSemanaAtualBr() {
  const agoraBr = new Date(Date.now() - OFFSET_BR_MS);
  const hojeBr = agoraBr.toISOString().slice(0, 10);
  const diaSemana = agoraBr.getUTCDay(); // 0=Dom, 1=Seg ... 6=Sab
  const diffParaSegunda = diaSemana === 0 ? -6 : 1 - diaSemana;

  const baseHojeUtc = Date.UTC(
    agoraBr.getUTCFullYear(),
    agoraBr.getUTCMonth(),
    agoraBr.getUTCDate()
  );
  const segundaMs = baseHojeUtc + diffParaSegunda * 86400000;

  const dias = [];
  for (let i = 0; i < 7; i++) {
    const dataStr = new Date(segundaMs + i * 86400000).toISOString().slice(0, 10);
    dias.push({
      label: LABELS_SEMANA[i],
      data: dataStr,
      hoje: dataStr === hojeBr
    });
  }

  const iniUtc = new Date(`${dias[0].data}T00:00:00${db.OFFSET_BR}`).toISOString();
  const fimUtc = new Date(`${dias[6].data}T23:59:59.999${db.OFFSET_BR}`).toISOString();

  return { dias, iniUtc, fimUtc };
}

function utcIsoParaDataBr(iso) {
  if (!iso || typeof iso !== 'string') return null;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return new Date(ms - OFFSET_BR_MS).toISOString().slice(0, 10);
}

function mensagemSemanaGentil(diasAtivos) {
  if (diasAtivos === 0) return 'Sem pressa — registre quando rodar. Folgas não quebram seu progresso.';
  if (diasAtivos === 1) return '1 dia registrado nesta semana. Bom começo!';
  if (diasAtivos <= 4) return `${diasAtivos} dias ativos nesta semana. Ritmo consistente!`;
  return `${diasAtivos} dias ativos nesta semana. Controle exemplar dos seus custos!`;
}
