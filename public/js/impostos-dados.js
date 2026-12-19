// Tabela tributaria das 27 UFs brasileiras (IPVA, desconto a vista, licenciamento
// e calendario por final de placa) + motor puro de calculo em centavos (INTEGER).

const IMPOSTOS_27_UFS = {
  AC: { nome: 'Acre', carro: 2.0, moto: 1.0, desconto: 10, licCentavos: 24500, parcelas: 3, mesBaseIpva: 1, mesBaseLic: 4 },
  AL: { nome: 'Alagoas', carro: 3.0, moto: 2.0, desconto: 5, licCentavos: 19800, parcelas: 6, mesBaseIpva: 1, mesBaseLic: 5 },
  AP: { nome: 'Amapá', carro: 3.0, moto: 1.5, desconto: 20, licCentavos: 22000, parcelas: 6, mesBaseIpva: 3, mesBaseLic: 5 },
  AM: { nome: 'Amazonas', carro: 3.0, moto: 2.0, desconto: 10, licCentavos: 21500, parcelas: 3, mesBaseIpva: 1, mesBaseLic: 3 },
  BA: { nome: 'Bahia', carro: 2.5, moto: 2.5, desconto: 8, licCentavos: 15500, parcelas: 5, mesBaseIpva: 2, mesBaseLic: 4 },
  CE: { nome: 'Ceará', carro: 3.0, moto: 2.0, desconto: 5, licCentavos: 21000, parcelas: 5, mesBaseIpva: 1, mesBaseLic: 4 },
  DF: { nome: 'Distrito Federal', carro: 3.5, moto: 2.0, desconto: 10, licCentavos: 13500, parcelas: 6, mesBaseIpva: 2, mesBaseLic: 9 },
  ES: { nome: 'Espírito Santo', carro: 2.0, moto: 1.0, desconto: 15, licCentavos: 23000, parcelas: 6, mesBaseIpva: 4, mesBaseLic: 9 },
  GO: { nome: 'Goiás', carro: 3.75, moto: 3.0, desconto: 8, licCentavos: 24000, parcelas: 10, mesBaseIpva: 1, mesBaseLic: 9 },
  MA: { nome: 'Maranhão', carro: 2.5, moto: 2.0, desconto: 10, licCentavos: 18500, parcelas: 3, mesBaseIpva: 2, mesBaseLic: 6 },
  MT: { nome: 'Mato Grosso', carro: 3.0, moto: 2.5, desconto: 5, licCentavos: 14500, parcelas: 8, mesBaseIpva: 3, mesBaseLic: 5 },
  MS: { nome: 'Mato Grosso do Sul', carro: 3.5, moto: 2.0, desconto: 15, licCentavos: 23500, parcelas: 5, mesBaseIpva: 1, mesBaseLic: 4 },
  MG: { nome: 'Minas Gerais', carro: 4.0, moto: 2.0, desconto: 3, licCentavos: 3518, parcelas: 3, mesBaseIpva: 2, mesBaseLic: 8 },
  PA: { nome: 'Pará', carro: 2.5, moto: 1.0, desconto: 10, licCentavos: 21500, parcelas: 3, mesBaseIpva: 1, mesBaseLic: 4 },
  PB: { nome: 'Paraíba', carro: 2.5, moto: 2.5, desconto: 10, licCentavos: 21000, parcelas: 3, mesBaseIpva: 1, mesBaseLic: 4 },
  PR: { nome: 'Paraná', carro: 3.5, moto: 3.5, desconto: 6, licCentavos: 9100, parcelas: 5, mesBaseIpva: 1, mesBaseLic: 8 },
  PE: { nome: 'Pernambuco', carro: 2.4, moto: 2.0, desconto: 7, licCentavos: 19500, parcelas: 10, mesBaseIpva: 2, mesBaseLic: 6 },
  PI: { nome: 'Piauí', carro: 2.5, moto: 2.0, desconto: 15, licCentavos: 19000, parcelas: 3, mesBaseIpva: 1, mesBaseLic: 4 },
  RJ: { nome: 'Rio de Janeiro', carro: 4.0, moto: 2.0, desconto: 3, licCentavos: 26865, parcelas: 3, mesBaseIpva: 1, mesBaseLic: 5 },
  RN: { nome: 'Rio Grande do Norte', carro: 3.0, moto: 2.0, desconto: 5, licCentavos: 12000, parcelas: 7, mesBaseIpva: 2, mesBaseLic: 4 },
  RS: { nome: 'Rio Grande do Sul', carro: 3.0, moto: 2.0, desconto: 6, licCentavos: 10500, parcelas: 6, mesBaseIpva: 1, mesBaseLic: 4 },
  RO: { nome: 'Rondônia', carro: 3.0, moto: 2.0, desconto: 10, licCentavos: 18500, parcelas: 3, mesBaseIpva: 1, mesBaseLic: 4 },
  RR: { nome: 'Roraima', carro: 3.0, moto: 2.0, desconto: 10, licCentavos: 14500, parcelas: 6, mesBaseIpva: 2, mesBaseLic: 4 },
  SC: { nome: 'Santa Catarina', carro: 2.0, moto: 1.0, desconto: 0, licCentavos: 15000, parcelas: 3, mesBaseIpva: 1, mesBaseLic: 4 },
  SP: { nome: 'São Paulo', carro: 4.0, moto: 2.0, desconto: 3, licCentavos: 16022, parcelas: 5, mesBaseIpva: 1, mesBaseLic: 7 },
  SE: { nome: 'Sergipe', carro: 2.5, moto: 2.0, desconto: 10, licCentavos: 19000, parcelas: 10, mesBaseIpva: 1, mesBaseLic: 4 },
  TO: { nome: 'Tocantins', carro: 2.0, moto: 2.0, desconto: 10, licCentavos: 11500, parcelas: 10, mesBaseIpva: 1, mesBaseLic: 10 }
};

function extrairFinalPlaca(placa) {
  const digitos = String(placa || '').replace(/\D/g, '');
  if (!digitos) return 1;
  return Number(digitos[digitos.length - 1]);
}

function ultimoDiaMes(ano, mes) {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

function montarDataBr(ano, mes, dia) {
  const mesAjustado = Math.max(1, Math.min(12, mes));
  const maxDia = ultimoDiaMes(ano, mesAjustado);
  const diaFinal = Math.max(1, Math.min(maxDia, dia));
  return `${ano}-${String(mesAjustado).padStart(2, '0')}-${String(diaFinal).padStart(2, '0')}`;
}

const ImpostosDados = {
  UFS: IMPOSTOS_27_UFS,

  obterRegraUf(uf) {
    const sigla = String(uf || '').trim().toUpperCase();
    return IMPOSTOS_27_UFS[sigla] ? { sigla, ...IMPOSTOS_27_UFS[sigla] } : null;
  },

  calcular({ uf, fipeCentavos, placa, anoReferencia, categoria = 'carro', modalidade = 'cota_unica' }) {
    const regra = this.obterRegraUf(uf);
    if (!regra) return null;

    const ano = Number(anoReferencia) || new Date().getFullYear();
    const baseCentavos = Math.max(0, Math.round(Number(fipeCentavos) || 0));
    const aliquota = categoria === 'moto' ? regra.moto : regra.carro;
    const finalPlaca = extrairFinalPlaca(placa);

    const ipvaBrutoCentavos = Math.round((baseCentavos * aliquota) / 100);
    const descontoCentavos = Math.round((ipvaBrutoCentavos * regra.desconto) / 100);
    const ipvaAVistaCentavos = Math.max(0, ipvaBrutoCentavos - descontoCentavos);
    const licenciamentoCentavos = regra.licCentavos;

    // Dia de vencimento varia conforme final da placa (10 + digito)
    const diaBase = 10 + (finalPlaca === 0 ? 10 : finalPlaca);
    const mesIpva1 = regra.mesBaseIpva;
    // Licenciamento costuma escalonar por final de placa a partir de mesBaseLic
    const deslocamentoLic = finalPlaca === 0 ? 5 : Math.min(5, Math.floor((finalPlaca - 1) / 2));
    const mesLic = Math.min(12, regra.mesBaseLic + deslocamentoLic);

    const vencimentos = [];
    const qtdParcelas = modalidade === 'parcelado' ? Math.min(regra.parcelas, 6) : 1;

    if (ipvaBrutoCentavos > 0) {
      if (qtdParcelas === 1) {
        vencimentos.push({
          tipo_servico: 'ipva',
          descricao: `IPVA ${ano} (${regra.sigla}) - Cota Única`,
          custo_centavos: ipvaAVistaCentavos,
          data_vencimento: montarDataBr(ano, mesIpva1, diaBase)
        });
      } else {
        const valorParcela = Math.floor(ipvaBrutoCentavos / qtdParcelas);
        const resto = ipvaBrutoCentavos - valorParcela * qtdParcelas;
        for (let i = 0; i < qtdParcelas; i++) {
          const mesParcela = Math.min(12, mesIpva1 + i);
          vencimentos.push({
            tipo_servico: 'ipva',
            descricao: `IPVA ${ano} (${regra.sigla}) - Parcela ${i + 1}/${qtdParcelas}`,
            custo_centavos: valorParcela + (i === 0 ? resto : 0),
            data_vencimento: montarDataBr(ano, mesParcela, diaBase)
          });
        }
      }
    }

    vencimentos.push({
      tipo_servico: 'licenciamento',
      descricao: `Licenciamento ${ano} (${regra.sigla}) - Final ${finalPlaca}`,
      custo_centavos: licenciamentoCentavos,
      data_vencimento: montarDataBr(ano, mesLic, Math.min(28, diaBase + 5))
    });

    const totalCentavos = vencimentos.reduce((acc, item) => acc + item.custo_centavos, 0);

    return {
      uf: regra.sigla,
      ufNome: regra.nome,
      ano,
      finalPlaca,
      aliquota,
      descontoPct: regra.desconto,
      ipvaBrutoCentavos,
      ipvaAVistaCentavos,
      licenciamentoCentavos,
      totalCentavos,
      maxParcelas: Math.min(regra.parcelas, 6),
      vencimentos
    };
  }
};

window.ImpostosDados = ImpostosDados;
