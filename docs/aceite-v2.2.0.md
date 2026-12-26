# Aceite v2.2.0 — Dado / Quando / Então

Escopo P0/P1 aprovado pelo dono, com os ajustes dele. Cada item tem o
caso normal e o caso de erro. Erro de validação sempre mantém o que já
foi preenchido no formulário.

## P0-1 — Botão "Nova anotação" não encobre o último card

- **Dado** uma lista com anotações e o botão flutuante visível,
  **quando** rolo até o fim da lista, **então** o último card aparece
  inteiro acima do botão, com todas as ações tocáveis.
- **Dado** a fonte do sistema ampliada (até 200%) e o texto do botão
  quebrando em duas linhas, **quando** rolo até o fim, **então** o
  respiro acompanha a altura real do botão e nada fica encoberto.
- Conteúdo rolando sob cabeçalho ou rodapé fixo **não** é defeito.

## P0-2 — Importação validada, só substituir, cópia restaurável

- **Dado** um backup válido da v2.1.0, **quando** importo e confirmo,
  **então** anotações e configurações entram idênticas às do arquivo.
- **Dado** um arquivo que não é JSON, é de outro app, é de versão mais
  nova ou tem estrutura quebrada, **quando** tento importar, **então**
  nada é alterado e a mensagem diz qual anotação falhou (posição, tipo,
  data e id quando houver) e por quê.
- **Dado** um backup antigo com uma digital em data futura, **quando**
  importo, **então** ele é aceito: regra nova de cadastro não se aplica
  a anotação antiga. Migrações e campos opcionais legítimos também.
- **Dado** que vou importar, **quando** confirmo a substituição,
  **então** antes de gravar o app guarda uma cópia dedicada do estado
  atual; se essa cópia falhar, **então** nada é importado.
- **Dado** que importei, salvei uma anotação nova e reiniciei o app,
  **quando** toco em "Restaurar cópia de antes da última importação" e
  confirmo, **então** volto ao estado de antes da importação — os
  salvamentos comuns não sobrescreveram a cópia dedicada.
- **Dado** um rascunho sujo em Configurações, **quando** toco em
  Importar, **então** o app pede confirmação antes de abrir o seletor.
- A validação estrita vale só para importar; os dados já no aparelho
  continuam carregando com sanitização/recuperação `.bak` de sempre.

## P0-3 — Datas e cotas

- **Dado** fechamento dia 17, **quando** registro abonada em 17/12/2026,
  **então** ela conta na cota de 2026; em 18/12/2026, na cota de 2027
  (ano do mês de fechamento do período).
- **Dado** fechamento dia 31, **quando** o período é fevereiro,
  **então** ele fecha em 28/02 (29/02 em ano bissexto).
- **Dado** último gozo em 31/08 e intervalo de 6 meses, **quando**
  calculo o próximo direito, **então** ele abre em 28/02 (29 em
  bissexto) — clamp de fim de mês aprovado.

## P0-4 — Esqueci a digital e datas futuras

- **Dado** o formulário de digital sem data ou sem horário, **quando**
  salvo, **então** o erro aparece no campo e o preenchido se mantém.
- **Dado** digital ou hora extra com data futura, **quando** salvo,
  **então** é bloqueado com erro na data; o atalho "Amanhã" nem aparece
  nesses dois tipos.
- **Dado** atestado, abonada, justificada ou hora compensada com data
  futura, **quando** salvo, **então** é aceito (planejamento).
- **Dado** hora inicial igual à final, **quando** salvo, **então** é
  erro; fim menor que o início conta como virada de noite.

## P0-5 — Configurações: prévia de tema e descarte

- **Dado** que toquei num tema nas configurações, **quando** ainda não
  salvei, **então** é só prévia; **quando** toco em Salvar, **então** o
  tema persiste ao reabrir o app.
- **Dado** alterações não salvas, **quando** saio por Cancelar, pela
  seta ← ou pelo voltar do Android, **então** o app pede confirmação e,
  ao descartar, restaura tudo, incluindo o tema salvo.
- **Dado** nenhuma alteração, **quando** saio por qualquer caminho,
  **então** fecha direto, sem diálogo.

## P1-6 — Alerta de cota ao escolher a data

- **Dado** cota anual esgotada, máximo do período atingido ou intervalo
  ainda não cumprido, **quando** escolho a data (ou troco tipo/data
  final) no formulário, **então** o aviso aparece na hora, sem impedir
  salvar; ao salvar, a confirmação "Registrar mesmo assim?" continua.
- **Dado** data dentro da cota, **quando** escolho, **então** nenhum
  aviso aparece.

## P1-7 — Data do último backup

- **Dado** que nunca exportei, **quando** abro ⚙ → Backup, **então**
  leio "Último backup: nunca".
- **Dado** uma exportação concluída, **quando** volto às configurações,
  **então** a data/hora aparece; ela fica só no aparelho, fora do
  arquivo exportado.
- **Dado** exportação cancelada ou com falha, **quando** retorno,
  **então** a data não muda. Importar ou restaurar também não muda.

## P1-8 — Plurais e minutos

- **Dado** qualquer contagem na tela, **quando** leio, **então** o plural
  está correto ("1 anotação", "2 anotações", "1 pendência",
  "2 pendências"), sem "(s)" ou "(ões)".
- **Dado** zero minutos de hora extra/compensada, **quando** leio o
  total, **então** está "0 min", com espaço.

## P1-9 — Busca, fonte a 200% e leitor de telas

- **Dado** a tela principal, **quando** olho a busca, **então** o
  placeholder "Buscar neste período" aparece inteiro, sem corte.
- **Dado** fonte do sistema a 200%, **quando** navego pelas telas,
  **então** os textos quebram de linha em vez de reticências e nada se
  sobrepõe.
- **Dado** um leitor de telas, **quando** foco um card de cota,
  **então** ouço título, saldo ("Restam X, de Y em AAAA…") e a ação do
  card; **quando** um modal está aberto, **então** o foco circula só
  dentro dele.

## Formulário alterado (ajuste do dono)

- **Dado** um formulário de anotação alterado e não salvo, **quando**
  tento sair por Cancelar, ✕, toque fora ou voltar do Android,
  **então** o app pede confirmação de descarte.
- **Dado** um formulário limpo, **quando** saio, **então** fecha direto.
