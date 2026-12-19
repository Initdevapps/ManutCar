// Controlador Alpine.js do Painel Super-Admin (/admin.html — ManutCar)

const ADMIN_TOKEN_KEY = 'mc_admin_token';

const AdminApp = {
  autenticado: false,
  modoLogin: 'totp', // 'totp' | 'secret'
  codigoTotp: '',
  adminSecret: '',
  carregandoLogin: false,

  aba: 'kpis', // 'kpis' | 'indicacoes' | 'cupons'
  carregandoDados: false,
  ultimaAtualizacao: '',

  kpis: null,
  funil: null,
  ranking: [],
  arvore: [],
  arvoreAbertos: {},
  cupons: [],
  resgatesRecentes: [],

  // Formulario novo cupom
  novoCupomCodigo: '',
  novoCupomDias: 30,
  novoCupomLimite: 100,
  novoCupomValidade: '',
  criandoCupom: false,

  toast: null,
  _toastTimer: null,

  mostrarToast(mensagem, tipo = 'info') {
    this.toast = { mensagem, tipo };
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toast = null;
    }, 3800);
  },

  fecharToast() {
    clearTimeout(this._toastTimer);
    this.toast = null;
  },

  formatarDataCurta(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }).format(d);
  },

  async adminFetch(endpoint, options = {}) {
    const token = sessionStorage.getItem(ADMIN_TOKEN_KEY);
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(endpoint, { ...options, headers });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      if (res.status === 401 && endpoint !== '/api/admin/login') {
        this.sair(false);
        this.mostrarToast('Sessão Super-Admin expirada. Entre novamente.', 'aviso');
      }
      const err = new Error(data.error || `Erro HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }

    return data;
  },

  async entrar() {
    const payload =
      this.modoLogin === 'totp'
        ? { codigo: this.codigoTotp.replace(/\D/g, '') }
        : { secret: this.adminSecret.trim() };

    if (this.modoLogin === 'totp' && payload.codigo.length !== 6) {
      return this.mostrarToast('Digite os 6 dígitos do Autenticador.', 'aviso');
    }
    if (this.modoLogin === 'secret' && !payload.secret) {
      return this.mostrarToast('Informe a chave de emergência ADMIN_SECRET.', 'aviso');
    }

    this.carregandoLogin = true;
    try {
      const res = await this.adminFetch('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      sessionStorage.setItem(ADMIN_TOKEN_KEY, res.token);
      this.autenticado = true;
      this.codigoTotp = '';
      this.adminSecret = '';
      this.mostrarToast('Acesso Super-Admin liberado.', 'sucesso');
      await this.carregarTudo();
    } catch (e) {
      this.mostrarToast(e.message || 'Falha na autenticação.', 'erro');
    } finally {
      this.carregandoLogin = false;
    }
  },

  sair(notificar = true) {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    this.autenticado = false;
    this.kpis = null;
    this.funil = null;
    this.ranking = [];
    this.arvore = [];
    this.cupons = [];
    this.resgatesRecentes = [];
    if (notificar) {
      this.mostrarToast('Sessão Super-Admin encerrada.', 'info');
    }
  },

  async carregarTudo() {
    this.carregandoDados = true;
    try {
      const [kpis, funil, ind, cup] = await Promise.all([
        this.adminFetch('/api/admin/kpis'),
        this.adminFetch('/api/admin/funil'),
        this.adminFetch('/api/admin/indicacoes'),
        this.adminFetch('/api/admin/cupons')
      ]);

      this.kpis = kpis;
      this.funil = funil;
      this.ranking = ind.ranking || [];
      this.arvore = ind.arvore || [];
      this.cupons = cup.cupons || [];
      this.resgatesRecentes = cup.resgates_recentes || [];
      this.ultimaAtualizacao = this.formatarDataCurta(new Date().toISOString());

      // Abre automaticamente os 3 primeiros nos da arvore
      const abertos = {};
      this.arvore.slice(0, 3).forEach((no) => {
        abertos[no.indicador_conta_id] = true;
      });
      this.arvoreAbertos = abertos;
    } catch (e) {
      if (e.status !== 401) {
        this.mostrarToast(e.message || 'Erro ao carregar dados do painel.', 'erro');
      }
    } finally {
      this.carregandoDados = false;
    }
  },

  toggleArvore(contaId) {
    this.arvoreAbertos[contaId] = !this.arvoreAbertos[contaId];
  },

  async criarCupom() {
    const codigo = this.novoCupomCodigo.trim().toUpperCase();
    if (!codigo || codigo.length < 3) {
      return this.mostrarToast('Informe um código com pelo menos 3 caracteres.', 'aviso');
    }
    this.criandoCupom = true;
    try {
      await this.adminFetch('/api/admin/cupons', {
        method: 'POST',
        body: JSON.stringify({
          codigo,
          dias_pro: Number(this.novoCupomDias) || 30,
          limite_usos: Number(this.novoCupomLimite) || 100,
          valido_ate: this.novoCupomValidade || null
        })
      });
      this.novoCupomCodigo = '';
      this.novoCupomDias = 30;
      this.novoCupomLimite = 100;
      this.novoCupomValidade = '';
      this.mostrarToast(`Cupom ${codigo} criado com sucesso!`, 'sucesso');
      await this.carregarTudo();
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao criar cupom.', 'erro');
    } finally {
      this.criandoCupom = false;
    }
  },

  async alternarAtivoCupom(cupom) {
    try {
      const novoAtivo = Number(cupom.ativo) === 1 ? 0 : 1;
      await this.adminFetch(`/api/admin/cupons/${cupom.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ativo: novoAtivo })
      });
      this.mostrarToast(
        novoAtivo ? `Cupom ${cupom.codigo} reativado.` : `Cupom ${cupom.codigo} desativado.`,
        'info'
      );
      await this.carregarTudo();
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao atualizar cupom.', 'erro');
    }
  },

  async init() {
    const token = sessionStorage.getItem(ADMIN_TOKEN_KEY);
    if (token) {
      this.autenticado = true;
      await this.carregarTudo();
    }
  }
};

document.addEventListener('alpine:init', () => {
  Alpine.data('adminApp', () => AdminApp);
});
