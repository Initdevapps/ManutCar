// Modulo Alpine do Dashboard + Motor TCO + Navegacao Mensal (America/Sao_Paulo).

const MESES_CURTOS = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'
];

const DashboardModule = {
  mesReferencia: Utils.hojeBr().slice(0, 7),
  carregandoPainel: false,
  resumoTco: {
    totalGanhosCentavos: 0,
    totalCombustivelCentavos: 0,
    totalManutencaoPagaCentavos: 0,
    totalManutencaoPendenteCentavos: 0,
    totalLitrosMilesimos: 0,
    custoTotalCentavos: 0,
    lucroLiquidoCentavos: 0,
    kmRodados: 0,
    custoPorKmCentavos: 0,
    ganhoPorKmCentavos: 0,
    consumoMedioKmL: null,
    depreciacaoEstimadaCentavos: 0,
    alertasVencimento: []
  },

  formatarMesReferencia() {
    if (!this.mesReferencia || !/^\d{4}-\d{2}$/.test(this.mesReferencia)) return '';
    const [ano, mes] = this.mesReferencia.split('-').map(Number);
    return `${MESES_CURTOS[mes - 1] || mes}/${ano}`;
  },

  async mudarMes(delta) {
    const [ano, mes] = this.mesReferencia.split('-').map(Number);
    const d = new Date(Date.UTC(ano, mes - 1 + delta, 1));
    const novoAno = d.getUTCFullYear();
    const novoMes = String(d.getUTCMonth() + 1).padStart(2, '0');
    this.mesReferencia = `${novoAno}-${novoMes}`;
    await this.carregarDadosFase1();
  },

  recalcularTco() {
    this.resumoTco = TCO.calcularResumo({
      veiculos: this.veiculos,
      veiculoId: this.veiculoSelecionadoId,
      abastecimentos: this.abastecimentos,
      manutencoes: this.manutencoes,
      ganhos: this.ganhos
    });
  },

  totalAlertasBadge() {
    return (this.resumoTco?.alertasVencimento || []).length;
  },

  async carregarDadosFase1() {
    if (!API.isAutenticado()) return;
    this.carregandoPainel = true;
    try {
      await this.carregarVeiculos();
      await Promise.all([
        this.carregarAbastecimentos(),
        this.carregarManutencoes(),
        this.carregarGanhos()
      ]);
      this.recalcularTco();
    } finally {
      this.carregandoPainel = false;
    }
  }
};

window.DashboardModule = DashboardModule;
