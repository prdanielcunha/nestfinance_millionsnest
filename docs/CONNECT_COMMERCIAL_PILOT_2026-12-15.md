# Connect — integração comercial proposta v1.4
Data: 15/12/2026. Status: proposta de homologação, não catálogo vigente ou funcionalidade certificada.

[Proposta mestre versionada no Hub](https://github.com/prdanielcunha/millionsnest/blob/a06eea5577d20eaa1f75044e7b9fcafb111e4b31/docs/CONNECT_COMMERCIAL_PILOT_2026-12-15.md) — única referência de preços/franquias candidatas, hipóteses, simulação de custo, critérios de aceite e fontes. Ler também a [norma comercial](https://github.com/prdanielcunha/millionsnest/blob/main/docs/ECOSYSTEM_COMMERCIAL_CATALOG_STANDARD.md). Não reproduzir catálogo em código; em conflito com runtime/contrato preservar vigente e reconciliar no Hub.

## Responsabilidade deste repositório
NestFinance: titular organização/entidade financeira autorizada; recomendar Essencial para uso ocasional e Plus para frequente, sem forçar pacote; estimativas 72/160 respostas mensais (8 ou 20 sessões *4 +40 ou80 consultas/lançamentos). Mídia pode esgotar primeiro. Preservar dupla conferência, rascunho, evidência, autorização e confirmação exata antes de post; app calcula e Connect não acessa dados diretamente. Meu Connect consulta Hub e mostra limites, custo total, alertas e histórico. Sem preço-base presumido; validar contrato vigente. Testar contagem, comprovante, PDF, voz, dedup, tenant e fallback.

## Entrega
- Manter Hub autoridade de catálogo, cotação, contratos, saldo/reserva/consumo, checkout e pagamentos; domínio continua fonte dos dados e da autorização. Componente Meu Connect reutilizado, mobile-first e PT/EN/ES; erros/falhas explícitos e acessíveis.
- Oferta contextual, Start inicial único, quatro tamanhos, combinação de recargas, mesma carteira apenas quando titular/contrato compatíveis. Manter preço-base e funcionalidades já contratadas. Não inventar preço/saldo nem ativar cobrança, provider, WhatsApp novo ou produção por este documento.
- Piloto 30 dias com orçamento aprovado, telemetria agregada e medição por modalidade; gates de margem, classificação Meta, fiscal, E2E, segurança e aprovação explícita antes de release comercial. Flags desligadas; testes e evidência antes de promoção.

## Diretriz comercial revisada (v1.2)
Todos os pacotes Connect são adicionais de aplicativos elegíveis ativos, nunca um produto standalone. Mini R$5,00 somente em cobrança consolidada; demais preços e limites conforme proposta mestre v1.4 do Hub. Recargas apenas para titular elegível, mesmo se pagas separadamente. Preferir cobrança única para todos os combos recorrentes; revalidar entitlement em compra, grant e uso. Sem obrigar compra do Connect, sem cobrar duas vezes por apps compatíveis do mesmo titular; tratar suspensão, saldo adquirido e cancelamento segundo contrato aprovado. Não publicar oferta ou alterar preço operacional antes da homologação.

## Política de combos v1.4 — sustentabilidade
A proposta mestre do Hub substitui a política de subsídio v1.3. Mini 40/+R$5,00; Essencial 80/+R$10,00; Plus 180/+R$19,90; Pro 480/+R$49,90. MusicScale Starter + Mini total R$24,90; Advanced + Essencial total R$39,90; Pro + Essencial total R$44,90. Todos os tiers podem escolher os quatro tamanhos, Mini somente consolidado. Sem subsídio recorrente; desconto futuro somente com margem incremental positiva e gates certificados. Stripe nacional 3,99% + R$0,39, Billing 0,7% (tabela pública, confirmar conta), tributos e custos reais pendentes. Outros apps seguem tabela universal, sem inventar preço-base. Hub único responsável por catálogo, cotação e autorização; não cobrar excedente automático nem ativar cobrança/produção neste PR.
