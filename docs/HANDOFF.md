# NestFinance: guia de continuidade

Retrato de 17/12/2026, não uma promessa de estado atual. Revalide as referências antes de promover uma mudança.

## Comece aqui

- [README](../README.md): produto, comandos e operação.
- [AGENTS](../AGENTS.md) e [arquitetura atual](ARCHITECTURE_CURRENT.md): regras para alterações, identidade e fluxo de dados.
- [SECURITY](../SECURITY.md): tratamento de vulnerabilidades e material sensível. O código é visível, mas não é open source.
- [Backlog](https://github.com/prdanielcunha/nestfinance_millionsnest/issues): prioridades e critérios por entrega. Atualize a issue em vez de manter um segundo backlog neste arquivo.

## Produto e arquitetura

O NestFinance organiza a operação financeira de organizações, incluindo o fluxo de contagem, conferência de comprovantes, lançamentos, revisão e conciliação. O app é responsável pela operação financeira; o Hub MillionsNest é a fonte canônica de organização, vínculo, permissões e entitlements. A entrada direta Google e o Handoff do Hub convergem no mesmo contexto autorizado pelo servidor.

React 19, TypeScript e Vite no frontend; Firebase Hosting serve a SPA e roteia `/api/**` para Cloud Run. Node 22, Firebase Auth e Firestore no backend. Navegue por [src](../src), [api](../api), [server](../server), [shared](../shared) e [scripts](../scripts). O Vercel é legado, não a rota normal de publicação.

## O que está comprovado

| Evidência | Conclusão |
| --- | --- |
| [Main em 8d47a01](https://github.com/prdanielcunha/nestfinance_millionsnest/commit/8d47a012b80e96f9c82f2bbbd66dae27422285ed) | A contagem assistida reconhece milhares exatos e autocorreção explícita no mesmo campo; ausência de valor é diferente de zero. |
| [PR #376](https://github.com/prdanielcunha/nestfinance_millionsnest/pull/376) | Integrado à main: revisão da contagem, conferência de Pix e prévia do CSV de Liberações do Mercado Pago. A prévia não certifica outros formatos nem equivale a conciliação. |
| [PR #395](https://github.com/prdanielcunha/nestfinance_millionsnest/pull/395) | Integrado à main: preservação da ancestralidade de produção e ampliação dos gates de release. O merge, sozinho, não é um deploy. |
| [Branch de produção em 8c0f1ba](https://github.com/prdanielcunha/nestfinance_millionsnest/commit/8c0f1ba33f6232081a7ec1a3443c0aec58c0947a) | [Gate funcional passou](https://github.com/prdanielcunha/nestfinance_millionsnest/actions/runs/50043057751). Não use este gate isolado como prova de publicação no domínio ou de aceite humano. |

## Decisões que não devem ser perdidas

1. **Contagem, tesouraria e conciliação são etapas diferentes.** Preserve a independência das duas contagens quando a política exigir. Não mostre a primeira ao segundo conferente. Um documento, uma sugestão ou uma coincidência de valor não prova liquidação.
2. **Não deduplicar pelo valor.** Dois Pix iguais podem ser distintos. Use o identificador quando presente nas duas fontes, respeite organização, entidade e conta e mantenha revisão humana. Categoria ambígua não se resolve por inferência do memo.
3. **Isolamento e permissão são requisitos de servidor.** Respeite `organizationId` e `financeEntityId`, resolva capabilities canônicas e mantenha Universal Evidence restrito e fail-closed. Não habilite OCR, IA ou lançamento como efeito colateral.
4. **O Connect não substitui o fluxo financeiro.** [NestFinance Assist #377](https://github.com/prdanielcunha/nestfinance_millionsnest/issues/377) e [contagem omnichannel #378](https://github.com/prdanielcunha/nestfinance_millionsnest/issues/378) são referências de escopo, não prova de rollout. Vincule qualquer confirmação à tarefa e versão corretas; não efetive lançamentos automaticamente.

## Retomar o trabalho

Quando o próximo pedido envolver contagem e revisão, reproduza com dados fictícios: duas contribuições de valor igual com IDs diferentes, uma cópia com o mesmo ID, uma entrada sem ID com categoria pendente e uma linha de outra entidade. A conta deve isolar a outra entidade, não somar a cópia e só marcar conciliação quando houver a linha correspondente no extrato. Valide separadamente a jornada autenticada e a experiência do conferente no celular.

Para alterações: `npm ci`, `npm run lint`, `npm run build`, `npm run check:api-contracts`, `npm run check:saas-isolation`, `npm run test:certification-gates` e as suítes do domínio indicado no [package.json](../package.json). Use branch e PR para `main`. Promoção para `production` exige decisão separada e evidência de revisão Cloud Run, Firebase Hosting e verificação no domínio canônico. Não copie segredos, dados de organizações, comprovantes, extratos ou logs reais para Git.

**Prompt de continuidade:** Leia este guia, o AGENTS e a documentação do módulo solicitado. Confira código e testes reais e separe situação de main, produção e aceite. Faça a menor mudança necessária e entregue evidência da validação.
