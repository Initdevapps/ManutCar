// Proxy leve para consulta FIPE (BrasilAPI por codigo + cascata Marca/Modelo/Ano)
// com cache de borda Cloudflare (24h) e conversao segura para fipe_centavos (INTEGER).

import { json } from '../lib/http.js';

const TIPOS_VALIDOS = new Set(['carros', 'motos', 'caminhoes']);
const BRASILAPI_BASE = 'https://brasilapi.com.br/api/fipe';
const PARALLELUM_BASE = 'https://parallelum.com.br/fipe/api/v1';

export async function fipeRoutes(request, path) {
  if (request.method !== 'GET') {
    return json({ error: 'Method Not Allowed' }, 405, { allow: 'GET' });
  }

  const url = new URL(request.url);
  const tipoRaw = (url.searchParams.get('tipo') || 'carros').toLowerCase();
  const tipo = TIPOS_VALIDOS.has(tipoRaw) ? tipoRaw : 'carros';

  if (path === '/api/fipe/preco') {
    const codigo = (url.searchParams.get('codigo') || '').trim().replace(/[^0-9-]/g, '');
    if (!codigo || codigo.length < 6) {
      return json({ error: 'Informe um codigo FIPE valido (ex.: 001004-9)' }, 400);
    }
    return consultarPorCodigoBrasilApi(codigo);
  }

  if (path === '/api/fipe/marcas') {
    return consultarMarcas(tipo);
  }

  if (path === '/api/fipe/modelos') {
    const marca = (url.searchParams.get('marca') || '').trim().replace(/[^0-9]/g, '');
    if (!marca) return json({ error: 'Parametro marca e obrigatorio' }, 400);
    return consultarModelos(tipo, marca);
  }

  if (path === '/api/fipe/anos') {
    const marca = (url.searchParams.get('marca') || '').trim().replace(/[^0-9]/g, '');
    const modelo = (url.searchParams.get('modelo') || '').trim().replace(/[^0-9]/g, '');
    if (!marca || !modelo) return json({ error: 'Parametros marca e modelo sao obrigatorios' }, 400);
    return consultarAnos(tipo, marca, modelo);
  }

  if (path === '/api/fipe/valor') {
    const marca = (url.searchParams.get('marca') || '').trim().replace(/[^0-9]/g, '');
    const modelo = (url.searchParams.get('modelo') || '').trim().replace(/[^0-9]/g, '');
    const ano = (url.searchParams.get('ano') || '').trim().replace(/[^0-9-]/g, '');
    if (!marca || !modelo || !ano) {
      return json({ error: 'Parametros marca, modelo e ano sao obrigatorios' }, 400);
    }
    return consultarValorCascata(tipo, marca, modelo, ano);
  }

  return null;
}

async function fetchJsonCached(targetUrl) {
  const resp = await fetch(targetUrl, {
    headers: { Accept: 'application/json', 'User-Agent': 'ManutCar-PWA/2.0' },
    signal: AbortSignal.timeout(8000),
    cf: { cacheTtl: 86400, cacheEverything: true }
  });
  if (!resp.ok) {
    const err = new Error(`FIPE upstream HTTP ${resp.status}`);
    err.status = resp.status;
    throw err;
  }
  return resp.json();
}

function parseValorFipeCentavos(str) {
  if (!str) return 0;
  const limpo = String(str).replace(/[^\d,]/g, '').replace(',', '.');
  const num = parseFloat(limpo);
  return Number.isNaN(num) ? 0 : Math.round(num * 100);
}

async function consultarPorCodigoBrasilApi(codigo) {
  try {
    const data = await fetchJsonCached(`${BRASILAPI_BASE}/preco/v1/${encodeURIComponent(codigo)}`);
    const lista = Array.isArray(data) ? data : [data];
    if (!lista.length || !lista[0]?.valor) {
      return json({ error: 'Codigo FIPE nao encontrado' }, 404);
    }

    const resultados = lista.map((item) => ({
      codigo_fipe: item.codigoFipe || codigo,
      marca: item.marca || '',
      modelo: item.modelo || '',
      ano: Number(item.anoModelo) || null,
      combustivel: item.combustivel || '',
      mes_referencia: (item.mesReferencia || '').trim(),
      valor_formatado: item.valor,
      fipe_centavos: parseValorFipeCentavos(item.valor),
      fipe_fonte: 'brasilapi'
    }));

    return json({ resultados, fonte: 'brasilapi' });
  } catch (err) {
    if (err.status === 404) return json({ error: 'Codigo FIPE nao encontrado na BrasilAPI' }, 404);
    return json({ error: 'Falha ao consultar tabela FIPE no momento. Tente novamente.' }, 502);
  }
}

async function consultarMarcas(tipo) {
  try {
    const data = await fetchJsonCached(`${PARALLELUM_BASE}/${tipo}/marcas`);
    const marcas = (Array.isArray(data) ? data : []).map((m) => ({
      codigo: String(m.codigo),
      nome: m.nome
    }));
    return json({ marcas });
  } catch (_) {
    try {
      const data = await fetchJsonCached(`${BRASILAPI_BASE}/marcas/v1/${tipo}`);
      const marcas = (Array.isArray(data) ? data : []).map((m) => ({
        codigo: String(m.valor),
        nome: m.nome
      }));
      return json({ marcas });
    } catch (err) {
      return json({ error: 'Nao foi possivel carregar marcas FIPE agora.' }, 502);
    }
  }
}

async function consultarModelos(tipo, marca) {
  try {
    const data = await fetchJsonCached(`${PARALLELUM_BASE}/${tipo}/marcas/${marca}/modelos`);
    const modelos = (Array.isArray(data?.modelos) ? data.modelos : []).map((m) => ({
      codigo: String(m.codigo),
      nome: m.nome
    }));
    return json({ modelos });
  } catch (_) {
    return json({ error: 'Nao foi possivel carregar modelos FIPE agora.' }, 502);
  }
}

async function consultarAnos(tipo, marca, modelo) {
  try {
    const data = await fetchJsonCached(
      `${PARALLELUM_BASE}/${tipo}/marcas/${marca}/modelos/${modelo}/anos`
    );
    const anos = (Array.isArray(data) ? data : []).map((a) => ({
      codigo: String(a.codigo),
      nome: a.nome
    }));
    return json({ anos });
  } catch (_) {
    return json({ error: 'Nao foi possivel carregar anos FIPE agora.' }, 502);
  }
}

async function consultarValorCascata(tipo, marca, modelo, ano) {
  try {
    const item = await fetchJsonCached(
      `${PARALLELUM_BASE}/${tipo}/marcas/${marca}/modelos/${modelo}/anos/${encodeURIComponent(ano)}`
    );
    return json({
      resultado: {
        codigo_fipe: item.CodigoFipe || '',
        marca: item.Marca || '',
        modelo: item.Modelo || '',
        ano: Number(item.AnoModelo) || null,
        combustivel: item.Combustivel || '',
        mes_referencia: (item.MesReferencia || '').trim(),
        valor_formatado: item.Valor || '',
        fipe_centavos: parseValorFipeCentavos(item.Valor),
        fipe_fonte: 'brasilapi'
      }
    });
  } catch (_) {
    return json({ error: 'Nao foi possivel consultar o valor FIPE agora.' }, 502);
  }
}
