-- Migration: Login com Digital / Biometria (WebAuthn Passkeys) — ManutCar
-- Data: 2026-12-29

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
