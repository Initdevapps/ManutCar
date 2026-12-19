-- Migration 001: Schema inicial do ManutCar (> init --dev)
-- Idempotente (IF NOT EXISTS) para execucao segura no D1.

CREATE TABLE IF NOT EXISTS contas (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  plano TEXT NOT NULL DEFAULT 'free',
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  pro_ate TEXT,
  codigo_indicacao TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_contas_codigo_indicacao ON contas(codigo_indicacao);

CREATE TABLE IF NOT EXISTS usuarios (
  id TEXT PRIMARY KEY,
  conta_id TEXT NOT NULL REFERENCES contas(id),
  email TEXT NOT NULL UNIQUE,
  senha_hash TEXT NOT NULL,
  papel TEXT NOT NULL DEFAULT 'admin',
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_usuarios_conta ON usuarios(conta_id);

CREATE TABLE IF NOT EXISTS veiculos (
  id TEXT PRIMARY KEY,
  conta_id TEXT NOT NULL REFERENCES contas(id),
  nome TEXT NOT NULL,
  marca TEXT,
  modelo TEXT,
  ano INTEGER,
  placa TEXT,
  uf TEXT,
  hodometro_atual INTEGER NOT NULL DEFAULT 0,
  tipo_combustivel TEXT NOT NULL DEFAULT 'flex',
  fipe_centavos INTEGER,
  fipe_fonte TEXT,
  fipe_atualizado_em TEXT,
  ativo INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_veiculos_conta ON veiculos(conta_id, ativo);

CREATE TABLE IF NOT EXISTS abastecimentos (
  id TEXT PRIMARY KEY,
  conta_id TEXT NOT NULL REFERENCES contas(id),
  veiculo_id TEXT NOT NULL REFERENCES veiculos(id) ON DELETE CASCADE,
  client_id TEXT,
  data_em TEXT NOT NULL,
  hodometro INTEGER NOT NULL DEFAULT 0,
  litros_milesimos INTEGER NOT NULL DEFAULT 0,
  preco_litro_milesimos INTEGER NOT NULL DEFAULT 0,
  valor_total_centavos INTEGER NOT NULL DEFAULT 0,
  tipo_combustivel TEXT NOT NULL DEFAULT 'gasolina',
  tanque_cheio INTEGER NOT NULL DEFAULT 1,
  posto_nome TEXT,
  observacoes TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_abastecimentos_conta_data ON abastecimentos(conta_id, data_em DESC);
CREATE INDEX IF NOT EXISTS idx_abastecimentos_veiculo ON abastecimentos(conta_id, veiculo_id, hodometro DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_abastecimentos_client ON abastecimentos(conta_id, client_id) WHERE client_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS manutencoes (
  id TEXT PRIMARY KEY,
  conta_id TEXT NOT NULL REFERENCES contas(id),
  veiculo_id TEXT NOT NULL REFERENCES veiculos(id) ON DELETE CASCADE,
  client_id TEXT,
  data_em TEXT NOT NULL,
  hodometro INTEGER NOT NULL DEFAULT 0,
  tipo_servico TEXT NOT NULL,
  descricao TEXT,
  custo_centavos INTEGER NOT NULL DEFAULT 0,
  oficina_nome TEXT,
  proximo_km INTEGER,
  proxima_data TEXT,
  pago INTEGER NOT NULL DEFAULT 1,
  pago_em TEXT,
  origem TEXT NOT NULL DEFAULT 'manual',
  observacoes TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_manutencoes_conta_data ON manutencoes(conta_id, data_em DESC);
CREATE INDEX IF NOT EXISTS idx_manutencoes_veiculo ON manutencoes(conta_id, veiculo_id, proxima_data);
CREATE UNIQUE INDEX IF NOT EXISTS idx_manutencoes_client ON manutencoes(conta_id, client_id) WHERE client_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS ganhos_diarios (
  id TEXT PRIMARY KEY,
  conta_id TEXT NOT NULL REFERENCES contas(id),
  veiculo_id TEXT NOT NULL REFERENCES veiculos(id) ON DELETE CASCADE,
  client_id TEXT,
  plataforma TEXT NOT NULL,
  valor_centavos INTEGER NOT NULL DEFAULT 0,
  km_rodados_milesimos INTEGER NOT NULL DEFAULT 0,
  data_em TEXT NOT NULL,
  observacoes TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_ganhos_conta_data ON ganhos_diarios(conta_id, data_em DESC);
CREATE INDEX IF NOT EXISTS idx_ganhos_veiculo ON ganhos_diarios(conta_id, veiculo_id, data_em DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ganhos_client ON ganhos_diarios(conta_id, client_id) WHERE client_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS importacoes_uso (
  id TEXT PRIMARY KEY,
  conta_id TEXT NOT NULL REFERENCES contas(id),
  tipo TEXT NOT NULL DEFAULT 'ganhos',
  mes_ref TEXT NOT NULL,
  qtd_registros INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_importacoes_uso_conta_mes ON importacoes_uso(conta_id, tipo, mes_ref);

CREATE TABLE IF NOT EXISTS stripe_events (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL,
  processado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS indicacoes (
  id TEXT PRIMARY KEY,
  indicador_conta_id TEXT NOT NULL REFERENCES contas(id),
  indicado_conta_id TEXT NOT NULL REFERENCES contas(id),
  codigo_usado TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendente',
  ip_hash TEXT,
  dias_concedidos INTEGER NOT NULL DEFAULT 0,
  validado_em TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_indicacoes_indicado ON indicacoes(indicado_conta_id);
CREATE INDEX IF NOT EXISTS idx_indicacoes_indicador ON indicacoes(indicador_conta_id);

CREATE TABLE IF NOT EXISTS codigos_promocionais (
  id TEXT PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  dias_pro INTEGER NOT NULL DEFAULT 30,
  limite_usos INTEGER NOT NULL DEFAULT 100,
  usos_atuais INTEGER NOT NULL DEFAULT 0,
  ativo INTEGER NOT NULL DEFAULT 1,
  valido_ate TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS resgates_promocionais (
  id TEXT PRIMARY KEY,
  codigo_id TEXT NOT NULL REFERENCES codigos_promocionais(id),
  conta_id TEXT NOT NULL REFERENCES contas(id),
  dias_concedidos INTEGER NOT NULL,
  resgatado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_resgates_codigo_conta ON resgates_promocionais(codigo_id, conta_id);

CREATE TABLE IF NOT EXISTS eventos_uso (
  id TEXT PRIMARY KEY,
  conta_id TEXT NOT NULL REFERENCES contas(id),
  tipo TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_eventos_uso_conta ON eventos_uso(conta_id, tipo);
