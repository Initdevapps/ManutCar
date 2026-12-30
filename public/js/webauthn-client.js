// Módulo Alpine.js — Login com Digital / Face ID (WebAuthn Passkeys) — ManutCar
(function (global) {
  function b64urlToBuf(str) {
    const norm = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(norm + '='.repeat((4 - (norm.length % 4)) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }
  function bufToB64url(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  const suportado = Boolean(global.PublicKeyCredential && navigator.credentials);
  global.PasskeyModule = {
    biometriaSuportada: suportado,
    biometriaOcupada: false,
    passkeysLista: [],
    async carregarPasskeys() {
      if (!this.biometriaSuportada || !API.isAutenticado()) return;
      try { const res = await API.get('/auth/passkey/list'); this.passkeysLista = res.passkeys || []; } catch (_) {}
    },
    async cadastrarBiometria() {
      if (!this.biometriaSuportada) return;
      this.biometriaOcupada = true;
      try {
        const opts = await API.post('/auth/passkey/register/options', {});
        const cred = await navigator.credentials.create({
          publicKey: {
            challenge: b64urlToBuf(opts.challenge), rp: opts.rp,
            user: { ...opts.user, id: b64urlToBuf(opts.user.id) },
            pubKeyCredParams: opts.pubKeyCredParams, timeout: opts.timeout || 60000,
            authenticatorSelection: opts.authenticatorSelection,
            excludeCredentials: (opts.excludeCredentials || []).map((c) => ({ ...c, id: b64urlToBuf(c.id) })),
          },
        });
        if (!cred?.response || typeof cred.response.getPublicKey !== 'function') throw new Error('Dispositivo não retornou chave pública.');
        const apelido = /Android|iPhone|iPad/i.test(navigator.userAgent) ? 'Celular' : 'Computador';
        await API.post('/auth/passkey/register/verify', {
          credentialId: cred.id, clientDataJSON: bufToB64url(cred.response.clientDataJSON),
          authenticatorData: bufToB64url(cred.response.getAuthenticatorData()),
          publicKeySpki: bufToB64url(cred.response.getPublicKey()), alg: cred.response.getPublicKeyAlgorithm(), apelido,
        });
        await this.carregarPasskeys();
        this.mostrarToast('Login com digital ativado!', 'sucesso');
      } catch (e) {
        this.mostrarToast(e?.name === 'NotAllowedError' ? 'Cadastro cancelado.' : (e.message || 'Erro ao cadastrar digital.'), 'erro');
      } finally { this.biometriaOcupada = false; }
    },
    async removerBiometria(credId) {
      try { await API.delete(`/auth/passkey/${encodeURIComponent(credId)}`); await this.carregarPasskeys(); this.mostrarToast('Dispositivo removido.', 'sucesso'); }
      catch (e) { this.mostrarToast(e.message || 'Erro.', 'erro'); }
    },
    async entrarComBiometria() {
      if (!this.biometriaSuportada) return;
      this.biometriaOcupada = true;
      try {
        const opts = await API.post('/auth/passkey/login/options', { email: (this.loginEmail || '').trim() });
        const pubKey = { challenge: b64urlToBuf(opts.challenge), rpId: opts.rpId, timeout: opts.timeout || 60000, userVerification: opts.userVerification || 'required' };
        if (opts.allowCredentials?.length) pubKey.allowCredentials = opts.allowCredentials.map((c) => ({ ...c, id: b64urlToBuf(c.id) }));
        const assertion = await navigator.credentials.get({ publicKey: pubKey });
        if (!assertion?.response) throw new Error('Leitura biométrica cancelada.');
        const data = await API.post('/auth/passkey/login/verify', {
          credentialId: assertion.id, clientDataJSON: bufToB64url(assertion.response.clientDataJSON),
          authenticatorData: bufToB64url(assertion.response.authenticatorData), signature: bufToB64url(assertion.response.signature),
        });
        if (data.token && data.conta && data.usuario) API.setSessao(data.token, data.conta.id, data.usuario.id, data.usuario.papel, data.conta.nome || '');
        this.abrirTelaAuth('');
        this.mostrarToast('Login biométrico realizado!', 'sucesso');
        await this.carregarSessao();
      } catch (e) {
        this.mostrarToast(e?.name === 'NotAllowedError' ? 'Login cancelado.' : (e.message || 'Falha no login biométrico.'), 'erro');
      } finally { this.biometriaOcupada = false; }
    },
  };
})(window);
