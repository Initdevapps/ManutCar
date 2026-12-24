// Utilitario CSV RFC 4180 puro (geracao com BOM UTF-8 para Excel PT-BR e parser seguro).

const CsvUtils = {
  escaparCampo(valor, separador = ';') {
    if (valor === null || valor === undefined) return '';
    let str = String(valor);
    if (typeof valor !== 'number' && /^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    const precisaAspas =
      str.includes(separador) || str.includes('"') || str.includes('\n') || str.includes('\r');
    if (!precisaAspas) return str;
    return `"${str.replace(/"/g, '""')}"`;
  },

  gerarCsv(cabecalhos, linhas, opcoes = {}) {
    const separador = opcoes.separador || ';';
    const comBom = opcoes.comBom !== false;
    const out = [];

    if (Array.isArray(cabecalhos) && cabecalhos.length > 0) {
      out.push(cabecalhos.map((c) => this.escaparCampo(c, separador)).join(separador));
    }

    for (const linha of linhas || []) {
      out.push(linha.map((v) => this.escaparCampo(v, separador)).join(separador));
    }

    const corpo = out.join('\r\n');
    return comBom ? `\uFEFF${corpo}` : corpo;
  },

  detectarSeparador(texto) {
    const primeiraLinha = String(texto || '').split(/\r?\n/).find((l) => l.trim().length > 0) || '';
    const qtdPontoVirgula = (primeiraLinha.match(/;/g) || []).length;
    const qtdVirgula = (primeiraLinha.match(/,/g) || []).length;
    const qtdTab = (primeiraLinha.match(/\t/g) || []).length;
    if (qtdTab > qtdPontoVirgula && qtdTab > qtdVirgula) return '\t';
    return qtdPontoVirgula >= qtdVirgula ? ';' : ',';
  },

  parseCsv(texto, separadorOpcional = null) {
    const limpo = String(texto || '').replace(/^\uFEFF/, '');
    if (!limpo.trim()) return [];
    const sep = separadorOpcional || this.detectarSeparador(limpo);

    const linhas = [];
    let linhaAtual = [];
    let campoAtual = '';
    let emAspas = false;

    for (let i = 0; i < limpo.length; i++) {
      const ch = limpo[i];
      const prox = limpo[i + 1];

      if (emAspas) {
        if (ch === '"' && prox === '"') {
          campoAtual += '"';
          i += 1;
        } else if (ch === '"') {
          emAspas = false;
        } else {
          campoAtual += ch;
        }
        continue;
      }

      if (ch === '"') {
        emAspas = true;
      } else if (ch === sep) {
        linhaAtual.push(campoAtual.trim());
        campoAtual = '';
      } else if (ch === '\r' && prox === '\n') {
        linhaAtual.push(campoAtual.trim());
        if (linhaAtual.some((c) => c !== '')) linhas.push(linhaAtual);
        linhaAtual = [];
        campoAtual = '';
        i += 1;
      } else if (ch === '\n' || ch === '\r') {
        linhaAtual.push(campoAtual.trim());
        if (linhaAtual.some((c) => c !== '')) linhas.push(linhaAtual);
        linhaAtual = [];
        campoAtual = '';
      } else {
        campoAtual += ch;
      }
    }

    linhaAtual.push(campoAtual.trim());
    if (linhaAtual.some((c) => c !== '')) linhas.push(linhaAtual);
    return linhas;
  },

  baixarArquivo(conteudo, nomeArquivo, mimeType = 'text/csv;charset=utf-8') {
    const blob = new Blob([conteudo], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = nomeArquivo;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
};

window.CsvUtils = CsvUtils;
