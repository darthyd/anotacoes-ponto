# Anotações do Ponto

App **offline** (Android e iOS) para anotar as ocorrências do ponto
eletrônico — registro de digital, atestado, faltas (abonada,
justificada, folga aniversário, licença ou outra), hora extra e
hora compensada — organizado pela **vigência de fechamento
do ponto**, com as folhas de requerimento (PDFs em branco) embutidas para
abrir, compartilhar, salvar ou imprimir de onde estiver.

Navegação inferior fixa (**Início · Anotações · + · Faltas ·
Ajustes**): o Início mostra a vigência com progresso até o fechamento, a
os saldos, a referência compacta de pendências e o resumo da vigência; Faltas compila
todas as faltas e o atestado, com cotas/intervalo; o botão redondo "+" abre a escolha de tipo. Fonte **Manrope**
variável embutida offline (`shared/www/fonts/`, licença OFL junto).

- **100% offline, zero permissões**: nem INTERNET o app pede. Os dados
  ficam só no aparelho, num JSON interno com cópia de segurança (`.bak`)
  e recuperação automática se o arquivo principal corromper.
- **Backup exportável** em JSON (anotações + configurações + tema), com o
  mesmo formato no Android e no iPhone: exporta num, importa no outro.
  Importar valida a estrutura antes de gravar (arquivo quebrado é
  recusado dizendo qual anotação falhou; regras novas de cadastro não
  são aplicadas a anotações antigas), só substitui — sem mesclar — e
  guarda antes uma cópia dedicada do estado atual, restaurável em
  Ajustes → Backup e nunca sobrescrita pelos salvamentos do dia a dia. A data
  do último backup fica só no aparelho, fora do arquivo exportado.
- Versão atual: **0.6.4** (Android versionCode 36 / iOS build 36),
  package/bundle `click.oliveira.anotacoesponto`. O major é 0
  enquanto as funcionalidades básicas estão em desenvolvimento;
  vira 1.0.0 quando estabilizarem. O versionCode/build sempre
  cresce, independente do nome da versão (as tags `v1.0.0`–`v2.3.10`
  são o histórico da numeração anterior à renumeração para 0.x).

## Estrutura do repositório (monorepo)

```
shared/
  www/            núcleo único da interface e das regras
    index.html    estrutura + CSP (sem rede)
    themes.css    tokens de todos os temas
    app.css       layout/componentes (só consome tokens)
    logic.js      regras puras, testáveis com Node (período, cotas,
                  intervalo de abonada, sanitização/migração, busca…)
    app.js        interface + ponte window.PontoNative
    fonts/        Manrope variável (woff2 latin/latin-ext) + OFL.txt
    splash.png    asset do pacote de ícones (splash_icon 512px
                  otimizado) — splash de abertura e identidade no Sobre
  documentos/     os 3 PDFs originais em branco (bytes intactos)
android/          Activity Java fina + WebView, widget, build manual
  build.sh        sincroniza shared/ para assets gerados e compila o APK
ios/              SwiftUI + WKWebView (ver ios/README.md)
tests/            testes Node de lógica e de temas/contraste
store/            ativos de loja do pacote de ícones (ícone 512,
                  master 2048, feature graphic, prévia) — fora do APK
.github/workflows/  CI Android (testes + APK) e iOS (simulador, sem assinatura)
signing/          chave de assinatura Android — LOCAL, fora do git
```

Android e iOS exibem **o mesmo** `shared/www`; cada plataforma só fornece
a ponte nativa `window.PontoNative` (persistência, backup, PDFs,
clipboard/compartilhar, barra de status por tema, feedback tátil).

## Temas

Em Ajustes, com prévia ao vivo (troca instantânea, sem
recarregar, e a barra de status acompanha; o tema em prévia só fica de
vez ao salvar — cancelar ou voltar descarta e o tema anterior volta):

- **Sistema** (segue o claro/escuro do aparelho), **Claro**
  (fundo `#eef4f8`, cards brancos, acento turquesa) e **Escuro**
  (gradiente azul-petróleo `#233e55 → #101f2e`, superfície `#1d354a`,
  acento turquesa `#3fd0c4`, alerta laranja) — a linha de design v2.3.0
- **Liquid Glass claro** e **Liquid Glass escuro** — o mesmo layout
  clean recolorido em vidro translúcido com blur + saturação, highlight
  especular e gradiente mesh vivo, inspirados no design atual da Apple;
  o botão "+" da barra inferior e os modais/folhas são do mesmo
  vidro translúcido (blur + saturação + brilho especular), com o
  conteúdo aparecendo desfocado através deles e o véu atrás do modal
  também desfocado; nos temas opacos o botão continua sólido (com
  fallback quase opaco onde `backdrop-filter` não existe)
- **AMOLED** (preto puro), **Alto contraste** e **Corinthians**
  (preto e branco)

Texto e fundos miram WCAG AA (≥ 4.5:1) em todos os temas — conferido por
`tests/themes.test.js`. Movimento reduzido do sistema é respeitado.

## Regras e Ajustes

Na primeira abertura o app mostra "Vamos ajustar seu ponto" para revisar
e tocar em "Começar". Padrões: fechamento dia 17 (ciclo de 18 a 17),
vínculo efetivo, 6 abonadas/ano (máx. 1 por vigência), 6 faltas
justificadas/ano, saldo inicial de 2026 já zerado, tema Sistema.
Ajustes é uma página única com seções (vínculo, vigência, cotas e saldo
inicial, backup, tema, sobre) — decisão para preservar rascunho e prévia
de tema, em vez de subpáginas. A barra Cancelar/Salvar só aparece com
alteração de verdade no rascunho (incluindo prévia de tema; desfazer de
volta ao valor salvo esconde de novo — comparação normalizada em
`settingsChanged`, `logic.js`); no primeiro acesso o "Começar" fica
sempre visível. A seção
**Sobre** (só leitura, fora do rascunho e do primeiro acesso) mostra a
identidade visual do app (asset do pacote de ícones), a versão atual
(constantes `APP_VERSION`/`APP_VERSION_CODE` em `logic.js`, atualizadas
no bump junto com manifesto/build.sh/iOS), logo abaixo dela o contato
do desenvolvedor (Lucas Oliveira, `lucasoliveira.dev@pm.me`) tocável e,
por último, a isenção de responsabilidade: caderno pessoal, não sistema
oficial, saldos como referência calculada e backup por conta do
usuário. O e-mail é a única navegação externa do
app — Android e iOS interceptam só esse `mailto:` e abrem o app de
e-mail do aparelho, sem permissão nova e sem rede no app.

- **Dia de fechamento do ponto (1–31)**: a vigência vai do dia seguinte ao
  fechamento anterior até o fechamento do mês, nomeado pelo mês do
  fechamento. Em meses curtos o fechamento faz clamp para o último dia
  (fechamento 31 em fevereiro fecha dia 28/29).
- **Vínculo** (presets editáveis; editar campo manualmente
  marca "Personalizado"):
  - *Efetivo*: faltas justificadas ligadas, abonada por cota anual.
  - *Temporário / processo seletivo*: faltas justificadas desligadas
    (card de saldo e tipo somem das novas anotações; as antigas continuam
    visíveis) e abonada por intervalo. Não dá para ligar a falta
    justificada mantendo esse vínculo: ao tentar, o app pergunta se quer
    mudar para servidor efetivo e, confirmando, muda tudo como se o
    vínculo efetivo tivesse sido selecionado; recusando, nada muda.
    Estado antigo ou backup importado com temporário + justificada
    ligada é normalizado desligando a justificada (sem apagar anotações
    nem saldo inicial).
- **Abonada por cota anual**: cota/ano e máximo por vigência
  configuráveis. O ano da cota é o ano do mês de fechamento da vigência
  (a vigência de janeiro/2027 já usa a cota de 2027).
- **Abonada por intervalo** (temporários/processo seletivo): 1 abonada a
  cada N meses (padrão 2), **contados a partir da data do último gozo**.
  Referência = maior data entre o campo "último gozo" e a abonada mais
  recente registrada; próximo direito = referência + N meses (clamp de
  fim de mês: 31/01 + 2 = 31/03). Sem gozo anterior, usa o "início da
  contagem/admissão" + N meses; sem nenhum dos dois, o direito é
  considerado disponível e o app sugere configurar. O direito não
  acumula além de 1: o relógio reinicia no gozo.
- **Saldo inicial por ano**: quantidades já usadas fora do app, por ano.
- Passar de qualquer limite **avisa e pede confirmação, sem bloquear**.

Exibição: cabeçalho superior único nas abas com vigência (Início,
Anotações e Faltas): título da aba, subtítulo com mês/ano e intervalo
da vigência e setas ‹ › de navegação sempre no mesmo lugar (tocar no
subtítulo abre a roda seletora de mês — centralizada,
sem contorno, selecionado maior no centro e vizinhos encolhendo/
apagando ao rolar, com snap; começa em janeiro/2027 e vai 5 anos à
frente, vigências anteriores só pelas setas ‹ ›), card "Fecha em X dias" com barra de progresso, saldos lado a lado com número grande, referência
compacta de pendências clicável logo antes do bloco "Nesta vigência"
("N pendências nesta vigência", leva a Anotações filtrada por
pendentes; some sem pendências; pendências antigas continuam
alcançáveis) e bloco
"Nesta vigência" tocável para filtrar a lista. Em Anotações, busca e
seletores de filtro Status/Tipo lado a lado (menu ancorado com ícones e
✓ no selecionado, sem scroll horizontal), contagem "N de M",
pendências primeiro e cada grupo da data mais recente para a mais
antiga, com dia da semana, ícone por tipo (não depende só da cor) e
status Pendente/Resolvida; tocar no card abre o detalhe, a ação primária
resolve/reabre e o menu "⋯" traz Editar, Duplicar e Excluir (com
confirmação e desfazer). Nova anotação começa pela escolha de tipo em
lista com descrição (o item Faltas resume os tipos possíveis para o
vínculo, sem saldo); o formulário de Falta mostra saldo/disponibilidade
do subtipo escolhido em destaque no topo, logo abaixo do seletor de
tipo (licença/outra: só registro, sem cota; folga aniversário: um dia
por ano-calendário, com aviso sem bloquear se já houver outra no ano),
e o formulário em
geral mostra a competência, aviso sem bloquear e Cancelar/Salvar fixos — no Registro de Digital há chips de
**Motivo** opcionais (Esquecimento, Trabalho externo, Falta de energia,
Outro), guardados no campo `reason` da anotação (backups antigos sem o
campo migram; importação rejeita tipo errado nomeando a anotação; o
motivo aparece no detalhe, na lista, na busca e no resumo). Uma data só
por padrão (interruptor "Vários dias" para intervalo — exceto
abonada, 1 por vigência, e folga aniversário, 1 por ano-calendário,
que são de um dia só) e dia da semana
sob o campo. Resumo da vigência visual com hierarquia por tipo e saldos,
Copiar texto/Compartilhar fixos — o texto copiado continua cronológico
por tipo, com totais e saldos. Nota de vários dias pertence à vigência
da data inicial e conta todos os dias nela. Hora extra/compensada com
fim menor que o início é virada de noite, rotulada. No Android há ainda
um **widget de tela inicial** com vigência, pendências e saldos.

## Como compilar

### Testes (qualquer sistema, só Node)

```bash
node tests/logic.test.js    # regras, migração, backup, busca, temas (metadados)
node tests/themes.test.js   # tokens completos + contraste AA + liquid glass
```

### Android (APK)

Pré-requisitos: JDK 17 e Android SDK com `platforms;android-34` e
`build-tools;34.0.0`. Sem Gradle/AGP: o build é manual
(aapt2 → javac → d8 → zipalign → apksigner) e sincroniza `shared/` para
os assets gerados.

```bash
./android/build.sh                              # gera ~/workspace/your_files/anotacoes-do-ponto.apk
./android/build.sh /caminho/para/saida.apk
```

`JAVA_HOME`/`ANDROID_HOME` podem apontar para outra instalação (os
padrões são os caminhos da máquina onde o projeto nasceu).

### iOS

Projeto Xcode em `ios/` (iOS 16+, SwiftUI + WKWebView). Compilar e
assinar exige **Mac com Xcode** — não há como gerar IPA instalável em
Linux. Passos, assinatura gratuita de 7 dias × conta Apple Developer e
TestFlight estão em [`ios/README.md`](ios/README.md). O CI
(`.github/workflows/ios.yml`) compila para o simulador sem assinatura a
cada push que toca `ios/`, `shared/` ou `tests/`.

## Chave de assinatura Android — IMPORTANTE

A chave que assina o APK de distribuição fica em
`signing/anotacoes-do-ponto.keystore`, com a senha em
`signing/password.txt` (permissão 600, **fora do git** pelo `.gitignore`).
**Atualizações precisam da mesma chave**, senão o Android recusa instalar
por cima (seria preciso desinstalar e perder os dados locais — por isso
o backup exportável). Guarde uma cópia da pasta `signing/` em lugar
seguro; quem tiver a chave pode assinar apps como se fosse você. No CI
do GitHub é gerada uma chave descartável só para provar a compilação.

## Instalar (Android)

Transfira o APK para o celular e abra o arquivo. O Android pede para
permitir "instalar apps desconhecidos" para o app de origem e o Play
Protect pode mostrar um aviso — esperado para APK fora da Play Store.
Atualização é instalar o APK novo por cima (mesma chave, dados
preservados; a v2 migra os dados da v1 automaticamente).

## Git e próximos passos (GitHub)

O repositório local já está versionado (`v1.0.0` baseline, histórico
até a `v2.3.10` e, após a renumeração para major 0, a `v0.3.10`
atual; o ciclo 1 de melhoria foi
aprovado na rodada 3 — ver `docs/melhorias/ciclo-01/avaliacao.md`; o
aceite da v2.2.0 está em `docs/aceite-v2.2.0.md`). Os commits foram feitos com a identidade local genérica
`Basílio (Muse) <muse@local>` — ajuste `git config user.name/email`
para a sua identidade antes do primeiro push, se quiser. Para publicar:

```bash
git remote add origin git@github.com:<seu-usuario>/anotacoes-do-ponto.git
git push -u origin main --tags
```

Os workflows em `.github/workflows/` passam a rodar no push (testes +
build Android com chave descartável + build iOS de simulador sem
assinatura). Observação: dependendo de como o repositório for criado e
das permissões do token usado, o push de arquivos de workflow pode
precisar ser feito pelo próprio dono da conta.

## Limitações honestas

- Os dados são só deste aparelho e **não sincronizam** com o espaço
  "Anotações do ponto" do Muse nem entre aparelhos; a ponte é o backup
  exportável.
- Sem Play Store/App Store: Android é sideload manual; iOS exige Mac
  para compilar/assinar (conta gratuita renova a cada 7 dias).
- Não há lembrete de fechamento de propósito: ele exigiria declarar
  permissão de notificação e quebraria o zero-permissões do app. O
  widget e a faixa de pendências cumprem esse papel sem permissão.
- A camada nativa (Java/Swift) não tem testes automatizados; a lógica e
  os temas têm. A compilação iOS só é provada no Mac/CI.
