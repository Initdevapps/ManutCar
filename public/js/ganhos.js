// Modulo Alpine de Ganhos Diarios (plataformas de app, km em milesimos e fila offline).

const GanhosModule = {
  ganhos: [],
  carregandoGanhos: false,
  filtroPlataforma: 'todas',
  modalGanho: false,
  salvandoGanho: false,
  formGanho: {
    id: null,
    veiculo_id: '',
    plataforma: 'uber',
    valor_reais: '',
    km_rodados: '',
    data_br: '',
    observacoes: ''
  },

  ganhosFiltrados() {
    let lista = this.veiculoSelecionadoId
      ? this.ganhos.filter((g) => g.veiculo_id === this.veiculoSelecionadoId)
      : this.ganhos;

    if (this.filtroPlataforma && this.filtroPlataforma !== 'todas') {
      lista = lista.filter((g) => g.plataforma === this.filtroPlataforma);
    }
    return lista;
  },

  resumoGanhosMes() {
    const lista = this.ganhosFiltrados();
    let totalCentavos = 0;
    let totalKmMilesimos = 0;
    for (const g of lista) {
      totalCentavos += Number(g.valor_centavos || 0);
      totalKmMilesimos += Number(g.km_rodados_milesimos || 0);
    }
    const km = totalKmMilesimos / 1000;
    return {
      qtd: lista.length,
      totalCentavos,
      totalKmMilesimos,
      mediaPorKmCentavos: km > 0 ? Math.round(totalCentavos / km) : 0
    };
  },

  async carregarGanhos() {
    this.carregandoGanhos = true;
    try {
      const qs = new URLSearchParams();
      if (this.mesReferencia) qs.set('mes', this.mesReferencia);
      const res = await API.get(`/ganhos?${qs.toString()}`);
      this.ganhos = Array.isArray(res.ganhos) ? res.ganhos : [];
      this._mesclarPendentesGanho();
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao carregar ganhos', 'erro');
    } finally {
      this.carregandoGanhos = false;
    }
  },

  _mesclarPendentesGanho() {
    const fila = API.obterFilaOffline().filter((item) => item.path === '/ganhos');
    const existentes = new Set(this.ganhos.map((g) => g.client_id).filter(Boolean));
    for (const item of fila) {
      if (existentes.has(item.id)) continue;
      const v = this.veiculos.find((x) => x.id === item.body.veiculo_id);
      this.ganhos.unshift({
        ...item.body,
        id: `offline_${item.id}`,
        veiculo_nome: v ? v.nome : 'Veículo',
        _pendente: true
      });
    }
  },

  abrirModalGanho(item = null) {
    if (!this.veiculos.length) {
      this.mostrarToast('Cadastre seu veículo na Garagem primeiro!', 'aviso');
      this.abaAtiva = 'garagem';
      return;
    }

    if (item) {
      if (item._pendente) {
        return this.mostrarToast('Aguarde sincronizar para editar este lançamento offline.', 'aviso');
      }
      this.formGanho = {
        id: item.id,
        veiculo_id: item.veiculo_id,
        plataforma: item.plataforma || 'uber',
        valor_reais: (Number(item.valor_centavos || 0) / 100).toFixed(2).replace('.', ','),
        km_rodados: item.km_rodados_milesimos
          ? (Number(item.km_rodados_milesimos) / 1000).toFixed(1).replace('.', ',')
          : '',
        data_br: Utils.utcParaDataBr(item.data_em) || Utils.hojeBr(),
        observacoes: item.observacoes || ''
      };
    } else {
      const v = this.veiculoAtual();
      this.formGanho = {
        id: null,
        veiculo_id: v ? v.id : '',
        plataforma: 'uber',
        valor_reais: '',
        km_rodados: '',
        data_br: Utils.hojeBr(),
        observacoes: ''
      };
    }
    this.modalGanho = true;
  },

  fecharModalGanho() {
    this.modalGanho = false;
  },

  async salvarGanho() {
    if (!this.formGanho.veiculo_id) {
      return this.mostrarToast('Selecione o veículo', 'aviso');
    }

    const valorCentavos = Utils.parseMoeda(this.formGanho.valor_reais);
    if (valorCentavos <= 0) {
      return this.mostrarToast('Informe o valor recebido no turno', 'aviso');
    }

    const payload = {
      veiculo_id: this.formGanho.veiculo_id,
      plataforma: this.formGanho.plataforma || 'uber',
      valor_centavos: valorCentavos,
      km_rodados_milesimos: Utils.parseMilesimos(this.formGanho.km_rodados),
      data_em: this.formGanho.data_br || Utils.hojeBr(),
      observacoes: Utils.sanitizar(this.formGanho.observacoes) || null
    };

    this.salvandoGanho = true;
    try {
      if (this.formGanho.id) {
        await API.put(`/ganhos/${this.formGanho.id}`, payload);
        this.mostrarToast('Ganho atualizado!', 'sucesso');
        this.modalGanho = false;
        await this.carregarDadosFase1();
      } else {
        const res = await API.post('/ganhos', payload);
        this.modalGanho = false;
        if (res._enfileirado) {
          const v = this.veiculos.find((x) => x.id === payload.veiculo_id);
          this.ganhos.unshift({
            ...res.item,
            id: `offline_${res.client_id}`,
            data_em: Utils.dataBrParaUtcIni(payload.data_em) || new Date().toISOString(),
            veiculo_nome: v ? v.nome : 'Veículo',
            _pendente: true
          });
          this.recalcularTco();
          this.mostrarToast('Ganho salvo offline! Será enviado quando reconectar.', 'aviso');
        } else {
          this.mostrarToast('Ganho registrado!', 'sucesso');
          await this.carregarDadosFase1();
        }
      }
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao salvar ganho', 'erro');
    } finally {
      this.salvandoGanho = false;
    }
  },

  confirmarExcluirGanho(item) {
    if (item._pendente) {
      return this.mostrarToast('Este item está na fila offline aguardando envio.', 'aviso');
    }
    this.abrirConfirmacao({
      titulo: 'Excluir ganho?',
      mensagem: `Remover turno de ${Utils.formatarMoeda(item.valor_centavos)} (${CatalogoVeiculos.labelPlataforma(item.plataforma)})?`,
      textoBotao: 'Excluir',
      onConfirm: async () => {
        try {
          await API.delete(`/ganhos/${item.id}`);
          this.mostrarToast('Ganho excluído', 'info');
          await this.carregarDadosFase1();
        } catch (e) {
          this.mostrarToast(e.message || 'Erro ao excluir ganho', 'erro');
        }
      }
    });
  }
};

window.GanhosModule = GanhosModule;
