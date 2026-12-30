// Módulo Alpine.js — Cartão Digital do Motorista, Temas Free, Slug Cooldown e Editor <canvas> — ManutCar

const CartaoDigitalModule = {
  contaCartao: null,
  coresTemaCartao: ['#3b82f6', '#14b8a6', '#22c55e', '#f59e0b', '#f97316', '#a855f7', '#ec4899', '#ef4444'],
  modalCartaoDigital: {
    aberto: false, slug_publico: '', whatsapp_loja: '', tema_padrao: 'motorista', cor_tema: '',
    bio: '', instagram: '', endereco: '', maps_url: '', horario_funcionamento: '', salvando: false,
  },
  slugStatus: { estado: '', mensagem: '', url: '' },
  slugTimer: null,
  modalEditorImagem: { aberto: false, tipo: 'capa', zoom: 1, offsetX: 0, offsetY: 0, salvando: false, imgObj: null },

  async abrirModalCartaoDigital() {
    try {
      const res = await API.get('/auth/me');
      if (res?.conta) this.contaCartao = res.conta;
    } catch (_) {}
    const c = this.contaCartao || {};
    this.modalCartaoDigital = {
      aberto: true, slug_publico: c.slug_publico || '', whatsapp_loja: c.whatsapp_loja || '',
      tema_padrao: c.tema_padrao || 'motorista', cor_tema: c.cor_tema || '',
      bio: c.bio || '', instagram: c.instagram || '', endereco: c.endereco || '',
      maps_url: c.maps_url || '', horario_funcionamento: c.horario_funcionamento || '', salvando: false,
    };
    this.slugStatus = { estado: '', mensagem: '', url: '' };
    this.carregarPasskeys();
  },

  get linkCartaoPublico() {
    const sl = (this.modalCartaoDigital.slug_publico || this.contaCartao?.slug_publico || '').trim();
    return sl ? `${window.location.origin}/c/${encodeURIComponent(sl)}` : '';
  },

  get imagemPreviewCartao() {
    const T = { motorista: '/icons/og-motorista.jpg', entregas: '/icons/og-entregas.jpg' };
    if (this.contaCartao?.is_pro && this.contaCartao?.capa_data) return this.contaCartao.capa_data;
    return T[this.modalCartaoDigital.tema_padrao || this.contaCartao?.tema_padrao || 'motorista'] || T.motorista;
  },

  get slugBloqueadoTexto() {
    const iso = this.contaCartao?.slug_proxima_alteracao_em;
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      }).format(new Date(iso));
    } catch { return iso; }
  },

  verificarSlugDisponivel() {
    clearTimeout(this.slugTimer);
    const raw = (this.modalCartaoDigital.slug_publico || '').trim();
    if (!raw) { this.slugStatus = { estado: '', mensagem: '', url: '' }; return; }
    this.slugStatus = { estado: 'checando', mensagem: 'Verificando...', url: '' };
    this.slugTimer = setTimeout(async () => {
      try {
        const res = await API.get(`/auth/slug-disponivel?slug=${encodeURIComponent(raw)}`);
        if ((this.modalCartaoDigital.slug_publico || '').trim() !== raw) return;
        this.slugStatus = { estado: res.disponivel ? 'disponivel' : 'indisponivel', mensagem: res.mensagem || '', url: res.url || '' };
      } catch (e) { this.slugStatus = { estado: 'indisponivel', mensagem: e.message || 'Erro.', url: '' }; }
    }, 400);
  },

  async escolherTemaPadrao(tema) {
    this.modalCartaoDigital.tema_padrao = tema;
    try {
      const res = await API.patch('/auth/conta', { tema_padrao: tema });
      this.contaCartao = res.conta;
      this.mostrarToast('Capa padrão atualizada!', 'sucesso');
    } catch (e) { this.mostrarToast(e.message || 'Erro ao salvar tema.', 'erro'); }
  },

  async salvarCartaoDigital() {
    this.modalCartaoDigital.salvando = true;
    try {
      const payload = {
        slug_publico: this.modalCartaoDigital.slug_publico,
        whatsapp_loja: this.modalCartaoDigital.whatsapp_loja,
        tema_padrao: this.modalCartaoDigital.tema_padrao,
        horario_funcionamento: this.modalCartaoDigital.horario_funcionamento,
      };
      if (this.contaCartao?.is_pro) {
        payload.cor_tema = this.modalCartaoDigital.cor_tema || null;
        payload.bio = this.modalCartaoDigital.bio;
        payload.instagram = this.modalCartaoDigital.instagram;
        payload.endereco = this.modalCartaoDigital.endereco;
        payload.maps_url = this.modalCartaoDigital.maps_url;
      }
      const res = await API.patch('/auth/conta', payload);
      this.contaCartao = res.conta;
      this.modalCartaoDigital.slug_publico = res.conta.slug_publico || '';
      this.mostrarToast('Cartão Digital salvo!', 'sucesso');
    } catch (e) { this.mostrarToast(e.message || 'Erro ao salvar cartão.', 'erro'); }
    finally { this.modalCartaoDigital.salvando = false; }
  },

  async copiarLinkCartao() {
    if (!this.linkCartaoPublico) return;
    try { await navigator.clipboard.writeText(this.linkCartaoPublico); this.mostrarToast('Link copiado!', 'sucesso'); }
    catch { this.mostrarToast(this.linkCartaoPublico, 'info'); }
  },

  abrirEditorImagemArquivo(event, tipo) {
    if (!this.contaCartao?.is_pro) return this.mostrarToast('Capa e foto personalizadas são exclusivas do Plano Pro.', 'aviso');
    const file = event.target?.files?.[0]; event.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        this.modalEditorImagem = { aberto: true, tipo, zoom: 1, offsetX: 0, offsetY: 0, salvando: false, imgObj: img };
        this.$nextTick(() => this.desenharCanvasEditor());
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  },

  desenharCanvasEditor() {
    const ed = this.modalEditorImagem;
    const canvas = document.getElementById('mcEditorCanvas');
    if (!canvas || !ed.imgObj) return;
    const isCapa = ed.tipo === 'capa', w = isCapa ? 800 : 192, h = isCapa ? 420 : 192;
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0b1120'; ctx.fillRect(0, 0, w, h);
    const scale = Math.max(w / ed.imgObj.width, h / ed.imgObj.height) * Number(ed.zoom || 1);
    const dw = ed.imgObj.width * scale, dh = ed.imgObj.height * scale;
    ctx.drawImage(ed.imgObj, (w - dw) / 2 + (Number(ed.offsetX || 0) * w) / 200, (h - dh) / 2 + (Number(ed.offsetY || 0) * h) / 200, dw, dh);
  },

  async salvarImagemEditor() {
    const ed = this.modalEditorImagem;
    const canvas = document.getElementById('mcEditorCanvas');
    if (!canvas || !ed.imgObj) return;
    ed.salvando = true;
    try {
      this.desenharCanvasEditor();
      const isCapa = ed.tipo === 'capa', maxLen = isCapa ? 66000 : 30000;
      let dataUrl = '';
      for (const q of [0.84, 0.72, 0.6, 0.48, 0.36]) {
        const cand = canvas.toDataURL('image/jpeg', q);
        if (cand.length <= maxLen) { dataUrl = cand; break; }
      }
      if (!dataUrl) throw new Error('Imagem muito complexa.');
      const res = await API.patch('/auth/conta', isCapa ? { capa_data: dataUrl } : { logo_data: dataUrl });
      this.contaCartao = res.conta; ed.aberto = false; ed.imgObj = null;
      this.mostrarToast(isCapa ? 'Capa atualizada!' : 'Foto atualizada!', 'sucesso');
    } catch (e) { this.mostrarToast(e.message || 'Erro ao salvar imagem.', 'erro'); }
    finally { ed.salvando = false; }
  },

  async removerImagemCartao(tipo) {
    try {
      const res = await API.patch('/auth/conta', tipo === 'capa' ? { capa_data: null } : { logo_data: null });
      this.contaCartao = res.conta;
      this.mostrarToast(tipo === 'capa' ? 'Capa voltou ao padrão.' : 'Foto removida.', 'sucesso');
    } catch (e) { this.mostrarToast(e.message || 'Erro.', 'erro'); }
  },
};
