// Controlador principal do PWA ManutCar (> init --dev)
// Compoe autenticacao, navegacao, status offline/fila idempotente e instalacao PWA.

const App = {
  // Auth
  telaLogin: true,
  telaCadastroConta: false,
  telaEsqueciSenha: false,
  telaRedefinirSenha: false,
  loginEmail: '',
  loginSenha: '',
  loginCarregando: false,
  contaNome: '',
  contaEmail: '',
  contaSenha: '',
  contaCarregando: false,
  resetEmail: '',
  resetToken: '',
  resetNovaSenha: '',
  resetConfirmarSenha: '',
  resetCarregando: false,
  resetEnviado: false,

  get emTelaAuth() {
    return (
      this.telaLogin ||
      this.telaCadastroConta ||
      this.telaEsqueciSenha ||
      this.telaRedefinirSenha
    );
  },

  abrirTelaAuth(qual) {
    this.telaLogin = qual === 'login';
    this.telaCadastroConta = qual === 'cadastro';
    this.telaEsqueciSenha = qual === 'esqueci';
    this.telaRedefinirSenha = qual === 'redefinir';
    if (qual === 'esqueci') {
      this.resetEnviado = false;
      if (!this.resetEmail && this.loginEmail) this.resetEmail = this.loginEmail;
    }
  },

  // Sessao e conta
  contaId: '',
  usuarioNome: '',
  planoAtual: 'free',
  proAte: null,
  codigoIndicacao: '',

  // Navegacao e UI
  abaAtiva: 'inicio',
  online: navigator.onLine,
  filaOfflineCount: 0,
  sincronizandoOffline: false,
  toast: null,
  _toastTimer: null,

  // PWA Install
  podeInstalarPwa: false,
  _pwaInstallPrompt: null,

  // Confirmacao global (z-index: 1200)
  confirmacao: null,
  confirmandoAcao: false,

  // Helpers expostos ao HTML
  formatarMoeda: Utils.formatarMoeda,
  formatarPrecoLitro: Utils.formatarPrecoLitro,
  formatarLitros: Utils.formatarLitros,
  formatarKm: Utils.formatarKm,
  formatarDataBr: Utils.formatarDataBr,
  formatarDataHoraBr: Utils.formatarDataHoraBr,
  utcParaDataBr: Utils.utcParaDataBr,
  catalogo: CatalogoVeiculos,
  labelCombustivel: (v) => CatalogoVeiculos.labelCombustivel(v),
  labelPlataforma: (v) => CatalogoVeiculos.labelPlataforma(v),
  labelTipoServico: (v) => CatalogoVeiculos.labelTipoServico(v),

  abrirConfirmacao({ titulo, mensagem, textoBotao = 'Confirmar', onConfirm }) {
    this.confirmacao = { titulo, mensagem, textoBotao, onConfirm };
  },

  fecharConfirmacao() {
    if (this.confirmandoAcao) return;
    this.confirmacao = null;
  },

  async executarConfirmacao() {
    if (!this.confirmacao || typeof this.confirmacao.onConfirm !== 'function') {
      this.confirmacao = null;
      return;
    }
    this.confirmandoAcao = true;
    try {
      await this.confirmacao.onConfirm();
    } finally {
      this.confirmandoAcao = false;
      this.confirmacao = null;
    }
  },

  mostrarToast(mensagem, tipo = 'info') {
    this.toast = { mensagem, tipo };
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toast = null;
    }, 3500);
  },

  fecharToast() {
    clearTimeout(this._toastTimer);
    this.toast = null;
  },

  async fazerLogin() {
    if (!this.loginEmail || !this.loginSenha) {
      return this.mostrarToast('Preencha e-mail e senha', 'aviso');
    }
    this.loginCarregando = true;
    try {
      await API.login(this.loginEmail, this.loginSenha);
      this.telaLogin = false;
      this.loginEmail = '';
      this.loginSenha = '';
      this.mostrarToast('Login realizado com sucesso', 'sucesso');
      await this.carregarSessao();
    } catch (e) {
      this.mostrarToast(e.message || 'E-mail ou senha inválidos', 'erro');
    } finally {
      this.loginCarregando = false;
    }
  },

  async criarConta() {
    if (!this.contaNome || !this.contaEmail || !this.contaSenha) {
      return this.mostrarToast('Preencha todos os campos', 'aviso');
    }
    if (!Utils.validarEmail(this.contaEmail)) {
      return this.mostrarToast('E-mail inválido', 'aviso');
    }
    if (!Utils.validarSenha(this.contaSenha)) {
      return this.mostrarToast('A senha deve ter pelo menos 8 caracteres', 'aviso');
    }
    this.contaCarregando = true;
    try {
      const ref = sessionStorage.getItem('mc_ref') || '';
      await API.register(this.contaNome, this.contaEmail, this.contaSenha, ref);
      sessionStorage.removeItem('mc_ref');
      this.telaLogin = false;
      this.telaCadastroConta = false;
      this.contaNome = '';
      this.contaEmail = '';
      this.contaSenha = '';
      this.mostrarToast('Conta criada! Bem-vindo ao ManutCar.', 'sucesso');
      await this.carregarSessao();
      this.verificarAutoTour();
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao criar conta', 'erro');
    } finally {
      this.contaCarregando = false;
    }
  },

  async solicitarResetSenha() {
    if (!this.resetEmail || !Utils.validarEmail(this.resetEmail)) {
      return this.mostrarToast('Informe um e-mail válido', 'aviso');
    }
    this.resetCarregando = true;
    try {
      const res = await API.esqueciSenha(this.resetEmail);
      this.resetEnviado = true;
      this.mostrarToast(
        res.message || 'Se o e-mail estiver cadastrado, enviaremos o link.',
        'sucesso'
      );
    } catch (e) {
      this.mostrarToast(e.message || 'Não foi possível enviar o link agora', 'erro');
    } finally {
      this.resetCarregando = false;
    }
  },

  async confirmarResetSenha() {
    if (!this.resetToken) {
      return this.mostrarToast('Link inválido. Solicite um novo link.', 'erro');
    }
    if (!Utils.validarSenha(this.resetNovaSenha)) {
      return this.mostrarToast('A nova senha deve ter pelo menos 8 caracteres', 'aviso');
    }
    if (this.resetNovaSenha !== this.resetConfirmarSenha) {
      return this.mostrarToast('As senhas não coincidem', 'aviso');
    }
    this.resetCarregando = true;
    try {
      const res = await API.redefinirSenha(this.resetToken, this.resetNovaSenha);
      this.resetToken = '';
      this.resetNovaSenha = '';
      this.resetConfirmarSenha = '';
      this.abrirTelaAuth('login');
      this.mostrarToast(res.message || 'Senha alterada com sucesso!', 'sucesso');
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao redefinir senha', 'erro');
    } finally {
      this.resetCarregando = false;
    }
  },

  logout() {
    API.logout();
    this.contaId = '';
    this.usuarioNome = '';
    this.planoAtual = 'free';
    this.planoOrigem = 'free';
    this.proAte = null;
    this.billingStatus = null;
    this.indicacoesResumo = null;
    this.gamificacao = null;
    this.modalCrescimentoAberto = false;
    this.veiculos = [];
    this.veiculoSelecionadoId = '';
    this.abastecimentos = [];
    this.manutencoes = [];
    this.ganhos = [];
    this.abrirTelaAuth('login');
    this.mostrarToast('Sessão encerrada', 'info');
  },

  async carregarSessao() {
    try {
      const res = await API.me();
      const s = res.sessao || {};
      this.contaId = s.conta_id || API.contaId || '';
      this.usuarioNome = s.conta_nome || API.contaNome || 'Minha Garagem';
      this.planoAtual = s.plano || 'free';
      this.planoOrigem = s.plano_origem || 'free';
      this.proAte = s.pro_ate || null;
      this.codigoIndicacao = s.codigo_indicacao || '';
      this.filaOfflineCount = API.contarFilaOffline();
    } catch (e) {
      if (e.status === 401) {
        this.logout();
        return;
      }
      this.usuarioNome = API.contaNome || 'Minha Garagem';
    }
    await this.carregarDadosFase1();
    this.carregarGamificacao();
  },

  async sincronizarFilaAgora() {
    if (!this.online || this.sincronizandoOffline) return;
    this.sincronizandoOffline = true;
    try {
      const res = await API.sincronizarFilaOffline();
      this.filaOfflineCount = res.pendentes;
      if (res.enviados > 0) {
        this.mostrarToast(`${res.enviados} lançamento(s) sincronizado(s)!`, 'sucesso');
        await this.carregarDadosFase1();
      }
    } finally {
      this.sincronizandoOffline = false;
    }
  },

  async instalarPwa() {
    if (!this._pwaInstallPrompt) return;
    this._pwaInstallPrompt.prompt();
    try {
      const { outcome } = await this._pwaInstallPrompt.userChoice;
      if (outcome === 'accepted') {
        this.podeInstalarPwa = false;
        this._pwaInstallPrompt = null;
      }
    } catch (_) {}
  },

  async init() {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('ref')) {
      sessionStorage.setItem('mc_ref', urlParams.get('ref').trim().toUpperCase());
    }
    const tokenResetUrl = (urlParams.get('reset') || '').trim();
    if (tokenResetUrl) {
      urlParams.delete('reset');
      const qs = urlParams.toString();
      const novaUrl = window.location.pathname + (qs ? `?${qs}` : '');
      window.history.replaceState({}, '', novaUrl);
    }

    window.addEventListener('app:toast', (e) => {
      this.mostrarToast(e.detail.mensagem, e.detail.tipo);
    });
    window.addEventListener('app:pro-required', () => {
      this.abrirPlano('plano');
    });
    window.addEventListener('app:offline-queue', (e) => {
      this.filaOfflineCount = e.detail.total;
    });
    window.addEventListener('online', () => {
      this.online = true;
      this.sincronizarFilaAgora();
    });
    window.addEventListener('offline', () => {
      this.online = false;
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const jaInstalado =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    if (!jaInstalado) {
      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        this._pwaInstallPrompt = e;
        this.podeInstalarPwa = true;
      });
      window.addEventListener('appinstalled', () => {
        this.podeInstalarPwa = false;
        this._pwaInstallPrompt = null;
      });
    }

    if (tokenResetUrl) {
      this.resetToken = tokenResetUrl;
      this.abrirTelaAuth('redefinir');
    } else if (API.init()) {
      this.abrirTelaAuth('');
      await this.carregarSessao();
      if (this.online && this.filaOfflineCount > 0) {
        this.sincronizarFilaAgora();
      }
    } else {
      this.abrirTelaAuth('login');
    }

    this.verificarRetornoCheckout();
  }
};

Object.assign(
  App,
  VeiculosModule,
  AbastecerModule,
  ManutencaoModule,
  GanhosModule,
  DashboardModule,
  ImpostosModule,
  ImportadorGanhosModule,
  ImportadorDocsModule,
  RelatorioProModule,
  PostosGpsModule,
  CrescimentoModule,
  OnboardingModule,
  CartaoDigitalModule,
  PasskeyModule
);

document.addEventListener('alpine:init', () => {
  Alpine.data('app', () => App);
});
