-- Migration: Cartao Digital, Temas Padrao Free e Cooldown de 7 dias no Slug — ManutCar
-- Data: 2026-12-29

ALTER TABLE contas ADD COLUMN slug_publico TEXT;
ALTER TABLE contas ADD COLUMN slug_alterado_em TEXT;
ALTER TABLE contas ADD COLUMN whatsapp_loja TEXT;
ALTER TABLE contas ADD COLUMN tema_padrao TEXT NOT NULL DEFAULT 'motorista' CHECK (tema_padrao IN ('motorista', 'entregas'));
ALTER TABLE contas ADD COLUMN cor_tema TEXT;
ALTER TABLE contas ADD COLUMN logo_data TEXT;
ALTER TABLE contas ADD COLUMN capa_data TEXT;
ALTER TABLE contas ADD COLUMN bio TEXT;
ALTER TABLE contas ADD COLUMN instagram TEXT;
ALTER TABLE contas ADD COLUMN endereco TEXT;
ALTER TABLE contas ADD COLUMN maps_url TEXT;
ALTER TABLE contas ADD COLUMN horario_funcionamento TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_contas_slug_publico ON contas(slug_publico) WHERE slug_publico IS NOT NULL;
