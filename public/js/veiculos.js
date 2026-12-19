// Modulo Alpine da Garagem / Veiculos (CRUD, selecao global e trava Free).

const VeiculosModule = {
  veiculos: [],
  veiculoSelecionadoId: '',
  carregandoVeiculos: false,
  modalVeiculo: false,
  salvandoVeiculo: false,
  formVeiculo: {
    id: null,
    nome: '',
    marca: '',
    modelo: '',
    ano: '',
    placa: '',
    uf: '',
    hodometro_atual: '',
    tipo_combustivel: 'flex',
    fipe_reais: '',
    fipe_fonte: ''
  },

  obterMarcasCatalogo() {
    return CatalogoVeiculos.obterMarcas();
  },

  obterModelosCatalogo() {
    return CatalogoVeiculos.obterModelos(this.formVeiculo.marca);
  },

  veiculoAtual() {
    if (this.veiculoSelecionadoId) {
      return this.veiculos.find((v) => v.id === this.veiculoSelecionadoId) || this.veiculos[0] || null;
    }
    return this.veiculos[0] || null;
  },

  async carregarVeiculos() {
    this.carregandoVeiculos = true;
    try {
      const res = await API.get('/veiculos');
      this.veiculos = Array.isArray(res.veiculos) ? res.veiculos : [];
      if (res.plano) this.planoAtual = res.plano;

      const salvo = localStorage.getItem(`mc_veiculo_sel_${this.contaId || 'anon'}`) || '';
      if (salvo && this.veiculos.some((v) => v.id === salvo)) {
        this.veiculoSelecionadoId = salvo;
      } else if (this.veiculos.length === 1) {
        this.veiculoSelecionadoId = this.veiculos[0].id;
      } else if (!this.veiculos.some((v) => v.id === this.veiculoSelecionadoId)) {
        this.veiculoSelecionadoId = '';
      }
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao carregar veículos', 'erro');
    } finally {
      this.carregandoVeiculos = false;
    }
  },

  selecionarVeiculo(id) {
    this.veiculoSelecionadoId = id || '';
    try {
      localStorage.setItem(`mc_veiculo_sel_${this.contaId || 'anon'}`, this.veiculoSelecionadoId);
    } catch (_) {}
    this.recalcularTco();
  },

  abrirModalVeiculo(veiculo = null) {
    if (!veiculo && this.planoAtual !== 'pro' && this.veiculos.length >= 1) {
      this.mostrarToast('Plano Free permite 1 veículo ativo. Faça upgrade para o Pro!', 'aviso');
      return;
    }

    if (veiculo) {
      this.formVeiculo = {
        id: veiculo.id,
        nome: veiculo.nome || '',
        marca: veiculo.marca || '',
        modelo: veiculo.modelo || '',
        ano: veiculo.ano ? String(veiculo.ano) : '',
        placa: veiculo.placa || '',
        uf: veiculo.uf || '',
        hodometro_atual: String(veiculo.hodometro_atual || 0),
        tipo_combustivel: veiculo.tipo_combustivel || 'flex',
        fipe_reais: veiculo.fipe_centavos
          ? (veiculo.fipe_centavos / 100).toFixed(2).replace('.', ',')
          : '',
        fipe_fonte: veiculo.fipe_fonte || ''
      };
    } else {
      this.formVeiculo = {
        id: null,
        nome: '',
        marca: '',
        modelo: '',
        ano: String(new Date().getFullYear()),
        placa: '',
        uf: '',
        hodometro_atual: '0',
        tipo_combustivel: 'flex',
        fipe_reais: '',
        fipe_fonte: ''
      };
    }
    this.painelFipeAberto = false;
    this.fipeResumoEncontrado = '';
    this.modalVeiculo = true;
  },

  fecharModalVeiculo() {
    this.modalVeiculo = false;
  },

  preencherNomeAutomaticoVeiculo() {
    if (!this.formVeiculo.nome && (this.formVeiculo.marca || this.formVeiculo.modelo)) {
      this.formVeiculo.nome = `${this.formVeiculo.marca} ${this.formVeiculo.modelo}`.trim();
    }
  },

  async salvarVeiculo() {
    this.preencherNomeAutomaticoVeiculo();
    const nome = Utils.sanitizar(this.formVeiculo.nome);
    if (!nome) {
      return this.mostrarToast('Informe o apelido ou nome do veículo', 'aviso');
    }

    const payload = {
      nome,
      marca: Utils.sanitizar(this.formVeiculo.marca) || null,
      modelo: Utils.sanitizar(this.formVeiculo.modelo) || null,
      ano: this.formVeiculo.ano ? parseInt(this.formVeiculo.ano, 10) : null,
      placa: Utils.sanitizar(this.formVeiculo.placa).toUpperCase() || null,
      uf: Utils.sanitizar(this.formVeiculo.uf).toUpperCase() || null,
      hodometro_atual: Math.max(0, parseInt(this.formVeiculo.hodometro_atual || '0', 10) || 0),
      tipo_combustivel: this.formVeiculo.tipo_combustivel || 'flex',
      fipe_centavos: this.formVeiculo.fipe_reais ? Utils.parseMoeda(this.formVeiculo.fipe_reais) : null,
      fipe_fonte: this.formVeiculo.fipe_reais ? (this.formVeiculo.fipe_fonte || 'manual') : null
    };

    this.salvandoVeiculo = true;
    try {
      if (this.formVeiculo.id) {
        await API.put(`/veiculos/${this.formVeiculo.id}`, payload);
        this.mostrarToast('Veículo atualizado!', 'sucesso');
      } else {
        const res = await API.post('/veiculos', payload);
        if (res.veiculo?.id) {
          this.veiculoSelecionadoId = res.veiculo.id;
        }
        this.mostrarToast('Veículo cadastrado na garagem!', 'sucesso');
      }
      this.modalVeiculo = false;
      await this.carregarDadosFase1();
    } catch (e) {
      if (e.data?.code === 'PRO_REQUIRED') {
        this.mostrarToast(e.message, 'aviso');
      } else {
        this.mostrarToast(e.message || 'Erro ao salvar veículo', 'erro');
      }
    } finally {
      this.salvandoVeiculo = false;
    }
  },

  confirmarExcluirVeiculo(veiculo) {
    this.abrirConfirmacao({
      titulo: 'Remover veículo?',
      mensagem: `Deseja remover "${veiculo.nome}" da garagem? O histórico financeiro será preservado e sua vaga será liberada.`,
      textoBotao: 'Remover',
      onConfirm: async () => {
        try {
          await API.delete(`/veiculos/${veiculo.id}`);
          if (this.veiculoSelecionadoId === veiculo.id) {
            this.veiculoSelecionadoId = '';
          }
          this.mostrarToast('Veículo removido da garagem', 'info');
          await this.carregarDadosFase1();
        } catch (e) {
          this.mostrarToast(e.message || 'Erro ao remover veículo', 'erro');
        }
      }
    });
  }
};

window.VeiculosModule = VeiculosModule;
