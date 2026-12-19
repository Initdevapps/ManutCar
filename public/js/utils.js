// Helpers compartilhados do frontend ManutCar (> init --dev)
// Moeda em centavos, quantidades/preco-litro em milesimos e datas em America/Sao_Paulo (-03:00).

const Utils = {
  formatarMoeda(centavos) {
    if (centavos === null || centavos === undefined || Number.isNaN(Number(centavos))) {
      return 'R$ 0,00';
    }
    const num = Number(centavos);
    const sinal = num < 0 ? '-' : '';
    const reais = (Math.abs(num) / 100).toFixed(2);
    return `${sinal}R$ ${reais.replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
  },

  parseMoeda(valor) {
    if (typeof valor === 'number') return Math.round(valor);
    if (!valor) return 0;
    const limpo = String(valor).replace(/[^\d,-]/g, '').replace(',', '.');
    const parsed = parseFloat(limpo);
    return Number.isNaN(parsed) ? 0 : Math.round(parsed * 100);
  },

  // Preco por litro em milesimos (ex.: 5899 -> R$ 5,899)
  formatarPrecoLitro(milesimos) {
    if (milesimos === null || milesimos === undefined || Number.isNaN(Number(milesimos))) {
      return 'R$ 0,000';
    }
    const reais = (Number(milesimos) / 1000).toFixed(3);
    return `R$ ${reais.replace('.', ',')}`;
  },

  // Litros em milesimos (ex.: 42350 -> 42,35 L)
  formatarLitros(milesimos) {
    if (!milesimos || Number.isNaN(Number(milesimos))) return '0,00 L';
    return `${(Number(milesimos) / 1000).toFixed(2).replace('.', ',')} L`;
  },

  // Km inteiro ou fracionado em milesimos
  formatarKm(km, isMilesimos = false) {
    if (km === null || km === undefined || Number.isNaN(Number(km))) return '0 km';
    const valor = isMilesimos ? Number(km) / 1000 : Number(km);
    const formatado = isMilesimos
      ? valor.toFixed(1).replace('.', ',')
      : Math.round(valor).toLocaleString('pt-BR');
    return `${formatado} km`;
  },

  // Converte string decimal (ex.: "42,35" ou "5.899") para inteiro em milesimos
  parseMilesimos(valor) {
    if (typeof valor === 'number') return Math.round(valor);
    if (!valor) return 0;
    const limpo = String(valor).replace(/[^\d,.-]/g, '').replace(',', '.');
    const parsed = parseFloat(limpo);
    return Number.isNaN(parsed) ? 0 : Math.round(parsed * 1000);
  },

  hojeBr() {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  },

  utcParaDataBr(utcString) {
    if (!utcString) return '';
    const d = new Date(utcString);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(d);
  },

  dataBrParaUtcIni(dataBr) {
    if (!dataBr) return null;
    return new Date(`${dataBr}T00:00:00-03:00`).toISOString();
  },

  dataBrParaUtcFim(dataBr) {
    if (!dataBr) return null;
    return new Date(`${dataBr}T23:59:59.999-03:00`).toISOString();
  },

  formatarDataBr(dataBr) {
    if (!dataBr) return '';
    const partes = String(dataBr).slice(0, 10).split('-');
    if (partes.length !== 3) return dataBr;
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  },

  formatarDataHoraBr(utcString) {
    if (!utcString) return '';
    const d = new Date(utcString);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(d);
  },

  gerarClientId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return `mc_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
  },

  debounce(fn, ms) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), ms);
    };
  },

  toast(mensagem, tipo = 'info') {
    window.dispatchEvent(new CustomEvent('app:toast', { detail: { mensagem, tipo } }));
  },

  validarEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
  },

  validarSenha(senha) {
    return typeof senha === 'string' && senha.length >= 8;
  },

  sanitizar(str) {
    return String(str || '').trim();
  },

  limparObjeto(obj) {
    const limpo = {};
    for (const [k, v] of Object.entries(obj || {})) {
      if (v !== null && v !== undefined && v !== '') limpo[k] = v;
    }
    return limpo;
  }
};

window.Utils = Utils;
