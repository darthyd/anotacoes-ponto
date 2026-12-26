# Anotações do Ponto

App **offline** (Android e iOS) para anotar as ocorrências do ponto
eletrônico — esqueci a digital, atestado, abonada, falta justificada, hora
extra e hora compensada — organizado pelo **período de fechamento do
ponto**, com as folhas de requerimento (PDFs em branco) embutidas para
abrir, compartilhar, salvar ou imprimir de onde estiver.

- **100% offline, zero permissões**: nem INTERNET o app pede. Os dados
  ficam só no aparelho, num JSON interno com cópia de segurança (`.bak`)
  e recuperação automática se o arquivo principal corromper.
- **Backup exportável** em JSON (anotações + configurações + tema), com o
  mesmo formato no Android e no iPhone: exporta num, importa no outro.
  Importar valida a estrutura antes de gravar (arquivo quebrado é
  recusado dizendo qual anotação falhou; regras novas de cadastro não
  são aplicadas a anotações antigas), só substitui — sem mesclar — e
  guarda antes uma cópia dedicada do estado atual, restaurável em
  ⚙ → Backup e nunca sobrescrita pelos salvamentos do dia a dia. A data
  do último backup fica só no aparelho, fora do arquivo exportado.
- Versão atual: **2.2.3** (Android versionCode 8 / iOS build 8),
  package/bundle `click.oliveira.anotacoesponto`.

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

Nas ⚙ configurações, com prévia ao vivo (troca instantânea, sem
recarregar, e a barra de status acompanha; o tema em prévia só fica de
vez ao salvar — cancelar ou voltar descarta e o tema anterior volta):

- **Sistema** (segue o claro/escuro do aparelho), **Claro**, **Escuro**
- **Liquid Glass claro** e **Liquid Glass escuro** — vidro translúcido
  com blur + saturação, highlight especular e gradiente mesh vivo,
  inspirados no design atual da Apple; topo, FAB "+ Nova anotação"
  (tingido de âmbar) e a folha do formulário são do mesmo material, com
  o gradiente aparecendo desfocado através deles (com fallback opaco
  onde `backdrop-filter` não existe)
- **AMOLED** (preto puro), **Alto contraste** e **Corinthians**
  (preto e branco)

Texto e fundos miram WCAG AA (≥ 4.5:1) em todos os temas — conferido por
`tests/themes.test.js`. Movimento reduzido do sistema é respeitado.

## Regras e configurações (⚙ no topo)

Na primeira abertura o app mostra as configurações para revisar e tocar
em "Começar a usar". Padrões: fechamento dia 17, perfil efetivo,
6 abonadas/ano (máx. 1 por período), 6 faltas justificadas/ano, saldo
inicial de 2026 já zerado, tema Sistema.

- **Dia de fechamento do ponto (1–31)**: o período vai do dia seguinte ao
  fechamento anterior até o fechamento do mês, nomeado pelo mês do
  fechamento. Em meses curtos o fechamento faz clamp para o último dia
  (fechamento 31 em fevereiro fecha dia 28/29).
- **Perfil do servidor** (presets editáveis; editar campo manualmente
  marca "Personalizado"):
  - *Efetivo*: faltas justificadas ligadas, abonada por cota anual.
  - *Temporário / processo seletivo*: faltas justificadas desligadas
    (card e tipo somem das novas anotações; as antigas continuam
    visíveis) e abonada por intervalo.
- **Abonada por cota anual**: cota/ano e máximo por período
  configuráveis. O ano da cota é o ano do mês de fechamento do período
  (o período de janeiro/2027 já usa a cota de 2027).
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

Exibição: topo e cards compactos para a primeira pendência aparecer sem
rolar; pendências primeiro (destacadas), cada grupo da data mais recente
para a mais antiga, com dia da semana junto da data e ícone próprio por
tipo (não depende só da cor). Cards de tipo filtram a lista (marca
"filtrar" e estado ativo destacado; tocar de novo desliga) e
Resumo/Documentos abrem outra tela (marca "abrir ›"); nos cards de cota
anual o destaque é o saldo ("Restam X" + pontinhos da cota). Busca dentro
do período e filtros rotulados (Tipo:/Status:, recolhidos atrás do botão
Filtros e abertos quando há filtro ativo) com contagem "N de M" e botão
Limpar. Cada anotação tem uma ação primária (resolver/reabrir) e o
resto no menu "⋯" (Editar, Duplicar, Excluir separado); desfazer exclusão
mantido. Formulário com Salvar fixo no rodapé, uma data só por padrão
(interruptor "Vários dias" para intervalo) e dia da semana sob o campo.
Configurações com o essencial primeiro, Salvar fixo no rodapé e diálogo
ao sair com alterações não salvas. Resumo visual com hierarquia por tipo
e saldos, Copiar/Compartilhar fixos — o texto copiado continua cronológico
por tipo, com totais e saldos, sem mudar. Nota de vários dias pertence ao
período da data inicial e conta todos os dias nele. Hora
extra/compensada com fim menor que o início é virada de noite, rotulada.
No Android há ainda um **widget de tela inicial** com período, pendências
e saldos.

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

O repositório local já está versionado (`v1.0.0` baseline até a `v2.2.3` atual; o ciclo 1 de melhoria foi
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
