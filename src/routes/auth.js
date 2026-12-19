// Rotas publicas de autenticacao: cadastro de conta + usuario inicial e login.
// Queries de auth sao globais (email e unico na base); o isolamento por
// conta_id passa a valer em todas as rotas de negocio.

import { hashPassword, signToken, verifyPassword } from '../lib/auth.js';
import { redefinirSenha, solicitarResetSenha } from './auth-reset.js';

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };

export async function authRoutes(request, path, env) {
  if (path === '/api/auth/register') {
    if (request.method !== 'POST') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'POST' });
    }
    return register(request, env);
  }

  if (path === '/api/auth/login') {
    if (request.method !== 'POST') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'POST' });
    }
    return login(request, env);
  }

  if (path === '/api/auth/esqueci-senha') {
    if (request.method !== 'POST') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'POST' });
    }
    return solicitarResetSenha(request, env);
  }

  if (path === '/api/auth/redefinir-senha') {
    if (request.method !== 'POST') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'POST' });
    }
    return redefinirSenha(request, env);
  }

  return null;
}

async function register(request, env) {
  const body = await readJson(request);
  if (!body) {
    return json({ error: 'Body JSON invalido' }, 400);
  }

  const nomeConta = typeof body.nome_conta === 'string' ? body.nome_conta.trim() : '';
  const email = normalizeEmail(body.email);
  const senha = typeof body.senha === 'string' ? body.senha : '';

  if (!nomeConta) {
    return json({ error: 'nome_conta e obrigatorio' }, 400);
  }
  if (!isValidEmail(email)) {
    return json({ error: 'email invalido' }, 400);
  }
  if (senha.length < 8) {
    return json({ error: 'senha deve ter ao menos 8 caracteres' }, 400);
  }

  const database = env && env.DB;
  if (!database) {
    return json({ error: 'Banco de dados indisponivel' }, 500);
  }
  if (!env.JWT_SECRET) {
    return json({ error: 'Configuracao de autenticacao ausente' }, 500);
  }

  const existente = await database
    .prepare('SELECT id FROM usuarios WHERE email = ?')
    .bind(email)
    .first();

  if (existente) {
    return json({ error: 'email ja cadastrado' }, 409);
  }

  const senhaHash = await hashPassword(senha);
  const contaId = crypto.randomUUID();
  const usuarioId = crypto.randomUUID();
  const codigoIndicacao = gerarCodigoIndicacao();

  await database.batch([
    database
      .prepare('INSERT INTO contas (id, nome, codigo_indicacao) VALUES (?, ?, ?)')
      .bind(contaId, nomeConta, codigoIndicacao),
    database
      .prepare(
        'INSERT INTO usuarios (id, conta_id, email, senha_hash, papel) VALUES (?, ?, ?, ?, ?)'
      )
      .bind(usuarioId, contaId, email, senhaHash, 'admin')
  ]);

  // Se veio codigo de indicacao, registra pendente (validacao completa entra na Fase 3)
  if (typeof body.codigo_indicacao === 'string' && body.codigo_indicacao.trim()) {
    await registrarIndicacaoInicial(database, contaId, body.codigo_indicacao, request).catch(() => {});
  }

  const token = await signToken(
    { conta_id: contaId, user_id: usuarioId, papel: 'admin', email },
    env.JWT_SECRET
  );

  return json(
    {
      token,
      conta: { id: contaId, nome: nomeConta, plano: 'free' },
      usuario: { id: usuarioId, email, papel: 'admin' }
    },
    201
  );
}

async function login(request, env) {
  const body = await readJson(request);
  if (!body) {
    return json({ error: 'Body JSON invalido' }, 400);
  }

  const email = normalizeEmail(body.email);
  const senha = typeof body.senha === 'string' ? body.senha : '';

  if (!email || !senha) {
    return json({ error: 'email e senha sao obrigatorios' }, 400);
  }

  const database = env && env.DB;
  if (!database) {
    return json({ error: 'Banco de dados indisponivel' }, 500);
  }
  if (!env.JWT_SECRET) {
    return json({ error: 'Configuracao de autenticacao ausente' }, 500);
  }

  const usuario = await database
    .prepare(
      `SELECT u.id, u.conta_id, u.senha_hash, u.papel, c.nome AS conta_nome, c.plano, c.pro_ate
         FROM usuarios u
         JOIN contas c ON c.id = u.conta_id
        WHERE u.email = ?`
    )
    .bind(email)
    .first();

  if (!usuario) {
    return json({ error: 'Credenciais invalidas' }, 401);
  }

  const senhaOk = await verifyPassword(senha, usuario.senha_hash);
  if (!senhaOk) {
    return json({ error: 'Credenciais invalidas' }, 401);
  }

  const proAtivo =
    usuario.plano === 'pro' || (usuario.pro_ate && usuario.pro_ate > new Date().toISOString());

  const token = await signToken(
    {
      conta_id: usuario.conta_id,
      user_id: usuario.id,
      papel: usuario.papel,
      email
    },
    env.JWT_SECRET
  );

  return json({
    token,
    conta: {
      id: usuario.conta_id,
      nome: usuario.conta_nome,
      plano: proAtivo ? 'pro' : 'free',
      pro_ate: usuario.pro_ate || null
    },
    usuario: { id: usuario.id, email, papel: usuario.papel }
  });
}

async function registrarIndicacaoInicial(database, indicadoContaId, codigoBruto, request) {
  const codigo = String(codigoBruto || '').trim().toUpperCase();
  if (!codigo) return;

  const indicador = await database
    .prepare('SELECT id FROM contas WHERE codigo_indicacao = ?')
    .bind(codigo)
    .first();

  if (!indicador || indicador.id === indicadoContaId) return;

  const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || '';
  const ipHash = ip ? await sha256Hex(ip) : null;

  await database
    .prepare(
      `INSERT OR IGNORE INTO indicacoes
       (id, indicador_conta_id, indicado_conta_id, codigo_usado, status, ip_hash)
       VALUES (?, ?, ?, ?, 'pendente', ?)`
    )
    .bind(crypto.randomUUID(), indicador.id, indicadoContaId, codigo, ipHash)
    .run();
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

async function sha256Hex(texto) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function readJson(request) {
  try {
    const data = await request.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return null;
    }
    return data;
  } catch (err) {
    return null;
  }
}

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders }
  });
}
