// Cliente HTTP autenticado do ManutCar + Snapshot de leitura offline
// + Fila Offline Idempotente (Cenario C) exclusiva para Abastecer, Ganho e Manutencao.

const OFFLINE_QUEUE_WHITELIST = new Set([
  'POST:/abastecimentos',
  'POST:/ganhos',
  'POST:/manutencoes'
]);

const API = {
  baseUrl: '/api',
  token: null,
  contaId: null,
  contaNome: '',
  userId: null,
  papel: null,
  _sincronizandoFila: false,

  init() {
    this.token = localStorage.getItem('mc_auth_token');
    this.contaId = localStorage.getItem('mc_auth_conta_id');
    this.contaNome = localStorage.getItem('mc_auth_conta_nome') || '';
    this.userId = localStorage.getItem('mc_auth_user_id');
    this.papel = localStorage.getItem('mc_auth_papel');
    return this.isAutenticado();
  },

  isAutenticado() {
    return !!this.token && !!this.contaId;
  },

  setSessao(token, contaId, userId, papel, contaNome = '') {
    this.token = token;
    this.contaId = contaId;
    this.contaNome = contaNome;
    this.userId = userId;
    this.papel = papel;
    localStorage.setItem('mc_auth_token', token);
    localStorage.setItem('mc_auth_conta_id', contaId);
    localStorage.setItem('mc_auth_conta_nome', contaNome);
    localStorage.setItem('mc_auth_user_id', userId);
    localStorage.setItem('mc_auth_papel', papel);
  },

  clearSessao() {
    this.token = null;
    this.contaId = null;
    this.contaNome = '';
    this.userId = null;
    this.papel = null;
    localStorage.removeItem('mc_auth_token');
    localStorage.removeItem('mc_auth_conta_id');
    localStorage.removeItem('mc_auth_conta_nome');
    localStorage.removeItem('mc_auth_user_id');
    localStorage.removeItem('mc_auth_papel');
  },

  _headers(extra = {}) {
    const h = { 'Content-Type': 'application/json; charset=utf-8', ...extra };
    if (this.token) h.Authorization = `Bearer ${this.token}`;
    return h;
  },

  _snapshotKey(path) {
    return `mc_snapshot_${this.contaId}_${path.replace(/\//g, '_')}`;
  },

  _salvarSnapshot(path, data) {
    if (!this.contaId) return;
    try {
      localStorage.setItem(this._snapshotKey(path), JSON.stringify({ data, ts: Date.now() }));
    } catch (_) { /* ignora quota exceeded */ }
  },

  _lerSnapshot(path) {
    if (!this.contaId) return null;
    try {
      const raw = localStorage.getItem(this._snapshotKey(path));
      return raw ? JSON.parse(raw).data : null;
    } catch (_) {
      return null;
    }
  },

  // --- Fila Offline Idempotente (Abastecimento, Ganho Diario e Manutencao) ---
  _queueKey() {
    return `mc_offline_queue_${this.contaId || 'anon'}`;
  },

  obterFilaOffline() {
    try {
      const raw = localStorage.getItem(this._queueKey());
      const lista = raw ? JSON.parse(raw) : [];
      return Array.isArray(lista) ? lista : [];
    } catch (_) {
      return [];
    }
  },

  _salvarFilaOffline(lista) {
    try {
      localStorage.setItem(this._queueKey(), JSON.stringify(lista));
      window.dispatchEvent(new CustomEvent('app:offline-queue', { detail: { total: lista.length } }));
    } catch (_) {}
  },

  contarFilaOffline() {
    return this.obterFilaOffline().length;
  },

  _podeEnfileirarOffline(method, path) {
    return OFFLINE_QUEUE_WHITELIST.has(`${method.toUpperCase()}:${path}`);
  },

  _enfileirarOffline(method, path, body) {
    const fila = this.obterFilaOffline();
    const clientId = (body && body.client_id) || Utils.gerarClientId();
    const payload = { ...(body || {}), client_id: clientId };
    fila.push({
      id: clientId,
      method: method.toUpperCase(),
      path,
      body: payload,
      criado_em: new Date().toISOString()
    });
    this._salvarFilaOffline(fila);
    return { _enfileirado: true, client_id: clientId, item: payload };
  },

  async sincronizarFilaOffline() {
    if (this._sincronizandoFila || !navigator.onLine || !this.isAutenticado()) {
      return { enviados: 0, pendentes: this.contarFilaOffline() };
    }

    const fila = this.obterFilaOffline();
    if (fila.length === 0) {
      return { enviados: 0, pendentes: 0 };
    }

    this._sincronizandoFila = true;
    const restantes = [];
    let enviados = 0;

    try {
      for (let i = 0; i < fila.length; i++) {
        const item = fila[i];
        try {
          const resp = await fetch(`${this.baseUrl}${item.path}`, {
            method: item.method,
            headers: this._headers(),
            credentials: 'same-origin',
            body: JSON.stringify(item.body)
          });

          if (resp.ok) {
            enviados += 1;
          } else if (resp.status >= 400 && resp.status < 500 && resp.status !== 401 && resp.status !== 429) {
            // Erro permanente de validacao: descarta para nao travar a fila
            console.warn('Item descartado da fila offline:', item.path, resp.status);
          } else {
            // Erro transitorio / servidor / sessao: mantem item e restante da fila em ordem
            restantes.push(...fila.slice(i));
            break;
          }
        } catch (_) {
          restantes.push(...fila.slice(i));
          break;
        }
      }
      this._salvarFilaOffline(restantes);
    } finally {
      this._sincronizandoFila = false;
    }

    return { enviados, pendentes: restantes.length };
  },

  async _request(method, path, body = null) {
    const upper = method.toUpperCase();
    const isMutation = ['POST', 'PUT', 'DELETE', 'PATCH'].includes(upper);
    const podeFila = this._podeEnfileirarOffline(upper, path);

    const payload = podeFila
      ? { ...(body || {}), client_id: (body && body.client_id) || Utils.gerarClientId() }
      : body;

    if (isMutation && !navigator.onLine) {
      if (podeFila) {
        return this._enfileirarOffline(upper, path, payload);
      }
      const err = new Error('Você está offline. Esta operação exige conexão com a internet.');
      err.offline = true;
      throw err;
    }

    const options = {
      method: upper,
      headers: this._headers(),
      credentials: 'same-origin'
    };
    if (payload) options.body = JSON.stringify(payload);

    try {
      const resp = await fetch(`${this.baseUrl}${path}`, options);
      const data = await resp.json().catch(() => ({}));

      if (!resp.ok) {
        if (resp.status === 403 && data && data.code === 'PRO_REQUIRED') {
          window.dispatchEvent(new CustomEvent('app:pro-required', { detail: data }));
        }
        const err = new Error(data.error || `HTTP ${resp.status}`);
        err.status = resp.status;
        err.data = data;
        throw err;
      }

      if (upper === 'GET') {
        this._salvarSnapshot(path, data);
      }
      return data;
    } catch (err) {
      if (upper === 'GET' && (!navigator.onLine || err instanceof TypeError)) {
        const snapshot = this._lerSnapshot(path);
        if (snapshot) return { ...snapshot, _offline: true };
      }
      if (podeFila && (!navigator.onLine || err instanceof TypeError)) {
        return this._enfileirarOffline(upper, path, payload);
      }
      throw err;
    }
  },

  get(path) { return this._request('GET', path); },
  post(path, body) { return this._request('POST', path, body); },
  put(path, body) { return this._request('PUT', path, body); },
  patch(path, body) { return this._request('PATCH', path, body); },
  delete(path) { return this._request('DELETE', path); },

  // --- Auth ---
  async login(email, senha) {
    const data = await this.post('/auth/login', { email, senha });
    if (data.token && data.conta && data.usuario) {
      this.setSessao(
        data.token,
        data.conta.id,
        data.usuario.id,
        data.usuario.papel,
        data.conta.nome || ''
      );
    }
    return data;
  },

  async register(contaNome, email, senha, codigoIndicacao = '') {
    const payload = { nome_conta: contaNome, email, senha };
    if (codigoIndicacao) payload.codigo_indicacao = codigoIndicacao;
    const data = await this.post('/auth/register', payload);
    if (data.token && data.conta && data.usuario) {
      this.setSessao(
        data.token,
        data.conta.id,
        data.usuario.id,
        data.usuario.papel,
        data.conta.nome || contaNome
      );
    }
    return data;
  },

  me() {
    return this.get('/auth/me');
  },

  esqueciSenha(email) {
    return this.post('/auth/esqueci-senha', { email });
  },

  redefinirSenha(token, novaSenha) {
    return this.post('/auth/redefinir-senha', { token, nova_senha: novaSenha });
  },

  logout() {
    this.clearSessao();
  }
};

window.API = API;
