// Modulo Alpine de Exportacao CSV RFC 4180 (Free/Pro) e Relatorio Contador / Pro
// (HTML imprimivel A4 + CSV Contabil protegido no servidor por exigirPlanoPro).

function escaparHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function centavosParaCsvBr(centavos) {
  return (Number(centavos || 0) / 100).toFixed(2).replace('.', ',');
}

function gerarHtmlRelatorioContador(rel) {
  const r = rel.resumo || {};
  const veiculosTxt = (rel.veiculos || []).map((v) => `${v.nome}${v.placa ? ` (${v.placa})` : ''}`).join(', ') || 'Todos';

  const linhasPlataforma = Object.entries(r.receitas_por_plataforma || {})
    .map(([plat, val]) => `<tr><td>${escaparHtml(CatalogoVeiculos.labelPlataforma(plat))}</td><td class="num">${Utils.formatarMoeda(val)}</td></tr>`)
    .join('') || '<tr><td colspan="2">Nenhuma receita registrada no período.</td></tr>';

  const linhasExtrato = [];
  for (const g of rel.lancamentos?.ganhos || []) {
    linhasExtrato.push({
      data: Utils.utcParaDataBr(g.data_em),
      tipo: 'Receita',
      categoria: CatalogoVeiculos.labelPlataforma(g.plataforma),
      veiculo: g.veiculo_nome || '',
      detalhe: g.observacoes || 'Turno de aplicativo',
      valor: Number(g.valor_centavos || 0)
    });
  }
  for (const a of rel.lancamentos?.abastecimentos || []) {
    linhasExtrato.push({
      data: Utils.utcParaDataBr(a.data_em),
      tipo: 'Despesa',
      categoria: `Combustível (${CatalogoVeiculos.labelCombustivel(a.tipo_combustivel)})`,
      veiculo: a.veiculo_nome || '',
      detalhe: `${Utils.formatarLitros(a.litros_milesimos)} @ ${Utils.formatarPrecoLitro(a.preco_litro_milesimos)} ${a.posto_nome ? `• ${a.posto_nome}` : ''}`,
      valor: -Number(a.valor_total_centavos || 0)
    });
  }
  for (const m of rel.lancamentos?.manutencoes || []) {
    if (m.pago === 0) continue;
    linhasExtrato.push({
      data: Utils.utcParaDataBr(m.data_em),
      tipo: 'Despesa',
      categoria: CatalogoVeiculos.labelTipoServico(m.tipo_servico),
      veiculo: m.veiculo_nome || '',
      detalhe: m.descricao || m.oficina_nome || 'Manutenção / Doc',
      valor: -Number(m.custo_centavos || 0)
    });
  }
  linhasExtrato.sort((a, b) => a.data.localeCompare(b.data));

  const htmlExtrato = linhasExtrato
    .map((l) => `<tr>
      <td>${Utils.formatarDataBr(l.data)}</td>
      <td>${escaparHtml(l.tipo)}</td>
      <td>${escaparHtml(l.categoria)}</td>
      <td>${escaparHtml(l.veiculo)}</td>
      <td>${escaparHtml(l.detalhe)}</td>
      <td class="num ${l.valor >= 0 ? 'pos' : 'neg'}">${Utils.formatarMoeda(l.valor)}</td>
    </tr>`)
    .join('') || '<tr><td colspan="6">Nenhum lançamento quitado no período.</td></tr>';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Relatório Contador ManutCar — ${escaparHtml(rel.periodo?.label || '')}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; margin: 24px; font-size: 13px; }
    h1 { margin: 0 0 4px; font-size: 20px; }
    h2 { margin: 20px 0 8px; font-size: 15px; border-bottom: 2px solid #10b981; padding-bottom: 4px; }
    .meta { color: #475569; margin-bottom: 16px; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
    .box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; }
    .box small { display: block; color: #475569; font-size: 11px; text-transform: uppercase; }
    .box strong { font-size: 16px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; font-size: 12px; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .pos { color: #047857; font-weight: 600; }
    .neg { color: #b91c1c; font-weight: 600; }
    .foot { margin-top: 24px; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
    .no-print { margin-bottom: 16px; }
    @media print { .no-print { display: none; } body { margin: 10mm; } }
  </style>
</head>
<body>
  <div class="no-print">
    <button onclick="window.print()" style="padding:8px 16px;background:#10b981;color:#fff;border:0;border-radius:6px;cursor:pointer;font-weight:600;">Imprimir / Salvar PDF</button>
  </div>
  <h1>ManutCar — Relatório Contador / Livro-Caixa</h1>
  <div class="meta">
    <strong>Conta:</strong> ${escaparHtml(rel.conta_nome)} |
    <strong>Período:</strong> ${escaparHtml(rel.periodo?.label || '')} |
    <strong>Veículo(s):</strong> ${escaparHtml(veiculosTxt)} |
    <strong>Gerado em:</strong> ${Utils.formatarDataHoraBr(rel.gerado_em)}
  </div>
  <div class="grid">
    <div class="box"><small>Receita Bruta</small><strong class="pos">${Utils.formatarMoeda(r.total_receitas_centavos)}</strong></div>
    <div class="box"><small>Despesas Dedutíveis</small><strong class="neg">${Utils.formatarMoeda(r.total_despesas_dedutiveis_centavos)}</strong></div>
    <div class="box"><small>Resultado Líquido</small><strong>${Utils.formatarMoeda(r.lucro_liquido_centavos)}</strong></div>
    <div class="box"><small>Custo Real / km</small><strong>${Utils.formatarMoeda(r.custo_por_km_centavos)}</strong></div>
  </div>
  <h2>Resumo de Despesas Dedutíveis (Carnê-Leão / TCO)</h2>
  <table>
    <tbody>
      <tr><td>Combustível (${Utils.formatarLitros(r.total_litros_milesimos)})</td><td class="num">${Utils.formatarMoeda(r.total_combustivel_centavos)}</td></tr>
      <tr><td>Manutenções e Revisões Pagas</td><td class="num">${Utils.formatarMoeda(r.total_manutencao_paga_centavos)}</td></tr>
      <tr><td>Documentos, Impostos (IPVA/Licenc.) e Seguro Pagos</td><td class="num">${Utils.formatarMoeda(r.total_docs_pagos_centavos)}</td></tr>
      <tr><td>Pendências em Aberto (não deduzidas)</td><td class="num">${Utils.formatarMoeda(r.total_pendente_centavos)}</td></tr>
      <tr><td>Depreciação FIPE Estimada (~1% a.m., informativo)</td><td class="num">${Utils.formatarMoeda(r.depreciacao_estimada_centavos)}</td></tr>
    </tbody>
  </table>
  <h2>Receitas por Plataforma</h2>
  <table>
    <thead><tr><th>Plataforma</th><th class="num">Total</th></tr></thead>
    <tbody>${linhasPlataforma}</tbody>
  </table>
  <h2>Extrato Detalhado (Livro-Caixa)</h2>
  <table>
    <thead><tr><th>Data</th><th>Tipo</th><th>Categoria</th><th>Veículo</th><th>Detalhe</th><th class="num">Valor</th></tr></thead>
    <tbody>${htmlExtrato}</tbody>
  </table>
  <div class="foot">
    <span>ManutCar &gt; init --dev — manutcar.initdevbr.com.br</span>
    <span>Km considerados: ${Utils.formatarKm(r.km_considerados)} | Ganho bruto/km: ${Utils.formatarMoeda(r.ganho_por_km_centavos)}</span>
  </div>
</body>
</html>`;
}

const RelatorioProModule = {
  modalRelatorios: false,
  carregandoRelatorio: false,
  relatorioTipoCsv: 'tudo',

  abrirModalRelatorios() {
    this.modalRelatorios = true;
  },

  fecharModalRelatorios() {
    this.modalRelatorios = false;
  },

  async exportarCsvSimples(tipo = null) {
    const alvo = tipo || this.relatorioTipoCsv || 'tudo';
    this.carregandoRelatorio = true;
    try {
      const qs = new URLSearchParams({ mes: this.mesReferencia });
      if (this.veiculoSelecionadoId) qs.set('veiculo_id', this.veiculoSelecionadoId);
      const dados = await API.get(`/relatorios/exportar?${qs.toString()}`);

      const linhas = [];
      if (alvo === 'abastecimentos' || alvo === 'tudo') {
        for (const a of dados.abastecimentos || []) {
          linhas.push([
            Utils.formatarDataBr(Utils.utcParaDataBr(a.data_em)),
            'Abastecimento',
            a.veiculo_nome || '',
            CatalogoVeiculos.labelCombustivel(a.tipo_combustivel),
            a.posto_nome || '',
            String(a.hodometro || 0),
            (Number(a.litros_milesimos || 0) / 1000).toFixed(3).replace('.', ','),
            `-${centavosParaCsvBr(a.valor_total_centavos)}`
          ]);
        }
      }
      if (alvo === 'manutencoes' || alvo === 'tudo') {
        for (const m of dados.manutencoes || []) {
          linhas.push([
            Utils.formatarDataBr(Utils.utcParaDataBr(m.data_em)),
            m.pago === 0 ? 'Manutenção (Pendente)' : 'Manutenção',
            m.veiculo_nome || '',
            CatalogoVeiculos.labelTipoServico(m.tipo_servico),
            m.descricao || m.oficina_nome || '',
            String(m.hodometro || 0),
            '',
            `-${centavosParaCsvBr(m.custo_centavos)}`
          ]);
        }
      }
      if (alvo === 'ganhos' || alvo === 'tudo') {
        for (const g of dados.ganhos || []) {
          linhas.push([
            Utils.formatarDataBr(Utils.utcParaDataBr(g.data_em)),
            'Ganho',
            g.veiculo_nome || '',
            CatalogoVeiculos.labelPlataforma(g.plataforma),
            g.observacoes || '',
            (Number(g.km_rodados_milesimos || 0) / 1000).toFixed(1).replace('.', ','),
            '',
            centavosParaCsvBr(g.valor_centavos)
          ]);
        }
      }

      if (!linhas.length) {
        return this.mostrarToast('Nenhum lançamento encontrado para exportar neste período.', 'aviso');
      }

      const csv = CsvUtils.gerarCsv(
        ['Data', 'Tipo', 'Veículo', 'Categoria', 'Detalhe', 'Km/Hodômetro', 'Litros', 'Valor (R$)'],
        linhas
      );
      CsvUtils.baixarArquivo(csv, `manutcar_${alvo}_${this.mesReferencia}.csv`);
      this.mostrarToast(`CSV exportado (${linhas.length} linha(s))!`, 'sucesso');
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao exportar CSV', 'erro');
    } finally {
      this.carregandoRelatorio = false;
    }
  },

  async gerarRelatorioContador(formato = 'html') {
    this.carregandoRelatorio = true;
    try {
      const qs = new URLSearchParams({ mes: this.mesReferencia });
      if (this.veiculoSelecionadoId) qs.set('veiculo_id', this.veiculoSelecionadoId);
      const rel = await API.get(`/relatorios/contador?${qs.toString()}`);

      if (formato === 'csv') {
        const linhas = [];
        for (const g of rel.lancamentos?.ganhos || []) {
          linhas.push([
            Utils.formatarDataBr(Utils.utcParaDataBr(g.data_em)),
            'RECEITA',
            CatalogoVeiculos.labelPlataforma(g.plataforma),
            g.veiculo_nome || '',
            g.observacoes || '',
            'Sim',
            centavosParaCsvBr(g.valor_centavos)
          ]);
        }
        for (const a of rel.lancamentos?.abastecimentos || []) {
          linhas.push([
            Utils.formatarDataBr(Utils.utcParaDataBr(a.data_em)),
            'DESPESA_DEDUTIVEL',
            'Combustível',
            a.veiculo_nome || '',
            `${Utils.formatarLitros(a.litros_milesimos)} ${a.posto_nome || ''}`.trim(),
            'Sim',
            `-${centavosParaCsvBr(a.valor_total_centavos)}`
          ]);
        }
        for (const m of rel.lancamentos?.manutencoes || []) {
          linhas.push([
            Utils.formatarDataBr(Utils.utcParaDataBr(m.data_em)),
            m.pago === 0 ? 'PENDENTE' : 'DESPESA_DEDUTIVEL',
            CatalogoVeiculos.labelTipoServico(m.tipo_servico),
            m.veiculo_nome || '',
            m.descricao || m.oficina_nome || '',
            m.pago === 0 ? 'Não' : 'Sim',
            `-${centavosParaCsvBr(m.custo_centavos)}`
          ]);
        }
        const csv = CsvUtils.gerarCsv(
          ['Data', 'Classificação', 'Categoria', 'Veículo', 'Descrição', 'Quitado', 'Valor (R$)'],
          linhas
        );
        CsvUtils.baixarArquivo(csv, `manutcar_contador_${this.mesReferencia}.csv`);
        this.mostrarToast('CSV Contador exportado!', 'sucesso');
      } else {
        const html = gerarHtmlRelatorioContador(rel);
        const win = window.open('', '_blank', 'width=960,height=780');
        if (!win) {
          CsvUtils.baixarArquivo(html, `manutcar_contador_${this.mesReferencia}.html`, 'text/html;charset=utf-8');
          this.mostrarToast('Pop-up bloqueado — relatório HTML baixado!', 'aviso');
        } else {
          win.document.open();
          win.document.write(html);
          win.document.close();
          this.mostrarToast('Relatório Contador aberto para impressão/PDF!', 'sucesso');
        }
      }
    } catch (e) {
      if (e.data?.code === 'PRO_REQUIRED') {
        this.mostrarToast(e.message || 'Relatório Contador é exclusivo do Plano Pro!', 'aviso');
      } else {
        this.mostrarToast(e.message || 'Erro ao gerar Relatório Contador', 'erro');
      }
    } finally {
      this.carregandoRelatorio = false;
    }
  }
};

window.RelatorioProModule = RelatorioProModule;
