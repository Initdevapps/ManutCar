// Cartão Digital do Motorista/Entregador, Temas Free, Slug Cooldown e OG Dinâmico — ManutCar

export const TEMAS_PADRAO = ['motorista', 'entregas'];

export const OG_TEMAS_ARQUIVO = {
  motorista: '/icons/og-motorista.jpg',
  entregas: '/icons/og-entregas.jpg',
};

export const CORES_TEMA = [
  '#3b82f6', '#14b8a6', '#22c55e', '#f59e0b',
  '#f97316', '#a855f7', '#ec4899', '#ef4444',
];

export const SLUGS_RESERVADOS = new Set([
  'www', 'admin', 'admin-portal', 'api', 'app', 'mail', 'smtp', 'imap', 'pop',
  'ftp', 'sftp', 'ssh', 'cdn', 'static', 'assets', 'media', 'img', 'images',
  'auth', 'login', 'logout', 'cadastro', 'conta', 'billing', 'stripe', 'webhook',
  'webhooks', 'status', 'health', 'docs', 'doc', 'blog', 'site', 'web', 'suporte',
  'support', 'ajuda', 'help', 'contato', 'comercial', 'vendas', 'financeiro',
  'sistema', 'painel', 'dashboard', 'portal', 'dev', 'staging', 'stage', 'test',
  'teste', 'homolog', 'beta', 'alpha', 'demo', 'sandbox', 'initdev', 'initdevbr',
  'cartao', 'veiculos', 'abastecer', 'ganhos', 'fipe', 'tco',
  'cadeiraecaixa', 'cadeira-e-caixa',
  'balcaoerota', 'balcao-e-rota',
  'costuraeprazo', 'costura-e-prazo',
  'fornoefila', 'forno-e-fila',
  'manutcar', 'manut-car',
  'orcaefecha', 'orca-e-fecha',
  'turnoefolga', 'turno-e-folga',
  'vidroeferro', 'vidro-e-ferro',
]);

export const SLUG_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export const CONTA_CARTAO_COLS = `id, nome, plano, pro_ate, slug_publico, slug_alterado_em, whatsapp_loja,
  tema_padrao, cor_tema, logo_data, capa_data, bio, instagram, endereco, maps_url, horario_funcionamento`;

export function isProRow(row) {
  if (!row) return false;
  if (row.plano === 'pro') return true;
  return Boolean(row.pro_ate && row.pro_ate > new Date().toISOString());
}

export function normalizarTemaPadrao(raw) {
  const s = String(raw || '').trim().toLowerCase();
  return TEMAS_PADRAO.includes(s) ? s : 'motorista';
}

export function sanitizeSlugInput(str) {
  return String(str || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

export function validarSlugComRegras(raw) {
  const bruto = String(raw || '').trim();
  if (!bruto) return { ok: true, slug: null };
  const sl = sanitizeSlugInput(bruto);
  if (!/^[a-z0-9-]{3,40}$/.test(sl)) return { ok: false, motivo: 'formato', erro: 'Use de 3 a 40 caracteres (letras, números e hífen).' };
  if (SLUGS_RESERVADOS.has(sl)) return { ok: false, motivo: 'reservado', erro: 'Este endereço é reservado pelo sistema.' };
  return { ok: true, slug: sl };
}

export function calcularProximaAlteracaoSlug(conta) {
  if (!conta || !conta.slug_publico || !conta.slug_alterado_em) return null;
  const ts = Date.parse(conta.slug_alterado_em);
  if (Number.isNaN(ts)) return null;
  const liberaEm = ts + SLUG_COOLDOWN_MS;
  return liberaEm > Date.now() ? new Date(liberaEm).toISOString() : null;
}

export function formatarDataSPCurta(iso) {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).format(new Date(iso));
  } catch { return iso; }
}

export function normalizarInstagram(raw) {
  const s = String(raw || '').trim().replace(/^@+/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/.*$/, '');
  if (!s) return null;
  if (!/^[a-zA-Z0-9._]{1,30}$/.test(s)) return undefined;
  return s;
}

export function normalizarMapsUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (s.length > 300 || !/^https:\/\/.+/i.test(s)) return undefined;
  return s;
}

export function validarImagemBase64(dataUrl, maxChars, apenasJpeg = false) {
  if (typeof dataUrl !== 'string' || dataUrl.length > maxChars) return null;
  const rx = apenasJpeg ? /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/ : /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/;
  const m = rx.exec(dataUrl);
  if (!m) return null;
  const tipo = apenasJpeg ? 'jpeg' : m[1];
  const b64 = apenasJpeg ? m[1] : m[2];
  try {
    const bin = atob(b64.slice(0, 24));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    if (tipo === 'jpeg' && (bytes.length < 3 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff)) return null;
    if (tipo === 'png' && (bytes.length < 8 || bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47)) return null;
    if (tipo === 'webp' && (bytes.length < 12 || bytes[0] !== 0x52 || bytes[1] !== 0x49 || bytes[2] !== 0x46 || bytes[3] !== 0x46 || bytes[8] !== 0x57 || bytes[9] !== 0x45 || bytes[10] !== 0x42 || bytes[11] !== 0x50)) return null;
    return { tipo, b64, dataUrl };
  } catch { return null; }
}

export function sanitizeContaCartao(row) {
  const pro = isProRow(row);
  const tema = normalizarTemaPadrao(row.tema_padrao);
  return {
    id: row.id, nome: row.nome, plano: pro ? 'pro' : 'free', pro_ate: row.pro_ate || null, is_pro: pro,
    slug_publico: row.slug_publico || '', whatsapp_loja: row.whatsapp_loja || '',
    tema_padrao: tema, imagem_padrao: OG_TEMAS_ARQUIVO[tema],
    cor_tema: pro ? (row.cor_tema || null) : null, logo_data: pro ? (row.logo_data || null) : null, capa_data: pro ? (row.capa_data || null) : null,
    bio: row.bio || '', instagram: row.instagram || '', endereco: row.endereco || '',
    maps_url: row.maps_url || '', horario_funcionamento: row.horario_funcionamento || '',
    slug_alterado_em: row.slug_alterado_em || null, slug_proxima_alteracao_em: calcularProximaAlteracaoSlug(row),
  };
}

export async function limparSlugsExpirados(env) {
  await env.DB.prepare(
    `UPDATE contas
     SET slug_publico = NULL, slug_alterado_em = NULL
     WHERE slug_publico IS NOT NULL
       AND plano != 'pro'
       AND (pro_ate IS NULL OR pro_ate < strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-30 days'))
       AND (slug_alterado_em IS NULL OR slug_alterado_em < strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-30 days'))
       AND NOT EXISTS (
         SELECT 1 FROM abastecimentos a
         WHERE a.conta_id = contas.id AND a.criado_em >= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-30 days')
       )`
  ).run();
}

export async function buscarContaPorSlug(env, slug) {
  const sl = String(slug || '').trim().toLowerCase();
  if (!sl) return null;
  const row = await env.DB.prepare(`SELECT ${CONTA_CARTAO_COLS} FROM contas WHERE slug_publico = ? LIMIT 1`).bind(sl).first();
  if (!row) return null;
  return { conta: row, proAtivo: isProRow(row) };
}

export async function servirOgImagePublica(request, env, url) {
  const slug = url.searchParams.get('slug') || url.searchParams.get('loja') || '';
  const encontrado = slug ? await buscarContaPorSlug(env, slug) : null;
  if (encontrado && encontrado.proAtivo && encontrado.conta.capa_data) {
    const val = validarImagemBase64(encontrado.conta.capa_data, 70000, true);
    if (val) {
      const bin = atob(val.b64);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      return new Response(request.method === 'HEAD' ? null : bytes, {
        status: 200,
        headers: { 'Content-Type': 'image/jpeg', 'Content-Length': String(bytes.length), 'Cache-Control': 'public, max-age=3600' },
      });
    }
  }
  const tema = encontrado ? normalizarTemaPadrao(encontrado.conta.tema_padrao) : 'motorista';
  const arquivo = OG_TEMAS_ARQUIVO[tema] || OG_TEMAS_ARQUIVO.motorista;
  const assetResp = await env.ASSETS.fetch(new Request(new URL(arquivo, url.origin), { method: 'GET' }));
  const h = new Headers(assetResp.headers);
  h.set('Content-Type', 'image/jpeg');
  h.set('Cache-Control', 'public, max-age=3600');
  return new Response(request.method === 'HEAD' ? null : assetResp.body, { status: assetResp.status, headers: h });
}

export async function renderizarPaginaCartao(request, env, url, slugOverride = null) {
  const resp = await env.ASSETS.fetch(new Request(new URL('/cartao', url.origin), { method: 'GET' }));
  if (!resp.ok) return resp;

  const slug = (slugOverride || url.searchParams.get('slug') || '').trim().toLowerCase();
  let titulo = 'Motorista Particular & Entregas • Cartão Digital';
  let descricao = 'Agende sua viagem, aeroporto ou entrega rápida direto no WhatsApp.';
  let ogImg = `${url.origin}/icons/og-motorista.jpg?v=1`;
  let ogW = '1200';
  let ogH = '630';

  if (slug) {
    const encontrado = await buscarContaPorSlug(env, slug);
    if (encontrado) {
      const { conta: c, proAtivo } = encontrado;
      const tema = normalizarTemaPadrao(c.tema_padrao);
      const temCapaPro = Boolean(proAtivo && c.capa_data);
      const ver = temCapaPro ? `p${c.capa_data.length}` : `f_${tema}`;
      titulo = `${c.nome} • ${tema === 'entregas' ? 'Entregas & Fretes' : 'Motorista Particular'}`;
      descricao = (proAtivo && c.bio) ? c.bio : `Corridas particulares, viagens e atendimento direto no WhatsApp com ${c.nome}.`;
      ogImg = `${url.origin}/api/publico/og-image?slug=${encodeURIComponent(c.slug_publico)}&v=${encodeURIComponent(ver)}`;
      ogW = temCapaPro ? '800' : '1200';
      ogH = temCapaPro ? '420' : '630';
    }
  }

  const ogUrl = url.origin + url.pathname;
  const rewritten = new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(titulo); } })
    .on('meta[property="og:title"]', { element(el) { el.setAttribute('content', titulo); } })
    .on('meta[property="og:description"]', { element(el) { el.setAttribute('content', descricao); } })
    .on('meta[property="og:url"]', { element(el) { el.setAttribute('content', ogUrl); } })
    .on('meta[property="og:image"]', { element(el) { el.setAttribute('content', ogImg); } })
    .on('meta[property="og:image:secure_url"]', { element(el) { el.setAttribute('content', ogImg); } })
    .on('meta[property="og:image:width"]', { element(el) { el.setAttribute('content', ogW); } })
    .on('meta[property="og:image:height"]', { element(el) { el.setAttribute('content', ogH); } })
    .on('meta[name="twitter:title"]', { element(el) { el.setAttribute('content', titulo); } })
    .on('meta[name="twitter:description"]', { element(el) { el.setAttribute('content', descricao); } })
    .on('meta[name="twitter:image"]', { element(el) { el.setAttribute('content', ogImg); } })
    .transform(resp);

  const h = new Headers(rewritten.headers);
  h.set('Content-Type', 'text/html; charset=utf-8');
  return new Response(request.method === 'HEAD' ? null : rewritten.body, { status: rewritten.status, headers: h });
}

export async function handlePublicoCartao(request, env, path, json) {
  if (path === '/api/publico/og-image' && (request.method === 'GET' || request.method === 'HEAD')) {
    return servirOgImagePublica(request, env, new URL(request.url));
  }
  const m = path.match(/^\/api\/publico\/cartao\/([^/]+)$/);
  if (m && request.method === 'GET') {
    const encontrado = await buscarContaPorSlug(env, decodeURIComponent(m[1]));
    if (!encontrado) return json({ error: 'Cartão não encontrado.' }, 404);
    const { conta, proAtivo } = encontrado;
    const tema = normalizarTemaPadrao(conta.tema_padrao);
    let veiculos = [];
    try {
      const res = await env.DB.prepare(
        'SELECT marca, modelo, ano FROM veiculos WHERE conta_id = ? AND ativo = 1 ORDER BY criado_em DESC LIMIT 5'
      ).bind(conta.id).all();
      veiculos = res.results || [];
    } catch {}
    return json({
      motorista: {
        nome: conta.nome, slug_publico: conta.slug_publico, plano: proAtivo ? 'pro' : 'free',
        whatsapp_loja: conta.whatsapp_loja || '', tema_padrao: tema, imagem_padrao: OG_TEMAS_ARQUIVO[tema],
        horario_funcionamento: conta.horario_funcionamento || '',
        cor_tema: proAtivo ? (conta.cor_tema || null) : null, logo_data: proAtivo ? (conta.logo_data || null) : null,
        capa_data: proAtivo ? (conta.capa_data || null) : null, bio: proAtivo ? (conta.bio || null) : null,
        instagram: proAtivo ? (conta.instagram || null) : null, endereco: proAtivo ? (conta.endereco || null) : null,
        maps_url: proAtivo ? (conta.maps_url || null) : null,
      },
      veiculos,
      exibir_selo_free: !proAtivo,
    });
  }
  return null;
}

export async function handleContaCartaoRoutes(request, env, path, session, json) {
  if (session.papel !== 'admin') return json({ error: 'Acesso restrito ao administrador.' }, 403);
  const url = new URL(request.url);
  if (path === '/api/auth/slug-disponivel' && request.method === 'GET') {
    const check = validarSlugComRegras(url.searchParams.get('slug') || '');
    if (!check.ok) return json({ disponivel: false, mensagem: check.erro });
    if (!check.slug) return json({ disponivel: false, mensagem: 'Digite o endereço desejado.' });
    const dup = await env.DB.prepare('SELECT id FROM contas WHERE slug_publico = ? AND id != ?').bind(check.slug, session.contaId).first();
    if (dup) return json({ disponivel: false, mensagem: 'Este endereço já está em uso.' });
    return json({ disponivel: true, slug: check.slug, url: `${url.origin}/c/${check.slug}`, mensagem: 'Endereço disponível!' });
  }
  if (path === '/api/auth/conta' && request.method === 'PATCH') {
    let body;
    try { body = await request.json(); } catch { return json({ error: 'JSON inválido.' }, 400); }
    const atual = await env.DB.prepare(`SELECT ${CONTA_CARTAO_COLS} FROM contas WHERE id = ?`).bind(session.contaId).first();
    if (!atual) return json({ error: 'Conta não encontrada.' }, 404);
    const proAtivo = isProRow(atual);
    const nome = body.nome !== undefined ? String(body.nome || '').trim().slice(0, 100) : atual.nome;
    const temaPadrao = body.tema_padrao !== undefined ? normalizarTemaPadrao(body.tema_padrao) : normalizarTemaPadrao(atual.tema_padrao);
    const whatsapp = body.whatsapp_loja !== undefined ? (String(body.whatsapp_loja || '').replace(/\D/g, '').slice(0, 15) || null) : (atual.whatsapp_loja || null);
    const horario = body.horario_funcionamento !== undefined ? (String(body.horario_funcionamento || '').trim().slice(0, 120) || null) : (atual.horario_funcionamento || null);
    let corTema = atual.cor_tema || null, logoData = atual.logo_data || null, capaData = atual.capa_data || null;
    let bio = atual.bio || null, instagram = atual.instagram || null, endereco = atual.endereco || null, mapsUrl = atual.maps_url || null;

    if (proAtivo) {
      if (body.cor_tema !== undefined) corTema = CORES_TEMA.includes(body.cor_tema) ? body.cor_tema : null;
      if (body.bio !== undefined) bio = String(body.bio || '').trim().slice(0, 200) || null;
      if (body.endereco !== undefined) endereco = String(body.endereco || '').trim().slice(0, 180) || null;
      if (body.instagram !== undefined) {
        const ig = normalizarInstagram(body.instagram);
        if (ig === undefined) return json({ error: 'Instagram inválido.' }, 400);
        instagram = ig;
      }
      if (body.maps_url !== undefined) {
        const mu = normalizarMapsUrl(body.maps_url);
        if (mu === undefined) return json({ error: 'Link do Maps deve começar com https://' }, 400);
        mapsUrl = mu;
      }
      if (body.logo_data !== undefined) {
        if (!body.logo_data) logoData = null;
        else { const v = validarImagemBase64(body.logo_data, 34000, false); if (!v) return json({ error: 'Logo inválida (até 32 KB).' }, 400); logoData = v.dataUrl; }
      }
      if (body.capa_data !== undefined) {
        if (!body.capa_data) capaData = null;
        else { const v = validarImagemBase64(body.capa_data, 70000, true); if (!v) return json({ error: 'Capa inválida (JPEG até 68 KB).' }, 400); capaData = v.dataUrl; }
      }
    }
    let slug = atual.slug_publico || null, slugAlteradoEm = atual.slug_alterado_em || null;
    if (body.slug_publico !== undefined) {
      const check = validarSlugComRegras(body.slug_publico);
      if (!check.ok) return json({ error: check.erro }, 400);
      if (check.slug !== slug) {
        const prox = calcularProximaAlteracaoSlug(atual);
        if (prox) return json({ error: `Endereço bloqueado por 7 dias até ${formatarDataSPCurta(prox)}.` }, 429);
        if (check.slug) {
          const dup = await env.DB.prepare('SELECT id FROM contas WHERE slug_publico = ? AND id != ?').bind(check.slug, session.contaId).first();
          if (dup) return json({ error: 'Este endereço já está em uso.' }, 409);
          slugAlteradoEm = new Date().toISOString();
        } else { slugAlteradoEm = null; }
      }
      slug = check.slug;
    }
    await env.DB.prepare(
      `UPDATE contas SET nome = ?, slug_publico = ?, slug_alterado_em = ?, whatsapp_loja = ?,
       tema_padrao = ?, cor_tema = ?, logo_data = ?, capa_data = ?, bio = ?, instagram = ?,
       endereco = ?, maps_url = ?, horario_funcionamento = ? WHERE id = ?`
    ).bind(nome, slug, slugAlteradoEm, whatsapp, temaPadrao, corTema, logoData, capaData, bio, instagram, endereco, mapsUrl, horario, session.contaId).run();
    const atualizado = await env.DB.prepare(`SELECT ${CONTA_CARTAO_COLS} FROM contas WHERE id = ?`).bind(session.contaId).first();
    return json({ conta: sanitizeContaCartao(atualizado) });
  }
  return null;
}
