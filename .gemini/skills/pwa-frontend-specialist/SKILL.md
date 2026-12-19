# Skill: PWA Frontend Specialist (ManutCar)

Use esta skill ao editar HTML, CSS, Alpine.js, Service Worker ou fila offline em `public/`.

## Regras Obrigatórias
1. **DNA Visual `> init --dev` (`DESIGN_SYSTEM.md`)**:
   - Superfícies fixas: `#0b1120` (fundo), `#162033` (cards/modais/header), `#0e1626` (bottom-nav e inputs).
   - Destaque ManutCar: Esmeralda (`--accent: #10b981`, `--accent-end: #06b6d4`, `--accent-text: #06131c`).
   - **Zero `box-shadow` e zero `backdrop-filter`** em toda a UI.
   - Inputs sempre `>= 16px` (evita zoom automático no iOS).
   - Escada de `z-index`: header `30`, bottom-nav `40`, toast `90`, dropdown `100`, modal `1000`, seletor `1100`, confirmação `1200`.
   - Abas estilo pasta (`.tabs`/`.tab`), barra inferior (`.bottom-nav`) com SVGs `24×24px`, `<main>` com `padding-bottom: 84px`, rodapé `> init --dev`.
2. **Zero Build**: HTML5 + Alpine.js `3.13.3` + CSS puro em hexadecimal. Nenhum bundler, TypeScript ou dependência NPM no frontend.
3. **Offline Cenário C**:
   - `public/sw.js` faz cache do App Shell, **nunca** intercepta `/api/*`, e **exclui** `/vendor/` e `/tesseract/` do pré-cache.
   - Leitura offline usa snapshot em `localStorage`.
   - Escrita offline via `offline_queue` com `client_id` UUID v4 **somente** para criar Abastecimento, Ganho Diário e Manutenção; demais mutações bloqueiam com aviso claro.
4. **Assets pesados**: `pdf.js` (e futuramente `tesseract.js`) em `public/vendor/` com lazy-load sob demanda.
5. **Modularização**: arquivos `.js` e `.css` com meta 200–350 linhas e teto 500 linhas.
