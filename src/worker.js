// Roteador fino do ManutCar (> init --dev): health check, auth, middleware de sessao
// e delegacao dos assets estaticos do PWA.

import * as db from './lib/db.js';
import { authMiddleware, signToken } from './lib/auth.js';
import {
  CONTA_CARTAO_COLS,
  sanitizeContaCartao,
  limparSlugsExpirados,
  renderizarPaginaCartao,
  handlePublicoCartao,
  handleContaCartaoRoutes,
} from './lib/cartao.js';
import { handlePasskeyRoutes } from './lib/webauthn.js';
import { authRoutes } from './routes/auth.js';
import { veiculosRoutes } from './routes/veiculos.js';
import { abastecimentosRoutes } from './routes/abastecimentos.js';
import { manutencoesRoutes } from './routes/manutencoes.js';
import { ganhosRoutes } from './routes/ganhos.js';
import { fipeRoutes } from './routes/fipe.js';
import { relatoriosRoutes } from './routes/relatorios.js';
import { billingRoutes, handleStripeWebhook } from './routes/billing.js';
import { indicacoesRoutes } from './routes/indicacoes.js';
import { gamificacaoRoutes } from './routes/gamificacao.js';
import { adminRoutes } from './routes/admin.js';

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };

const PROTECTED_ROUTE_PREFIXES = [
  '/api/veiculos',
  '/api/abastecimentos',
  '/api/manutencoes',
  '/api/ganhos',
  '/api/fipe',
  '/api/relatorios',
  '/api/billing',
  '/api/indicacoes',
  '/api/gamificacao'
];

function aplicarSecurityHeaders(resp, pathname) {
  if (!resp || !pathname.startsWith('/api/')) return resp;
  const h = new Headers(resp.headers);
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'DENY');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if (!h.has('Cache-Control')) h.set('Cache-Control', 'no-store');
  return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: h });
}

const _worker = {
  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);
      const path = url.pathname;

      if (path === '/api' || path.startsWith('/api/')) {
        return await handleApi(request, path, env, ctx);
      }

      if (request.method === 'GET' || request.method === 'HEAD') {
        if (path === '/cartao' || path === '/cartao.html') {
          return renderizarPaginaCartao(request, env, url);
        }
        const mSlug = path.match(/^\/c\/([a-z0-9-]{3,40})\/?$/i);
        if (mSlug) {
          return renderizarPaginaCartao(request, env, url, mSlug[1].toLowerCase());
        }
      }

      return await serveAssets(request, env);
    } catch (err) {
      console.error('Unhandled error:', err);
      return json({ error: 'Internal Error' }, 500);
    }
  }
};

async function handleApi(request, path, env, ctx) {
  if (path === '/api/health') {
    if (request.method !== 'GET') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'GET' });
    }
    let dbOk = false;
    try {
      const row = await env.DB.prepare('SELECT 1 AS ok').first();
      dbOk = Boolean(row && row.ok === 1);
    } catch {
      dbOk = false;
    }
    return json({
      ok: dbOk,
      app: 'manutcar',
      db: dbOk,
      stripe: Boolean(env.STRIPE_SECRET_KEY),
      ts: db.toUtcIsoZ()
    });
  }

  if (path === '/api/webhooks/stripe') {
    return await handleStripeWebhook(request, env);
  }

  if (path === '/api/admin' || path.startsWith('/api/admin/')) {
    return await adminRoutes(request, path, env);
  }

  if (path.startsWith('/api/publico/')) {
    const resp = await handlePublicoCartao(request, env, path, json);
    if (resp) return resp;
    return json({ error: 'Not Found' }, 404);
  }

  if (path.startsWith('/api/auth/passkey/')) {
    return handlePasskeyRoutes(request, env, path, {
      json,
      autenticar: (req, e) => authMiddleware(req, e, ctx),
      signToken,
      appNome: 'ManutCar',
    });
  }

  if (path === '/api/auth/me' || path === '/api/auth/conta' || path === '/api/auth/slug-disponivel') {
    return await handleProtected(request, path, env, ctx);
  }

  if (path.startsWith('/api/auth/')) {
    const response = await authRoutes(request, path, env);
    if (response) return response;
    return json({ error: 'Not Found' }, 404);
  }

  if (isProtectedPath(path)) {
    return await handleProtected(request, path, env, ctx);
  }

  return json({ error: 'Not Found' }, 404);
}

async function handleProtected(request, path, env, ctx) {
  const session = await authMiddleware(request, env, ctx);
  if (session instanceof Response) {
    return session;
  }

  attachSession(request, session);

  // RBAC Default-Deny: billing e exclusoes exigem papel admin
  if (
    session.papel !== 'admin' &&
    (path === '/api/billing' || path.startsWith('/api/billing/') || request.method === 'DELETE')
  ) {
    return json({ error: 'Acesso restrito ao administrador da conta.' }, 403);
  }

  if (path === '/api/auth/conta' || path === '/api/auth/slug-disponivel') {
    const resp = await handleContaCartaoRoutes(request, env, path, session, json);
    if (resp) return resp;
  }

  if (path === '/api/auth/me') {
    if (request.method !== 'GET') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'GET' });
    }

    const conta = env.DB
      ? await env.DB.prepare(
          `SELECT ${CONTA_CARTAO_COLS}, codigo_indicacao, stripe_subscription_id FROM contas WHERE id = ?`
        )
          .bind(session.contaId)
          .first()
      : null;

    const temAssinatura = Boolean(conta?.stripe_subscription_id && conta?.plano === 'pro');
    const contaSan = conta ? sanitizeContaCartao(conta) : null;
    const proAtivo = Boolean(contaSan?.is_pro);

    return json({
      sessao: {
        conta_id: session.contaId,
        conta_nome: contaSan ? contaSan.nome : '',
        plano: proAtivo ? 'pro' : 'free',
        plano_origem: temAssinatura ? 'assinatura' : proAtivo ? 'bonus' : 'free',
        pro_ate: contaSan?.pro_ate || null,
        codigo_indicacao: conta?.codigo_indicacao || null,
        user_id: session.userId,
        papel: session.papel
      },
      conta: contaSan
    });
  }

  if (path === '/api/veiculos' || path.startsWith('/api/veiculos/')) {
    const response = await veiculosRoutes(request, path, env, session);
    if (response) return response;
  }

  if (path === '/api/abastecimentos' || path.startsWith('/api/abastecimentos/')) {
    const response = await abastecimentosRoutes(request, path, env, session);
    if (response) return response;
  }

  if (path === '/api/manutencoes' || path.startsWith('/api/manutencoes/')) {
    const response = await manutencoesRoutes(request, path, env, session);
    if (response) return response;
  }

  if (path === '/api/ganhos' || path.startsWith('/api/ganhos/')) {
    const response = await ganhosRoutes(request, path, env, session);
    if (response) return response;
  }

  if (path === '/api/fipe' || path.startsWith('/api/fipe/')) {
    const response = await fipeRoutes(request, path, env, session);
    if (response) return response;
  }

  if (path === '/api/relatorios' || path.startsWith('/api/relatorios/')) {
    const response = await relatoriosRoutes(request, path, env, session);
    if (response) return response;
  }

  if (path === '/api/billing' || path.startsWith('/api/billing/')) {
    const response = await billingRoutes(request, path, env, session);
    if (response) return response;
  }

  if (path === '/api/indicacoes' || path.startsWith('/api/indicacoes/')) {
    const response = await indicacoesRoutes(request, path, env, session);
    if (response) return response;
  }

  if (path === '/api/gamificacao' || path.startsWith('/api/gamificacao/')) {
    const response = await gamificacaoRoutes(request, path, env, session);
    if (response) return response;
  }

  return json({ error: 'Not Found' }, 404);
}

function isProtectedPath(path) {
  return PROTECTED_ROUTE_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`)
  );
}

function attachSession(request, session) {
  try {
    request.contaId = session.contaId;
    request.userId = session.userId;
    request.papel = session.papel;
  } catch (err) {
    console.warn('Nao foi possivel anexar a sessao ao request:', err);
  }
  return request;
}

async function serveAssets(request, env) {
  if (!env.ASSETS || typeof env.ASSETS.fetch !== 'function') {
    return json({ error: 'Assets binding ausente' }, 500);
  }
  return env.ASSETS.fetch(request);
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders }
  });
}

export default {
  async fetch(request, env, ctx) {
    const resp = await _worker.fetch(request, env, ctx);
    return aplicarSecurityHeaders(resp, new URL(request.url).pathname);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(limparSlugsExpirados(env));
  },
};
