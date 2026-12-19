-- Migration 002: Tokens temporarios para recuperacao de senha por e-mail (Resend)
-- Regras: token armazenado apenas como hash SHA-256; datas em UTC ISO Z; isolamento por conta_id.

CREATE TABLE IF NOT EXISTS tokens_reset_senha (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  conta_id TEXT NOT NULL REFERENCES contas(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expira_em TEXT NOT NULL,
  usado_em TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_tokens_reset_usuario ON tokens_reset_senha(usuario_id, expira_em);
