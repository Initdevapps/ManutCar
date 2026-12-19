# Design System Oficial da Marca (Portfólio)

Este documento define o **DNA visual e estrutural** de todos os projetos do portfólio (como **MeuSalao**, **ManutCar** e futuros aplicativos). Ele foi desenhado para funcionar **sem etapa de build**, 100% em **CSS puro com cores hexadecimais**, com foco em **Dark Mode First**, **Mobile PWA** e compatibilidade com terminais de balcão (ex.: Amazon Silk / Echo Show `1280×800`).

> **Regra de ouro do portfólio**:
> - **O que é fixo (DNA da Marca)**: superfícies escuras, bordas, tipografia, espaçamentos, raios, geometria do escudo SVG, barra de navegação inferior, abas de agenda/filtros, modais, escada de `z-index` e escalas de botões.
> - **O que varia por nicho**: apenas a **paleta de destaque (accent)** (`--accent`, `--accent-end`, `--accent-gradient`, `--accent-soft`) e o ícone interno do escudo SVG.

---

## 1. Identidade de Marca — Escudo SVG do Portfólio

Todo aplicativo do portfólio usa o mesmo **container e escudo base** em `public/icons/logo.svg` (`512×512`), mudando apenas o gradiente de destaque do nicho e o símbolo central do produto.

### Especificações do Ícone (`512×512`)
- **Container externo**: `<rect width="512" height="512" rx="112" fill="url(#bgGrad)" />`
  - `bgGrad` (`0%` → `100%`, `135deg`): `#0F172A` → `#1E293B` (fixo em todo o portfólio).
- **Escudo base**:
  - `d="M256 76 L404 134 V252 C404 348 340 416 256 444 C172 416 108 348 108 252 V134 L256 76 Z"`
  - Preenchimento: `#0F172A` | Borda: `stroke="url(#shieldGrad)"`, `stroke-width="28"`, `stroke-linejoin="round"`.
  - `shieldGrad`: usa as cores `--accent` → `--accent-end` do nicho (ex. MeuSalao: `#10B981` → `#06B6D4`).
- **Símbolo interno (específico do produto)**:
  - Elemento secundário: gradiente claro derivado do nicho (`#34D399` → `#38BDF8` no MeuSalao).
  - Elemento principal em primeiro plano: `#F8FAFC` com traços largos (`stroke-width` entre `14` e `18`) para manter leitura nítida em `40×40px` e `192×192px`.

### Aplicações da Marca na Interface
- **Tela de Login (`.login-brand-wrap`)**: ícone `76×76px` centralizado (`margin-bottom: 12px`), título `24px bold` (`#f8fafc`), subtítulo `16px` (`#94a3b8`).
- **Header do App**: ícone `40×40px` com `border-radius: 10px` (`object-fit: cover`). Quando o cliente tiver logo própria (Plano Pro), exibir em `40×40px` com `border-radius: 50%`.
- **Manifesto PWA (`manifest.json`)**:
  - `"background_color": "#0b1120"`
  - `"theme_color": "#0b1120"`
  - `"display": "standalone"`
  - Ícones obrigatórios: `icon-192.png` e `icon-512.png` (`purpose: "any maskable"`).

---

## 2. Paleta de Cores (Dark Mode First)

### 2.1 Superfícies, Bordas e Textos (Fixos em Todo o Portfólio)

| Token CSS | Hex | Uso |
| :--- | :--- | :--- |
| `--bg-primary` | `#0b1120` | Fundo principal da aplicação e `<meta name="theme-color">` |
| `--bg-elevated` | `#111827` | Superfícies levemente elevadas |
| `--bg-card` | `#162033` | Cards, modais, header, sidebar |
| `--bg-card-hover` | `#1c2940` | Hover de cards interativos |
| Superfície fixa / inputs | `#0e1626` | `.bottom-nav`, `.form-input`, `.form-select`, `.form-textarea` |
| Input em foco | `#111c30` | Fundo de campo focado |
| Botão secundário | `#1b273d` | `.btn-secondary` (hover `#243450`) |
| `--border-color` | `#243247` | Bordas padrão de cards, modais, tabelas, divisórias e `.bottom-nav` |
| `--border-strong` | `#334663` | Bordas de inputs e `.btn-secondary` (hover `#476082`) |
| `--text-primary` | `#f8fafc` | Títulos, textos principais, botões nativos |
| `--text-secondary` | `#94a3b8` | Subtítulos, metadados, labels inativos |
| Placeholder | `#64748b` | Texto de placeholder em inputs |

### 2.2 Cores Semânticas (Fixas)

| Token CSS | Hex | Uso |
| :--- | :--- | :--- |
| `--warning` | `#f59e0b` | Avisos, pendências (hover `#d97706`) |
| Banner de alerta | `#422006` / `#d97706` / `#fde68a` | Fundo / borda / texto de alertas (ex.: contas vencendo) |
| Banner offline | `#b45309` | Barra fixa no topo sem internet (texto `#ffffff`) |
| `--danger` | `#ef4444` | Erros, exclusões, badge de alerta na barra inferior (hover `#dc2626`) |
| Info | `#3b82f6` | Badges informativos |

### 2.3 Paleta de Destaque por Nicho (Customizável por Projeto)

Ao iniciar um novo projeto, **troque apenas estes 5 tokens** conforme o nicho do produto (mantendo contraste mínimo WCAG AA para o texto sobre o botão primário):

| Token CSS | Exemplo MeuSalao (Beleza/Serviços) | Papel |
| :--- | :--- | :--- |
| `--accent` | `#10b981` | Cor principal de destaque, aba ativa, botão inferior ativo, foco |
| `--accent-end` | `#06b6d4` | Cor final do gradiente da marca |
| `--accent-gradient` | `linear-gradient(135deg, #10b981 0%, #06b6d4 100%)` | `.btn-primary`, `.brand-avatar`, `.step-badge` |
| `--accent-soft` | `#10b98122` | Fundo suave de aba ativa, botão inferior ativo, `.confirm-icon` |
| `--accent-text` | `#06131c` | Cor do texto sobre `--accent-gradient` (escuro se accent for claro; `#f8fafc` se accent for escuro) |

---

## 3. Tipografia e Escala de Fontes

- **Família**: `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif` (zero fontes externas, carregamento instantâneo e 100% offline).
- **Base**: `html { font-size: 16px; }`, `line-height: 1.5`, antialiasing ativado.
- **Valores monetários e números**: sempre aplicar `.tabular-nums` (`font-variant-numeric: tabular-nums`) para alinhamento perfeito em listas e caixas.

| Tamanho | Token / Classe | Peso | Aplicação exata |
| :--- | :--- | :--- | :--- |
| `11px` | — | `600` / `700` | Rótulos da barra inferior (`.bottom-nav-btn`) e badge numérico de alerta |
| `12px` | `.text-xs` | `400` / `500` | Subtítulo do header (plano), legendas de resumo (`.ficha-resumo span`) |
| `13px` | — | `600` / `700` | Banner offline, alertas de contas, `.step-badge`, item danger em dropdown |
| `14px` | `--font-size-sm` / `.text-sm` | `500` / `600` | `.form-label`, `.list-item-subtitle`, `.table`, `.btn-sm`, `.tab` no mobile (`<= 768px`) |
| `15px` | `.admin-app .btn` | `600` / `700` | Botão padrão no PWA Admin mobile |
| `16px` | `--font-size-base` | `400` / `600` | Corpo de texto, **inputs (mínimo obrigatório para evitar auto-zoom no iOS)**, `.tab` desktop/balcão, `.list-item-title` |
| `18px` | `--font-size-lg` / `.text-lg` | `600` | `.btn` no Balcão/Kiosk, nome do negócio no header (`.salao-nome`), subtítulos de seção |
| `20px` | `--font-size-xl` / `.text-xl` | `600` / `700` | Título de tela (`h2`), `.card-title`, `.modal-title`, `.btn-lg` (balcão), `.brand-avatar` |
| `24px` | `--font-size-2xl` / `.text-2xl` | `700` | Título da marca no login (`h1`), `.avatar-xl` |
| `30px` | `.text-3xl` | `700` | KPIs e totais financeiros de destaque (com `.tabular-nums`) |

---

## 4. Espaçamento, Bordas e Transições

- **Espaçamento**: `--space-xs: 4px`, `--space-sm: 8px`, `--space-md: 16px`, `--space-lg: 24px` (`16px` em `<= 480px`), `--space-xl: 32px` (`24px` em `<= 480px`).
- **Raios de borda**: `--radius-sm: 6px` (abas, dropdown items), `--radius-md: 10px` (botões, inputs, itens de lista, botões da barra inferior), `--radius-lg: 16px` (cards, modais, tabelas), `9999px` (badges, avatares).
- **Transições**: `--transition-fast: 150ms ease`, `--transition-base: 250ms ease`.
- **Sem `box-shadow` nem `backdrop-filter: blur`**: elevação é comunicada por contraste de superfície (`#0b1120` → `#162033` → `#1c2940`) e bordas (`#243247` / `#334663`), garantindo performance lisa no Amazon Silk e celulares de entrada.

---

## 5. Barra de Navegação Inferior Fixa (`.bottom-nav`)

Os botões inferiores são a navegação principal de todo PWA do portfólio (recomendado: **3 a 5 itens**).

- **Container (`.bottom-nav`)**:
  - `position: fixed; bottom: 0; left: 0; right: 0;`
  - `height: 68px; max-width: 1280px; margin: 0 auto; z-index: 40;`
  - Fundo `#0e1626`, `border-top: 1px solid var(--border-color)`, `padding: 4px 6px`, `gap: 4px`.
- **Botão (`.bottom-nav-btn`)**:
  - `flex: 1`, `flex-direction: column`, `align-items: center`, `justify-content: center`, `gap: 4px`.
  - `min-height: 58px`, `padding: 6px 4px`, `border-radius: 10px`, `border: none`.
  - **Ícone SVG**: `24×24px`, `fill="none"`, `stroke="currentColor"`, `stroke-width="2"`.
  - **Rótulo (`<span>`)**: `font-size: 11px`, `font-weight: 600`, `white-space: nowrap`, `overflow: hidden`, `text-overflow: ellipsis`, `max-width: 100%`.
  - **Estados**:
    - Padrão: `color: #94a3b8`, `background: transparent`.
    - Hover: `color: #f8fafc`, `background: #162033`.
    - Ativo (`.active`): `color: var(--accent)`, `background: var(--accent-soft)`.
- **Badge de Notificação (opcional no botão)**:
  - `position: absolute; top: 4px; right: 14px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; background: #ef4444; color: #ffffff; font-size: 11px; font-weight: 700;`
- **Compensação de conteúdo**: `<main>` deve sempre ter `padding-bottom: 84px` para nenhum item ficar escondido atrás da barra.

---

## 6. Abas de Agenda e Filtros (`.tabs` / `.tab`)

Padrão para filtros horizontais (ex.: `Hoje | Amanhã | Semana | Todos`, ou filtros por profissional/categoria).

- **Container (`.tabs`)**:
  - `display: flex; flex-wrap: nowrap; overflow-x: auto;`
  - `border-bottom: 1px solid var(--border-color); margin-bottom: 24px` (`16px` em `<= 768px`).
  - Scrollbar fina (`scrollbar-width: thin`).
- **Aba (`.tab`)**:
  - `min-height: 44px`, `padding: 8px 16px`, `flex-shrink: 0`, `white-space: nowrap`.
  - `font-size: 16px` (`14px` em `<= 768px`), `font-weight: 600`.
  - `border-bottom: 2px solid transparent`, `margin-bottom: -1px`, `border-radius: 6px 6px 0 0`.
  - **Estados**:
    - Padrão: `color: #94a3b8`, `background: none`.
    - Hover: `color: #f8fafc`, `background-color: #162033`.
    - Ativa (`.active`): `color: var(--accent)`, `border-bottom-color: var(--accent)`, `background-color: var(--accent-soft)`.
    - Foco teclado (`:focus-visible`): `outline: 2px solid var(--accent); outline-offset: -2px`.

---

## 7. Modais e Escada Obrigatória de `z-index`

### Anatomia do Modal
- **Overlay (`.modal-overlay`)**: `position: fixed; inset: 0; background-color: rgba(15, 23, 42, 0.8); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 1000; animation: fadeIn 150ms ease`.
- **Container (`.modal`)**: `background-color: var(--bg-card); border: 1px solid var(--border-color); border-radius: 16px; width: 100%; max-width: 500px; max-height: 90vh; overflow-y: auto; animation: slideUp 250ms ease`.
- **Seções internas** (padding `24px`; `16px` em `<= 480px`):
  - `.modal-header`: `border-bottom: 1px solid var(--border-color)`, `.modal-title` (`20px`, `font-weight: 600`) + `.modal-close` (`×`, `20px`, `#94a3b8` → `#f8fafc`).
  - `.modal-body`: conteúdo rolável.
  - `.modal-footer`: `border-top: 1px solid var(--border-color)`, `justify-content: flex-end`, `gap: 8px`.

### Escada de `z-index` (Regra Inviolável)

| Camada | `z-index` | Uso |
| :--- | :--- | :--- |
| Header fixo | `20` – `30` | Cabeçalho `sticky top-0` |
| Barra inferior | `40` | `.bottom-nav` |
| Banner offline / Toast | `90` | Avisos globais de conexão ou feedback |
| Dropdown / Tooltip / Pareamento | `100` | Menus suspensos e telas de bloqueio inicial |
| Modal primário | `1000` | `.modal-overlay` padrão |
| Submodal / Seletor | `1100` | Modal aberto a partir de outro modal (ex.: seletor de itens/clientes) |
| Mini-modal de confirmação | `1200` | Confirmações críticas, exclusão, seleção de parcelas |

---

## 8. Botões — Duas Escalas de Densidade

O sistema suporta dois contextos usando as mesmas classes (`.btn`, `.btn-primary`, `.btn-secondary`, `.btn-danger`, `.btn-warning`, `.btn-ghost`, `.btn-icon`, `.btn-block`):

| Variante | Balcão / Kiosk (padrão) | PWA Mobile (`.admin-app`) |
| :--- | :--- | :--- |
| `.btn` (padrão) | `min-height: 60px`, `font-size: 18px`, `padding: 0 32px` | `min-height: 42px`, `font-size: 15px`, `padding: 0 16px` |
| `.btn-sm` | `min-height: 40px`, `font-size: 16px`, `padding: 0 16px` | `min-height: 36px`, `font-size: 14px`, `padding: 0 12px` |
| `.btn-lg` | `min-height: 72px`, `font-size: 20px`, `padding: 0 32px` | `min-height: 48px`, `font-size: 16px`, `padding: 0 20px` |
| `.btn-icon` | `60×60px` (`svg 22×22px`) | `40×40px` (`btn-sm: 36×36px`) |
| `.modal-footer .btn` | herda `.btn` | `min-height: 40px`, `font-size: 14px`, `padding: 0 16px` |

- **Feedback de toque**: `:active:not(:disabled) { transform: scale(0.98); }`.
- **Desabilitado**: `opacity: 0.5; cursor: not-allowed`.

---

## 9. Cards, Listas, Inputs e Acessibilidade

- **Cards (`.card`)**: fundo `#162033`, borda `1px solid #243247`, `border-radius: 16px`, `padding: 24px` (`16px` em `<= 480px`). Interativos (`.card-interactive`): hover muda borda para `var(--accent)` e fundo para `#1c2940`.
- **Itens de Lista (`.list-item`)**: `display: flex; align-items: center; gap: 16px; padding: 8px 16px; border-radius: 10px; background: #162033; border: 1px solid #243247`.
- **Inputs (`.form-input`, `.form-select`, `.form-textarea`)**: `min-height: 48px` (`44px` em `<= 480px`), `font-size: 16px` (obrigatório), fundo `#0e1626`, borda `1px solid #334663`, `border-radius: 10px`. Foco: borda `var(--accent)` + `box-shadow: 0 0 0 3px var(--accent-soft)`.
- **Contraste em botões nativos**: sempre declarar `button, .list-item { color: var(--text-primary); }` para evitar texto escuro no modo noturno de navegadores mobile.
- **Acessibilidade**: `*:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }` e `[x-cloak] { display: none !important; }`.

---

## 10. Template `public/css/base.css` (Pronto para Copiar em Novos Projetos)

Copie este bloco para `public/css/base.css` ao iniciar um novo projeto e ajuste apenas os 5 tokens de destaque do nicho em `:root`:

```css
:root {
  /* Superfícies e textos (FIXO no portfólio) */
  --bg-primary: #0b1120;
  --bg-elevated: #111827;
  --bg-card: #162033;
  --bg-card-hover: #1c2940;
  --bg-surface-fixed: #0e1626;
  --border-color: #243247;
  --border-strong: #334663;
  --text-primary: #f8fafc;
  --text-secondary: #94a3b8;
  --warning: #f59e0b;
  --danger: #ef4444;

  /* Paleta de destaque (PERSONALIZAR POR NICHO) */
  --accent: #10b981;
  --accent-end: #06b6d4;
  --accent-gradient: linear-gradient(135deg, #10b981 0%, #06b6d4 100%);
  --accent-soft: #10b98122;
  --accent-text: #06131c;

  /* Espaçamento, tipografia, raios e transições (FIXO) */
  --space-xs: 4px;
  --space-sm: 8px;
  --space-md: 16px;
  --space-lg: 24px;
  --space-xl: 32px;
  --font-size-sm: 14px;
  --font-size-base: 16px;
  --font-size-lg: 18px;
  --font-size-xl: 20px;
  --font-size-2xl: 24px;
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 16px;
  --transition-fast: 150ms ease;
  --transition-base: 250ms ease;
}

* { margin: 0; padding: 0; box-sizing: border-box; }
html { font-size: 16px; -webkit-font-smoothing: antialiased; }
body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
  background-color: var(--bg-primary);
  color: var(--text-primary);
  line-height: 1.5;
  min-height: 100vh;
  overflow-x: hidden;
}
button, .list-item { color: var(--text-primary); }
[x-cloak] { display: none !important; }
.tabular-nums { font-variant-numeric: tabular-nums; }
*:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

/* Botões */
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: var(--space-sm);
  border: none; border-radius: var(--radius-md); font-size: var(--font-size-lg); font-weight: 600;
  cursor: pointer; transition: all var(--transition-fast); text-decoration: none; white-space: nowrap;
  min-height: 60px; padding: 0 var(--space-xl);
}
.btn:disabled { opacity: 0.5; cursor: not-allowed; }
.btn:active:not(:disabled) { transform: scale(0.98); }
.btn-primary { background: var(--accent-gradient); color: var(--accent-text); font-weight: 700; }
.btn-secondary { background-color: #1b273d; color: var(--text-primary); border: 1px solid var(--border-strong); }
.btn-danger { background-color: var(--danger); color: #ffffff; }
.btn-ghost { background: transparent; color: var(--text-primary); }
.btn-sm { min-height: 40px; font-size: var(--font-size-base); padding: 0 var(--space-md); }
.btn-lg { min-height: 72px; font-size: var(--font-size-xl); padding: 0 var(--space-xl); }
.btn-block { width: 100%; }
.btn-icon { padding: 0; width: 60px; min-width: 60px; }

/* Escala compacta PWA (.admin-app) */
.admin-app .btn { min-height: 42px; padding: 0 16px; font-size: 15px; }
.admin-app .btn-sm { min-height: 36px; padding: 0 12px; font-size: 14px; }
.admin-app .btn-lg { min-height: 48px; padding: 0 20px; font-size: 16px; }
.admin-app .btn-icon { width: 40px; min-width: 40px; min-height: 40px; padding: 0; }
.admin-app .modal-footer .btn { min-height: 40px; padding: 0 16px; font-size: 14px; }

/* Abas de agenda/filtros */
.tabs { display: flex; flex-wrap: nowrap; overflow-x: auto; border-bottom: 1px solid var(--border-color); margin-bottom: var(--space-lg); }
.tab {
  padding: var(--space-sm) var(--space-md); min-height: 44px; background: none; border: none;
  color: var(--text-secondary); font-size: var(--font-size-base); font-weight: 600; cursor: pointer;
  white-space: nowrap; flex-shrink: 0; border-bottom: 2px solid transparent; margin-bottom: -1px;
  border-radius: var(--radius-sm) var(--radius-sm) 0 0; transition: all var(--transition-fast);
}
.tab:hover { color: var(--text-primary); background-color: var(--bg-card); }
.tab.active { color: var(--accent); border-bottom-color: var(--accent); background-color: var(--accent-soft); }

/* Barra de navegação inferior fixa */
.bottom-nav {
  position: fixed; bottom: 0; left: 0; right: 0; display: flex; flex-direction: row;
  height: 68px; max-width: 1280px; margin: 0 auto; z-index: 40;
  background-color: var(--bg-surface-fixed); border-top: 1px solid var(--border-color);
  padding: 4px 6px; gap: 4px;
}
.bottom-nav-btn {
  flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 4px; background: transparent; border: none; border-radius: var(--radius-md);
  color: var(--text-secondary); font-size: 11px; font-weight: 600; cursor: pointer;
  padding: 6px 4px; min-height: 58px; transition: color var(--transition-fast), background-color var(--transition-fast);
}
.bottom-nav-btn:hover { color: var(--text-primary); background-color: var(--bg-card); }
.bottom-nav-btn.active { color: var(--accent); background-color: var(--accent-soft); }
.bottom-nav-btn svg { width: 24px; height: 24px; stroke: currentColor; flex-shrink: 0; }

/* Modais */
.modal-overlay {
  position: fixed; inset: 0; background-color: rgba(15, 23, 42, 0.8);
  display: flex; align-items: center; justify-content: center; z-index: 1000; padding: var(--space-md);
}
.modal {
  background-color: var(--bg-card); border: 1px solid var(--border-color); border-radius: var(--radius-lg);
  width: 100%; max-width: 500px; max-height: 90vh; overflow-y: auto;
}
.modal-header, .modal-body, .modal-footer { padding: var(--space-lg); }
.modal-header { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--border-color); }
.modal-title { font-size: var(--font-size-xl); font-weight: 600; }
.modal-footer { display: flex; justify-content: flex-end; gap: var(--space-sm); border-top: 1px solid var(--border-color); }

@media (max-width: 768px) {
  .tabs { margin-bottom: var(--space-md); }
  .tab { font-size: var(--font-size-sm); }
}
@media (max-width: 480px) {
  :root { --space-lg: 16px; --space-xl: 24px; }
  .modal-header, .modal-body, .modal-footer { padding: var(--space-md); }
}
```
