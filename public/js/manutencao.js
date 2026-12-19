// Modulo Alpine de Manutencoes e Documentos (quitacao nativa, alertas e fila offline).

const ManutencaoModule = {
  manutencoes: [],
  carregandoManutencoes: false,
  filtroManutencao: 'todos', // 'todos' | 'pendentes' | 'revisoes' | 'documentos'
  modalManutencao: false,
  salvandoManutencao: false,
  formManutencao: {
    id: null,
    veiculo_id: '',
    data_br: '',
    hodometro: '',
    tipo_servico: 'oleo',
    descricao: '',
    custo_reais: '',
    oficina_nome: '',
    proximo_km: '',
    proxima_data_br: '',
    pago: true,
    observacoes: ''
  },

  manutencoesFiltradas() {
    let lista = this.veiculoSelecionadoId
      ? this.manutencoes.filter((m) => m.veiculo_id === this.veiculoSelecionadoId)
      : this.manutencoes;

    if (this.filtroManutencao === 'pendentes') {
      lista = lista.filter((m) => m.pago === 0);
    } else if (this.filtroManutencao === 'revisoes') {
      lista = lista.filter((m) => !CatalogoVeiculos.isDocumento(m.tipo_servico));
    } else if (this.filtroManutencao === 'documentos') {
      lista = lista.filter((m) => CatalogoVeiculos.isDocumento(m.tipo_servico));
    }
    return lista;
  },

  async carregarManutencoes() {
    this.carregandoManutencoes = true;
    try {
      const qs = new URLSearchParams();
      if (this.mesReferencia) qs.set('mes', this.mesReferencia);
      const res = await API.get(`/manutencoes?${qs.toString()}`);
      this.manutencoes = Array.isArray(res.manutencoes) ? res.manutencoes : [];
      this._mesclarPendentesManutencao();
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao carregar manutenções', 'erro');
    } finally {
      this.carregandoManutencoes = false;
    }
  },

  _mesclarPendentesManutencao() {
    const fila = API.obterFilaOffline().filter((item) => item.path === '/manutencoes');
    const existentes = new Set(this.manutencoes.map((m) => m.client_id).filter(Boolean));
    for (const item of fila) {
      if (existentes.has(item.id)) continue;
      const v = this.veiculos.find((x) => x.id === item.body.veiculo_id);
      this.manutencoes.unshift({
        ...item.body,
        id: `offline_${item.id}`,
        veiculo_nome: v ? v.nome : 'Veículo',
        _pendente: true
      });
    }
  },

  abrirModalManutencao(item = null) {
    if (!this.veiculos.length) {
      this.mostrarToast('Cadastre seu veículo na Garagem primeiro!', 'aviso');
      this.abaAtiva = 'garagem';
      return;
    }

    if (item) {
      if (item._pendente) {
        return this.mostrarToast('Aguarde sincronizar para editar este lançamento offline.', 'aviso');
      }
      this.formManutencao = {
        id: item.id,
        veiculo_id: item.veiculo_id,
        data_br: Utils.utcParaDataBr(item.data_em) || Utils.hojeBr(),
        hodometro: String(item.hodometro || 0),
        tipo_servico: item.tipo_servico || 'oleo',
        descricao: item.descricao || '',
        custo_reais: (Number(item.custo_centavos || 0) / 100).toFixed(2).replace('.', ','),
        oficina_nome: item.oficina_nome || '',
        proximo_km: item.proximo_km ? String(item.proximo_km) : '',
        proxima_data_br: item.proxima_data ? Utils.utcParaDataBr(item.proxima_data) : '',
        pago: item.pago !== 0,
        observacoes: item.observacoes || ''
      };
    } else {
      const v = this.veiculoAtual();
      this.formManutencao = {
        id: null,
        veiculo_id: v ? v.id : '',
        data_br: Utils.hojeBr(),
        hodometro: v ? String(v.hodometro_atual || 0) : '',
        tipo_servico: 'oleo',
        descricao: '',
        custo_reais: '',
        oficina_nome: '',
        proximo_km: '',
        proxima_data_br: '',
        pago: true,
        observacoes: ''
      };
    }
    this.modalManutencao = true;
  },

  fecharModalManutencao() {
    this.modalManutencao = false;
  },

  async salvarManutencao() {
    if (!this.formManutencao.veiculo_id) {
      return this.mostrarToast('Selecione o veículo', 'aviso');
    }

    const hodometro = Math.max(0, parseInt(this.formManutencao.hodometro || '0', 10) || 0);
    const proximoKm = this.formManutencao.proximo_km
      ? Math.max(0, parseInt(this.formManutencao.proximo_km, 10) || 0)
      : null;

    const payload = {
      veiculo_id: this.formManutencao.veiculo_id,
      data_em: this.formManutencao.data_br || Utils.hojeBr(),
      hodometro,
      tipo_servico: this.formManutencao.tipo_servico || 'outro',
      descricao: Utils.sanitizar(this.formManutencao.descricao) || null,
      custo_centavos: Utils.parseMoeda(this.formManutencao.custo_reais),
      oficina_nome: Utils.sanitizar(this.formManutencao.oficina_nome) || null,
      proximo_km: proximoKm,
      proxima_data: this.formManutencao.proxima_data_br || null,
      pago: this.formManutencao.pago ? 1 : 0,
      origem: 'manual',
      observacoes: Utils.sanitizar(this.formManutencao.observacoes) || null
    };

    this.salvandoManutencao = true;
    try {
      if (this.formManutencao.id) {
        await API.put(`/manutencoes/${this.formManutencao.id}`, payload);
        this.mostrarToast('Manutenção atualizada!', 'sucesso');
        this.modalManutencao = false;
        await this.carregarDadosFase1();
      } else {
        const res = await API.post('/manutencoes', payload);
        this.modalManutencao = false;
        if (res._enfileirado) {
          const v = this.veiculos.find((x) => x.id === payload.veiculo_id);
          if (v && hodometro > v.hodometro_atual) v.hodometro_atual = hodometro;
          this.manutencoes.unshift({
            ...res.item,
            id: `offline_${res.client_id}`,
            data_em: Utils.dataBrParaUtcIni(payload.data_em) || new Date().toISOString(),
            veiculo_nome: v ? v.nome : 'Veículo',
            _pendente: true
          });
          this.recalcularTco();
          this.mostrarToast('Salvo offline! Será enviado quando reconectar.', 'aviso');
        } else {
          this.mostrarToast('Registro salvo!', 'sucesso');
          await this.carregarDadosFase1();
        }
      }
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao salvar manutenção', 'erro');
    } finally {
      this.salvandoManutencao = false;
    }
  },

  async alternarPagoManutencao(item) {
    if (item._pendente) {
      return this.mostrarToast('Sincronize a fila offline antes de quitar.', 'aviso');
    }
    try {
      const novoPago = item.pago === 0 ? 1 : 0;
      await API.patch(`/manutencoes/${item.id}/pagar`, { pago: novoPago });
      this.mostrarToast(novoPago === 1 ? 'Marcado como pago!' : 'Marcado como pendente', 'sucesso');
      await this.carregarDadosFase1();
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao atualizar pagamento', 'erro');
    }
  },

  confirmarExcluirManutencao(item) {
    if (item._pendente) {
      return this.mostrarToast('Este item está na fila offline aguardando envio.', 'aviso');
    }
    this.abrirConfirmacao({
      titulo: 'Excluir registro?',
      mensagem: `Remover "${item.descricao || CatalogoVeiculos.labelTipoServico(item.tipo_servico)}"?`,
      textoBotao: 'Excluir',
      onConfirm: async () => {
        try {
          await API.delete(`/manutencoes/${item.id}`);
          this.mostrarToast('Registro excluído', 'info');
          await this.carregarDadosFase1();
        } catch (e) {
          this.mostrarToast(e.message || 'Erro ao excluir registro', 'erro');
        }
      }
    });
  }
};

window.ManutencaoModule = ManutencaoModule;
