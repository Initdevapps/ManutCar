// Motor TCO puro (custo real por km, lucro liquido, consumo medio e alertas de vencimento).
// Opera sobre inteiros em centavos e milesimos para evitar erros de ponto flutuante.

const TCO = {
  calcularResumo({ veiculos = [], veiculoId = '', abastecimentos = [], manutencoes = [], ganhos = [] }) {
    const veiculosFiltrados = veiculoId
      ? veiculos.filter((v) => v.id === veiculoId)
      : veiculos;

    const absFiltrados = veiculoId
      ? abastecimentos.filter((a) => a.veiculo_id === veiculoId)
      : abastecimentos;

    const manFiltradas = veiculoId
      ? manutencoes.filter((m) => m.veiculo_id === veiculoId)
      : manutencoes;

    const ganFiltrados = veiculoId
      ? ganhos.filter((g) => g.veiculo_id === veiculoId)
      : ganhos;

    let totalGanhosCentavos = 0;
    let kmGanhosMilesimos = 0;
    for (const g of ganFiltrados) {
      totalGanhosCentavos += Number(g.valor_centavos || 0);
      kmGanhosMilesimos += Number(g.km_rodados_milesimos || 0);
    }

    let totalCombustivelCentavos = 0;
    let totalLitrosMilesimos = 0;
    for (const a of absFiltrados) {
      totalCombustivelCentavos += Number(a.valor_total_centavos || 0);
      totalLitrosMilesimos += Number(a.litros_milesimos || 0);
    }

    let totalManutencaoPagaCentavos = 0;
    let totalManutencaoPendenteCentavos = 0;
    for (const m of manFiltradas) {
      const custo = Number(m.custo_centavos || 0);
      if (m.pago === 0) totalManutencaoPendenteCentavos += custo;
      else totalManutencaoPagaCentavos += custo;
    }

    // Km por variacao de hodometro no periodo (por veiculo)
    const kmPorHodometro = this._calcularDeltaHodometro(absFiltrados, manFiltradas);
    const kmPorGanhos = kmGanhosMilesimos / 1000;
    const kmRodados = Math.max(kmPorHodometro, kmPorGanhos);

    const custoTotalCentavos = totalCombustivelCentavos + totalManutencaoPagaCentavos;
    const lucroLiquidoCentavos = totalGanhosCentavos - custoTotalCentavos;

    const custoPorKmCentavos = kmRodados > 0 ? Math.round(custoTotalCentavos / kmRodados) : 0;
    const ganhoPorKmCentavos = kmRodados > 0 ? Math.round(totalGanhosCentavos / kmRodados) : 0;

    // Consumo medio km/L entre abastecimentos que ja possuem consumo_km_l calculado
    const consumosValidos = absFiltrados
      .map((a) => Number(a.consumo_km_l))
      .filter((n) => Number.isFinite(n) && n > 0);
    const consumoMedioKmL = consumosValidos.length > 0
      ? Number((consumosValidos.reduce((s, v) => s + v, 0) / consumosValidos.length).toFixed(2))
      : null;

    // Depreciacao FIPE estimada (~1% a.m.) apenas como referencia informativa
    let fipeTotalCentavos = 0;
    for (const v of veiculosFiltrados) {
      fipeTotalCentavos += Number(v.fipe_centavos || 0);
    }
    const depreciacaoEstimadaCentavos = fipeTotalCentavos > 0
      ? Math.round(fipeTotalCentavos * 0.01)
      : 0;

    const alertasVencimento = this.calcularAlertas(manFiltradas, veiculos);

    return {
      totalGanhosCentavos,
      totalCombustivelCentavos,
      totalManutencaoPagaCentavos,
      totalManutencaoPendenteCentavos,
      totalLitrosMilesimos,
      custoTotalCentavos,
      lucroLiquidoCentavos,
      kmRodados: Number(kmRodados.toFixed(1)),
      custoPorKmCentavos,
      ganhoPorKmCentavos,
      consumoMedioKmL,
      depreciacaoEstimadaCentavos,
      alertasVencimento
    };
  },

  _calcularDeltaHodometro(abastecimentos, manutencoes) {
    const porVeiculo = new Map();
    const registrar = (veiculoId, km) => {
      const n = Number(km || 0);
      if (!veiculoId || n <= 0) return;
      const atual = porVeiculo.get(veiculoId);
      if (!atual) {
        porVeiculo.set(veiculoId, { min: n, max: n });
      } else {
        if (n < atual.min) atual.min = n;
        if (n > atual.max) atual.max = n;
      }
    };

    for (const a of abastecimentos) registrar(a.veiculo_id, a.hodometro);
    for (const m of manutencoes) registrar(m.veiculo_id, m.hodometro);

    let total = 0;
    for (const faixa of porVeiculo.values()) {
      if (faixa.max > faixa.min) total += faixa.max - faixa.min;
    }
    return total;
  },

  calcularAlertas(manutencoes = [], veiculos = []) {
    const mapaVeiculos = new Map(veiculos.map((v) => [v.id, v]));
    const hojeMs = Date.now();
    const limiteDiasMs = 30 * 86400000;
    const alertas = [];

    for (const m of manutencoes) {
      const veiculo = mapaVeiculos.get(m.veiculo_id);
      const kmAtual = Number(veiculo?.hodometro_atual || m.veiculo_hodometro || 0);
      const titulo = m.descricao || CatalogoVeiculos.labelTipoServico(m.tipo_servico);
      const veiculoNome = veiculo?.nome || m.veiculo_nome || 'Veículo';

      if (m.pago === 0) {
        const dataMs = m.proxima_data ? Date.parse(m.proxima_data) : Date.parse(m.data_em);
        const vencido = Number.isFinite(dataMs) && dataMs < hojeMs;
        alertas.push({
          id: `${m.id}_pago`,
          manutencaoId: m.id,
          severidade: vencido ? 'vencido' : 'proximo',
          titulo,
          veiculoNome,
          detalhe: `${vencido ? 'Pendente vencido' : 'Parcela/Doc pendente'} • ${Utils.formatarMoeda(m.custo_centavos)}`
        });
        continue;
      }

      if (m.proxima_data) {
        const proxMs = Date.parse(m.proxima_data);
        if (Number.isFinite(proxMs) && proxMs - hojeMs <= limiteDiasMs) {
          const dias = Math.ceil((proxMs - hojeMs) / 86400000);
          alertas.push({
            id: `${m.id}_data`,
            manutencaoId: m.id,
            severidade: dias < 0 ? 'vencido' : 'proximo',
            titulo,
            veiculoNome,
            detalhe: dias < 0
              ? `Venceu há ${Math.abs(dias)} dia(s)`
              : dias === 0
                ? 'Vence hoje'
                : `Vence em ${dias} dia(s)`
          });
          continue;
        }
      }

      if (m.proximo_km && kmAtual > 0) {
        const faltamKm = Number(m.proximo_km) - kmAtual;
        if (faltamKm <= 1000) {
          alertas.push({
            id: `${m.id}_km`,
            manutencaoId: m.id,
            severidade: faltamKm <= 0 ? 'vencido' : 'proximo',
            titulo,
            veiculoNome,
            detalhe: faltamKm <= 0
              ? `Passou ${Utils.formatarKm(Math.abs(faltamKm))} da revisão`
              : `Faltam ${Utils.formatarKm(faltamKm)} (alvo: ${Utils.formatarKm(m.proximo_km)})`
          });
        }
      }
    }

    return alertas.sort((a, b) => (a.severidade === 'vencido' ? -1 : 1) - (b.severidade === 'vencido' ? -1 : 1));
  }
};

window.TCO = TCO;
