// Mixin Alpine.js da Fase 3: Plano Pro (Stripe), Indique e Ganhe, Cupons e Gamificacao.

const CrescimentoModule = {
  modalCrescimentoAberto: false,
  abaCrescimento: 'plano', // 'plano' | 'indicar' | 'controle'
  carregandoCrescimento: false,
  planoOrigem: 'free',

  // Billing
  billingStatus: null,
  checkoutCarregando: '',
  portalCarregando: false,

  // Indicacoes e Cupons
  indicacoesResumo: null,
  cupomCodigo: '',
  resgatandoCupom: false,

  // Gamificacao
  gamificacao: null,
  cardTrilhaOculto: false,

  async abrirPlano(abaInicial = 'plano') {
    this.abaCrescimento = abaInicial || 'plano';
    this.modalCrescimentoAberto = true;
    await this.carregarDadosCrescimento();
  },

  fecharModalCrescimento() {
    this.modalCrescimentoAberto = false;
  },

  async carregarDadosCrescimento() {
    this.carregandoCrescimento = true;
    try {
      const [billing, indicacoes, gamif] = await Promise.all([
        API.get('/billing/status').catch(() => null),
        API.get('/indicacoes/resumo').catch(() => null),
        API.get('/gamificacao/status').catch(() => null)
      ]);
      if (billing) {
        this.billingStatus = billing;
        this.planoAtual = billing.plano || this.planoAtual;
        this.planoOrigem = billing.plano_origem || 'free';
        this.proAte = billing.pro_ate || null;
      }
      if (indicacoes) {
        this.indicacoesResumo = indicacoes;
        if (indicacoes.codigo_indicacao) {
          this.codigoIndicacao = indicacoes.codigo_indicacao;
        }
      }
      if (gamif) {
        this.gamificacao = gamif;
      }
    } finally {
      this.carregandoCrescimento = false;
    }
  },

  async carregarGamificacao() {
    try {
      const gamif = await API.get('/gamificacao/status');
      if (gamif) this.gamificacao = gamif;
    } catch (_) {}
  },

  async iniciarCheckout(modalidade) {
    if (!this.online) {
      return this.mostrarToast('Conecte-se à internet para assinar o Plano Pro.', 'aviso');
    }
    this.checkoutCarregando = modalidade;
    try {
      const res = await API.post('/billing/checkout', { modalidade });
      if (res?.url) {
        window.location.href = res.url;
      } else {
        this.mostrarToast('Não foi possível abrir o checkout.', 'erro');
      }
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao iniciar checkout Stripe', 'erro');
    } finally {
      this.checkoutCarregando = '';
    }
  },

  async abrirPortalAssinatura() {
    if (!this.online) {
      return this.mostrarToast('Conecte-se à internet para gerenciar sua assinatura.', 'aviso');
    }
    this.portalCarregando = true;
    try {
      const res = await API.post('/billing/portal', {});
      if (res?.url) {
        window.location.href = res.url;
      }
    } catch (e) {
      this.mostrarToast(e.message || 'Não foi possível abrir o portal de assinatura.', 'erro');
    } finally {
      this.portalCarregando = false;
    }
  },

  async resgatarCupom() {
    const codigo = String(this.cupomCodigo || '').trim().toUpperCase();
    if (!codigo) {
      return this.mostrarToast('Digite um código promocional.', 'aviso');
    }
    if (!this.online) {
      return this.mostrarToast('Conecte-se à internet para resgatar cupons.', 'aviso');
    }
    this.resgatandoCupom = true;
    try {
      const res = await API.post('/indicacoes/resgatar-cupom', { codigo });
      this.cupomCodigo = '';
      this.planoAtual = 'pro';
      this.proAte = res.pro_ate || this.proAte;
      this.mostrarToast(`Cupom aplicado! +${res.dias_concedidos} dias de Plano Pro.`, 'sucesso');
      await this.carregarDadosCrescimento();
    } catch (e) {
      this.mostrarToast(e.message || 'Não foi possível resgatar o cupom.', 'erro');
    } finally {
      this.resgatandoCupom = false;
    }
  },

  urlQrIndicacao() {
    const link = this.indicacoesResumo?.link_indicacao;
    if (!link || !this.online) return '';
    return `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(link)}`;
  },

  async copiarLinkIndicacao() {
    const link = this.indicacoesResumo?.link_indicacao;
    if (!link) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(link);
      } else {
        const tmp = document.createElement('input');
        tmp.value = link;
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand('copy');
        tmp.remove();
      }
      this.mostrarToast('Link de indicação copiado!', 'sucesso');
      this._registrarCompartilhamento();
    } catch (_) {
      this.mostrarToast('Copie o link exibido na tela.', 'aviso');
    }
  },

  async compartilharIndicacao() {
    const link = this.indicacoesResumo?.link_indicacao;
    if (!link) return;
    const texto = `Estou usando o ManutCar para controlar combustível, revisões e meu custo real por km. Crie sua conta grátis pelo meu link: ${link}`;

    this._registrarCompartilhamento();

    if (navigator.share) {
      try {
        await navigator.share({ title: 'ManutCar — Controle do Veículo', text: texto, url: link });
        return;
      } catch (_) {
        // Fallback para WhatsApp se usuario cancelar ou navegador bloquear
      }
    }

    const waUrl = `https://wa.me/?text=${encodeURIComponent(texto)}`;
    window.open(waUrl, '_blank', 'noopener');
  },

  _registrarCompartilhamento() {
    if (!this.online) return;
    API.post('/gamificacao/evento', { tipo: 'link_indicacao_compartilhado' })
      .then(() => this.carregarGamificacao())
      .catch(() => {});
  },

  executarMissaoTrilha(acao) {
    this.modalCrescimentoAberto = false;
    if (acao === 'garagem') {
      this.abaAtiva = 'garagem';
      if (typeof this.abrirModalVeiculo === 'function') this.abrirModalVeiculo();
      return;
    }
    if (acao === 'abastecer') {
      this.abaAtiva = 'abastecer';
      if (this.veiculos?.length > 0 && typeof this.abrirModalAbastecer === 'function') {
        this.abrirModalAbastecer();
      }
      return;
    }
    if (acao === 'ganhos') {
      this.abaAtiva = 'ganhos';
      if (this.veiculos?.length > 0 && typeof this.abrirModalGanho === 'function') {
        this.abrirModalGanho();
      }
      return;
    }
    if (acao === 'manutencao') {
      this.abaAtiva = 'manutencao';
      if (this.veiculos?.length > 0 && typeof this.abrirModalManutencao === 'function') {
        this.abrirModalManutencao();
      }
      return;
    }
    if (acao === 'indicar') {
      this.abrirPlano('indicar');
    }
  },

  formatarProAteBr() {
    if (!this.proAte) return '';
    const dataBr = Utils.utcParaDataBr(this.proAte);
    return dataBr ? Utils.formatarDataBr(dataBr) : '';
  },

  labelStatusIndicacao(status) {
    if (status === 'validada') return 'Validada (+30d)';
    if (status === 'suspeito') return 'Em análise';
    return 'Aguardando 1º abastecimento';
  },

  verificarRetornoCheckout() {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('checkout');
    if (!status) return;

    if (status === 'sucesso') {
      this.mostrarToast('Pagamento recebido! Atualizando seu Plano Pro...', 'sucesso');
      setTimeout(() => {
        if (API.isAutenticado()) {
          this.carregarSessao();
          this.abrirPlano('plano');
        }
      }, 900);
    } else if (status === 'cancelado') {
      this.mostrarToast('Checkout cancelado. Você pode assinar quando quiser.', 'info');
    }

    params.delete('checkout');
    const novaUrl = `${window.location.pathname}${params.toString() ? '?' + params.toString() : ''}`;
    window.history.replaceState({}, '', novaUrl);
  }
};

window.CrescimentoModule = CrescimentoModule;
