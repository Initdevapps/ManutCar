// Catalogo estatico leve do ManutCar (100% offline): UFs, combustiveis, plataformas,
// tipos de servico/documentos e marcas/modelos populares no Brasil.

const CatalogoVeiculos = {
  UFS_BR: [
    'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
    'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
    'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
  ],

  COMBUSTIVEIS_VEICULO: [
    { valor: 'flex', label: 'Flex (Gasolina/Etanol)' },
    { valor: 'gasolina', label: 'Gasolina' },
    { valor: 'etanol', label: 'Etanol' },
    { valor: 'diesel', label: 'Diesel' },
    { valor: 'gnv', label: 'GNV' },
    { valor: 'hibrido', label: 'Híbrido' },
    { valor: 'eletrico', label: 'Elétrico' }
  ],

  COMBUSTIVEIS_POSTO: [
    { valor: 'gasolina', label: 'Gasolina Comum' },
    { valor: 'gasolina_aditivada', label: 'Gasolina Aditivada' },
    { valor: 'etanol', label: 'Etanol' },
    { valor: 'diesel', label: 'Diesel' },
    { valor: 'gnv', label: 'GNV' },
    { valor: 'eletrico', label: 'Recarga Elétrica' }
  ],

  PLATAFORMAS: [
    { valor: 'uber', label: 'Uber' },
    { valor: '99', label: '99' },
    { valor: 'ifood', label: 'iFood' },
    { valor: 'indrive', label: 'inDrive' },
    { valor: 'particular', label: 'Particular' },
    { valor: 'outro', label: 'Outro' }
  ],

  TIPOS_SERVICO: [
    { valor: 'oleo', label: 'Troca de Óleo / Filtros', categoria: 'revisao' },
    { valor: 'revisao', label: 'Revisão Preventiva', categoria: 'revisao' },
    { valor: 'pneus', label: 'Pneus / Alinhamento', categoria: 'revisao' },
    { valor: 'freios', label: 'Freios / Suspensão', categoria: 'revisao' },
    { valor: 'ipva', label: 'IPVA', categoria: 'documento' },
    { valor: 'licenciamento', label: 'Licenciamento (CRLV)', categoria: 'documento' },
    { valor: 'seguro', label: 'Seguro / Proteção', categoria: 'documento' },
    { valor: 'cnh', label: 'CNH / Exame', categoria: 'documento' },
    { valor: 'outro', label: 'Outro Serviço', categoria: 'revisao' }
  ],

  MARCAS_MODELOS: {
    Chevrolet: ['Onix', 'Onix Plus', 'Prisma', 'Spin', 'Tracker', 'Cruze', 'Cobalt', 'S10'],
    Fiat: ['Argo', 'Cronos', 'Mobi', 'Strada', 'Uno', 'Pulse', 'Fastback', 'Toro', 'Siena'],
    Volkswagen: ['Polo', 'Virtus', 'Gol', 'Voyage', 'T-Cross', 'Nivus', 'Saveiro', 'Fox'],
    Hyundai: ['HB20', 'HB20S', 'Creta', 'ix35', 'Tucson'],
    Renault: ['Kwid', 'Logan', 'Sandero', 'Duster', 'Kardian', 'Stepway'],
    Toyota: ['Corolla', 'Yaris', 'Etios', 'Corolla Cross', 'Hilux'],
    Honda: ['Civic', 'City', 'Fit', 'HR-V', 'CG 160', 'Biz 125', 'PCX 160', 'NXR Bros 160'],
    Nissan: ['Versa', 'Kicks', 'March', 'Sentra'],
    Ford: ['Ka', 'Ka Sedan', 'EcoSport', 'Fiesta', 'Ranger'],
    Jeep: ['Renegade', 'Compass'],
    BYD: ['Dolphin Mini', 'Dolphin', 'Song Plus', 'King'],
    Yamaha: ['Fazer 150', 'Factor 150', 'NMax 160', 'Lander 250'],
    Peugeot: ['208', '2008'],
    Citroen: ['C3', 'C4 Cactus']
  },

  obterMarcas() {
    return Object.keys(this.MARCAS_MODELOS);
  },

  obterModelos(marca) {
    if (!marca) return [];
    const chave = Object.keys(this.MARCAS_MODELOS).find(
      (m) => m.toLowerCase() === String(marca).trim().toLowerCase()
    );
    return chave ? this.MARCAS_MODELOS[chave] : [];
  },

  labelCombustivel(valor) {
    const item =
      this.COMBUSTIVEIS_POSTO.find((c) => c.valor === valor) ||
      this.COMBUSTIVEIS_VEICULO.find((c) => c.valor === valor);
    return item ? item.label : valor || 'Combustível';
  },

  labelPlataforma(valor) {
    const item = this.PLATAFORMAS.find((p) => p.valor === valor);
    return item ? item.label : valor || 'Outro';
  },

  labelTipoServico(valor) {
    const item = this.TIPOS_SERVICO.find((t) => t.valor === valor);
    return item ? item.label : valor || 'Serviço';
  },

  isDocumento(tipoServico) {
    const item = this.TIPOS_SERVICO.find((t) => t.valor === tipoServico);
    return item ? item.categoria === 'documento' : false;
  }
};

window.CatalogoVeiculos = CatalogoVeiculos;
