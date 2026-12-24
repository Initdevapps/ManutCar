// Helpers HTTP, datas BR e validacoes compartilhadas pelas rotas de negocio.

import * as db from './db.js';

export const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };

export const UFS_VALIDAS = new Set([
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
]);

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders }
  });
}

export async function readJson(request, maxBytes = 100_000) {
  try {
    const cl = Number(request.headers.get('Content-Length') || 0);
    if (cl > maxBytes) return null;
    const text = await request.text();
    if (text.length > maxBytes) return null;
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return null;
    }
    return data;
  } catch (_) {
    return null;
  }
}

/**
 * Converte mes YYYY-MM (America/Sao_Paulo -03:00) em intervalo [ini, fim] UTC ISO Z.
 */
export function monthBoundsBr(mesRef) {
  if (typeof mesRef !== 'string' || !/^\d{4}-\d{2}$/.test(mesRef)) {
    throw new Error('mes deve estar no formato YYYY-MM');
  }
  const [ano, mes] = mesRef.split('-').map(Number);
  if (mes < 1 || mes > 12) {
    throw new Error('mes invalido');
  }
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const diaFim = String(ultimoDia).padStart(2, '0');
  const ini = new Date(`${mesRef}-01T00:00:00${db.OFFSET_BR}`).toISOString();
  const fim = new Date(`${mesRef}-${diaFim}T23:59:59.999${db.OFFSET_BR}`).toISOString();
  return { ini, fim };
}

/**
 * Normaliza data_em para UTC ISO Z.
 * Aceita YYYY-MM-DD (assume 12:00:00-03:00 para evitar mudanca de dia) ou ISO completo.
 */
export function parseDataEmUtc(valor, obrigatorio = false) {
  if (valor === null || valor === undefined || valor === '') {
    if (obrigatorio) throw new Error('data_em e obrigatoria');
    return db.toUtcIsoZ();
  }
  if (typeof valor !== 'string') {
    throw new Error('data_em invalida');
  }
  const s = valor.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    db.assertDateBr(s, 'data_em');
    return new Date(`${s}T12:00:00${db.OFFSET_BR}`).toISOString();
  }
  return db.toUtcIsoZ(s);
}

/**
 * Normaliza client_id da fila offline (UUID v4 ou string curta).
 */
export function parseClientId(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  if (typeof valor !== 'string') throw new Error('client_id invalido');
  const limpo = valor.trim();
  if (!limpo) return null;
  if (limpo.length > 64) throw new Error('client_id muito longo');
  return limpo;
}

export function cleanText(valor, maxLen = 200) {
  if (valor === null || valor === undefined) return null;
  const s = String(valor).trim();
  if (!s) return null;
  return s.slice(0, maxLen);
}

export async function obterVeiculoDaConta(database, veiculoId, contaId) {
  if (!veiculoId || typeof veiculoId !== 'string') return null;
  return database
    .prepare('SELECT id, nome, hodometro_atual, ativo FROM veiculos WHERE id = ? AND conta_id = ?')
    .bind(veiculoId.trim(), contaId)
    .first();
}

export function stmtAtualizarHodometro(database, veiculoId, contaId, hodometro, agoraIso) {
  return database
    .prepare(
      `UPDATE veiculos
          SET hodometro_atual = MAX(hodometro_atual, ?),
              atualizado_em = ?
        WHERE id = ? AND conta_id = ?`
    )
    .bind(hodometro, agoraIso, veiculoId, contaId);
}

export function parseLimite(raw, padrao = 100, max = 300) {
  if (raw === null || raw === undefined || raw === '') return padrao;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) return padrao;
  return Math.min(n, max);
}
