// Modulo Alpine de Abastecimentos (milesimos, auto-calculo, km/L e fila offline).

const AbastecerModule = {
  abastecimentos: [],
  carregandoAbastecimentos: false,
  modalAbastecer: false,
  salvandoAbastecer: false,
  formAbastecer: {
    id: null,
    veiculo_id: '',
    data_br: '',
    hodometro: '',
    tipo_combustivel: 'gasolina',
    valor_total_reais: '',
    preco_litro: '',
    litros: '',
    tanque_cheio: true,
    posto_nome: '',
    observacoes: ''
  },

  abastecimentosFiltrados() {
    if (!this.veiculoSelecionadoId) return this.abastecimentos;
    return this.abastecimentos.filter((a) => a.veiculo_id === this.veiculoSelecionadoId);
  },

  async carregarAbastecimentos() {
    this.carregandoAbastecimentos = true;
    try {
      const qs = new URLSearchParams();
      if (this.mesReferencia) qs.set('mes', this.mesReferencia);
      const res = await API.get(`/abastecimentos?${qs.toString()}`);
      this.abastecimentos = Array.isArray(res.abastecimentos) ? res.abastecimentos : [];
      this._mesclarPendentesAbastecimento();
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao carregar abastecimentos', 'erro');
    } finally {
      this.carregandoAbastecimentos = false;
    }
  },

  _mesclarPendentesAbastecimento() {
    const fila = API.obterFilaOffline().filter((item) => item.path === '/abastecimentos');
    const existentes = new Set(this.abastecimentos.map((a) => a.client_id).filter(Boolean));
    for (const item of fila) {
      if (existentes.has(item.id)) continue;
      const v = this.veiculos.find((x) => x.id === item.body.veiculo_id);
      this.abastecimentos.unshift({
        ...item.body,
        id: `offline_${item.id}`,
        veiculo_nome: v ? v.nome : 'Veículo',
        _pendente: true
      });
    }
  },

  abrirModalAbastecer(item = null) {
    if (!this.veiculos.length) {
      this.mostrarToast('Cadastre seu veículo na Garagem primeiro!', 'aviso');
      this.abaAtiva = 'garagem';
      return;
    }

    if (item) {
      if (item._pendente) {
        return this.mostrarToast('Aguarde sincronizar para editar este lançamento offline.', 'aviso');
      }
      this.formAbastecer = {
        id: item.id,
        veiculo_id: item.veiculo_id,
        data_br: Utils.utcParaDataBr(item.data_em) || Utils.hojeBr(),
        hodometro: String(item.hodometro || 0),
        tipo_combustivel: item.tipo_combustivel || 'gasolina',
        valor_total_reais: (Number(item.valor_total_centavos || 0) / 100).toFixed(2).replace('.', ','),
        preco_litro: (Number(item.preco_litro_milesimos || 0) / 1000).toFixed(3).replace('.', ','),
        litros: (Number(item.litros_milesimos || 0) / 1000).toFixed(2).replace('.', ','),
        tanque_cheio: item.tanque_cheio !== 0,
        posto_nome: item.posto_nome || '',
        observacoes: item.observacoes || ''
      };
    } else {
      const v = this.veiculoAtual();
      const combPadrao = v?.tipo_combustivel === 'etanol'
        ? 'etanol'
        : v?.tipo_combustivel === 'diesel'
          ? 'diesel'
          : v?.tipo_combustivel === 'gnv'
            ? 'gnv'
            : 'gasolina';

      this.formAbastecer = {
        id: null,
        veiculo_id: v ? v.id : '',
        data_br: Utils.hojeBr(),
        hodometro: v ? String(v.hodometro_atual || 0) : '',
        tipo_combustivel: combPadrao,
        valor_total_reais: '',
        preco_litro: '',
        litros: '',
        tanque_cheio: true,
        posto_nome: '',
        observacoes: ''
      };
    }
    this.modalAbastecer = true;
  },

  fecharModalAbastecer() {
    this.modalAbastecer = false;
  },

  recalcularAbastecimento(campoAlterado) {
    const total = Utils.parseMoeda(this.formAbastecer.valor_total_reais);
    const preco = Utils.parseMilesimos(this.formAbastecer.preco_litro);
    const litros = Utils.parseMilesimos(this.formAbastecer.litros);

    if ((campoAlterado === 'valor' || campoAlterado === 'preco') && total > 0 && preco > 0) {
      const calcLitros = Math.round((total * 10000) / preco);
      this.formAbastecer.litros = (calcLitros / 1000).toFixed(2).replace('.', ',');
    } else if (campoAlterado === 'litros' && litros > 0 && preco > 0) {
      const calcTotal = Math.round((litros * preco) / 10000);
      this.formAbastecer.valor_total_reais = (calcTotal / 100).toFixed(2).replace('.', ',');
    } else if (campoAlterado === 'litros' && litros > 0 && total > 0 && preco === 0) {
      const calcPreco = Math.round((total * 10000) / litros);
      this.formAbastecer.preco_litro = (calcPreco / 1000).toFixed(3).replace('.', ',');
    }
  },

  async salvarAbastecimento() {
    if (!this.formAbastecer.veiculo_id) {
      return this.mostrarToast('Selecione o veículo', 'aviso');
    }

    const valorTotal = Utils.parseMoeda(this.formAbastecer.valor_total_reais);
    const precoLitro = Utils.parseMilesimos(this.formAbastecer.preco_litro);
    const litros = Utils.parseMilesimos(this.formAbastecer.litros);

    if (valorTotal <= 0 && litros <= 0) {
      return this.mostrarToast('Informe o valor pago ou os litros abastecidos', 'aviso');
    }

    const hodometro = Math.max(0, parseInt(this.formAbastecer.hodometro || '0', 10) || 0);
    const payload = {
      veiculo_id: this.formAbastecer.veiculo_id,
      data_em: this.formAbastecer.data_br || Utils.hojeBr(),
      hodometro,
      valor_total_centavos: valorTotal,
      preco_litro_milesimos: precoLitro,
      litros_milesimos: litros,
      tipo_combustivel: this.formAbastecer.tipo_combustivel || 'gasolina',
      tanque_cheio: this.formAbastecer.tanque_cheio ? 1 : 0,
      posto_nome: Utils.sanitizar(this.formAbastecer.posto_nome) || null,
      observacoes: Utils.sanitizar(this.formAbastecer.observacoes) || null
    };

    this.salvandoAbastecer = true;
    try {
      if (this.formAbastecer.id) {
        await API.put(`/abastecimentos/${this.formAbastecer.id}`, payload);
        this.mostrarToast('Abastecimento atualizado!', 'sucesso');
        this.modalAbastecer = false;
        await this.carregarDadosFase1();
      } else {
        const res = await API.post('/abastecimentos', payload);
        this.modalAbastecer = false;
        if (res._enfileirado) {
          const v = this.veiculos.find((x) => x.id === payload.veiculo_id);
          if (v && hodometro > v.hodometro_atual) v.hodometro_atual = hodometro;
          this.abastecimentos.unshift({
            ...res.item,
            id: `offline_${res.client_id}`,
            data_em: Utils.dataBrParaUtcIni(payload.data_em) || new Date().toISOString(),
            veiculo_nome: v ? v.nome : 'Veículo',
            _pendente: true
          });
          this.recalcularTco();
          this.mostrarToast('Salvo offline! Será enviado assim que o sinal voltar.', 'aviso');
        } else {
          this.mostrarToast('Abastecimento registrado!', 'sucesso');
          await this.carregarDadosFase1();
        }
      }
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao salvar abastecimento', 'erro');
    } finally {
      this.salvandoAbastecer = false;
    }
  },

  confirmarExcluirAbastecimento(item) {
    if (item._pendente) {
      return this.mostrarToast('Este item está na fila offline aguardando envio.', 'aviso');
    }
    this.abrirConfirmacao({
      titulo: 'Excluir abastecimento?',
      mensagem: `Remover lançamento de ${Utils.formatarMoeda(item.valor_total_centavos)}?`,
      textoBotao: 'Excluir',
      onConfirm: async () => {
        try {
          await API.delete(`/abastecimentos/${item.id}`);
          this.mostrarToast('Abastecimento excluído', 'info');
          await this.carregarDadosFase1();
        } catch (e) {
          this.mostrarToast(e.message || 'Erro ao excluir abastecimento', 'erro');
        }
      }
    });
  }
};

window.AbastecerModule = AbastecerModule;
