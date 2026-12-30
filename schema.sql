-- ManutCar (> init --dev) — Schema D1 Completo
-- Regras inviolaveis:
--   * Isolamento multi-tenant por conta_id em toda tabela de negocio
--   * Dinheiro em centavos (INTEGER) e preco por litro em milesimos (INTEGER)
--   * Quantidades fracionadas (litros, km_rodados) em milesimos (INTEGER)
--   * Datas em UTC ISO terminado em Z; exibicao/filtros em America/Sao_Paulo (-03:00)

-- Tabela raiz de isolamento multi-tenant
CREATE TABLE contas (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  plano TEXT NOT NULL DEFAULT 'free', -- 'free' | 'pro'
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  pro_ate TEXT,                       -- UTC ISO Z
  codigo_indicacao TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX idx_contas_codigo_indicacao ON contas(codigo_indicacao);

-- Usuarios vinculados a conta
CREATE TABLE usuarios (
  id TEXT PRIMARY KEY,
  conta_id TEXT NOT NULL REFERENCES contas(id),
  email TEXT NOT NULL UNIQUE,
  senha_hash TEXT NOT NULL,
  papel TEXT NOT NULL DEFAULT 'admin', -- 'admin' | 'operador'
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_usuarios_conta ON usuarios(conta_id);

-- Garagem: veiculos da conta
CREATE TABLE veiculos (
  id TEXT PRIMARY KEY,
  conta_id TEXT NOT NULL REFERENCES contas(id),
  nome TEXT NOT NULL,
  marca TEXT,
  modelo TEXT,
  ano INTEGER,
  placa TEXT,
  uf TEXT,                             -- Sigla UF (2 letras) para IPVA/Licenciamento
  hodometro_atual INTEGER NOT NULL DEFAULT 0, -- km inteiro
  tipo_combustivel TEXT NOT NULL DEFAULT 'flex', -- 'flex' | 'gasolina' | 'etanol' | 'diesel' | 'gnv' | 'eletrico' | 'hibrido'
  fipe_centavos INTEGER,               -- Valor FIPE em centavos
  fipe_fonte TEXT,                     -- 'brasilapi' | 'manual'
  fipe_atualizado_em TEXT,             -- UTC ISO Z
  ativo INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_veiculos_conta ON veiculos(conta_id, ativo);

-- Abastecimentos (suporta fila offline idempotente via client_id)
CREATE TABLE abastecimentos (
  id TEXT PRIMARY KEY,
  conta_id TEXT NOT NULL REFERENCES contas(id),
  veiculo_id TEXT NOT NULL REFERENCES veiculos(id) ON DELETE CASCADE,
  client_id TEXT,                      -- UUID v4 da fila offline para idempotencia
  data_em TEXT NOT NULL,               -- UTC ISO Z
  hodometro INTEGER NOT NULL DEFAULT 0,
  litros_milesimos INTEGER NOT NULL DEFAULT 0,       -- ex.: 42,350 L = 42350
  preco_litro_milesimos INTEGER NOT NULL DEFAULT 0,  -- ex.: R$ 5,899 = 5899
  valor_total_centavos INTEGER NOT NULL DEFAULT 0,   -- ex.: R$ 249,82 = 24982
  tipo_combustivel TEXT NOT NULL DEFAULT 'gasolina',
  tanque_cheio INTEGER NOT NULL DEFAULT 1,
  posto_nome TEXT,
  observacoes TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_abastecimentos_conta_data ON abastecimentos(conta_id, data_em DESC);
CREATE INDEX idx_abastecimentos_veiculo ON abastecimentos(conta_id, veiculo_id, hodometro DESC);
CREATE UNIQUE INDEX idx_abastecimentos_client ON abastecimentos(conta_id, client_id) WHERE client_id IS NOT NULL;

-- Manutencoes, revisoes e documentos/parcelas (fim das tags [PAGO] e [AUTO-DOC])
CREATE TABLE manutencoes (
  id TEXT PRIMARY KEY,
  conta_id TEXT NOT NULL REFERENCES contas(id),
  veiculo_id TEXT NOT NULL REFERENCES veiculos(id) ON DELETE CASCADE,
  client_id TEXT,                      -- UUID v4 da fila offline para idempotencia
  data_em TEXT NOT NULL,               -- UTC ISO Z
  hodometro INTEGER NOT NULL DEFAULT 0,
  tipo_servico TEXT NOT NULL,          -- 'oleo' | 'revisao' | 'pneus' | 'freios' | 'ipva' | 'licenciamento' | 'seguro' | 'cnh' | 'outro'
  descricao TEXT,
  custo_centavos INTEGER NOT NULL DEFAULT 0,
  oficina_nome TEXT,
  proximo_km INTEGER,
  proxima_data TEXT,                   -- UTC ISO Z
  pago INTEGER NOT NULL DEFAULT 1,     -- 0 = pendente/parcela | 1 = quitado
  pago_em TEXT,                        -- UTC ISO Z
  origem TEXT NOT NULL DEFAULT 'manual', -- 'manual' | 'auto_doc'
  observacoes TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_manutencoes_conta_data ON manutencoes(conta_id, data_em DESC);
CREATE INDEX idx_manutencoes_veiculo ON manutencoes(conta_id, veiculo_id, proxima_data);
CREATE UNIQUE INDEX idx_manutencoes_client ON manutencoes(conta_id, client_id) WHERE client_id IS NOT NULL;

-- Ganhos diarios de motoristas de app (suporta fila offline idempotente via client_id)
CREATE TABLE ganhos_diarios (
  id TEXT PRIMARY KEY,
  conta_id TEXT NOT NULL REFERENCES contas(id),
  veiculo_id TEXT NOT NULL REFERENCES veiculos(id) ON DELETE CASCADE,
  client_id TEXT,                      -- UUID v4 da fila offline para idempotencia
  plataforma TEXT NOT NULL,            -- 'uber' | '99' | 'ifood' | 'indrive' | 'particular' | 'outro'
  valor_centavos INTEGER NOT NULL DEFAULT 0,
  km_rodados_milesimos INTEGER NOT NULL DEFAULT 0, -- ex.: 185,5 km = 185500
  data_em TEXT NOT NULL,               -- UTC ISO Z
  observacoes TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_ganhos_conta_data ON ganhos_diarios(conta_id, data_em DESC);
CREATE INDEX idx_ganhos_veiculo ON ganhos_diarios(conta_id, veiculo_id, data_em DESC);
CREATE UNIQUE INDEX idx_ganhos_client ON ganhos_diarios(conta_id, client_id) WHERE client_id IS NOT NULL;

-- Controle server-side da cota mensal de importacoes (Plano Free: 5/mes)
CREATE TABLE importacoes_uso (
  id TEXT PRIMARY KEY,
  conta_id TEXT NOT NULL REFERENCES contas(id),
  tipo TEXT NOT NULL DEFAULT 'ganhos', -- 'ganhos' | 'csv' | 'doc'
  mes_ref TEXT NOT NULL,               -- YYYY-MM (America/Sao_Paulo)
  qtd_registros INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_importacoes_uso_conta_mes ON importacoes_uso(conta_id, tipo, mes_ref);

-- Idempotencia Stripe
CREATE TABLE stripe_events (
  id TEXT PRIMARY KEY,                 -- event.id do Stripe
  tipo TEXT NOT NULL,                  -- event.type
  processado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Indicacoes (+30 dias Pro apos 1 veiculo + 1 abastecimento)
CREATE TABLE indicacoes (
  id TEXT PRIMARY KEY,
  indicador_conta_id TEXT NOT NULL REFERENCES contas(id),
  indicado_conta_id TEXT NOT NULL REFERENCES contas(id),
  codigo_usado TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendente', -- 'pendente' | 'validada' | 'suspeito'
  ip_hash TEXT,
  dias_concedidos INTEGER NOT NULL DEFAULT 0,
  validado_em TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX idx_indicacoes_indicado ON indicacoes(indicado_conta_id);
CREATE INDEX idx_indicacoes_indicador ON indicacoes(indicador_conta_id);

-- Codigos promocionais e resgates
CREATE TABLE codigos_promocionais (
  id TEXT PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  dias_pro INTEGER NOT NULL DEFAULT 30,
  limite_usos INTEGER NOT NULL DEFAULT 100,
  usos_atuais INTEGER NOT NULL DEFAULT 0,
  ativo INTEGER NOT NULL DEFAULT 1,
  valido_ate TEXT,                     -- UTC ISO Z
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE resgates_promocionais (
  id TEXT PRIMARY KEY,
  codigo_id TEXT NOT NULL REFERENCES codigos_promocionais(id),
  conta_id TEXT NOT NULL REFERENCES contas(id),
  dias_concedidos INTEGER NOT NULL,
  resgatado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX idx_resgates_codigo_conta ON resgates_promocionais(codigo_id, conta_id);

-- Telemetria leve de marcos de uso (gamificacao e funil Super-Admin)
CREATE TABLE eventos_uso (
  id TEXT PRIMARY KEY,
  conta_id TEXT NOT NULL REFERENCES contas(id),
  tipo TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_eventos_uso_conta ON eventos_uso(conta_id, tipo);

-- Tokens temporarios para recuperacao de senha por e-mail (Resend)
CREATE TABLE tokens_reset_senha (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  conta_id TEXT NOT NULL REFERENCES contas(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expira_em TEXT NOT NULL,
  usado_em TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_tokens_reset_usuario ON tokens_reset_senha(usuario_id, expira_em);

CREATE TABLE IF NOT EXISTS admin_totp_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  last_step INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO admin_totp_state (id, last_step) VALUES (1, 0);


-- Passkeys / Biometria (WebAuthn)
CREATE TABLE IF NOT EXISTS usuario_passkeys (
  credential_id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  conta_id TEXT NOT NULL,
  public_key_spki TEXT NOT NULL,
  alg INTEGER NOT NULL,
  sign_count INTEGER NOT NULL DEFAULT 0,
  apelido TEXT NOT NULL DEFAULT 'Dispositivo',
  criado_em TEXT NOT NULL,
  ultimo_uso_em TEXT
);
CREATE INDEX IF NOT EXISTS idx_usuario_passkeys_user ON usuario_passkeys(usuario_id);
CREATE INDEX IF NOT EXISTS idx_usuario_passkeys_conta ON usuario_passkeys(conta_id);

CREATE TABLE IF NOT EXISTS webauthn_challenges (
  challenge TEXT PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('register', 'login')),
  usuario_id TEXT,
  expira_em TEXT NOT NULL
);
