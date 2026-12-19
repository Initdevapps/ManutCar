# Produto — ManutCar (`> init --dev`)

## Dor Principal
Motoristas de aplicativo (Uber, 99, entregas) e proprietários de veículos perdem dinheiro sem perceber porque misturam receita bruta com custos invisíveis (combustível, óleo, pneus, IPVA, seguro, depreciação FIPE e manutenção corretiva). Planilhas são difíceis de preencher na rua e apps nativos pesados dificultam manutenção e acesso multiplataforma.

## Proposta de Valor (Web-First PWA)
Aplicativo leve, 100% Web/PWA, Dark Mode First, que abre instantaneamente no celular e permite:
- Cadastrar veículos (marca, modelo, ano, placa, UF, hodômetro e valor FIPE);
- Lançar abastecimentos em segundos (inclusive sem sinal no posto, via fila offline idempotente) com cálculo automático de R$/L e consumo km/L;
- Controlar manutenções preventivas/corretivas e vencimentos de documentos (IPVA, Licenciamento, Seguro, CNH);
- Registrar ganhos diários por plataforma e importar extratos (CSV/PDF);
- Acompanhar o **custo real por km (TCO)**, lucro líquido e gerar Relatório Pro/Contador.

## Modelo Comercial (Autoridade no Servidor)
- **Plano Free:** até 1 veículo ativo, até 5 importações de ganhos/mês, controle completo de abastecimentos/manutenções/ganhos e dashboard básico.
- **Plano Pro:** R$ 24,90/mês ou Anual com 35% de desconto (R$ 194,22/ano), via Cartão ou PIX no Stripe — veículos ilimitados, importações ilimitadas e Relatório Pro/Contador.
- **Indique e Ganhe:** +30 dias Pro para indicador e indicado quando o indicado completar **1 veículo cadastrado + 1 abastecimento registrado** (antifraude por `ip_hash` + teto anual).
- **Cupons Promocionais:** gerenciados pelo Super-Admin (`/admin.html`).
