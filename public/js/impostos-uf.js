// Modulo Alpine de Consulta FIPE (BrasilAPI + cascata) e Simulador/Agendamento IPVA 27 UFs.

const ImpostosModule = {
  // Consulta FIPE (no Modal de Veiculo)
  painelFipeAberto: false,
  fipeModo: 'codigo', // 'codigo' | 'cascata'
  fipeTipo: 'carros',
  fipeCodigo: '',
  fipeBuscando: false,
  fipeResultadosCodigo: [],
  fipeMarcas: [],
  fipeModelos: [],
  fipeAnos: [],
  fipeMarcaSel: '',
  fipeModeloSel: '',
  fipeAnoSel: '',
  fipeResumoEncontrado: '',

  // Modal Impostos / IPVA 27 UFs
  modalImpostos: false,
  impostosVeiculo: null,
  impostosCategoria: 'carro',
  impostosModalidade: 'cota_unica',
  impostosAno: new Date().getFullYear(),
  impostosCalculo: null,
  agendandoImpostos: false,

  alternarPainelFipe() {
    this.painelFipeAberto = !this.painelFipeAberto;
    this.fipeResumoEncontrado = '';
    if (this.painelFipeAberto && this.fipeModo === 'cascata' && this.fipeMarcas.length === 0) {
      this.carregarFipeMarcas();
    }
  },

  async mudarModoFipe(modo) {
    this.fipeModo = modo;
    this.fipeResumoEncontrado = '';
    if (modo === 'cascata' && this.fipeMarcas.length === 0) {
      await this.carregarFipeMarcas();
    }
  },

  async consultarFipePorCodigo() {
    const codigo = Utils.sanitizar(this.fipeCodigo);
    if (!codigo) {
      return this.mostrarToast('Informe o código FIPE (ex.: 001004-9)', 'aviso');
    }
    this.fipeBuscando = true;
    this.fipeResultadosCodigo = [];
    try {
      const res = await API.get(`/fipe/preco?codigo=${encodeURIComponent(codigo)}`);
      const lista = Array.isArray(res.resultados) ? res.resultados : [];
      if (!lista.length) {
        return this.mostrarToast('Nenhum valor encontrado para este código FIPE', 'aviso');
      }
      this.fipeResultadosCodigo = lista;
      if (lista.length === 1) {
        this.aplicarResultadoFipe(lista[0]);
      }
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao consultar FIPE', 'erro');
    } finally {
      this.fipeBuscando = false;
    }
  },

  async carregarFipeMarcas() {
    this.fipeBuscando = true;
    this.fipeMarcas = [];
    this.fipeModelos = [];
    this.fipeAnos = [];
    this.fipeMarcaSel = '';
    this.fipeModeloSel = '';
    this.fipeAnoSel = '';
    try {
      const res = await API.get(`/fipe/marcas?tipo=${encodeURIComponent(this.fipeTipo)}`);
      this.fipeMarcas = Array.isArray(res.marcas) ? res.marcas : [];
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao carregar marcas FIPE', 'erro');
    } finally {
      this.fipeBuscando = false;
    }
  },

  async carregarFipeModelos() {
    this.fipeModelos = [];
    this.fipeAnos = [];
    this.fipeModeloSel = '';
    this.fipeAnoSel = '';
    if (!this.fipeMarcaSel) return;
    this.fipeBuscando = true;
    try {
      const res = await API.get(
        `/fipe/modelos?tipo=${encodeURIComponent(this.fipeTipo)}&marca=${encodeURIComponent(this.fipeMarcaSel)}`
      );
      this.fipeModelos = Array.isArray(res.modelos) ? res.modelos : [];
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao carregar modelos FIPE', 'erro');
    } finally {
      this.fipeBuscando = false;
    }
  },

  async carregarFipeAnos() {
    this.fipeAnos = [];
    this.fipeAnoSel = '';
    if (!this.fipeMarcaSel || !this.fipeModeloSel) return;
    this.fipeBuscando = true;
    try {
      const res = await API.get(
        `/fipe/anos?tipo=${encodeURIComponent(this.fipeTipo)}&marca=${encodeURIComponent(this.fipeMarcaSel)}&modelo=${encodeURIComponent(this.fipeModeloSel)}`
      );
      this.fipeAnos = Array.isArray(res.anos) ? res.anos : [];
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao carregar anos FIPE', 'erro');
    } finally {
      this.fipeBuscando = false;
    }
  },

  async consultarFipeValorCascata() {
    if (!this.fipeMarcaSel || !this.fipeModeloSel || !this.fipeAnoSel) return;
    this.fipeBuscando = true;
    try {
      const qs = new URLSearchParams({
        tipo: this.fipeTipo,
        marca: this.fipeMarcaSel,
        modelo: this.fipeModeloSel,
        ano: this.fipeAnoSel
      });
      const res = await API.get(`/fipe/valor?${qs.toString()}`);
      if (res.resultado) {
        this.aplicarResultadoFipe(res.resultado);
      }
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao consultar valor FIPE', 'erro');
    } finally {
      this.fipeBuscando = false;
    }
  },

  aplicarResultadoFipe(item) {
    if (!item || !item.fipe_centavos) return;
    this.formVeiculo.fipe_reais = (item.fipe_centavos / 100).toFixed(2).replace('.', ',');
    this.formVeiculo.fipe_fonte = 'brasilapi';
    if (!this.formVeiculo.marca && item.marca) this.formVeiculo.marca = item.marca;
    if (!this.formVeiculo.modelo && item.modelo) this.formVeiculo.modelo = item.modelo;
    if (!this.formVeiculo.ano && item.ano && item.ano < 3000) this.formVeiculo.ano = String(item.ano);
    this.preencherNomeAutomaticoVeiculo();
    this.fipeResumoEncontrado = `${item.marca} ${item.modelo} (${item.ano || ''}) • ${Utils.formatarMoeda(item.fipe_centavos)} (${item.mes_referencia || 'FIPE'})`;
    this.mostrarToast('Valor FIPE preenchido!', 'sucesso');
  },

  // --- Motor IPVA / Licenciamento 27 UFs ---
  abrirModalImpostos(veiculo) {
    if (!veiculo) return;
    if (!veiculo.uf) {
      this.mostrarToast('Defina a UF (estado) do veículo antes de calcular IPVA/Licenciamento.', 'aviso');
      this.abrirModalVeiculo(veiculo);
      return;
    }
    this.impostosVeiculo = veiculo;
    this.impostosCategoria = 'carro';
    this.impostosModalidade = 'cota_unica';
    this.impostosAno = Number(Utils.hojeBr().slice(0, 4));
    this.recalcularImpostos();
    this.modalImpostos = true;
  },

  fecharModalImpostos() {
    this.modalImpostos = false;
  },

  recalcularImpostos() {
    if (!this.impostosVeiculo) {
      this.impostosCalculo = null;
      return;
    }
    this.impostosCalculo = ImpostosDados.calcular({
      uf: this.impostosVeiculo.uf,
      fipeCentavos: this.impostosVeiculo.fipe_centavos || 0,
      placa: this.impostosVeiculo.placa || '',
      anoReferencia: this.impostosAno,
      categoria: this.impostosCategoria,
      modalidade: this.impostosModalidade
    });
  },

  async agendarImpostosAutomaticos() {
    if (!this.impostosVeiculo || !this.impostosCalculo?.vencimentos?.length) return;
    this.agendandoImpostos = true;
    try {
      const itens = this.impostosCalculo.vencimentos.map((v, idx) => ({
        client_id: `doc_${this.impostosVeiculo.id.slice(0, 8)}_${this.impostosAno}_${v.tipo_servico}_${this.impostosModalidade}_${idx + 1}`.slice(0, 64),
        tipo_servico: v.tipo_servico,
        descricao: v.descricao,
        custo_centavos: v.custo_centavos,
        data_em: v.data_vencimento,
        proxima_data: v.data_vencimento,
        pago: 0,
        origem: 'auto_doc',
        observacoes: `Agendado automaticamente pelo motor IPVA/Licenciamento (${this.impostosCalculo.uf})`
      }));

      const res = await API.post('/manutencoes/lote', {
        veiculo_id: this.impostosVeiculo.id,
        itens
      });

      this.modalImpostos = false;
      const criados = Number(res.criados ?? itens.length);
      const ignorados = Number(res.ignorados_duplicados || 0);
      if (criados === 0 && ignorados > 0) {
        this.mostrarToast(`Todos os ${ignorados} vencimento(s) já estavam agendados para ${this.impostosAno}.`, 'info');
      } else {
        const dupMsg = ignorados > 0 ? ` (${ignorados} já agendado(s))` : '';
        this.mostrarToast(`${criados} vencimento(s) agendado(s) em Manutenção & Docs${dupMsg}!`, 'sucesso');
      }
      await this.carregarDadosFase1();
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao agendar vencimentos', 'erro');
    } finally {
      this.agendandoImpostos = false;
    }
  }
};

window.ImpostosModule = ImpostosModule;
