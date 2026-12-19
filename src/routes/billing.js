// Monetizacao Stripe do ManutCar (> init --dev):
// Checkout Cartao (Mensal/Anual -35%), PIX (30d/Anual -35%), Portal e Webhook idempotente.

import { concederDiasPro, obterPlanoConta } from '../lib/plano.js';
import { json, readJson } from '../lib/http.js';

const STRIPE_API = 'https://api.stripe.com/v1';
const WEBHOOK_TOLERANCE_SEC = 300;
const encoder = new TextEncoder();

const OFERTAS = {
  cartao_mensal: {
    mode: 'subscription',
    paymentMethod: 'card',
    priceEnv: 'STRIPE_PRICE_ID',
    valor_centavos: 2490,
    dias: 30,
    label: 'Cartão Mensal'
  },
  cartao_anual: {
    mode: 'subscription',
    paymentMethod: 'card',
    priceEnv: 'STRIPE_PRICE_ID_ANUAL',
    valor_centavos: 19422,
    dias: 365,
    label: 'Cartão Anual (-35%)'
  },
  pix_mensal: {
    mode: 'payment',
    paymentMethod: 'pix',
    priceEnv: 'STRIPE_PRICE_ID_PIX_MENSAL',
    valor_centavos: 2490,
    dias: 30,
    label: 'PIX 30 dias'
  },
  pix_anual: {
    mode: 'payment',
    paymentMethod: 'pix',
    priceEnv: 'STRIPE_PRICE_ID_PIX_ANUAL',
    valor_centavos: 19422,
    dias: 365,
    label: 'PIX Anual (-35%)'
  }
};

export async function billingRoutes(request, path, env, session) {
  const database = env && env.DB;
  if (!database) return json({ error: 'Banco de dados indisponivel' }, 500);

  if (path === '/api/billing/status') {
    if (request.method !== 'GET') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'GET' });
    }
    return obterStatusBilling(env, session);
  }

  if (path === '/api/billing/checkout') {
    if (request.method !== 'POST') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'POST' });
    }
    return criarCheckout(request, env, session);
  }

  if (path === '/api/billing/portal') {
    if (request.method !== 'POST') {
      return json({ error: 'Method Not Allowed' }, 405, { allow: 'POST' });
    }
    return criarPortal(request, env, session);
  }

  return null;
}

async function obterStatusBilling(env, session) {
  const conta = await env.DB.prepare(
    'SELECT plano, pro_ate, stripe_customer_id, stripe_subscription_id FROM contas WHERE id = ?'
  )
    .bind(session.contaId)
    .first();

  const planoEfetivo = await obterPlanoConta(env, session.contaId);
  const temAssinatura = Boolean(conta?.stripe_subscription_id && conta?.plano === 'pro');
  const stripeConfigurado = Boolean(env.STRIPE_SECRET_KEY);

  return json({
    plano: planoEfetivo,
    plano_origem: temAssinatura ? 'assinatura' : planoEfetivo === 'pro' ? 'bonus' : 'free',
    pro_ate: conta?.pro_ate || null,
    tem_assinatura_ativa: temAssinatura,
    pode_abrir_portal: Boolean(stripeConfigurado && conta?.stripe_customer_id),
    stripe_configurado: stripeConfigurado,
    ofertas: {
      cartao_mensal: { valor_centavos: 2490, disponivel: Boolean(stripeConfigurado && env.STRIPE_PRICE_ID) },
      cartao_anual: { valor_centavos: 19422, desconto_pct: 35, disponivel: Boolean(stripeConfigurado && env.STRIPE_PRICE_ID_ANUAL) },
      pix_mensal: { valor_centavos: 2490, dias: 30, disponivel: Boolean(stripeConfigurado && env.STRIPE_PRICE_ID_PIX_MENSAL) },
      pix_anual: { valor_centavos: 19422, dias: 365, desconto_pct: 35, disponivel: Boolean(stripeConfigurado && env.STRIPE_PRICE_ID_PIX_ANUAL) }
    }
  });
}

async function criarCheckout(request, env, session) {
  if (!env.STRIPE_SECRET_KEY) {
    return json(
      { error: 'Pagamentos Stripe ainda nao configurados neste ambiente. Use um cupom ou indique amigos.' },
      503
    );
  }

  const body = await readJson(request);
  const modalidade = typeof body?.modalidade === 'string' ? body.modalidade.trim() : '';
  const oferta = OFERTAS[modalidade];
  if (!oferta) {
    return json({ error: 'Modalidade invalida. Use cartao_mensal, cartao_anual, pix_mensal ou pix_anual.' }, 400);
  }

  const priceId = env[oferta.priceEnv];
  if (!priceId) {
    return json({ error: `Preco Stripe (${oferta.label}) nao configurado no servidor.` }, 503);
  }

  const conta = await env.DB.prepare(
    'SELECT id, nome, stripe_customer_id FROM contas WHERE id = ?'
  )
    .bind(session.contaId)
    .first();

  if (!conta) return json({ error: 'Conta nao encontrada' }, 404);

  const usuario = await env.DB.prepare(
    'SELECT email FROM usuarios WHERE id = ? AND conta_id = ?'
  )
    .bind(session.userId, session.contaId)
    .first();

  let customerId = conta.stripe_customer_id;
  if (!customerId) {
    const custParams = new URLSearchParams({
      name: conta.nome || 'Motorista ManutCar',
      'metadata[conta_id]': session.contaId
    });
    if (usuario?.email) custParams.set('email', usuario.email);

    const customer = await stripeRequest(env.STRIPE_SECRET_KEY, '/customers', custParams);
    if (!customer.ok || !customer.data?.id) {
      return json({ error: 'Nao foi possivel inicializar cliente no Stripe.' }, 502);
    }
    customerId = customer.data.id;
    await env.DB.prepare('UPDATE contas SET stripe_customer_id = ? WHERE id = ?')
      .bind(customerId, session.contaId)
      .run();
  }

  const origin = new URL(request.url).origin;
  const params = new URLSearchParams({
    mode: oferta.mode,
    customer: customerId,
    client_reference_id: session.contaId,
    'payment_method_types[0]': oferta.paymentMethod,
    'line_items[0][price]': priceId,
    'line_items[0][quantity]': '1',
    'metadata[conta_id]': session.contaId,
    'metadata[modalidade]': modalidade,
    success_url: `${origin}/?checkout=sucesso`,
    cancel_url: `${origin}/?checkout=cancelado`
  });

  if (oferta.mode === 'subscription') {
    params.set('subscription_data[metadata][conta_id]', session.contaId);
    params.set('subscription_data[metadata][modalidade]', modalidade);
  }

  const checkout = await stripeRequest(env.STRIPE_SECRET_KEY, '/checkout/sessions', params);
  if (!checkout.ok || !checkout.data?.url) {
    console.error('Erro Stripe checkout:', checkout.data);
    return json({ error: 'Nao foi possivel iniciar o checkout no Stripe.' }, 502);
  }

  return json({ url: checkout.data.url, session_id: checkout.data.id });
}

async function criarPortal(request, env, session) {
  if (!env.STRIPE_SECRET_KEY) {
    return json({ error: 'Stripe nao configurado neste ambiente.' }, 503);
  }

  const conta = await env.DB.prepare('SELECT stripe_customer_id FROM contas WHERE id = ?')
    .bind(session.contaId)
    .first();

  if (!conta?.stripe_customer_id) {
    return json({ error: 'Nenhuma assinatura Stripe vinculada a esta conta.' }, 400);
  }

  const origin = new URL(request.url).origin;
  const params = new URLSearchParams({
    customer: conta.stripe_customer_id,
    return_url: `${origin}/`
  });

  const portal = await stripeRequest(env.STRIPE_SECRET_KEY, '/billing_portal/sessions', params);
  if (!portal.ok || !portal.data?.url) {
    return json({ error: 'Nao foi possivel abrir o portal de assinatura.' }, 502);
  }

  return json({ url: portal.data.url });
}

export async function handleStripeWebhook(request, env) {
  if (request.method !== 'POST') {
    return json({ error: 'Method Not Allowed' }, 405, { allow: 'POST' });
  }
  if (!env?.DB) return json({ error: 'Banco de dados indisponivel' }, 500);
  if (!env.STRIPE_WEBHOOK_SECRET) {
    return json({ error: 'STRIPE_WEBHOOK_SECRET ausente' }, 500);
  }

  const sigHeader = request.headers.get('stripe-signature') || '';
  const rawBody = await request.text();

  const assinaturaValida = await verificarAssinaturaStripe(
    rawBody,
    sigHeader,
    env.STRIPE_WEBHOOK_SECRET
  );
  if (!assinaturaValida) {
    return json({ error: 'Assinatura Stripe invalida' }, 400);
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch (_) {
    return json({ error: 'Payload JSON invalido' }, 400);
  }

  if (!event?.id || !event?.type) {
    return json({ error: 'Evento Stripe incompleto' }, 400);
  }

  // Idempotencia obrigatoria via tabela stripe_events
  const insercao = await env.DB.prepare(
    'INSERT OR IGNORE INTO stripe_events (id, tipo) VALUES (?, ?)'
  )
    .bind(event.id, event.type)
    .run();

  if (!insercao?.meta?.changes) {
    return json({ ok: true, idempotente: true });
  }

  const obj = event.data?.object || {};

  if (
    event.type === 'checkout.session.completed' ||
    event.type === 'checkout.session.async_payment_succeeded'
  ) {
    await processarCheckoutConcluido(env, obj);
  } else if (event.type === 'invoice.paid') {
    await processarFaturaPaga(env, obj);
  } else if (event.type === 'customer.subscription.deleted') {
    await processarAssinaturaCancelada(env, obj);
  }

  return json({ ok: true, event_id: event.id, tipo: event.type });
}

async function processarCheckoutConcluido(env, obj) {
  const contaId = obj.metadata?.conta_id || obj.client_reference_id;
  if (!contaId) return;

  const customerId = typeof obj.customer === 'string' ? obj.customer : null;
  const subscriptionId = typeof obj.subscription === 'string' ? obj.subscription : null;

  if (obj.mode === 'subscription') {
    await env.DB.prepare(
      `UPDATE contas
          SET plano = 'pro',
              stripe_customer_id = COALESCE(?, stripe_customer_id),
              stripe_subscription_id = COALESCE(?, stripe_subscription_id)
        WHERE id = ?`
    )
      .bind(customerId, subscriptionId, contaId)
      .run();
    return;
  }

  if (obj.mode === 'payment' && obj.payment_status === 'paid') {
    const modalidade = obj.metadata?.modalidade || 'pix_mensal';
    const dias = modalidade === 'pix_anual' ? 365 : 30;
    await concederDiasPro(env, contaId, dias);
    if (customerId) {
      await env.DB.prepare(
        'UPDATE contas SET stripe_customer_id = COALESCE(?, stripe_customer_id) WHERE id = ?'
      )
        .bind(customerId, contaId)
        .run();
    }
  }
}

async function processarFaturaPaga(env, obj) {
  const subscriptionId = typeof obj.subscription === 'string' ? obj.subscription : null;
  const customerId = typeof obj.customer === 'string' ? obj.customer : null;
  if (!subscriptionId && !customerId) return;

  if (subscriptionId) {
    await env.DB.prepare(
      "UPDATE contas SET plano = 'pro' WHERE stripe_subscription_id = ?"
    )
      .bind(subscriptionId)
      .run();
  } else if (customerId) {
    await env.DB.prepare(
      "UPDATE contas SET plano = 'pro' WHERE stripe_customer_id = ? AND stripe_subscription_id IS NOT NULL"
    )
      .bind(customerId)
      .run();
  }
}

async function processarAssinaturaCancelada(env, obj) {
  const subscriptionId = typeof obj.id === 'string' ? obj.id : null;
  const customerId = typeof obj.customer === 'string' ? obj.customer : null;
  if (!subscriptionId && !customerId) return;

  if (subscriptionId) {
    await env.DB.prepare(
      "UPDATE contas SET plano = 'free', stripe_subscription_id = NULL WHERE stripe_subscription_id = ?"
    )
      .bind(subscriptionId)
      .run();
  } else if (customerId) {
    await env.DB.prepare(
      "UPDATE contas SET plano = 'free', stripe_subscription_id = NULL WHERE stripe_customer_id = ?"
    )
      .bind(customerId)
      .run();
  }
}

async function stripeRequest(secretKey, endpoint, formParams) {
  const resp = await fetch(`${STRIPE_API}${endpoint}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: formParams.toString()
  });
  const data = await resp.json().catch(() => ({}));
  return { ok: resp.ok, status: resp.status, data };
}

export async function verificarAssinaturaStripe(rawBody, sigHeader, secret) {
  if (!sigHeader || !secret) return false;

  const partes = sigHeader.split(',').map((s) => s.trim());
  let timestamp = 0;
  const assinaturasV1 = [];

  for (const parte of partes) {
    const idx = parte.indexOf('=');
    if (idx <= 0) continue;
    const chave = parte.slice(0, idx);
    const valor = parte.slice(idx + 1);
    if (chave === 't') timestamp = Number(valor);
    if (chave === 'v1' && valor) assinaturasV1.push(valor.toLowerCase());
  }

  if (!Number.isFinite(timestamp) || timestamp <= 0 || assinaturasV1.length === 0) {
    return false;
  }

  const agoraSec = Math.floor(Date.now() / 1000);
  if (Math.abs(agoraSec - timestamp) > WEBHOOK_TOLERANCE_SEC) {
    return false;
  }

  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signed = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(`${timestamp}.${rawBody}`)
  );

  const esperadoHex = Array.from(new Uint8Array(signed))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return assinaturasV1.some((sig) => timingSafeEqualStr(sig, esperadoHex));
}

function timingSafeEqualStr(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
