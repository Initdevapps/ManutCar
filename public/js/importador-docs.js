// Importador de Documentos PDF (CRLV-e e CNH Digital) usando PdfLoader sob demanda.

const UFS_BR_DOC = new Set([
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
]);

function normalizarDataDocBr(str) {
  const m = String(str || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!m) return '';
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function mapearCombustivelCrlv(texto) {
  const up = String(texto || '').toUpperCase();
  if (up.includes('ALCOOL/GASOL') || up.includes('ETANOL/GASOL') || up.includes('FLEX')) return 'flex';
  if (up.includes('ELETRICO/GASOL') || up.includes('HIBRIDO')) return 'hibrido';
  if (up.includes('ELETRICO')) return 'eletrico';
  if (up.includes('DIESEL')) return 'diesel';
  if (up.includes('GNV') || up.includes('GAS NATURAL')) return 'gnv';
  if (up.includes('ETANOL') || up.includes('ALCOOL')) return 'etanol';
  if (up.includes('GASOLINA')) return 'gasolina';
  return 'flex';
}

function extrairDadosCrlv(texto) {
  const raw = String(texto || '');
  const upper = raw.toUpperCase();
  const resultado = {
    placa: '',
    uf: '',
    ano: '',
    marca: '',
    modelo: '',
    tipo_combustivel: '',
    exercicio: ''
  };

  // Placa Mercosul (ABC1D23) ou Antiga (ABC-1234 / ABC1234)
  const placaMatch = upper.match(/\b([A-Z]{3}[0-9][A-Z0-9][0-9]{2}|[A-Z]{3}-[0-9]{4})\b/);
  if (placaMatch) resultado.placa = placaMatch[1].replace('-', '');

  // UF por contexto de placa/municipio ou sigla isolada apos barra (ex.: SAO PAULO / SP)
  const ufBarra = upper.match(/\b[A-Z\s]{3,25}\s*[\/-]\s*([A-Z]{2})\b/);
  if (ufBarra && UFS_BR_DOC.has(ufBarra[1])) {
    resultado.uf = ufBarra[1];
  } else {
    const ufLabel = upper.match(/\bUF\b[:\s-]*([A-Z]{2})\b/);
    if (ufLabel && UFS_BR_DOC.has(ufLabel[1])) resultado.uf = ufLabel[1];
  }

  // Ano Modelo / Fabricacao
  const anoMod = upper.match(/ANO\s+MODELO[:\s]*(\d{4})/) || upper.match(/ANO\s+FAB[^\d]{0,12}(\d{4})/);
  if (anoMod) {
    resultado.ano = anoMod[1];
  } else {
    const anos = upper.match(/\b(199\d|20[0-3]\d)\b/g) || [];
    if (anos.length) resultado.ano = anos[anos.length - 1];
  }

  // Exercicio (ano do licenciamento)
  const exerc = upper.match(/EXERC[IÍ]CIO[:\s]*(\d{4})/);
  if (exerc) resultado.exercicio = exerc[1];

  // Marca / Modelo (padrao CRLV-e: "VW/GOL 1.0", "CHEV/ONIX 1.0MT", "FIAT/ARGO")
  const marcaModeloMatch = upper.match(
    /(?:MARCA\s*\/\s*MODELO[^\n]*\n?|\b)(VW|VOLKSWAGEN|CHEVROLET|CHEV|GM|FIAT|FORD|HONDA|HYUNDAI|TOYOTA|RENAULT|NISSAN|JEEP|PEUGEOT|CITROEN|CAOA|CHERY|BYD|MITSUBISHI|YAMAHA|KAWASAKI|SUZUKI)\s*[\/\s]+([A-Z0-9\s.-]{2,35})/
  );
  if (marcaModeloMatch) {
    const alias = { VW: 'Volkswagen', CHEV: 'Chevrolet', GM: 'Chevrolet' };
    const mRaw = marcaModeloMatch[1];
    resultado.marca = alias[mRaw] || (mRaw[0] + mRaw.slice(1).toLowerCase());
    resultado.modelo = marcaModeloMatch[2].split(/\n|\s{2,}/)[0].trim().slice(0, 50);
  }

  // Combustivel
  const combLinha = upper.match(/COMBUST[IÍ]VEL[:\s]*([A-Z\/\s]{3,30})/);
  resultado.tipo_combustivel = mapearCombustivelCrlv(combLinha ? combLinha[1] : upper);

  return resultado;
}

function extrairDadosCnh(texto) {
  const upper = String(texto || '').toUpperCase();
  const resultado = {
    validade_br: '',
    categoria: '',
    ear: false
  };

  // Validade da CNH
  const valMatch =
    upper.match(/VALIDADE[:\s]*(\d{2}\/\d{2}\/\d{4})/) ||
    upper.match(/V[AÁ]LIDA\s+AT[EÉ][:\s]*(\d{2}\/\d{2}\/\d{4})/);

  if (valMatch) {
    resultado.validade_br = normalizarDataDocBr(valMatch[1]);
  } else {
    // Fallback: pega a maior data futura encontrada no documento
    const datas = (upper.match(/\b\d{2}\/\d{2}\/\d{4}\b/g) || [])
      .map(normalizarDataDocBr)
      .filter(Boolean)
      .sort();
    if (datas.length) resultado.validade_br = datas[datas.length - 1];
  }

  // Categoria (A, B, AB, C, D, E, AC, AD, AE)
  const catMatch = upper.match(/CAT\.?\s*HAB\.?[:\s]*([A-E]{1,2})\b/) ||
    upper.match(/CATEGORIA[:\s]*([A-E]{1,2})\b/);
  if (catMatch) resultado.categoria = catMatch[1];

  resultado.ear = /\bEAR\b|EXERCE\s+ATIVIDADE\s+REMUNERADA/.test(upper);

  return resultado;
}

const ImportadorDocsModule = {
  importandoDocPdf: false,

  async importarCrlvPdf(event) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    this.importandoDocPdf = true;
    try {
      const texto = await PdfLoader.extrairTexto(file);
      const dados = extrairDadosCrlv(texto);
      const encontrados = [];

      if (dados.placa) { this.formVeiculo.placa = dados.placa; encontrados.push('placa'); }
      if (dados.uf) { this.formVeiculo.uf = dados.uf; encontrados.push('UF'); }
      if (dados.ano) { this.formVeiculo.ano = dados.ano; encontrados.push('ano'); }
      if (dados.marca) { this.formVeiculo.marca = dados.marca; encontrados.push('marca'); }
      if (dados.modelo) { this.formVeiculo.modelo = dados.modelo; encontrados.push('modelo'); }
      if (dados.tipo_combustivel) {
        this.formVeiculo.tipo_combustivel = dados.tipo_combustivel;
        encontrados.push('combustível');
      }
      this.preencherNomeAutomaticoVeiculo();

      if (encontrados.length) {
        this.mostrarToast(`CRLV lido! Campos preenchidos: ${encontrados.join(', ')}. Revise antes de salvar.`, 'sucesso');
      } else {
        this.mostrarToast('PDF lido, mas não reconhecemos campos de CRLV-e. Preencha manualmente.', 'aviso');
      }
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao ler PDF do CRLV', 'erro');
    } finally {
      this.importandoDocPdf = false;
      if (event?.target) event.target.value = '';
    }
  },

  async importarCnhPdf(event) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    if (!this.veiculos.length) {
      this.mostrarToast('Cadastre seu veículo na Garagem primeiro!', 'aviso');
      if (event?.target) event.target.value = '';
      return;
    }

    this.importandoDocPdf = true;
    try {
      const texto = await PdfLoader.extrairTexto(file);
      const dados = extrairDadosCnh(texto);
      const v = this.veiculoAtual() || this.veiculos[0];

      const catTxt = dados.categoria ? ` Cat. ${dados.categoria}` : '';
      const earTxt = dados.ear ? ' (EAR)' : '';

      this.formManutencao = {
        id: null,
        veiculo_id: v.id,
        data_br: Utils.hojeBr(),
        hodometro: String(v.hodometro_atual || 0),
        tipo_servico: 'cnh',
        descricao: `Renovação CNH${catTxt}${earTxt}`,
        custo_reais: '',
        oficina_nome: 'Detran',
        proximo_km: '',
        proxima_data_br: dados.validade_br || '',
        pago: false,
        observacoes: 'Importado de CNH Digital (PDF)'
      };
      this.modalManutencao = true;

      if (dados.validade_br) {
        this.mostrarToast(`CNH lida! Validade detectada: ${Utils.formatarDataBr(dados.validade_br)}. Confira e salve.`, 'sucesso');
      } else {
        this.mostrarToast('PDF lido, mas a validade da CNH não foi identificada. Informe manualmente.', 'aviso');
      }
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao ler PDF da CNH', 'erro');
    } finally {
      this.importandoDocPdf = false;
      if (event?.target) event.target.value = '';
    }
  }
};

window.ImportadorDocsModule = ImportadorDocsModule;
