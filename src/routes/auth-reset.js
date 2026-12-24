// Rotas publicas de recuperacao de senha:
//   POST /api/auth/esqueci-senha   -> gera token temporario (30 min) e envia via Resend
//   POST /api/auth/redefinir-senha -> valida token, atualiza senha_hash e invalida o token

import { hashPassword } from '../lib/auth.js';
import { enviarEmailResetSenha } from '../lib/email.js';

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };
const TOKEN_TTL_MS = 30 * 60 * 1000;
const COOLDOWN_MS = 60 * 1000;
const MSG_GENERICA =
  'Se o e-mail estiver cadastrado, enviaremos um link para redefinir sua senha.';

export async function solicitarResetSenha(request, env) {
  const body = await readJson(request);
  if (!body) {
    return json({ error: 'Body JSON invalido' }, 400);
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: 'Informe um e-mail valido' }, 400);
  }

  const database = env && env.DB;
  if (!database) {
    return json({ error: 'Banco de dados indisponivel' }, 500);
  }

  if (!env.RESEND_API_KEY) {
    return json(
      { error: 'Recuperacao por e-mail ainda nao configurada no servidor.' },
      503
    );
  }

  const usuario = await database
    .prepare(
      `SELECT u.id, u.conta_id, u.email, c.nome AS conta_nome
         FROM usuarios u
         JOIN contas c ON c.id = u.conta_id
        WHERE u.email = ?`
    )
    .bind(email)
    .first();

  // Anti-enumeracao: resposta identica mesmo se o e-mail nao existir
  if (!usuario) {
    return json({ ok: true, message: MSG_GENERICA });
  }

  // Cooldown leve (60s) para evitar disparo repetido de e-mails
  const limiteCooldown = new Date(Date.now() - COOLDOWN_MS).toISOString();
  const recente = await database
    .prepare(
      `SELECT id FROM tokens_reset_senha
        WHERE usuario_id = ? AND criado_em > ?
        LIMIT 1`
    )
    .bind(usuario.id, limiteCooldown)
    .first();

  if (recente) {
    return json({ ok: true, message: MSG_GENERICA });
  }

  const agoraIso = new Date().toISOString();
  const expiraEm = new Date(Date.now() + TOKEN_TTL_MS).toISOString();
  const tokenPuro = gerarTokenAleatorio();
  const tokenHash = await sha256Hex(tokenPuro);

  // Invalida tokens anteriores ainda abertos e grava o novo
  await database.batch([
    database
      .prepare(
        `UPDATE tokens_reset_senha
            SET usado_em = ?
          WHERE usuario_id = ? AND conta_id = ? AND usado_em IS NULL`
      )
      .bind(agoraIso, usuario.id, usuario.conta_id),
    database
      .prepare(
        `INSERT INTO tokens_reset_senha (id, usuario_id, conta_id, token_hash, expira_em)
         VALUES (?, ?, ?, ?, ?)`
      )
      .bind(crypto.randomUUID(), usuario.id, usuario.conta_id, tokenHash, expiraEm)
  ]);

  const origem = (env.APP_URL || 'https://manutcar.initdevbr.com.br').replace(/\/$/, '');
  const link = `${origem}/?reset=${encodeURIComponent(tokenPuro)}`;
  const envio = await enviarEmailResetSenha(env, {
    para: usuario.email,
    nome: usuario.conta_nome,
    link
  });

  if (!envio.ok) {
    return json(
      { error: 'Nao foi possivel enviar o e-mail agora. Tente novamente em instantes.' },
      502
    );
  }

  return json({ ok: true, message: MSG_GENERICA });
}

export async function redefinirSenha(request, env) {
  const body = await readJson(request);
  if (!body) {
    return json({ error: 'Body JSON invalido' }, 400);
  }

  const token = typeof body.token === 'string' ? body.token.trim() : '';
  const novaSenha = typeof body.nova_senha === 'string' ? body.nova_senha : '';

  if (!token || token.length < 20) {
    return json({ error: 'Link invalido ou expirado. Solicite um novo link.' }, 400);
  }
  if (novaSenha.length < 8) {
    return json({ error: 'A nova senha deve ter pelo menos 8 caracteres' }, 400);
  }

  const database = env && env.DB;
  if (!database) {
    return json({ error: 'Banco de dados indisponivel' }, 500);
  }

  const tokenHash = await sha256Hex(token);
  const registro = await database
    .prepare(
      `SELECT id, usuario_id, conta_id, expira_em, usado_em
         FROM tokens_reset_senha
        WHERE token_hash = ?`
    )
    .bind(tokenHash)
    .first();

  const agoraIso = new Date().toISOString();
  if (!registro || registro.usado_em || registro.expira_em <= agoraIso) {
    return json(
      { error: 'Link invalido ou expirado. Solicite um novo link de recuperacao.' },
      400
    );
  }

  const consumo = await database
    .prepare('UPDATE tokens_reset_senha SET usado_em = ? WHERE id = ? AND usado_em IS NULL')
    .bind(agoraIso, registro.id)
    .run();
  if (consumo?.meta?.changes !== 1) {
    return json(
      { error: 'Link invalido ou expirado. Solicite um novo link de recuperacao.' },
      400
    );
  }

  const novaHash = await hashPassword(novaSenha);
  await database
    .prepare('UPDATE usuarios SET senha_hash = ? WHERE id = ? AND conta_id = ?')
    .bind(novaHash, registro.usuario_id, registro.conta_id)
    .run();

  return json({
    ok: true,
    message: 'Senha alterada com sucesso! Agora voce ja pode entrar.'
  });
}

function gerarTokenAleatorio() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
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

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders }
  });
}
