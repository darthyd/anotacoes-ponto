# Anotações do Ponto — APK Android offline

App Android instalável (APK) para anotar ocorrências do ponto eletrônico:
esqueci a digital, atestado, abonada, falta justificada, hora extra e hora
compensada, organizado pelo período de fechamento do ponto, com as folhas de
requerimento (PDFs em branco) embutidas.

- **100% offline**: o manifesto não pede permissão de INTERNET (nem nenhuma
  outra permissão). Os dados ficam só no aparelho, num JSON interno do app.
- Package `click.oliveira.anotacoesponto`, versão 1.0.0 (versionCode 1),
  minSdk 26 (Android 8+), targetSdk 34.
- Arquitetura: Activity Java fina + WebView com assets locais
  (`assets/www/`). A lógica de regras é JS puro (`assets/www/logic.js`),
  testável com Node. Persistência, clipboard, backup (Storage Access
  Framework) e abertura dos PDFs passam pela ponte nativa em
  `MainActivity.java`; os PDFs são expostos somente-leitura pelo
  `PdfProvider`.

## Configurações (⚙ no topo)

Na primeira abertura o app mostra as configurações para revisar e tocar em
"Começar a usar". Padrões: fechamento dia 17, perfil efetivo, 6 abonadas/ano
(máx. 1 por período), 6 faltas justificadas/ano, saldo inicial de 2026 já
zerado (6 e 6 usadas).

- **Dia de fechamento do ponto (1–31)**: o período vai do dia seguinte ao
  fechamento anterior até o fechamento do mês, nomeado pelo mês do
  fechamento. Em meses curtos o fechamento faz clamp para o último dia
  (fechamento 31 em fevereiro fecha dia 28/29; o período seguinte começa no
  dia 1º de março).
- **Perfil do servidor** (presets editáveis depois; editar campo manualmente
  marca o perfil como "Personalizado"):
  - *Efetivo*: faltas justificadas ligadas, abonada por cota anual.
  - *Temporário / processo seletivo*: faltas justificadas desligadas (card e
    tipo somem das novas anotações; anotações antigas continuam visíveis) e
    abonada por intervalo.
- **Faltas justificadas**: liga/desliga + cota anual configurável.
- **Abonada por cota anual**: cota/ano e máximo por período configuráveis.
  O ano da cota é o ano do mês de fechamento do período (o período de
  janeiro/2027, que começa em 18/12/2026, já usa a cota de 2027). Exceder
  gera aviso e pede confirmação, sem bloquear.
- **Abonada por intervalo** (temporários/processo seletivo): 1 abonada a
  cada N meses (padrão 2), **contados a partir da data do último gozo**.
  Referência = maior data entre o campo "último gozo" e a abonada mais
  recente registrada no app; próximo direito = referência + N meses (com
  clamp de fim de mês: 31/01 + 2 meses = 31/03). Sem gozo anterior, usa o
  campo "início da contagem/admissão" + N meses; sem nenhum dos dois, o
  direito é considerado disponível e o app sugere configurar. O direito não
  acumula além de 1: o relógio reinicia no dia do gozo. Registrar antes do
  direito avisa e pede confirmação, sem bloquear.
- **Saldo inicial por ano**: quantidades de abonadas/justificadas já usadas
  fora do app, por ano, para o saldo ficar certo.
- **Backup**: exportar/importar JSON (anotações + configurações + saldos)
  pelo seletor de arquivos do Android. Importar valida o arquivo e pede
  confirmação antes de substituir tudo.

Regras de exibição: pendências primeiro (destacadas), cada grupo da data
mais recente para a mais antiga; resumo copiado em ordem cronológica por
tipo, com totais e saldos. Nota de vários dias pertence ao período da data
inicial e conta todos os dias nesse período. Hora extra/compensada com fim
menor que o início é tratada como virada de noite e rotulada.

## Como recompilar

Pré-requisitos (já instalados nesta máquina em `~/workspace/tools/`):
Temurin JDK 17 e Android SDK com `platforms;android-34` e
`build-tools;34.0.0`. Sem Gradle/AGP: o build é manual.

```bash
cd ~/workspace/anotacoes-do-ponto-android
./build.sh            # gera ~/workspace/your_files/anotacoes-do-ponto.apk
./build.sh /caminho/para/saida.apk
```

O `build.sh` roda aapt2 (compile/link com assets), javac, d8, zipalign e
apksigner, e verifica a assinatura no fim. Variáveis `JAVA_HOME` e
`ANDROID_HOME` podem apontar para outra instalação.

Testes da lógica pura:

```bash
node tests/logic.test.js
```

## Chave de assinatura — IMPORTANTE

A chave que assina o APK fica em `signing/anotacoes-do-ponto.keystore`,
com a senha em `signing/password.txt` (ambos fora do zip de código-fonte,
permissão 600). **Atualizações futuras precisam ser assinadas com a mesma
chave**, senão o Android recusa instalar por cima (seria preciso desinstalar
e perder os dados locais — por isso o backup exportável). Guarde uma cópia
da pasta `signing/` em lugar seguro; quem tiver a chave pode assinar apps
como se fosse você.

## Instalar

Transfira o APK para o celular e abra o arquivo. O Android vai pedir para
permitir "instalar apps desconhecidos" para o app de onde você abriu
(arquivos/navegador) e o Play Protect pode mostrar um aviso — esperado para
APK fora da Play Store. Depois de instalar, pode revogar a permissão de
instalação.

## Limitações honestas

- Os dados são só deste aparelho e **não sincronizam** com o espaço
  "Anotações do ponto" do Muse; use o backup exportável para migrar.
- Sem conta na Play Store: instalação é manual (sideload), e atualizações
  são instalando o APK novo por cima (mesma chave de assinatura).
- Não foi testado em emulador (esta VM não tem KVM); a instalação real é
  validada no aparelho. Verificações feitas: testes de lógica com Node,
  `apksigner verify`, `aapt2 dump badging/permissions` (zero permissões) e
  hashes dos PDFs dentro do APK idênticos aos originais do kit.
