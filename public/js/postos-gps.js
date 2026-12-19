// Localizador de Postos por GPS (Geolocation Web + Photon/Nominatim + favoritos em localStorage).

function distanciaHaversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function obterPosicaoAtual() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      return reject(new Error('Geolocalização não suportada neste navegador.'));
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) => {
        if (err.code === 1) reject(new Error('Permissão de localização negada. Ative o GPS no navegador.'));
        else if (err.code === 3) reject(new Error('Tempo esgotado ao buscar localização GPS.'));
        else reject(new Error('Não foi possível obter sua localização agora.'));
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 120000 }
    );
  });
}

async function buscarPostosPhoton(lat, lon) {
  const url = `https://photon.komoot.io/api/?q=posto+combustivel&lat=${lat}&lon=${lon}&limit=14`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error('Photon indisponivel');
  const data = await resp.json();
  const features = Array.isArray(data?.features) ? data.features : [];
  return features
    .map((f, idx) => {
      const coords = f.geometry?.coordinates || [];
      const pLon = Number(coords[0]);
      const pLat = Number(coords[1]);
      const props = f.properties || {};
      const nome = props.name || props.street || 'Posto de Combustível';
      const endereco = [props.street, props.housenumber, props.district || props.city]
        .filter(Boolean)
        .join(', ');
      return {
        id: `ph_${props.osm_id || idx}_${pLat.toFixed(4)}`,
        nome,
        endereco: endereco || props.city || '',
        lat: pLat,
        lon: pLon,
        distancia_km: Number.isFinite(pLat) && Number.isFinite(pLon)
          ? distanciaHaversineKm(lat, lon, pLat, pLon)
          : null
      };
    })
    .filter((p) => p.distancia_km !== null && p.distancia_km <= 35);
}

async function buscarPostosNominatim(lat, lon) {
  const delta = 0.08; // ~8km de raio
  const viewbox = `${lon - delta},${lat + delta},${lon + delta},${lat - delta}`;
  const url = `https://nominatim.openstreetmap.org/search?format=json&q=posto+de+combustivel&bounded=1&viewbox=${viewbox}&limit=12`;
  const resp = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!resp.ok) throw new Error('Nominatim indisponivel');
  const lista = await resp.json();
  return (Array.isArray(lista) ? lista : []).map((item, idx) => {
    const pLat = Number(item.lat);
    const pLon = Number(item.lon);
    const nome = (item.display_name || '').split(',')[0].trim() || 'Posto de Combustível';
    const endereco = (item.display_name || '').split(',').slice(1, 3).join(',').trim();
    return {
      id: `nom_${item.place_id || idx}`,
      nome,
      endereco,
      lat: pLat,
      lon: pLon,
      distancia_km: distanciaHaversineKm(lat, lon, pLat, pLon)
    };
  });
}

const PostosGpsModule = {
  modalPostos: false,
  buscandoPostos: false,
  postosProximos: [],
  postosFavoritos: [],
  postosErro: '',

  _chavePostosFav() {
    return `mc_postos_fav_${this.contaId || 'anon'}`;
  },

  carregarPostosFavoritos() {
    try {
      const raw = localStorage.getItem(this._chavePostosFav());
      const lista = raw ? JSON.parse(raw) : [];
      this.postosFavoritos = Array.isArray(lista) ? lista : [];
    } catch (_) {
      this.postosFavoritos = [];
    }
  },

  _salvarPostosFavoritos() {
    try {
      localStorage.setItem(this._chavePostosFav(), JSON.stringify(this.postosFavoritos.slice(0, 20)));
    } catch (_) {}
  },

  isPostoFavorito(posto) {
    return this.postosFavoritos.some((f) => f.nome.toLowerCase() === String(posto.nome || '').toLowerCase());
  },

  alternarFavoritoPosto(posto) {
    if (!posto?.nome) return;
    const idx = this.postosFavoritos.findIndex(
      (f) => f.nome.toLowerCase() === posto.nome.toLowerCase()
    );
    if (idx >= 0) {
      this.postosFavoritos.splice(idx, 1);
      this.mostrarToast('Posto removido dos favoritos', 'info');
    } else {
      this.postosFavoritos.unshift({
        id: posto.id || `fav_${Date.now()}`,
        nome: posto.nome,
        endereco: posto.endereco || '',
        lat: posto.lat || null,
        lon: posto.lon || null
      });
      this.mostrarToast('Posto salvo nos favoritos!', 'sucesso');
    }
    this._salvarPostosFavoritos();
  },

  abrirModalPostos() {
    this.carregarPostosFavoritos();
    this.postosErro = '';
    this.modalPostos = true;
    if (navigator.onLine && this.postosProximos.length === 0) {
      this.buscarPostosProximos();
    }
  },

  fecharModalPostos() {
    this.modalPostos = false;
  },

  async buscarPostosProximos() {
    if (!navigator.onLine) {
      this.postosErro = 'Sem conexão. Seus postos favoritos continuam disponíveis abaixo.';
      return;
    }
    this.buscandoPostos = true;
    this.postosErro = '';
    try {
      const { lat, lon } = await obterPosicaoAtual();
      let encontrados = [];
      try {
        encontrados = await buscarPostosPhoton(lat, lon);
      } catch (_) {
        encontrados = [];
      }
      if (encontrados.length === 0) {
        encontrados = await buscarPostosNominatim(lat, lon);
      }

      encontrados.sort((a, b) => (a.distancia_km ?? 999) - (b.distancia_km ?? 999));
      this.postosProximos = encontrados;

      if (!encontrados.length) {
        this.postosErro = 'Nenhum posto encontrado próximo à sua posição atual.';
      }
    } catch (e) {
      this.postosErro = e.message || 'Erro ao localizar postos próximos.';
    } finally {
      this.buscandoPostos = false;
    }
  },

  selecionarPostoParaAbastecer(posto) {
    if (!posto?.nome) return;
    this.modalPostos = false;
    if (this.modalAbastecer) {
      this.formAbastecer.posto_nome = posto.nome;
      this.mostrarToast(`Posto "${posto.nome}" selecionado!`, 'sucesso');
    } else {
      this.abrirModalAbastecer();
      this.formAbastecer.posto_nome = posto.nome;
    }
  },

  urlRotaPosto(posto) {
    if (posto?.lat && posto?.lon) {
      return `https://www.google.com/maps/dir/?api=1&destination=${posto.lat},${posto.lon}`;
    }
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(posto?.nome || 'posto combustivel')}`;
  }
};

window.PostosGpsModule = PostosGpsModule;
