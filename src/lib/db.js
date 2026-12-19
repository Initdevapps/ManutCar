// Helpers de banco (Cloudflare D1), datas (UTC ISO Z / America/Sao_Paulo -03:00)
// e validacao de inteiros (centavos e milesimos).

export const TZ_BR = 'America/Sao_Paulo';
export const OFFSET_BR = '-03:00';

/**
 * Retorna timestamp UTC ISO terminado em Z (ex.: 2026-12-18T22:30:00.000Z).
 */
export function toUtcIsoZ(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) {
    throw new Error('data invalida');
  }
  return d.toISOString();
}

/**
 * Valida uma data no formato YYYY-MM-DD (sem horario).
 */
export function assertDateBr(dateStr, campo = 'data') {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error(`${campo} deve estar no formato YYYY-MM-DD`);
  }

  const [ano, mes, dia] = dateStr.split('-').map(Number);
  const d = new Date(`${dateStr}T00:00:00${OFFSET_BR}`);

  if (
    Number.isNaN(d.getTime()) ||
    d.getUTCFullYear() !== ano ||
    d.getUTCMonth() + 1 !== mes ||
    d.getUTCDate() !== dia
  ) {
    throw new Error(`${campo} invalida`);
  }

  return dateStr;
}

/**
 * Retorna a data de hoje (YYYY-MM-DD) no fuso America/Sao_Paulo.
 */
export function todayBr(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ_BR,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now);
}

/**
 * Retorna o mes atual (YYYY-MM) no fuso America/Sao_Paulo.
 */
export function currentMonthBr(now = new Date()) {
  return todayBr(now).slice(0, 7);
}

/**
 * Limites (inclusivos) do dia no fuso Brasil, convertidos para UTC ISO Z.
 */
export function dayBoundsBr(dateStr) {
  assertDateBr(dateStr);

  const ini = new Date(`${dateStr}T00:00:00${OFFSET_BR}`).toISOString();
  const fim = new Date(`${dateStr}T23:59:59.999${OFFSET_BR}`).toISOString();

  return { ini, fim };
}

/**
 * Converte e valida um inteiro >= 0.
 */
export function assertIntNaoNegativo(valor, campo = 'valor', unidade = 'unidades') {
  const invalido =
    valor === null ||
    valor === undefined ||
    typeof valor === 'boolean' ||
    (typeof valor === 'string' && valor.trim() === '');

  if (invalido) {
    throw new Error(`${campo} deve ser inteiro >= 0 (${unidade})`);
  }

  const n = typeof valor === 'number' ? valor : Number(valor);

  if (!Number.isInteger(n) || n < 0) {
    throw new Error(`${campo} deve ser inteiro >= 0 (${unidade})`);
  }

  return n;
}

/**
 * Valida inteiro >= 0 (centavos).
 */
export function assertIntCentavos(valor, campo = 'valor') {
  return assertIntNaoNegativo(valor, campo, 'centavos');
}

/**
 * Valida inteiro >= 0 (milesimos para litros, preco/L e km fracionado).
 */
export function assertIntMilesimos(valor, campo = 'quantidade') {
  return assertIntNaoNegativo(valor, campo, 'milesimos');
}

/**
 * Garante que o contexto multi-tenant (conta_id) esteja presente.
 */
export function assertContaId(contaId) {
  if (contaId === null || contaId === undefined || contaId === '') {
    throw new Error('conta_id obrigatorio');
  }
  return contaId;
}

/**
 * Prepara uma query D1 com .bind() e filtro explicito por conta_id.
 * O SQL deve conter `conta_id = ?` como ultimo placeholder.
 */
export function prepareScoped(database, sql, params = [], contaId) {
  assertContaId(contaId);

  if (!/\bconta_id\s*=\s*\?/i.test(sql)) {
    throw new Error('query scoped deve conter o filtro "conta_id = ?"');
  }

  return database.prepare(sql).bind(...params, contaId);
}

export async function runScoped(database, sql, params = [], contaId) {
  return prepareScoped(database, sql, params, contaId).run();
}

export async function firstScoped(database, sql, params = [], contaId) {
  return prepareScoped(database, sql, params, contaId).first();
}

export async function allScoped(database, sql, params = [], contaId) {
  return prepareScoped(database, sql, params, contaId).all();
}
