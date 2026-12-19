// Lazy-loader sob demanda para pdf.js (/vendor/pdf.min.js).
// Nunca bloqueia o carregamento inicial do PWA e nao entra no pre-cache do sw.js.

const PdfLoader = {
  _promessa: null,

  carregar() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (this._promessa) return this._promessa;

    this._promessa = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/vendor/pdf.min.js';
      script.async = true;
      script.onload = () => {
        if (!window.pdfjsLib) {
          this._promessa = null;
          return reject(new Error('Biblioteca pdf.js não inicializou corretamente.'));
        }
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.js';
        resolve(window.pdfjsLib);
      };
      script.onerror = () => {
        this._promessa = null;
        reject(new Error('Não foi possível carregar o leitor de PDF. Verifique sua conexão.'));
      };
      document.head.appendChild(script);
    });

    return this._promessa;
  },

  async extrairTexto(file) {
    if (!file) throw new Error('Selecione um arquivo PDF.');
    const pdfjs = await this.carregar();
    const buffer = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: buffer }).promise;
    const paginas = [];

    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const linhasMap = new Map();

      for (const item of content.items) {
        const texto = String(item.str || '').trim();
        if (!texto) continue;
        // Agrupa itens na mesma faixa vertical (tolerancia de 3px)
        const y = Math.round((item.transform?.[5] || 0) / 3) * 3;
        const x = item.transform?.[4] || 0;
        if (!linhasMap.has(y)) linhasMap.set(y, []);
        linhasMap.get(y).push({ x, texto });
      }

      const linhasOrdenadas = Array.from(linhasMap.entries())
        .sort((a, b) => b[0] - a[0])
        .map(([, cols]) =>
          cols
            .sort((a, b) => a.x - b.x)
            .map((c) => c.texto)
            .join(' ')
        );

      paginas.push(linhasOrdenadas.join('\n'));
    }

    return paginas.join('\n--- PAGINA ---\n');
  }
};

window.PdfLoader = PdfLoader;
