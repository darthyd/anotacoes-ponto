# Anotações do Ponto — Avaliação do ciclo 1 (v2.1.0)

- **Resultado final: APROVADO na rodada 3** da avaliação cega (só prints,
  com dados fictícios), sobre os requisitos R01 a R12 de
  [`requisitos.md`](requisitos.md).
- Data: 2026-12-26.

## Rodadas

1. **Rodada 1** — implementação das melhorias R01 a R12 (topo e cards
   compactos com a primeira pendência visível sem rolar, saldo da cota em
   destaque, Salvar fixo no formulário e nas configurações, um dia por
   padrão com interruptor "Vários dias", Liquid Glass legível, ações com
   menu "⋯", dia da semana, cards filtrar × abrir, configurações com o
   essencial primeiro e diálogo de descarte, ícone por tipo, filtros
   rotulados com contagem e resumo visual com ações fixas).
2. **Rodada 2** — correção do R02: respiro no fim do formulário e campo de
   observação inteiro visível acima da barra de ações com o teclado aberto.
3. **Rodada 3** — correção do R04: FAB e folha do formulário de vidro de
   verdade nos temas Liquid Glass claro e escuro (superfície translúcida
   tingida, blur + saturação, sheen especular e borda de highlight, com
   fallback opaco sem `backdrop-filter`). **Aprovado.**

## Portão técnico final (entrega)

- Suíte completa verde: `node tests/logic.test.js` (32 testes) e
  `node tests/themes.test.js` (10 testes, contraste AA em todos os temas).
- APK rebuildado e assinado com a mesma chave de sempre (certificado
  idêntico ao da v2.0.1), versão 2.1.0 (versionCode 4), verificado com
  `apksigner verify`.
- Zero permissões no APK (`aapt2 dump permissions` só lista o pacote).
- Os 3 PDFs embutidos conferem por SHA-256 com os originais em
  `shared/documentos/` (blobs idênticos desde a v1.0.0).
- Sem mudança de regra de negócio, permissão ou formato de dados; o texto
  do resumo copiável continua cronológico por tipo, sem alteração.
- Tag `v2.1.0` criada após esta aprovação; nada foi publicado no GitHub e
  a chave de assinatura (`signing/`) ficou fora do git e do zip do código.

> Nota de registro: o parecer detalhado do avaliador não foi entregue em
> arquivo ao executor da entrega; este documento registra o resultado
> informado (aprovado na rodada 3), as correções de cada rodada conforme
> os commits e as verificações do portão técnico final, sem inventar
> observações do avaliador.
