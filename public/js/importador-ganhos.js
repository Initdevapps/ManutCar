// Importador de Ganhos CSV / PDF (Uber, 99, iFood e generico) com cota server-side.

const MESES_PT = {
  jan: '01', fev: '02', mar: '03', abr: '04', mai: '05', jun: '06',
  jul: '07', ago: '08', set: '09', out: '10', nov: '11', dez: '12'
};

function normalizarDataGanho(texto) {
  const s = String(texto || '').trim();
  let m = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;

  m = s.match(/\b(\d{2})\/(\d{2})\/(\d{2,4})\b/);
  if (m) {
    const ano = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${ano}-${m[2]}-${m[1]}`;
  }

  m = s.toLowerCase().match(/\b(\d{1,2})\s+de\s+([a-z]{3})[a-z]*\s+(?:de\s+)?(\d{4})\b/);
  if (m && MESES_PT[m[2]]) {
    return `${m[3]}-${MESES_PT[m[2]]}-${m[1].padStart(2, '0')}`;
  }
  return null;
}

function normalizarValorCentavos(texto) {
  if (typeof texto === 'number') return Math.round(texto * 100);
  const s = String(texto || '').replace(/R\$\s*/gi, '').trim();
  if (!s) return 0;
  // Detecta padrao BR (1.234,56) vs US (1,234.56)
  let limpo;
  if (/,\d{1,2}$/.test(s)) {
    limpo = s.replace(/\./g, '').replace(',', '.');
  } else {
    limpo = s.replace(/,/g, '');
  }
  const num = parseFloat(limpo.replace(/[^\d.-]/g, ''));
  return Number.isNaN(num) ? 0 : Math.round(num * 100);
}

function detectarPlataforma(texto, padrao = 'uber') {
  const low = String(texto || '').toLowerCase();
  if (low.includes('uber')) return 'uber';
  if (low.includes('99') || low.includes('didi')) return '99';
  if (low.includes('ifood')) return 'ifood';
  if (low.includes('indrive')) return 'indrive';
  if (low.includes('particular')) return 'particular';
  return padrao;
}

function gerarClientIdImportacao(veiculoId, dataBr, plataforma, valorCentavos, ocorrencia) {
  const base = `imp_${veiculoId.slice(0, 8)}_${dataBr}_${plataforma}_${valorCentavos}_${ocorrencia}`;
  return base.slice(0, 64);
}

function parseGanhosCsv(texto, plataformaPadrao) {
  const linhas = CsvUtils.parseCsv(texto);
  if (linhas.length === 0) return [];

  const cab = linhas[0].map((c) => c.toLowerCase());
  const temCabecalho = cab.some((c) =>
    /data|date|valor|ganho|amount|fare|receb|total|km|dist|plat|app/.test(c)
  );

  let idxData = cab.findIndex((c) => /data|date|dia/.test(c));
  let idxValor = cab.findIndex((c) => /liquido|ganho|valor|total|fare|amount|receb/.test(c));
  let idxKm = cab.findIndex((c) => /km|dist/.test(c));
  let idxPlat = cab.findIndex((c) => /plat|app|origem/.test(c));
  let idxObs = cab.findIndex((c) => /obs|desc|nota|corrida/.test(c));

  const inicio = temCabecalho ? 1 : 0;
  const platArquivo = detectarPlataforma(texto.slice(0, 400), plataformaPadrao);
  const itens = [];

  for (let i = inicio; i < linhas.length; i++) {
    const cols = linhas[i];
    if (!cols.length) continue;

    let dataBr = idxData >= 0 ? normalizarDataGanho(cols[idxData]) : null;
    if (!dataBr) {
      for (const c of cols) {
        dataBr = normalizarDataGanho(c);
        if (dataBr) break;
      }
    }

    let valorCentavos = 0;
    if (idxValor >= 0) {
      valorCentavos = normalizarValorCentavos(cols[idxValor]);
    } else {
      for (let j = cols.length - 1; j >= 0; j--) {
        if (j === idxData) continue;
        const v = normalizarValorCentavos(cols[j]);
        if (v > 0) {
          valorCentavos = v;
          break;
        }
      }
    }

    if (!dataBr || valorCentavos <= 0) continue;

    const kmMilesimos = idxKm >= 0 ? Utils.parseMilesimos(cols[idxKm]) : 0;
    const plataforma = idxPlat >= 0
      ? detectarPlataforma(cols[idxPlat], platArquivo)
      : platArquivo;
    const obs = idxObs >= 0 ? Utils.sanitizar(cols[idxObs]).slice(0, 200) : 'Importado via CSV';

    itens.push({
      selecionado: true,
      data_br: dataBr,
      plataforma,
      valor_centavos: valorCentavos,
      km_rodados_milesimos: Math.max(0, kmMilesimos),
      observacoes: obs || 'Importado via CSV'
    });
  }

  return itens;
}

function parseGanhosPdfTexto(texto, plataformaPadrao) {
  const platArquivo = detectarPlataforma(texto, plataformaPadrao);
  const linhas = String(texto || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const itens = [];
  let ultimaData = Utils.hojeBr();

  for (const linha of linhas) {
    const dataEncontrada = normalizarDataGanho(linha);
    if (dataEncontrada) ultimaData = dataEncontrada;

    const valores = linha.match(/-?\s*R\$\s*-?\d{1,3}(?:\.\d{3})*,\d{2}/gi) || [];
    if (!valores.length) continue;

    // Ignora linhas de resumo, totalizacao, taxas ou saques
    if (/saldo\s+anterior|taxa\s+de\s+servi[cç]o|imposto|\bsub?total\b|\btotal\s+(geral|da\s+semana|do\s+m[eê]s|l[ií]quido|bruto)|\bresumo\b|\bsaque\b/i.test(linha)) {
      continue;
    }

    const ultimoValorStr = valores[valores.length - 1];
    if (ultimoValorStr.includes('-')) continue;
    const valorCentavos = normalizarValorCentavos(ultimoValorStr);
    if (valorCentavos <= 0) continue;

    const kmMatch = linha.match(/(\d+(?:[.,]\d+)?)\s*km\b/i);
    const kmMilesimos = kmMatch ? Utils.parseMilesimos(kmMatch[1]) : 0;

    itens.push({
      selecionado: true,
      data_br: dataEncontrada || ultimaData,
      plataforma: detectarPlataforma(linha, platArquivo),
      valor_centavos: valorCentavos,
      km_rodados_milesimos: Math.max(0, kmMilesimos),
      observacoes: 'Importado via PDF'
    });
  }

  return itens;
}

const ImportadorGanhosModule = {
  modalImportarGanhos: false,
  importGanhosVeiculoId: '',
  importGanhosPlataforma: 'uber',
  importGanhosLendo: false,
  importGanhosEnviando: false,
  importGanhosItens: [],
  importGanhosArquivoNome: '',
  cotaImportacao: { usadas: 0, limite: 5, plano: 'free', mes_ref: '' },

  async abrirModalImportarGanhos() {
    if (!this.veiculos.length) {
      this.mostrarToast('Cadastre seu veículo na Garagem primeiro!', 'aviso');
      this.abaAtiva = 'garagem';
      return;
    }
    const v = this.veiculoAtual();
    this.importGanhosVeiculoId = v ? v.id : this.veiculos[0].id;
    this.importGanhosPlataforma = 'uber';
    this.importGanhosItens = [];
    this.importGanhosArquivoNome = '';
    this.modalImportarGanhos = true;
    await this.carregarCotaImportacao();
  },

  fecharModalImportarGanhos() {
    this.modalImportarGanhos = false;
  },

  async carregarCotaImportacao() {
    try {
      const res = await API.get('/ganhos/cota-importacao');
      this.cotaImportacao = {
        usadas: Number(res.usadas || 0),
        limite: res.limite === null ? null : Number(res.limite || 5),
        plano: res.plano || this.planoAtual,
        mes_ref: res.mes_ref || ''
      };
    } catch (_) {
      // Mantem estado anterior em caso de indisponibilidade
    }
  },

  async processarArquivoGanhos(event) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    this.importGanhosArquivoNome = file.name;
    this.importGanhosLendo = true;
    this.importGanhosItens = [];

    try {
      const ext = file.name.toLowerCase();
      let itens = [];
      if (ext.endsWith('.pdf') || file.type === 'application/pdf') {
        const texto = await PdfLoader.extrairTexto(file);
        itens = parseGanhosPdfTexto(texto, this.importGanhosPlataforma);
      } else {
        const texto = await file.text();
        itens = parseGanhosCsv(texto, this.importGanhosPlataforma);
      }

      if (!itens.length) {
        this.mostrarToast('Nenhum ganho reconhecido no arquivo. Verifique se há datas e valores em R$.', 'aviso');
      } else {
        this.importGanhosItens = itens.slice(0, 200);
        this.mostrarToast(`${this.importGanhosItens.length} lançamento(s) detectado(s) para revisão.`, 'sucesso');
      }
    } catch (e) {
      this.mostrarToast(e.message || 'Erro ao ler o arquivo de ganhos', 'erro');
    } finally {
      this.importGanhosLendo = false;
      if (event?.target) event.target.value = '';
    }
  },

  totalImportacaoSelecionado() {
    let qtd = 0;
    let totalCentavos = 0;
    for (const item of this.importGanhosItens) {
      if (!item.selecionado) continue;
      qtd += 1;
      totalCentavos += Number(item.valor_centavos || 0);
    }
    return { qtd, totalCentavos };
  },

  async confirmarImportacaoGanhos() {
    if (!this.importGanhosVeiculoId) {
      return this.mostrarToast('Selecione o veículo de destino', 'aviso');
    }
    const selecionados = this.importGanhosItens.filter((i) => i.selecionado);
    if (!selecionados.length) {
      return this.mostrarToast('Selecione pelo menos 1 item para importar', 'aviso');
    }

    this.importGanhosEnviando = true;
    try {
      const ocorrencias = new Map();
      const itens = selecionados.map((item) => {
        const plat = item.plataforma || this.importGanhosPlataforma;
        const chave = `${item.data_br}|${plat}|${item.valor_centavos}`;
        const n = (ocorrencias.get(chave) || 0) + 1;
        ocorrencias.set(chave, n);
        return {
          plataforma: plat,
          valor_centavos: item.valor_centavos,
          km_rodados_milesimos: item.km_rodados_milesimos || 0,
          data_em: item.data_br,
          observacoes: item.observacoes || 'Importado',
          client_id: gerarClientIdImportacao(
            this.importGanhosVeiculoId,
            item.data_br,
            plat,
            item.valor_centavos,
            n
          )
        };
      });

      const res = await API.post('/ganhos/importar', {
        veiculo_id: this.importGanhosVeiculoId,
        itens
      });

      if (res.cota) this.cotaImportacao = res.cota;
      this.modalImportarGanhos = false;
      const dupMsg = res.ignorados_duplicados > 0
        ? ` (${res.ignorados_duplicados} duplicado(s) ignorado(s))`
        : '';
      this.mostrarToast(`${res.importados} ganho(s) importado(s)${dupMsg}!`, 'sucesso');
      await this.carregarDadosFase1();
    } catch (e) {
      if (e.data?.code === 'PRO_REQUIRED') {
        this.mostrarToast(e.message, 'aviso');
      } else {
        this.mostrarToast(e.message || 'Erro ao importar ganhos', 'erro');
      }
    } finally {
      this.importGanhosEnviando = false;
    }
  }
};

window.ImportadorGanhosModule = ImportadorGanhosModule;
