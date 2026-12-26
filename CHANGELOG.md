# Changelog

## v0.6.5 — 2026-12-26

Exemplo (placeholder) do campo Observação trocado para
"Ex.: anotado na folha ponto" (pedido do dono; antes era
"Ex.: entreguei a folha no RH"). Vale para todos os formulários,
que compartilham o mesmo campo. Nenhuma outra mudança.

## v0.6.4 — 2026-12-26

Suíte de testes expandida com edge cases (pedido do dono antes de
subir ao GitHub): fechamentos 1/28/29/30/31 em fevereiro bissexto e
não bissexto, contiguidade das vigências para todo fechamento,
virada de ano e ano da cota nas bordas, cotas no limite e acima,
máximo por vigência 0/1/2, saldo inicial maior que a cota,
intervalo do temporário nas bordas de mês/ano e com gozo futuro,
folga aniversário na virada do ano, falta outra com motivo só
espaços/longo, atestado com todos os períodos e faixa de 1 minuto,
digital/hora extra hoje e amanhã, durações extremas, backup com
lixo/campos extras/ids duplicados ou ausentes/500 anotações,
resumo vazio, busca com acento e caixa, ordenação estável, roda de
meses fora do alcance e pares de contraste AA que faltavam. Lógica:
66 → 91 testes; temas: 35 testes com 21 pares de contraste a mais
por tema.

Bug pego pelo teste novo e corrigido: com o máximo de abonadas por
vigência configurado em 0 nos Ajustes, o destaque de disponibilidade
do formulário dizia "Pode tirar nesta vigência" enquanto o aviso de
máximo dizia o contrário. Agora informa "Máximo de 0 abonadas por
vigência nos Ajustes" junto do saldo. Nenhuma outra mudança de
comportamento.

## v0.6.3 — 2026-12-26

A referência compacta de pendências do Início desceu para logo antes
do cartão "Nesta vigência" (pedido do dono). Nova ordem da tela:
"Fecha em X dias" → Documentos/Resumo → saldos de abonadas e
justificadas → referência de pendências (e a de vigências
anteriores, se houver) → "Nesta vigência". Sem pendências, continua
sem vão fantasma; toque e filtro inalterados.

## v0.6.2 — 2026-12-26

O cartão grande de pendência do Início (primeira pendência + botões
"Marcar resolvida"/"Pendências (N)") virou uma referência compacta
clicável — "N pendências nesta vigência" com ponto de alerta e
chevron — que leva a Anotações já filtrada por Status=Pendentes na
vigência exibida. Resolver continua na lista e no detalhe. Sem
pendências, a referência some (sem painel "tudo resolvido" nem
respiro fantasma). Pendências de vigências anteriores seguem
alcançáveis por uma segunda linha compacta, que abre a vigência da
mais antiga filtrada por pendentes.

## v0.6.1 — 2026-12-26

Pílulas "N pendente(s)" alinhadas de verdade no "Nesta vigência" do
Início e no compilado da aba Faltas (captura do dono): as colunas da
pílula e da contagem deixaram de ser `auto` — largura calculada por
linha, em que "1 registro" empurrava a pílula mais que "1 dia" — e
viraram colunas fixas proporcionais ao painel, com a pílula ocupando
a coluna inteira (bordas esquerda/direita iguais em toda linha) e a
contagem alinhada à direita na sua coluna. Contagens de larguras
diferentes ("14 pendentes · 46 dias", "12 pendentes · 12 registros",
"1 pendente · 30 dias") não deslocam mais nada; em fonte grande os
textos quebram dentro das colunas, sem desalinhar.

Ajustes sem botão/seta de voltar: sai-se pelas abas do menu
inferior. Trocar de aba com alterações não salvas continua pedindo
confirmação de descarte e restaurando o salvo (incluindo a prévia de
tema); sem alterações, troca direto. Primeiro acesso segue sem abas
e com o "Começar".

## v0.6.0 — 2026-12-26

Auditoria de proporções aprovada inteira pelo dono (itens 1–15,
incluindo os cards da lista) + folga aniversário de um dia só.
Só proporção/layout, sem mudar regra nem fluxo (além dos rótulos
curtos): cartão de pendência compacto com "Pendências (N)" e
botões no ritmo de 48px; Backup com "Exportar"/"Importar" sem
esticar o par; bolinhas de cota nos cartões de saldo do Início e
da aba Faltas (mesma altura); linhas do "Nesta vigência" uniformes
em 48px com o rótulo numa linha; painel de detalhe da aba Faltas
enxuto (abonada/justificada em linhas próprias, ano da cota em
duas linhas); item Faltas da folha Nova com descrição curta
("Abonada, justificada e outras faltas"), mesma altura dos outros;
cartões de vínculo sem vão (descrições curtas, altura pelo
conteúdo) e cartões de tema regulares (descrições curtas, altura
mínima única); Documentos com "Abrir" + menu ⋯ (Imprimir/
Compartilhar/Salvar cópia) em vez de 4 botões por PDF; detalhe
com ação principal em largura total e Editar/Excluir lado a lado;
menu ⋯ em 48px; roda de meses mais baixa, sem vão no topo; campos
numéricos curtos com largura máxima de 140px; cards da lista de
Anotações compactos (ação pela largura do conteúdo, alvo de 48px
mantido, mais cards por tela); Resumo com respiro inferior para o
painel de saldos não nascer cortado atrás do rodapé.

Folga aniversário também é de um dia só (só uma por
ano-calendário, regra do dono): sem opção "Vários dias", aviso no
lugar do interruptor, intervalo antigo colapsa para o dia inicial
na leitura contando 1 dia (mesmo tratamento da abonada), e aviso
sem bloquear se já houver outra folga aniversário no mesmo ano.

## v0.5.5 — 2026-12-26

Liquid Glass de verdade no botão central "+" e nos modais (pedido do
dono: transparência do vidro no estilo Apple nos dois). Nos temas
Liquid Glass claro e escuro o "+" virou vidro tingido de turquesa
translúcido, com blur + saturação, brilho especular e borda de
highlight — supersede a exceção opaca da v2.3.2, porque o berço curvo
da barra (v0.3.13) e o vão preenchido (v0.4.0) já impedem a linha da
barra de vazar por trás do botão. O "+" mantém contraste AA sobre o
composto (escuro no vidro claro, branco com sombra suave no escuro).
Os modais/folhas (Nova anotação, roda de meses, detalhe, resumo,
documentos, confirmações) e os menus dos seletores ficaram mais
translúcidos no mesmo material, com o véu atrás desfocando o fundo;
o texto segue AA sobre o composto modal + véu + fundo, conferido no
teste. Temas opacos (claro, escuro, AMOLED, alto contraste,
Corinthians) não mudam: botão sólido e modal sólido. Sem
`backdrop-filter`, botão e modal voltam a quase opacos. Regressão em
`tests/themes.test.js` trava o vidro só no Liquid Glass.

## v0.5.4 — 2026-12-26

Cabeçalho superior unificado (capturas do dono: os headers estavam
inconsistentes entre si). Início, Anotações e Faltas agora usam a
mesma estrutura (`.app-head`): título da aba, subtítulo de vigência
tocável ("Janeiro/2027 · 18/12 a 17/01/2027", abre a roda de meses)
e setas ‹ › de vigência anterior/próxima sempre no mesmo lugar — a
aba Faltas ganhou as setas e perdeu o título "Faltas 2027" com o
chevron solto; o Início perdeu o logo e o mês como título (a
identidade segue na splash e no Sobre). O vínculo (efetivo/
temporário), que ia no subtítulo de Faltas, aparece na primeira
linha do painel de detalhe da aba. Ajustes mantém o título simples
com a mesma tipografia (24px/800) e o mesmo respiro superior das
outras abas. Regressão em `tests/themes.test.js` trava a estrutura
única nas três abas.

Na folha Nova anotação, o item "Faltas" agora lista os tipos de falta
possíveis para o vínculo ("Abonada, justificada, folga aniversário,
licença ou outra"; temporário sem justificada) em vez dos saldos. O
saldo/disponibilidade aparece ao escolher o subtipo dentro do
formulário de Falta, em destaque no topo logo abaixo do seletor de
tipo: situação na vigência da data escolhida e saldo do ano da cota
juntos (abonada/justificada), disponibilidade ou data de liberação no
intervalo do temporário, e "sem cota, só registro" para folga
aniversário, licença e outra. A anotação em edição não conta contra
o próprio saldo exibido.

## v0.5.3 — 2026-12-26

Correção visual: no tema Corinthians o selo "Resolvida" do card
aparecia em preto sobre fundo preto, sem contraste (captura do dono).
O token `--ok-text` do Corinthians virou cinza claro monocromático
(`#e8e8e8`, fundo `#262626`). O teste de temas agora exige contraste
AA de `--ok-text` também sobre `--surface` — onde o selo realmente
fica — em todos os temas, não só sobre `--ok-bg`. No cartão "Nesta
vigência" do Início (e no compilado da aba Faltas), as tags
"N pendente(s)" agora alinham numa coluna fixa de grade
(rótulo | tag | contagem), sem deslocar conforme o comprimento
do nome do tipo.

## v0.5.2 — 2026-12-26

Abonada não tem mais opção "Vários dias": é de um dia só, porque só
pode haver 1 por vigência (regra do dono). No formulário de Faltas
com subtipo Abonada o interruptor some (fica o aviso da regra) e a
data é única; trocar o subtipo para Abonada colapsa um intervalo já
preenchido para o dia inicial. Justificada, folga aniversário,
licença, outra e atestado mantêm vários dias. Validação rejeita
abonada com data final maior; anotação/backup antigo de abonada com
vários dias não é recusado — colapsa para o dia inicial na leitura e
conta 1 dia nas cotas e no widget.

## v0.5.1 — 2026-12-26

Correção visual: no cartão "Nesta vigência" do Início, o nome do
tipo tinha sumido das linhas (só ícone, selo de pendência e
contagem apareciam) — a remodelagem de faltas da v0.5.0 tirou o
`label` das linhas de `vigenciaSummary` e o render lia um campo
vazio. O rótulo voltou em todas as linhas (pendentes, ocorrências
e zerados expandidos), com regressão travando. Documentos e
Resumo subiram para o topo do Início (antes do cartão de
pendência, Documentos à esquerda) e deixaram de aparecer na aba
Faltas — só no Início.

## v0.5.0 — 2026-12-26

**Remodelagem de faltas** (especificada pelo dono): a aba **Saldos
vira Faltas** e compila todas as faltas — abonada, justificada, folga
aniversário, licença, outra e atestado — com saldos/cotas, uso na
vigência e priorização (pendência > ocorrência > zerado discreto).
No menu Nova anotação, **"Faltas"** substitui os lançamentos diretos
de Abonada e Falta justificada: dentro do formulário escolhe-se o
tipo da falta (Abonada, Justificada, Folga aniversário, Licença ou
Outra, com campo livre pro motivo — é por aí que quem quiser lança
"injustificada", que não é opção fixa). Temporário continua sem
justificada em nenhuma tela. Folga aniversário, licença e outra são
só registro, sem cota (decisão documentada). **Atestado** continua
tipo próprio e ganha período: dia inteiro, manhã, tarde, noite ou
faixa de horário (início igual ao fim é erro; fim menor é virada de
noite, atestado noturno). Migração na leitura: anotações antigas
`type=abonada/justificada` viram Falta com o subtipo certo e seguem
contando nas cotas; atestados antigos são dia inteiro; backups
antigos importam e o novo formato valida estruturalmente nomeando a
anotação em erro. Resumo, busca, filtros, "Nesta vigência", detalhe,
editar/duplicar e widget coerentes com o novo modelo.

## v0.4.1 — 2026-12-26

**Roda seletora de mês** (protótipo aprovado pelo dono, substituindo
a lista da v0.4.0): tocar no mês do topo abre a roda centralizada
sem contorno/caixa — nomes centrados flutuando no material do modal,
mês selecionado maior e forte no centro sobre banda sutil sem borda
pesada, vizinhos progressivamente menores e mais apagados dos dois
lados, com escala/opacidade/inclinação dinâmicas conforme a posição
durante a rolagem e snap no mês central ao parar. Sob o mês
selecionado, o intervalo da vigência; título "Mês de referência",
dica "Role para escolher a vigência" e Cancelar/Confirmar no rodapé.
Abre com a vigência exibida no centro; Confirmar (ou Enter, ou tocar
no mês já central) troca a vigência no app inteiro e fecha;
Cancelar, X, toque fora, Escape e voltar do Android fecham sem
trocar; tocar num vizinho rola até ele. A lista **começa em
janeiro/2027** ("a gente não vai trabalhar com coisas passadas") e
vai até 5 anos à frente da vigência mais distante entre a atual e a
exibida; vigência anterior a jan/2027 continua alcançável só pelas
setas ‹ › do cabeçalho (se a exibida for anterior, a roda abre
centrada em jan/2027). Material por tema pelo modal existente:
Liquid Glass translúcido com blur e saturação, opacos opacos,
degradê onde o tema é degradê e Corinthians monocromático (banda e
destaque em branco/cinza, derivados do token de acento). Acessível:
listbox com aria-activedescendant, foco contido e indicado na banda
(sem caixa ao redor da lista), setas/Home/End movem o centro, alvo
de 58px por item, rolagem com inércia e overscroll contido,
prefers-reduced-motion sem animação brusca. Lógica pura testável:
`monthWheelOptions` e `wheelItemStyle` em `logic.js`.

## v0.4.0 — 2026-12-26

Leva de quatro itens autorizada pelo dono (capturas dele no S25):

1. **Segmento de borda vazando sob o botão central** (Início Liquid
   Glass): duas causas no render. O contorno nítido via `drop-shadow`
   da camada recortada da barra (v0.3.13) desenhava também o fundo do
   recorte, e a borda de um card atrás da barra translúcida vazava
   nítida pelo vão de 6px ao redor do botão. Correção: sai o
   `drop-shadow` nítido (a linha superior vira dois segmentos que
   param onde a curva do berço começa) e o vão abaixo do topo da
   barra é preenchido com o próprio material dela, com blur no vidro
   (`.nav-notch-fill`). Berço curvo e aba ativa sem borda intactos;
   reproduzido antes/depois em headless com conteúdo atrás da barra.
2. **Corinthians monocromático consistente**: ícones e bordas de tipo
   (Nova anotação, "Nesta vigência", cards, seletores, detalhe,
   saldos, ajustes, chips, bolinhas, progresso) em branco/cinza.
   Critério da cor que fica: só destaque real — alerta de
   pendência/cota e perigo mantêm o laranja/vermelho; o asset do logo
   é a identidade do pacote e não recolore, como nos outros temas.
   Outros temas intocados.
3. **Seletor de mês modal**: tocar no mês do topo (Início, Anotações
   e Saldos, com chevron discreto) abre a lista rolável de vigências
   (±5 anos, com o intervalo de datas de cada uma), abrindo rolada
   até a vigência exibida (✓ e destaque) e com a atual marcada
   ("atual"). Escolher troca a vigência no app inteiro e fecha;
   fechar no X, tocando fora ou no voltar do Android sem trocar.
   Material por tema pelo modal existente: Liquid Glass translúcido
   com blur e saturação, opacos opacos, degradê onde o tema é
   degradê, Corinthians monocromático. Foco contido, setas do
   teclado, alvo de 48px. As setas ‹ › continuam.
4. **"Nesta vigência" dinâmico com priorização**: sai a vitrine fixa
   Hora extra/Hora compensada/Atestado. Todos os tipos entram
   (temporário sem justificada, salvo anotação antiga com ocorrência,
   que continua aparecendo), ordenados por prioridade: tipo com
   pendência primeiro (selo "N pendente(s)" em cor de alerta; tocar
   abre Anotações já filtrado nas pendentes daquele tipo), depois
   tipo com ocorrência, e os zerados por último, discretos e
   recolhidos atrás de "Mostrar tipos zerados (N)" para o card não
   empurrar Documentos/Resumo. Vigência vazia mostra "Nenhuma
   ocorrência nesta vigência ainda." em vez de zeros fixos. O painel
   de Saldos segue a mesma priorização. Lógica pura testável
   (`vigenciaSummary` e `monthOptions` em `logic.js`).

## v0.3.13 — 2026-12-26

Correção visual a pedido do dono: a borda superior da barra inferior
deixou de ser uma linha reta e passou a acompanhar o botão central
saltado, num recorte curvo (berço) que abraça o "+" — escolha entre
as duas opções que ele deu ("tira a borda superior… ou faça a borda
acompanhar também o botão saltado pra parecer mais integrado e
natural"). O material da barra vive numa camada própria
(`#bottom-nav::before`) recortada por máscara radial ancorada ao
topo e ao centro, como o botão (19px acima/37px dentro, opaco,
inalterado); o contorno segue a curva via `drop-shadow` e, no Liquid
Glass, o blur acompanha o recorte sem retângulo fantasma. Saiu o
anel pintado na cor do fundo ao redor do botão — a folga de 6px
agora é o espaço entre botão e berço. Abas, rótulos, alvo de toque
e safe-area intactos; fonte grande não desalinha recorte e botão.
Com o rodapé Cancelar/Salvar dos Ajustes presente (rascunho sujo),
rodapé e navegação seguem uma superfície só: o recorte sai junto e
nenhuma linha reta reaparece. Aba ativa continua sem borda (v0.3.12).

## v0.3.12 — 2026-12-26

Correção visual a pedido do dono ao ver a v0.3.11 ("ficou ruim"):
removida a borda/anel de seleção de 2px da aba ativa da barra
inferior, em todos os temas. O restante do estado ativo fica —
fundo suave, peso 800, cor de acento e indicador embaixo, inativas
em cor secundária — e a aba atual continua lendo como ativa sem
parecer uma caixa. O foco visível de teclado (`:focus-visible`) não
é a borda de seleção e continua distinto. A regressão da v0.3.11
que travava o anel foi atualizada para travar a ausência dele.

## v0.3.11 — 2026-12-26

Leva pendente acumulada e autorizada pelo dono, quatro itens:

- **Barra Cancelar/Salvar condicional nos Ajustes**: só aparece se
  houver alteração de verdade no rascunho (qualquer campo ou prévia
  de tema); desfazer de volta ao valor salvo esconde de novo. Sem
  alteração, o conteúdo usa o espaço e a navegação fica normal; com
  alteração, a barra surge fundida à navegação como antes. Salvar
  persiste e a barra some; Cancelar/voltar com rascunho sujo continua
  pedindo confirmação de descarte. Primeiro acesso inalterado
  ("Começar" sempre visível). Comparação normalizada em
  `settingsChanged` (`logic.js`): baseline de ano ausente vale 0 e
  `profile: "personalizado"` com controles iguais ao salvo não conta
  como alteração.
- **Filtros Status/Tipo como seletores** (protótipo aprovado): dois
  campos lado a lado abaixo do Buscar, rótulo caixa-alta, valor +
  chevron, Tipo mais largo; menu ancorado com opções, ícones e ✓ no
  selecionado, respeitando o vínculo temporário sem Falta
  justificada. Sem scroll horizontal. Tocar fora fecha, voltar do
  Android fecha o menu antes de sair da tela, foco contido,
  `listbox`/`option` e teclado (setas, Home/End, Escape, Tab).
  Contagem "N de M" e Limpar preservados.
- **Botão central mais pra baixo**: continua saltado e opaco, mas
  mais pra dentro do que pra fora — 19px acima da linha da barra,
  37px dentro (antes 28/28). Anel mantido; respiros/toast/rodapés
  recalculados pela nova protrusão.
- **Estado ativo da barra inferior mais claro**: aba atual com fundo
  suave, anel reforçado de 2px, peso 800, cor de acento e indicador
  embaixo; inativas em cor secundária. Sem virar turquesa sólido
  competindo com o "+".

Testes: 53 de lógica + 22 de temas, incluindo regressões dos quatro
itens; smoke headless 390×844 com 14 checks de comportamento
(barra surge/some ao alterar/desfazer/prévia de tema, menu com
teclado/voltar/limpar, protrusão medida em 19px).

## v0.3.10 — 2026-12-26

Renumeração da versão: o major volta para **0** porque as
funcionalidades básicas ainda estão em pleno desenvolvimento —
não fazia sentido já estar num major 2. A sequência continua de
onde estava (0.3.10, depois 0.3.11, 0.4.0…) e vira 1.0.0 quando
as funcionalidades básicas estabilizarem. O versionCode/build
**não** volta: segue crescente (20), pois é ele que o Android usa
para aceitar a atualização por cima preservando os dados. As tags
e entradas anteriores (`v1.0.0`–`v2.3.10`) ficam como histórico
da numeração antiga. Nenhuma mudança de comportamento nesta
versão — só o número exibido (seção Sobre: "Versão 0.3.10
(build 20)").

## v2.3.10 — 2026-12-26

Feedback de captura real no Liquid Glass escuro: a seta de voltar
não se encaixava (glifo de fonte fino e desalinhado no círculo) e a
barra Cancelar/Salvar destoava como faixa opaca com linha dura.
Voltar, fechar, limpar busca e setas de vigência viram ícones SVG
`currentColor` centrados, no material das superfícies. Os rodapés
fixos (Ajustes, formulário/modal, primeiro acesso) perdem a linha
dura: mesmo material da barra de navegação, conteúdo sumindo em
fade sob eles e, com os Ajustes abertos, a divisória da barra some
fundindo rodapé e navegação numa superfície só. Botão central "+"
e respiros inalterados; teste de regressão trava SVG e material.

## v2.3.9 — 2026-12-26

Espaçamento removido entre "Desenvolvido por Lucas Oliveira" e o
e-mail na seção **Sobre** dos Ajustes, a pedido do dono: o texto do
link encosta no topo do alvo de toque de 48px (que cresce para
baixo, com margem negativa devolvendo o respiro até a isenção como
estava). As duas linhas viram um bloco só; alvo, mailto e
acessibilidade inalterados; teste de regressão trava o gap zero.

## v2.3.8 — 2026-12-26

Ordem da seção **Sobre** dos Ajustes ajustada a pedido do dono: o
contato do desenvolvedor ("Desenvolvido por Lucas Oliveira" +
`lucasoliveira.dev@pm.me`) saiu do fim da seção e ficou logo abaixo
da linha da versão, antes da isenção de responsabilidade. Ordem
final: identidade, versão, contato, isenção. Mailto, alvo de toque e
acessibilidade inalterados; teste de regressão trava a ordem.

## v2.3.7 — 2026-12-26

Contato do desenvolvedor na seção **Sobre** dos Ajustes, a pedido do
dono: "Desenvolvido por Lucas Oliveira" e o e-mail
`lucasoliveira.dev@pm.me` por extenso e tocável, com assunto
pré-preenchido ("Anotações do Ponto — contato", sem corpo nem dados).

- O link é a única navegação externa do app: Android e iOS
  interceptam **só esse endereço** e abrem o app de e-mail do
  aparelho; qualquer outra navegação continua bloqueada. Sem
  permissão nova (no Android, só uma entrada `<queries>` SENDTO/
  mailto para visibilidade do app de e-mail) e sem rede no app.
- Nome/e-mail/mailto vivem em constantes de `logic.js`
  (`DEVELOPER_NAME`/`DEVELOPER_EMAIL`/`DEVELOPER_MAILTO`), com teste
  de regressão; alvo de toque de 48px e quebra de linha sem
  reticências em fonte grande.

## v2.3.6 — 2026-12-26

Seção **Sobre** nos Ajustes organizada, a pedido do dono: identidade,
versão e isenção de responsabilidade num lugar só (antes era um texto
solto com a versão escrita à mão).

- **Identidade visual**: o asset do pacote de ícones (`splash.png`, o
  mesmo da splash e do logo do Início) com o nome do app e uma linha
  do que ele é: caderno pessoal offline para anotações do ponto
  eletrônico.
- **Versão**: exibida das constantes `APP_VERSION`/`APP_VERSION_CODE`
  de `shared/www/logic.js`, que o bump de versão atualiza junto com
  manifesto, `build.sh` e projeto iOS (documentado no `AGENTS.md`;
  teste confere que não divergem).
- **Isenção de responsabilidade**: texto curto deixando claro que o
  app é um caderno pessoal, não é sistema oficial do empregador nem
  substitui registro oficial, requerimentos ou prazos; saldos e
  cotas são referência calculada do que foi configurado/registrado,
  cabendo ao usuário conferir regras e prazos com o setor
  responsável; dados só no aparelho e backup por conta do usuário.
- A seção é só leitura, fora do rascunho dos Ajustes
  (salvar/cancelar/sair inalterados), e não aparece no primeiro
  acesso para não alongar o fluxo até o "Começar".

## v2.3.5 — 2026-12-26

Splash de abertura realmente visível, a partir de observação do dono de
que os assets fornecidos para splash não eram percebidos. A splash do
sistema já estava ligada (Android 12+, `splash_icon` sobre `#1A3044`),
mas a abertura rápida e o `windowBackground` branco do tema geravam
flash branco e ela mal aparecia.

- **Sem flash branco**: `windowBackground`, barra de status e barra de
  navegação em `#1A3044` nos dois `styles.xml` (inclusive Android <12);
  cor de launch do iOS alinhada para a mesma cor.
- **Splash dentro do app**: tela breve sobre `#1A3044` com o asset do
  pacote (`splash_icon`, cópia 512px otimizada em
  `shared/www/splash.png`, ~20 KB) e o nome do app, saindo com fade
  curto após o primeiro render (~0,9 s no total; sem fade com
  `prefers-reduced-motion`). Só na abertura fria, decorativa
  (`aria-hidden`, sem prender toque/foco) e sem atrasar os dados, que
  já renderizam por baixo. Vale para Android e iOS pelo núcleo
  compartilhado.
- **Logo do Início**: o SVG recriado deu lugar ao mesmo asset do pacote,
  para a identidade ser uma só (ícone, splash e Início).
- Auditoria do pacote de ícones: adaptive/round/legados/monochrome e
  `splash_icon` em uso; `ic_stat_ponto` presente mas sem uso — o app
  não envia notificações (zero permissões) e não se inventa uma só
  para usar o ícone; `play-store/*` e `previa.png` ficam em `store/`,
  fora do APK, como manda o LEIA-ME do pacote.

## v2.3.4 — 2026-12-26

Temporário não ativa falta justificada sem virar efetivo, a partir de
observação do dono nos Ajustes.

- **Ajustes (e primeiro acesso)**: com vínculo temporário / processo
  seletivo, tentar ligar "Tenho direito a faltas justificadas" abre a
  confirmação "Mudar para servidor efetivo?", explicando que falta
  justificada é só para efetivos. Confirmar muda tudo como se o vínculo
  efetivo tivesse sido selecionado (justificada ativada junto, abonada
  volta à cota anual); recusar não muda nada e o interruptor continua
  desligado. Efetivo/personalizado ligam e desligam sem pergunta, e
  trocar para temporário continua desligando a justificada.
- **Sem caminho para a combinação inválida**: estado antigo no aparelho
  ou backup importado com temporário + justificada ligada é normalizado
  no `sanitizeSettings` (cobre carregamento, importação e salvamento
  dos Ajustes) desligando a justificada, sem apagar anotações antigas
  nem o saldo inicial guardado.

## v2.3.3 — 2026-12-26

Modo temporário/contratado/seletivo sem card de justificadas, a partir de
captura real do dono, sem mudar regras, dados ou o perfil efetivo.

- **Início**: some o card "Justificadas / Não se aplicam a este vínculo";
  o card de abonada (próxima data, intervalo e último gozo) ocupa a
  linha inteira, sem buraco nem meia largura órfã.
- **Saldos**: some também a linha "Faltas justificadas — não se aplicam"
  do painel da próxima abonada.
- **Ajustes**: sem o direito a justificadas, some o campo "Justificadas
  já usadas" do saldo inicial (o valor guardado não é apagado). A seção
  com o interruptor continua, pois é o controle para religar o direito.
- Widget, resumo copiado, escolha de tipo e filtro já escondiam
  justificadas nesse vínculo e não mudaram; anotações antigas do tipo
  continuam visíveis e editáveis na lista.
- **Folha "Nova anotação"**: abonada e justificada trocam a descrição
  "Consome a cota" pela disponibilidade real. Efetivo: abonada mostra
  sempre as duas informações juntas — se já usou a desta vigência ou se
  ainda pode tirar, e quantas restam no ano ("Já usou a desta vigência
  · restam 5 de 6 em 2027"), respeitando o máximo por vigência
  configurado; justificada mostra o saldo do ano, sem bloqueio de
  vigência. Temporário: abonada mostra "Disponível para tirar" ou a
  data do próximo direito (1 a cada N meses do último gozo), e a opção
  Falta justificada não aparece para criar (editar antiga continua
  possível). Nada bloqueia a criação: o alerta de cota segue só aviso.

## v2.3.2 — 2026-12-26

Botão central "+" da navegação inferior, a partir de duas capturas reais
do dono, sem mudar comportamento, dados ou regras.

- **Saltado da barra**: o botão de 56px agora fica com o centro sobre a
  linha superior da barra — metade (28px) acima, metade dentro — com
  anel de separação de 6px na cor do fundo recortando a barra atrás
  dele. A elevação é fixa em relação ao topo da barra, então rótulos
  quebrando com fonte grande não afundam o botão.
- **Opaco em todos os temas**, inclusive Liquid Glass claro/escuro: sai
  a translucidez âmbar com blur (a linha da barra vazava por trás do
  botão); entra o turquesa sólido dos temas clean, sem sheen. O vidro
  continua no resto da interface.
- **Respiros recalculados**: fim das telas e toast incluem a protrusão
  (28px + anel + folga), então nenhuma ação do último card fica
  encoberta; o rodapé de Ajustes sobe Cancelar/Salvar para além do
  botão saltado. Safe-area e gestos inalterados.

## v2.3.1 — 2026-12-26

Correção de espaçamento vertical apontada em captura real, sem mudar
cores, conteúdo ou comportamento.

- **Saldos**: os blocos (cards Abonadas/Justificadas, card de detalhe,
  "Nesta vigência" e botões Resumo/Documentos) encostavam um no outro
  porque o conteúdo vive em `#saldos-body`, fora da regra de gap das
  telas. Agora usam o mesmo token `--gap: 14px` (padding de tela 20px)
  das outras telas, no efetivo e no temporário.
- **Auditoria das outras telas** pelo mesmo problema (margem somando
  com gap, espaçamento fora do token): em Anotações, o intervalo entre
  Buscar e a linha de filtros Status volta aos 14px (um `margin: 0`
  anulava o gap) e a última linha de filtros não soma margem extra; lista de tipos (Nova), menu de ações,
  detalhe, resumo (16/10 → 14), documentos (10 → 14), campos e linhas
  de formulário/ajustes (11/10 → 14), subtítulo de modal e linhas que
  quebram (gap vertical 14) normalizados no token; último card/seção
  sem margem sobrando no fim. Espaçamentos internos de texto (título →
  linha, label → campo) mantidos.
- **Botão central da barra inferior** vira redondo só com "+", sem o
  texto "Nova" (mesma ação e destaque turquesa, alvo de 56px,
  `aria-label` "Nova anotação"), levemente elevado sobre a barra; o
  respiro no fim das telas e o toast seguem medidos pela altura real
  da barra.

## v2.3.0 — 2026-12-26

Nova linha de design clean (exportada pelo dono), sem mudar regras de
cota/intervalo, validações, PDFs, ícone/splash, permissões (zero) nem o
formato de dados/backup — backups v2.2.x importam igual.

- **Navegação inferior fixa** (Início · Anotações · **+ Nova** · Saldos ·
  Ajustes) no lugar do FAB; o respiro no fim das telas e a posição do
  toast são medidos pela altura real da barra, então nenhuma ação do
  último card fica encoberta, mesmo com fonte ampliada.
- **Início novo**: logo (círculo + órbita turquesa + check laranja),
  mês/ano da vigência com navegação ‹ ›, card "Fecha em X dias" com
  barra de progresso e "Dia N de M" (vigência futura/encerrada adaptam o
  texto), primeira pendência em destaque com borda laranja e "Marcar
  resolvida", saldos Abonadas/Justificadas lado a lado com número grande
  turquesa (temporário: próxima abonada/intervalo), bloco "Nesta
  vigência" tocável para filtrar e botões Documentos/Resumo.
- **Anotações**: busca e chips de filtro (Status:/Tipo:) sempre visíveis,
  cards clean com status Pendente/Resolvida, detalhe ao tocar, ações
  resolver + menu editar/duplicar/excluir (excluir agora confirma, com
  desfazer mantido) e estado vazio com ação de registrar.
- **Saldos** em tela própria: saldos do ano, máximo por vigência, nesta
  vigência e explicação do ano da cota; temporário mostra próxima
  abonada, último gozo e justificadas que não se aplicam.
- **Nova anotação** começa pela escolha de tipo em lista com descrição;
  formulário por tipo com competência, De/Até, duração, saldo/aviso sem
  bloquear ("Salvar mesmo assim") e Cancelar/Salvar fixos. O tipo
  "Esqueci a digital" vira **Registro de Digital** (rótulo muda também no
  resumo copiado e nas mensagens de importação) e ganha chips de
  **Motivo** opcionais (Esquecimento, Trabalho externo, Falta de
  energia, Outro) no campo novo `reason`: anotações antigas migram sem
  o campo, a importação estrutural aceita a ausência e rejeita tipo
  errado nomeando a anotação, e o motivo aparece em lista, detalhe,
  busca e resumo.
- **Detalhe/Editar/Excluir/Resumo/Documentos/Backup/Importar** nos
  mesmos componentes do design, mantendo copiar/compartilhar, PDFs
  (abrir/imprimir/compartilhar/salvar), importação só substituir com
  confirmação e erro nomeando a anotação, restauração da cópia e último
  backup fora do arquivo exportado.
- **Ajustes** em página única com seções clean (vínculo, vigência,
  cotas e saldo inicial, backup, tema, sobre) em vez de subpáginas —
  decisão para preservar rascunho, prévia de tema e Salvar/Cancelar.
  Primeiro acesso ("Vamos ajustar seu ponto") no mesmo padrão.
- **Temas**: Escuro = tokens do design (gradiente 160° `#233e55 →
  #101f2e`, superfície `#1d354a`, texto `#f4f8ff`, acento turquesa
  `#3fd0c4`, alerta `#ff9a4a`); Claro = fundo `#eef4f8`, cards brancos,
  acento de texto `#0b6f68` (AA) com preenchimento turquesa; Sistema
  resolve entre eles; AMOLED/Alto contraste/Corinthians/Liquid Glass =
  mesmo layout clean recolorido (vidro mantém blur/translucidez).
  Contraste AA conferido em `tests/themes.test.js`, sem afrouxar.
- **Manrope variável embutida offline** (`shared/www/fonts/`, woff2
  latin + latin-ext, ~39 KB, licença OFL junto), sem rede; o build
  Android copia `fonts/` para os assets e o iOS já referencia a pasta
  `www` inteira.

## v2.2.3 — 2026-12-26

Correções de layout apontadas em captura real no aparelho, sem mudar
regra de negócio, permissões ou formato de dados/backup.

- **Cabeçalho alinhado**: título e rótulo do período à esquerda,
  engrenagem de configurações à direita na mesma linha do título e
  navegação de período (‹ datas ›) em linha própria centrada. Antes a
  engrenagem dividia a linha da navegação e caía sozinha abaixo da
  seta ‹, deixando o cabeçalho torto e alto.
- **Bolinhas de saldo no fim do card**: nos cards Abonada e Falta
  justificada a leitura agora é "Restam N" → texto secundário →
  bolinhas por último, alinhadas à esquerda como o resto do texto.
  Antes ficavam à direita entre o saldo e o texto, quebrando a
  leitura. De quebra, o texto secundário não repete mais os dias
  ("de 6 em 2027 · 0 dias no período · usadas 0").

## v2.2.2 — 2026-12-26

Novo pacote de ícones do dono, sem mudança de comportamento, regra,
permissões ou formato de dados/backup.

- **Ícone novo** (relógio com órbita turquesa e check laranja sobre
  azul-marinho): adaptive icon com foreground/background e camada
  monochrome para ícones temáticos, `roundIcon` e PNGs por densidade
  substituindo o ícone vetorial anterior.
- **Splash Android 12+** com o ícone novo sobre `#1A3044`
  (`values-v31`); versões anteriores mantêm o tema de sempre.
- **iOS com a mesma identidade**: AppIcon regenerado do master
  (1024 sem alfa); compila só em Mac/CI, como antes.
- Ativos de loja (ícone 512, master 2048, feature graphic e prévia)
  guardados em `store/`, fora do APK.

## v2.2.1 — 2026-12-26

Correções do ciclo 2 de melhorias, sem mudar regra de negócio,
permissões ou formato de dados/backup.

- **Descarte de formulário com confirmação corrigido**: descartar uma
  anotação alterada volta a pedir confirmação (Cancelar, ✕, toque fora
  e voltar); formulário sem alteração continua fechando direto.
- **Mensagem de importação recusada legível**: sem jargão nem id
  técnico, em linguagem simples, dizendo que nada foi alterado e com
  tempo de leitura proporcional ao tamanho do aviso.
- **Prévia de tema comunicada**: a seção Tema em Configurações diz que
  a troca é só prévia e só fica ao salvar.
- **Cabeçalho legível com fonte grande**: em largura efetiva estreita o
  cabeçalho quebra entre blocos completos, sem mudar o layout normal.
- **Card "Hora compensada"** exibido por inteiro.
- **Botões de backup alinhados**, com o de restaurar em linha própria.

## v2.2.0 — 2026-12-26

Escopo P0/P1 aprovado pelo dono (aceite em `docs/aceite-v2.2.0.md`), sem
rede, sem permissão nova, sem campo de saúde novo e sem mudar o formato
do backup — backups da v2.1.0 importam idênticos.

- **FAB não encobre o último card**: o respiro no fim da lista é medido
  pela altura real do botão "Nova anotação" (com fonte grande o texto
  quebra e o botão cresce sem cobrir ações). Conteúdo rolando sob
  cabeçalho/rodapé fixo não é tratado como bug.
- **Importação estrita e segura**: JSON/estrutura quebrada é recusada
  antes de gravar, dizendo qual anotação falhou e por quê; regras novas
  de cadastro (ex.: digital futura) não são aplicadas a anotações
  antigas, e migrações/campos opcionais legítimos continuam aceitos.
  Só substituir, com confirmação — e antes de substituir grava uma
  cópia dedicada pré-importação (arquivo próprio no Android e no iOS,
  que salvamentos comuns nunca sobrescrevem; se a cópia falhar, nada é
  importado), restaurável em ⚙ → Backup. Importar com rascunho sujo em
  Configurações pede confirmação antes.
- **Datas**: futuro bloqueado em "Esqueci a digital" e "Hora extra"
  (atalho "Amanhã" oculto nas duas); atestado, abonada, justificada e
  hora compensada aceitam futuro. Início igual ao fim é erro; fim menor
  é virada de noite. Intervalo mantém clamp de fim de mês
  (31/08 + 6 meses = 28/02, 29 em bissexto).
- **Formulário**: descartar anotação alterada pede confirmação
  (Cancelar, ✕, toque fora e voltar); formulário limpo fecha direto.
  Erro de validação mantém tudo o que foi preenchido.
- **Alerta de cota ao escolher a data** (anual, por período e por
  intervalo), sem impedir salvar; a confirmação ao salvar permanece.
- **Último backup** exibido em ⚙ → Backup, guardado só no aparelho
  (fora do arquivo exportado); exportação cancelada/com falha não
  atualiza, e importar/restaurar também não.
- **Textos e acessibilidade**: plurais corretos sem "(s)"/"(ões)",
  "0 min" com espaço, placeholder da busca curto sem corte, quebra de
  linha no lugar de reticências (fonte a 200% sem sobreposição),
  rótulos de leitor de telas incluindo o saldo nos cards e contenção
  de foco dentro do modal.
- Configurações: tema continua prévia; Salvar persiste; Cancelar, ← e
  voltar do Android restauram tudo com confirmação se houver alteração.

## v2.1.0 — 2026-12-26

Melhorias de UI/UX do ciclo 1 (requisitos em
`docs/melhorias/ciclo-01/requisitos.md`), sem mudar regra de negócio,
permissões ou formato de dados — vale igual para Android e iOS.

- **Pendências sem rolar**: topo fundido em duas linhas e cards compactos;
  a primeira anotação pendente aparece já na abertura. Cards dizem o que
  fazem (marca "filtrar" × "abrir ›"), o filtro ativo fica destacado no
  card (tocar de novo desliga) e o texto secundário diz o que o número
  grande conta.
- **Saldo em destaque**: nos cards de abonada/justificada por cota anual o
  número grande vira "Restam X", com pontinhos da cota (preenchidos =
  usadas) e cor de alerta quando resta 1 ou 0.
- **Formulário**: Salvar/Cancelar fixos no rodapé do modal (visíveis sem
  rolar e acima do teclado, com respiro no fim da área rolável e o campo
  focado — observação — rolando para ficar inteiro acima da barra);
  atestado/abonada/justificada abrem com uma
  data só e interruptor "Vários dias" (editar vários dias já abre ligado);
  dia da semana por extenso sob o campo de data.
- **Lista**: dia da semana junto da data (inclusive intervalos), ícone
  próprio por tipo no card, no chip, no formulário e no título da
  anotação (não depende só da cor), uma fileira de ações por anotação —
  resolver/reabrir em destaque e Editar/Duplicar/Excluir no menu "⋯",
  com Excluir separado em cor de perigo (desfazer mantido).
- **Filtros sem ambiguidade**: busca e botão Filtros numa faixa só
  (fileiras rotuladas "Tipo:"/"Status:" recolhidas, abertas quando há
  filtro ativo e com o chip ativo rolado para a vista),
  chips "Todos os tipos"/"Todos os status", contagem "N de M anotações"
  com botão Limpar quando há busca/filtro ativo.
- **Configurações**: essencial primeiro (Perfil, Fechamento, Faltas,
  Abonadas; Tema depois), Cancelar/Salvar fixos no rodapé ("Começar a
  usar" visível na primeira abertura) e diálogo "Descartar alterações?"
  ao sair com mudanças não salvas.
- **Liquid Glass**: contorno perceptível e highlight especular de fato
  aplicado em cards/chips/notas/modal, estado selecionado óbvio (fundo
  tingido + contorno forte + ✓), texto secundário legível sobre o
  gradiente. FAB e modal no mesmo material do topo: superfície
  translúcida tingida com o gradiente aparecendo desfocado através dela
  (blur + saturação), sheen especular e borda de highlight — o FAB deixa
  de ser placa marrom/laranja opaca e a folha do formulário deixa de ser
  placa fosca quase opaca (véu atrás dela mais leve nos temas de vidro;
  sem `backdrop-filter`, tudo volta a quase opaco).
- **Resumo do período**: apresentação visual com títulos por tipo
  (cor + ícone), selo de pendente/resolvida e bloco de saldos, com
  Copiar/Compartilhar fixos no rodapé — o texto copiado não muda uma
  letra.

## v2.0.1 — 2026-12-26

- Correção das "vibradas malucas" ao trocar de tema (relatado no S25):
  o seletor dos botões de tema (`[data-theme]`) também casava com o
  elemento `<html data-theme="...">`, acumulando um listener de clique
  nele a cada render das configurações; cada toque num tema disparava
  todos os listeners acumulados, cada um com feedback tátil e um novo
  render que acumulava mais — vibração em rajada crescente, e a escolha
  "Sistema" era sobrescrita pelo tema já resolvido. Seletor agora
  escopado nos botões (`.theme-option[data-theme]`), prévia de tema sem
  feedback tátil e trava anti-rajada no `haptic()` (no máximo um toque
  a cada 200 ms). Vale para Android e iOS (núcleo compartilhado), com
  teste de regressão em `tests/themes.test.js`.

## v2.0.0 — 2026-12-26

Revisão completa de design e funcionalidade, sistema de temas e port iOS.
Os dados da v1 são migrados automaticamente (anotações e configurações
preservadas; o tema entra como "Sistema").

### Temas
- Novo sistema de temas por tokens CSS, com seletor e prévia ao vivo nas
  configurações e barra de status acompanhando: Sistema, Claro, Escuro,
  **Liquid Glass claro**, **Liquid Glass escuro** (vidro translúcido com
  blur+saturação, highlight especular e gradiente mesh, inspirado no
  design atual da Apple, com fallback opaco), AMOLED, Alto contraste e
  Corinthians.
- Contraste WCAG AA (≥4.5:1) nos pares principais de todos os temas,
  conferido por teste automatizado.

### Correções da revisão
- Persistência sem janela de perda: escrita atômica com fsync, cópia
  `.bak` da versão anterior válida e recuperação automática se o JSON
  principal corromper (antes, abrir o app com dados corrompidos podia
  sobrescrever tudo com um estado vazio).
- Importação de backup validada: JSON qualquer não apaga mais os dados;
  marcador de outro app e versão futura são recusados com mensagem.
- Sanitização completa de configurações e anotações importadas (números
  fora de faixa, datas inválidas, ids duplicados, textos não-string).
- Resumo de abonada por intervalo só com início de contagem não imprime
  mais "último gozo em " vazio.
- WebView endurecida (sem acesso a arquivos/conteúdo além dos assets,
  mixed content bloqueado, CSP sem rede) e PDFs com whitelist exata dos
  três arquivos + caminho canônico (sem path traversal).

### Melhorias
- Busca nas anotações do período (sem acento), duplicar anotação,
  desfazer exclusão, validação inline com foco no campo, atalhos de data
  (hoje/ontem/amanhã), estados vazios com ação.
- Compartilhar o resumo (share sheet) além de copiar; imprimir as folhas
  em PDF direto do app.
- Acessibilidade: alvos de toque ≥48px, foco visível, aria-labels e
  live regions, `prefers-reduced-motion` respeitado, safe areas.
- Widget Android de tela inicial: período, pendências e saldos.
- Feedback tátil sutil (sem permissão de vibração).

### iOS
- Port completo pronto para compilar: SwiftUI + WKWebView sobre o mesmo
  núcleo `shared/www`, ponte nativa com paridade (persistência com
  `.bak`, backup no mesmo formato do Android, QuickLook/compartilhar/
  salvar/imprimir PDFs, haptics, barra de status por tema), ícone,
  scheme compartilhado e CI macOS de simulador. Compilar/assinar exige
  Mac com Xcode (não há IPA gerado em Linux).

### Estrutura
- Monorepo com núcleo compartilhado (`shared/www`, `shared/documentos`),
  `android/`, `ios/`, `tests/` e CI em `.github/workflows/`.
- Versionamento git com tags `v1.0.0` e `v2.0.0`. A chave de assinatura
  continua fora do repositório.

## v1.0.0 — 2026-12-26

- APK Android offline inicial: 6 tipos de anotação, período pelo
  fechamento configurável, perfis efetivo × temporário/processo seletivo
  (abonada a cada 2 meses do último gozo), saldos, resumo copiável,
  documentos em PDF embutidos, backup exportar/importar, zero permissões.
