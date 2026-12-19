// Onboarding Interativo Spotlight (Fase 4 — ManutCar > init --dev)
// Navega pelas abas reais do PWA destacando elementos via atributo [data-tour].

const TOUR_STORAGE_KEY = 'mc_tour_visto';

const TOUR_PASSOS = [
  {
    alvo: 'inicio',
    aba: 'inicio',
    titulo: 'Visão Geral & Custo por km',
    texto: 'Aqui você acompanha seu lucro líquido, custo real por km (TCO) e alertas de vencimento do mês.'
  },
  {
    alvo: 'garagem',
    aba: 'garagem',
    titulo: 'Sua Garagem & IPVA',
    texto: 'Cadastre seu veículo, consulte o valor na tabela FIPE e agende IPVA e Licenciamento pela sua UF.'
  },
  {
    alvo: 'abastecer',
    aba: 'abastecer',
    titulo: 'Abastecimentos (até offline)',
    texto: 'Lance litros e R$/L com 3 casas decimais para acompanhar o consumo km/L. Sem sinal? Ele entra na fila automática.'
  },
  {
    alvo: 'manutencao',
    aba: 'manutencao',
    titulo: 'Manutenções & Documentos',
    texto: 'Anote revisões, parcelas e alertas por km ou data — e importe CRLV ou CNH direto de PDF.'
  },
  {
    alvo: 'ganhos',
    aba: 'ganhos',
    titulo: 'Ganhos Diários',
    texto: 'Registre Uber, 99, iFood ou corridas particulares, ou importe extratos em CSV e PDF em segundos.'
  },
  {
    alvo: 'plano',
    aba: 'inicio',
    titulo: 'Plano Pro & Indique e Ganhe',
    texto: 'Convide outros motoristas e ganhe +30 dias Pro a cada indicação validada, ou desbloqueie veículos ilimitados e Relatório Contador.'
  }
];

const OnboardingModule = {
  tourAtivo: false,
  tourPassoIdx: 0,
  tourRingStyle: '',
  tourCardStyle: '',
  _tourResizeBound: null,
  _tourKeyBound: null,

  get tourPassoAtual() {
    return TOUR_PASSOS[this.tourPassoIdx] || TOUR_PASSOS[0];
  },

  get tourTotalPassos() {
    return TOUR_PASSOS.length;
  },

  iniciarTour() {
    if (this.telaLogin || this.telaCadastroConta) return;
    this.tourPassoIdx = 0;
    this.tourAtivo = true;
    this._vincularEventosTour();
    this._aplicarPassoTour();
  },

  verificarAutoTour() {
    try {
      if (localStorage.getItem(TOUR_STORAGE_KEY) === '1') return;
    } catch (_) {
      return;
    }
    setTimeout(() => {
      if (!this.telaLogin && !this.telaCadastroConta && !this.tourAtivo) {
        this.iniciarTour();
      }
    }, 650);
  },

  avancarTour() {
    if (this.tourPassoIdx < TOUR_PASSOS.length - 1) {
      this.tourPassoIdx += 1;
      this._aplicarPassoTour();
    } else {
      this.encerrarTour(true);
    }
  },

  voltarTour() {
    if (this.tourPassoIdx > 0) {
      this.tourPassoIdx -= 1;
      this._aplicarPassoTour();
    }
  },

  encerrarTour(concluido = false) {
    this.tourAtivo = false;
    this._desvincularEventosTour();
    try {
      localStorage.setItem(TOUR_STORAGE_KEY, '1');
    } catch (_) {}
    if (concluido) {
      this.mostrarToast('Tour concluído! Você pode revê-lo no botão "?" quando quiser.', 'sucesso');
    }
  },

  _aplicarPassoTour() {
    const passo = TOUR_PASSOS[this.tourPassoIdx];
    if (!passo) return;

    if (passo.aba && this.abaAtiva !== passo.aba) {
      this.abaAtiva = passo.aba;
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        this._posicionarSpotlight();
      });
    });
  },

  _posicionarSpotlight() {
    if (!this.tourAtivo) return;
    const passo = TOUR_PASSOS[this.tourPassoIdx];
    if (!passo) return;

    const el = document.querySelector(`[data-tour="${passo.alvo}"]`);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardWidth = Math.min(320, vw - 24);
    const cardEstHeight = 190;

    if (!el) {
      this.tourRingStyle = 'display: none;';
      const left = Math.max(12, Math.round((vw - cardWidth) / 2));
      const top = Math.max(24, Math.round((vh - cardEstHeight) / 2));
      this.tourCardStyle = `top: ${top}px; left: ${left}px;`;
      return;
    }

    const rect = el.getBoundingClientRect();
    const pad = 6;
    const ringLeft = Math.max(4, Math.round(rect.left - pad));
    const ringTop = Math.max(4, Math.round(rect.top - pad));
    const ringWidth = Math.min(vw - ringLeft - 4, Math.round(rect.width + pad * 2));
    const ringHeight = Math.round(rect.height + pad * 2);

    this.tourRingStyle = `top: ${ringTop}px; left: ${ringLeft}px; width: ${ringWidth}px; height: ${ringHeight}px;`;

    // Centraliza o card horizontalmente em relacao ao alvo, mantendo 12px de margem
    const idealLeft = rect.left + rect.width / 2 - cardWidth / 2;
    const cardLeft = Math.max(12, Math.min(vw - cardWidth - 12, Math.round(idealLeft)));

    // Se o alvo estiver na metade inferior (ex.: bottom-nav), abre acima; senao, abaixo
    let cardTop;
    if (rect.top > vh * 0.5) {
      cardTop = Math.max(12, Math.round(ringTop - cardEstHeight - 12));
    } else {
      cardTop = Math.min(vh - cardEstHeight - 12, Math.round(ringTop + ringHeight + 12));
    }

    this.tourCardStyle = `top: ${cardTop}px; left: ${cardLeft}px;`;
  },

  _vincularEventosTour() {
    if (!this._tourResizeBound) {
      this._tourResizeBound = () => this._posicionarSpotlight();
      window.addEventListener('resize', this._tourResizeBound);
      window.addEventListener('scroll', this._tourResizeBound, true);
    }
    if (!this._tourKeyBound) {
      this._tourKeyBound = (e) => {
        if (!this.tourAtivo) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          this.encerrarTour(false);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          this.avancarTour();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          this.voltarTour();
        }
      };
      window.addEventListener('keydown', this._tourKeyBound);
    }
  },

  _desvincularEventosTour() {
    if (this._tourResizeBound) {
      window.removeEventListener('resize', this._tourResizeBound);
      window.removeEventListener('scroll', this._tourResizeBound, true);
      this._tourResizeBound = null;
    }
    if (this._tourKeyBound) {
      window.removeEventListener('keydown', this._tourKeyBound);
      this._tourKeyBound = null;
    }
  }
};
