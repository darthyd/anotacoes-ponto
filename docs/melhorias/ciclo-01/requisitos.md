# Anotações do Ponto — Requisitos de melhoria UI/UX (ciclo 1)

Crítica de frontend feita sobre a v2.0.1 (`shared/www/index.html`, `app.css`,
`themes.css`, `app.js`, `logic.js`, README, AGENTS e CHANGELOG). Nenhum
requisito aqui pede mudança de regra de negócio, permissão nova ou backend:
fechamento configurável, cotas/intervalo de abonada, pendências primeiro e
resumo cronológico por tipo continuam exatamente como estão. Só muda como as
coisas aparecem e quantos toques/rolagens custam.

**Como avaliar:** todos os critérios de aceite são visuais, conferíveis só com
prints das telas (sem código). Prints de referência: celular em retrato
(~390×844), sempre com **dados fictícios** — ex.: período fictício com
2 pendências (uma "Esqueci a digital" e um "Atestado" de 2 dias), 1 anotação
resolvida, abonadas com "restam 4 de 6". Onde o critério pede dois prints
(antes/depois, ligado/desligado), os dois fazem parte do aceite.

## O que já está bom (não mexer, não regredir)

- Alvos de toque ≥48px em tudo, foco visível, `prefers-reduced-motion`
  respeitado, safe areas — base de acessibilidade sólida.
- FAB rotulado "+ Nova anotação" sempre visível: registrar com pressa já
  começa com um toque óbvio.
- Fluxo de registro tem bons fundamentos: atalhos Hoje/Ontem/Amanhã, prévia
  de total de dias/horas ao digitar, validação inline com erro sob o campo,
  aviso de limite sem bloquear, toast com "Desfazer" ao excluir.
- Pendências ordenadas primeiro e destacadas na lista; busca sem acento,
  duplicar anotação, estados vazios com ação ("Limpar busca e filtros",
  "+ Nova anotação").
- Temas com contraste AA conferido por teste; Liquid Glass já tem mesh vivo,
  blur+saturação, topo em pílula flutuante e fallback opaco sem
  `backdrop-filter`. Os problemas do vidro são de acabamento (R04), não de
  conceito.
- Resumo copiável cronológico por tipo com saldos e compartilhar além de
  copiar; documentos com Abrir/Imprimir/Compartilhar/Salvar cópia.

Os requisitos abaixo atacam atritos reais sobre essa base, em ordem de
prioridade.

---

## R01 — Pendências visíveis sem rolar: compactar o topo da tela principal

- **Prioridade:** alta
- **Problema observado:** a regra "pendências primeiro" vale na ordenação da
  lista, mas não na tela. Antes da primeira anotação o servidor atravessa:
  topo fixo com título + "Período de … (atual)" + navegação ‹ intervalo › +
  "Fecha em N dias" (três linhas dizendo quase a mesma coisa), faixa de
  pendências, **8 cards** (6 tipos + Resumo + Documentos) em 2 colunas com
  altura mínima de 108px cada (4 fileiras), busca e **duas fileiras de chips**
  de filtro (7 de tipo + 3 de status). Num celular comum, nenhuma anotação —
  nem a pendência mais urgente — aparece sem rolar. Quem abre o app com
  pressa para conferir/resolver uma pendência vê um painel de estatísticas,
  não as pendências.
- **Melhoria pedida:** reorganizar/compactar o topo para a lista começar na
  primeira tela, sem perder informação: por exemplo, fundir título/período/
  fechamento em no máximo duas linhas, cards mais baixos (ou em fileira
  rolável horizontal, ou recolhíveis), busca e filtros numa faixa só. A faixa
  de pendências continua acima da lista. O FAB continua como está.
- **Critério de aceite visual:** no print da tela principal (período fictício
  com 2 pendências, sem rolar), aparecem ao mesmo tempo: o período e a data
  de fechamento, a faixa de pendências **e pelo menos a primeira anotação
  pendente inteira** (tipo, data, selo "Pendente" e botão de resolver
  visíveis). Os saldos dos cards continuam acessíveis na mesma tela ou a um
  toque/rolagem curta, sem sumir.

## R02 — Botão Salvar sempre visível no formulário de anotação

- **Prioridade:** alta
- **Problema observado:** no modal "Nova anotação", os botões Cancelar/Salvar
  ficam no fim do conteúdo rolável, depois da grade de 6 tipos (3 fileiras),
  dos campos, dos atalhos de data, da dica, da prévia de total e da
  observação. Em tipos como Hora extra, o Salvar nasce abaixo da dobra; com o
  teclado aberto para a observação, some de vez. Registrar com pressa vira
  "preencher, rolar, caçar o Salvar".
- **Melhoria pedida:** barra de ações fixa no rodapé do modal (Cancelar e
  Salvar sempre visíveis, acima do teclado), em todos os tipos e também na
  edição. Aproveitar para deixar a grade de tipos mais compacta se isso
  ajudar os campos a caberem, sem reduzir alvos abaixo de 48px.
- **Critério de aceite visual:** prints do formulário de "Hora extra" e de
  "Atestado" (sem rolar o modal) mostram o botão **Salvar** inteiro e
  tocável no rodapé nos dois; um terceiro print com o teclado aberto na
  observação também mostra Salvar visível acima do teclado.

## R03 — Um dia por padrão: intervalo de datas só quando pedido

- **Prioridade:** alta
- **Problema observado:** atestado, abonada e falta justificada sempre abrem
  com "Data inicial" **e** "Data final" lado a lado, com a dica "Para um dia
  só, deixe as duas datas iguais". Ou seja: o caso mais comum (um dia) exige
  conferir dois campos e entender uma instrução; e mexer na inicial sem
  mexer na final gera erro ou total errado. É atrito no fluxo principal,
  justamente nos tipos de falta.
- **Melhoria pedida:** formulário abre com **uma data só** e um controle claro
  do tipo "Vários dias" (interruptor ou botão). Ligado, aparece a data final
  e a prévia "Total: N dias"; desligado, vale um dia. Editar anotação de
  vários dias já abre com o controle ligado e as duas datas preenchidas.
  A regra de contagem (todos os dias no período da data inicial) não muda.
- **Critério de aceite visual:** print de "Nova anotação → Atestado" mostra
  um único campo de data e o controle "Vários dias" desligado, sem a dica
  "deixe as duas datas iguais"; print com "Vários dias" ligado mostra data
  inicial, data final e "Total: N dias"; print de edição de atestado
  fictício de 3 dias abre já com as duas datas e o total visíveis.

## R04 — Liquid Glass legível e consistente (claro e escuro)

- **Prioridade:** alta
- **Problema observado:** o vidro existe, mas o acabamento não entrega a
  leitura nem a identidade prometidas. Nos tokens do vidro claro, bordas são
  branco a 65% sobre fundo claro e superfícies a 78%: cards, chips e notas se
  separam do fundo quase só pela sombra. O token `--glass-highlight` é
  definido nos dois temas de vidro mas **nunca é usado** em `app.css` — o
  "highlight especular" anunciado só existe como sombra interna discreta. O
  estado selecionado (tipo no formulário, tema nas configurações) é um fundo
  quase branco sobre superfície quase branca com contorno de 1px: fácil de
  não perceber qual tipo está escolhido. E a identidade é inconsistente: o
  topo flutua como pílula de vidro, mas o FAB é laranja quase opaco (94%) e o
  modal é superfície a 92% — os dois elementos mais importantes da tela são
  os menos "vidro".
- **Melhoria pedida:** nos dois temas Liquid Glass: contorno/highlight de
  borda perceptível em cards, chips, notas e modal (usar de fato o
  highlight especular na borda superior); estado selecionado óbvio à primeira
  vista (fundo tingido de destaque + contorno forte e/ou marca ✓, sem
  depender só de 1px); FAB e modal com o mesmo tratamento de vidro do resto
  (translúcidos com blur, mantendo texto legível); texto secundário
  (`.card-sub`, observação, dicas) legível sobre qualquer cor do mesh, sem
  "sumir" sobre o rosa/verde do fundo.
- **Critério de aceite visual:** prints da tela principal e do formulário
  "Nova anotação" em **Liquid Glass claro** e em **Liquid Glass escuro**:
  dá para distinguir o contorno de cada card/nota/chip sem esforço; no
  formulário, o tipo selecionado se identifica em menos de um segundo (e não
  é o único elemento sem destaque); FAB e modal parecem do mesmo material
  que o topo; nenhum texto aparece lavado sobre o gradiente.

## R05 — Saldo da cota em destaque nos cards de abonada e justificada

- **Prioridade:** média
- **Problema observado:** a pergunta que o servidor faz ao card é "quantas
  ainda restam?", mas o número grande do card de Abonada/Falta justificada é
  os dias **no período**, e o "restam X de 6 em 2026 (usadas Y)" vai no
  texto pequeno (13px) e apagado de baixo, junto com o resto da frase. A
  informação de decisão é a menos legível do card. (No modo intervalo o card
  já acerta: o destaque é "Disponível desde…/Próxima a partir de…".)
- **Melhoria pedida:** inverter a hierarquia nos cards de cota anual: o
  destaque passa a ser o saldo ("Restam 4 de 6"), com marcadores visuais da
  cota (ex.: 6 pontinhos/barra, preenchidos = usadas) e o "dias no período ·
  usadas Y" como texto secundário. Quando restar 0 ou 1, o destaque ganha a
  cor de alerta já usada no app.
- **Critério de aceite visual:** no print da tela principal (dados fictícios
  com restam 4 de 6 abonadas e restam 1 de 6 justificadas), lê-se "Restam 4"
  e "Restam 1" como os números grandes dos respectivos cards, com os
  marcadores da cota visíveis; o card de justificadas mostra o alerta visual
  por restar só 1; os dias do período continuam legíveis no texto menor.

## R06 — Ações da anotação com hierarquia: resolver em destaque, resto recolhido

- **Prioridade:** média
- **Problema observado:** cada anotação carrega 4 botões do mesmo tamanho e
  peso — Marcar resolvida, Editar, Duplicar, Excluir — que quebram em duas
  fileiras de 48px e fazem cada item da lista ficar alto; varrer 10
  anotações vira rolar muito. "Excluir" (destrutivo) fica a um toque de
  distância dos outros, distinguido só pela cor do texto; a proteção é o
  "Desfazer" de 6 segundos no toast, fácil de perder com pressa.
- **Melhoria pedida:** uma ação primária visível por anotação ("Marcar
  resolvida"/"Reabrir", destacada) e as secundárias (Editar, Duplicar,
  Excluir) recolhidas num botão "⋯" que abre menu/folha com rótulos por
  extenso, com Excluir separado e em cor de perigo. Manter o desfazer.
- **Critério de aceite visual:** no print da lista com 3+ anotações fictícias,
  cada anotação mostra no máximo uma fileira de ações, com o botão de
  resolver/reabrir claramente destacado e um "⋯"; print do menu aberto
  mostra Editar, Duplicar e Excluir rotulados, com Excluir visualmente
  separado dos demais; a lista cabe visivelmente mais anotações por tela que
  hoje (comparar com o print atual de referência, se houver).

## R07 — Dia da semana junto da data (lista e formulário)

- **Prioridade:** média
- **Problema observado:** as anotações mostram só a data numérica
  ("12/01/2027 · Entrada às 07:30"). Para ponto, o dia da semana é metade da
  informação: é ele que diz se foi segunda de manhã ou sexta à tarde, e é
  conferindo o dia da semana que o servidor percebe que digitou a data
  errada. Hoje essa conferência exige abrir o calendário do aparelho.
- **Melhoria pedida:** mostrar o dia da semana abreviado junto da data na
  lista ("seg, 12/01/2027"), nos intervalos ("seg 12/01 a qua 14/01/2027 ·
  3 dias") e como confirmação sob o campo de data no formulário ao escolher
  a data. Não mudar o texto do resumo copiável (regra intocável) — só a
  exibição na tela.
- **Critério de aceite visual:** print da lista fictícia mostra o dia da
  semana abreviado em cada anotação (inclusive intervalo de vários dias);
  print do formulário com uma data escolhida mostra o dia da semana por
  extenso ou abreviado logo junto do campo, sem precisar salvar para ver.

## R08 — Cards dizem o que fazem: filtrar × abrir, e estado ativo visível

- **Prioridade:** média
- **Problema observado:** os 8 cards têm a mesma cara, mas fazem coisas
  diferentes: os 6 de tipo **filtram** a lista (e rolam até ela), Resumo e
  Documentos **abrem modal**. Nada no visual avisa isso — só o `aria-label`
  invisível. Pior: com um filtro ativo pelo card, o card não mostra estado
  ativo nenhum; quem volta ao topo não sabe por que a lista está filtrada (o
  chip ativo fica lá embaixo, junto da lista). E o número grande muda de
  significado sem aviso: contagem (digital), dias (atestado), horas (hora
  extra), pendências (resumo), "3" folhas (documentos).
- **Melhoria pedida:** affordance visível e consistente: cards de tipo com
  indicação de filtro (ex.: "toque para filtrar" no texto secundário ou ícone
  de filtro) e **estado ativo destacado** quando o filtro deles está ligado
  (tocar de novo desliga, como já funciona); Resumo/Documentos com indicação
  de abertura (ex.: "›" ou "toque para ver"). Manter os números, mas o texto
  secundário deixa claro o que o número grande conta em cada card.
- **Critério de aceite visual:** print da tela principal com filtro de
  "Abonada" ativo mostra o card de Abonada visualmente destacado dos demais
  (e o chip correspondente também); no mesmo print, Resumo e Documentos têm
  marca visível de que abrem outra tela, diferente da marca dos cards de
  filtro.

## R09 — Configurações: salvar sempre à mão e nada descartado em silêncio

- **Prioridade:** média
- **Problema observado:** a página de configurações é uma rolagem longa cuja
  primeira seção é o Tema (8 opções em grade 2×4) — justamente na primeira
  abertura, quando a boas-vindas pede para conferir perfil e fechamento, que
  ficam abaixo da dobra. O botão "Salvar configurações"/"Começar a usar" só
  existe no fim da página, depois de Backup e Sobre: trocar o dia de
  fechamento obriga rolar até o fim para salvar. E tocar na seta ← (ou no
  Voltar do Android) descarta todas as alterações do rascunho sem nenhum
  aviso — inclusive um tema em prévia, que reverte de repente.
- **Melhoria pedida:** barra fixa no rodapé das configurações com
  Cancelar/Salvar sempre visíveis (na primeira abertura, "Começar a usar");
  ordem das seções com o essencial primeiro (Perfil, Fechamento, Faltas,
  Abonadas) e Tema depois, ou grade de temas mais compacta; ao sair com
  alterações não salvas, diálogo "Descartar alterações?" com Continuar
  editando / Descartar.
- **Critério de aceite visual:** print do topo das configurações mostra
  Perfil/Fechamento (ou a grade de temas compacta) **e** o botão Salvar
  visível no rodapé sem rolar; print da primeira abertura mostra "Começar a
  usar" visível sem rolar até o fim; sequência de dois prints: alterar o dia
  de fechamento e tocar em ← mostra o diálogo de descarte antes de sair.

## R10 — Ícone por tipo, além da cor

- **Prioridade:** média
- **Problema observado:** os 6 tipos se distinguem só por cor (borda do card,
  borda esquerda da nota, título colorido). Nos temas Corinthians e Alto
  contraste as cores de tipo viram quase todas branco/cinza/preto (atestado
  branco, justificada cinza, hora compensada cinza), e para quem tem
  daltonismo a cor nunca foi um canal confiável. Varrer a lista procurando
  "as digitais" depende de ler cada título.
- **Melhoria pedida:** um ícone simples e consistente por tipo (desenho/glyph,
  não emoji colorido de sistema) ao lado do nome no card, no chip de filtro,
  na grade do formulário e no título da anotação — sempre acompanhando o
  texto, nunca substituindo o rótulo.
- **Critério de aceite visual:** prints da lista e do formulário nos temas
  Claro e Corinthians: cada tipo tem seu ícone reconhecível e igual nos dois
  temas e nas duas telas; mesmo em preto e branco (print dessaturado, se o
  avaliador quiser conferir) os tipos continuam distinguíveis pelo ícone.

## R11 — Filtros sem ambiguidade: rótulos, contagem e limpar

- **Prioridade:** baixa
- **Problema observado:** são duas fileiras de chips sem título, e as duas
  começam com um chip "Todas" — um é "todos os tipos", o outro "todos os
  status", mas visualmente são idênticos e empilhados. Não há contagem de
  resultados nem um "limpar filtros" visível (só aparece no estado vazio);
  com busca + filtro ativos, o servidor não sabe quantas anotações está
  vendo de quantas existem no período.
- **Melhoria pedida:** rotular as fileiras ("Tipo:" e "Status:") ou fundir
  numa faixa só com separação clara; mostrar "N de M anotações" junto da
  lista quando houver busca/filtro ativo, com botão "Limpar" ao lado.
  Combinar com R01 para não aumentar a altura do topo.
- **Critério de aceite visual:** print com filtro "Pendentes" + busca
  fictícia ativos mostra os rótulos das fileiras (sem dois "Todas"
  ambíguos), a contagem "N de M anotações" e um "Limpar" tocável; print sem
  filtro não mostra contagem nem limpar (tela limpa no uso normal).

## R12 — Resumo do período legível na tela, com ações fixas

- **Prioridade:** baixa
- **Problema observado:** o modal "Resumo do período" mostra o texto puro num
  `<pre>`: títulos de tipo, pendências e saldos têm o mesmo peso visual das
  linhas de anotação, e os botões Copiar/Compartilhar ficam depois de todo o
  texto — num período cheio, é rolar até o fim para copiar, que é justamente
  a ação principal da tela de fechamento.
- **Melhoria pedida:** apresentação visual do resumo com hierarquia (títulos
  de tipo em destaque com a cor/ícone do tipo, pendências com selo, saldos
  em bloco próprio) **sem alterar uma letra do texto copiado/compartilhado**,
  e barra fixa de ações Copiar/Compartilhar no rodapé do modal (mesmo padrão
  do R02).
- **Critério de aceite visual:** print do resumo de um período fictício com
  3 tipos e pendências mostra títulos de seção destacados, selo de pendente
  nas linhas pendentes e os botões Copiar/Compartilhar visíveis no rodapé
  sem rolar; o conteúdo continua o mesmo resumo de sempre (período,
  pendências, tipos em ordem, saldos).
