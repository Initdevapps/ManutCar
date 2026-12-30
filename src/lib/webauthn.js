// WebAuthn / Passkey (Digital, Face ID, Windows Hello) — ManutCar (zero dependências)

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const CHALLENGE_TTL_MS = 5 * 60 * 1000;

function b64urlEncode(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = '';
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(str) {
  const norm = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(norm + '='.repeat((4 - (norm.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function equalBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
function derToRawEcdsa(der) {
  if (der[0] !== 0x30) throw new Error('Assinatura DER inválida.');
  let offset = 2;
  if (der[1] & 0x80) offset = 2 + (der[1] & 0x7f);
  if (der[offset] !== 0x02) throw new Error('Componente r inválida.');
  const rLen = der[offset + 1];
  const rBytes = der.slice(offset + 2, offset + 2 + rLen);
  offset += 2 + rLen;
  if (der[offset] !== 0x02) throw new Error('Componente s inválida.');
  const sLen = der[offset + 1];
  const sBytes = der.slice(offset + 2, offset + 2 + sLen);
  const out = new Uint8Array(64);
  const rTrim = rBytes.length > 32 ? rBytes.slice(rBytes.length - 32) : rBytes;
  const sTrim = sBytes.length > 32 ? sBytes.slice(sBytes.length - 32) : sBytes;
  out.set(rTrim, 32 - rTrim.length);
  out.set(sTrim, 64 - sTrim.length);
  return out;
}
async function importPublicKey(spkiB64, alg) {
  const spki = b64urlDecode(spkiB64);
  if (alg === -7) return crypto.subtle.importKey('spki', spki, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  if (alg === -257) return crypto.subtle.importKey('spki', spki, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  throw new Error('Algoritmo de Passkey não suportado.');
}
async function criarChallenge(db, tipo, usuarioId = null) {
  const raw = new Uint8Array(32); crypto.getRandomValues(raw);
  const challenge = b64urlEncode(raw);
  const agora = new Date().toISOString();
  const expira = new Date(Date.now() + CHALLENGE_TTL_MS).toISOString();
  await db.prepare('DELETE FROM webauthn_challenges WHERE expira_em < ?').bind(agora).run();
  await db.prepare('INSERT INTO webauthn_challenges (challenge, tipo, usuario_id, expira_em) VALUES (?, ?, ?, ?)').bind(challenge, tipo, usuarioId, expira).run();
  return challenge;
}
async function consumirChallenge(db, challenge, tipo, usuarioId = null) {
  if (!challenge) return false;
  const agora = new Date().toISOString();
  const res = usuarioId
    ? await db.prepare('DELETE FROM webauthn_challenges WHERE challenge = ? AND tipo = ? AND usuario_id = ? AND expira_em >= ?').bind(challenge, tipo, usuarioId, agora).run()
    : await db.prepare('DELETE FROM webauthn_challenges WHERE challenge = ? AND tipo = ? AND expira_em >= ?').bind(challenge, tipo, agora).run();
  return Number(res?.meta?.changes || 0) === 1;
}
async function validarAuthDataRp(authData, rpId, exigirUv = false) {
  if (authData.length < 37) throw new Error('authenticatorData inválido.');
  const expectedRpHash = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(rpId)));
  if (!equalBytes(authData.slice(0, 32), expectedRpHash)) throw new Error('RP ID incompatível.');
  const flags = authData[32];
  if ((flags & 0x01) === 0) throw new Error('Presença do usuário não confirmada.');
  if (exigirUv && (flags & 0x04) === 0) throw new Error('Verificação biométrica não confirmada.');
  return new DataView(authData.buffer, authData.byteOffset, authData.byteLength).getUint32(33, false);
}

export async function handlePasskeyRoutes(request, env, path, deps) {
  const { json, autenticar, signToken, appNome } = deps;
  const url = new URL(request.url);
  try {
    if (path === '/api/auth/passkey/login/options' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const email = String(body?.email || '').trim().toLowerCase();
      let allowCredentials = [];
      if (email) {
        const rows = await env.DB.prepare(
          `SELECT p.credential_id FROM usuario_passkeys p INNER JOIN usuarios u ON u.id = p.usuario_id WHERE LOWER(u.email) = ?`
        ).bind(email).all();
        allowCredentials = (rows.results || []).map((r) => ({ id: r.credential_id, type: 'public-key' }));
      }
      const challenge = await criarChallenge(env.DB, 'login', null);
      return json({ available: true, challenge, rpId: url.hostname, timeout: 60000, userVerification: 'required', allowCredentials });
    }
    if (path === '/api/auth/passkey/login/verify' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      if (!body) return json({ error: 'JSON inválido.' }, 400);
      const credId = String(body?.credentialId || '').trim();
      const passkey = await env.DB.prepare('SELECT credential_id, usuario_id, conta_id, public_key_spki, alg, sign_count FROM usuario_passkeys WHERE credential_id = ?').bind(credId).first();
      if (!passkey) return json({ error: 'Biometria não reconhecida neste app.' }, 401);
      const clientDataBytes = b64urlDecode(body?.clientDataJSON);
      const clientData = JSON.parse(decoder.decode(clientDataBytes));
      if (clientData.type !== 'webauthn.get' || clientData.origin !== url.origin) throw new Error('Validação WebAuthn inválida.');
      if (!(await consumirChallenge(env.DB, clientData.challenge, 'login', null))) throw new Error('Challenge expirado.');
      const authData = b64urlDecode(body?.authenticatorData);
      const newCount = await validarAuthDataRp(authData, url.hostname, true);
      if (passkey.sign_count > 0 && newCount > 0 && newCount <= passkey.sign_count) throw new Error('Contador inválido.');
      const clientHash = new Uint8Array(await crypto.subtle.digest('SHA-256', clientDataBytes));
      const signedData = new Uint8Array(authData.length + clientHash.length);
      signedData.set(authData, 0); signedData.set(clientHash, authData.length);
      const key = await importPublicKey(passkey.public_key_spki, passkey.alg);
      const sigBytes = b64urlDecode(body?.signature);
      const valido = passkey.alg === -7
        ? await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, derToRawEcdsa(sigBytes), signedData)
        : await crypto.subtle.verify({ name: 'RSASSA-PKCS1-v1_5' }, key, sigBytes, signedData);
      if (!valido) return json({ error: 'Assinatura biométrica inválida.' }, 401);
      await env.DB.prepare('UPDATE usuario_passkeys SET sign_count = ?, ultimo_uso_em = ? WHERE credential_id = ?').bind(newCount, new Date().toISOString(), credId).run();
      const usuario = await env.DB.prepare(
        `SELECT u.id, u.conta_id, u.email, u.papel, c.nome AS conta_nome FROM usuarios u INNER JOIN contas c ON c.id = u.conta_id WHERE u.id = ? AND u.conta_id = ?`
      ).bind(passkey.usuario_id, passkey.conta_id).first();
      if (!usuario) return json({ error: 'Usuário não encontrado.' }, 401);
      const token = await signToken({ conta_id: usuario.conta_id, user_id: usuario.id, papel: usuario.papel, email: usuario.email }, env.JWT_SECRET);
      return json({ token, conta: { id: usuario.conta_id, nome: usuario.conta_nome }, usuario: { id: usuario.id, email: usuario.email, papel: usuario.papel } });
    }

    const session = await autenticar(request, env);
    if (session instanceof Response) return session;

    if (path === '/api/auth/passkey/list' && request.method === 'GET') {
      const rows = await env.DB.prepare('SELECT credential_id, apelido, criado_em, ultimo_uso_em FROM usuario_passkeys WHERE usuario_id = ? AND conta_id = ? ORDER BY criado_em DESC').bind(session.userId, session.contaId).all();
      return json({ passkeys: rows.results || [] });
    }
    if (path === '/api/auth/passkey/register/options' && request.method === 'POST') {
      const u = await env.DB.prepare('SELECT id, email FROM usuarios WHERE id = ? AND conta_id = ?').bind(session.userId, session.contaId).first();
      if (!u) return json({ error: 'Usuário não encontrado.' }, 401);
      const challenge = await criarChallenge(env.DB, 'register', u.id);
      const existentes = await env.DB.prepare('SELECT credential_id FROM usuario_passkeys WHERE usuario_id = ?').bind(u.id).all();
      return json({
        challenge, rp: { id: url.hostname, name: appNome },
        user: { id: b64urlEncode(encoder.encode(u.id)), name: u.email, displayName: u.email },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        timeout: 60000, authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
        excludeCredentials: (existentes.results || []).map((r) => ({ id: r.credential_id, type: 'public-key' })),
      });
    }
    if (path === '/api/auth/passkey/register/verify' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      if (!body) return json({ error: 'JSON inválido.' }, 400);
      const clientDataBytes = b64urlDecode(body?.clientDataJSON);
      const clientData = JSON.parse(decoder.decode(clientDataBytes));
      if (clientData.type !== 'webauthn.create' || clientData.origin !== url.origin) throw new Error('Validação WebAuthn inválida.');
      if (!(await consumirChallenge(env.DB, clientData.challenge, 'register', session.userId))) throw new Error('Challenge expirado.');
      const credId = String(body?.credentialId || '').trim(), pubKeySpki = String(body?.publicKeySpki || '').trim(), alg = Number(body?.alg || -7);
      if (!credId || !pubKeySpki) throw new Error('Dados incompletos.');
      const authData = b64urlDecode(body?.authenticatorData);
      const signCount = await validarAuthDataRp(authData, url.hostname, false);
      await importPublicKey(pubKeySpki, alg);
      const apelido = String(body?.apelido || 'Dispositivo').trim().slice(0, 60) || 'Dispositivo';
      await env.DB.prepare(
        `INSERT INTO usuario_passkeys (credential_id, usuario_id, conta_id, public_key_spki, alg, sign_count, apelido, criado_em, ultimo_uso_em)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL) ON CONFLICT(credential_id) DO UPDATE SET apelido = excluded.apelido`
      ).bind(credId, session.userId, session.contaId, pubKeySpki, alg, signCount, apelido, new Date().toISOString()).run();
      return json({ ok: true, credential_id: credId, apelido }, 201);
    }
    const delMatch = path.match(/^\/api\/auth\/passkey\/([^/]+)$/);
    if (delMatch && request.method === 'DELETE') {
      const res = await env.DB.prepare('DELETE FROM usuario_passkeys WHERE credential_id = ? AND usuario_id = ? AND conta_id = ?')
        .bind(decodeURIComponent(delMatch[1]), session.userId, session.contaId).run();
      return json({ deleted: Number(res?.meta?.changes || 0) > 0 });
    }
    return json({ error: 'Rota de biometria não encontrada.' }, 404);
  } catch (e) { return json({ error: e?.message || 'Falha na autenticação biométrica.' }, 400); }
}
