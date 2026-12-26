# Anotações do Ponto — iOS

Port iOS do app **Anotações do Ponto**. Assim como no Android, o app é
**100% offline**: a interface é o núcleo web compartilhado em
[`../shared/www/`](../shared/www/) exibido num `WKWebView` em tela cheia, e
os dados ficam **só no aparelho**. Nenhuma requisição de rede é feita — a
navegação do WebView é restrita a arquivos `file://` dentro do bundle.

## Estrutura

```
ios/
├── AnotacoesDoPonto.xcodeproj/          # projeto Xcode (scheme compartilhado)
│   └── xcshareddata/xcschemes/AnotacoesDoPonto.xcscheme
├── AnotacoesDoPonto/
│   ├── AnotacoesDoPontoApp.swift        # entrada SwiftUI
│   ├── WebViewController.swift          # WKWebView + ponte window.PontoNative
│   ├── DataStore.swift                  # persistência (dados.json + .bak)
│   ├── Info.plist
│   └── Assets.xcassets/                 # ícone (mesmo pacote do Android) e cor de launch
└── README.md                            # este arquivo
```

O projeto referencia `../shared/www` e `../shared/documentos` como
**folder references**: na compilação elas são copiadas para a raiz do bundle
como `www/` e `documentos/`. Ou seja, o núcleo web e os PDFs são os mesmos
arquivos usados pelo Android — não há cópia duplicada no repositório.

- Bundle ID: `click.oliveira.anotacoesponto`
- iOS mínimo: **16.0** (iPhone e iPad, retrato e paisagem)
- Versão: `MARKETING_VERSION 0.3.10`, build `CURRENT_PROJECT_VERSION 20`
- Sem permissões: o app não pede câmera, localização, contatos etc.

## Como a ponte nativa funciona

O JavaScript compartilhado conversa com o nativo por `window.PontoNative`
(mesmo contrato do Android): `loadData`, `loadBackupData`, `saveData`,
`copyText`, `shareText`, `exportBackup`, `importBackup`, `openPdf`,
`sharePdf`, `savePdf`, `printPdf`, `setStatusBar` e `haptic`. No sentido
inverso, o nativo chama `window.__onImport`, `__onImportError`,
`__onExportDone` e `__onPdfSaved`. Fora da ponte, a única navegação
externa permitida é o `mailto:` do desenvolvedor na seção Sobre
(Ajustes): o `WKNavigationDelegate` intercepta só esse endereço e
abre o app de e-mail via `UIApplication.open`; o resto continua
restrito ao bundle.

Como os `WKScriptMessageHandler` são assíncronos, os métodos síncronos
`loadData()`/`loadBackupData()` são resolvidos injetando um `WKUserScript`
(no início do documento) com `window.__PONTO_INITIAL_DATA__` e
`window.__PONTO_BACKUP_DATA__` já preenchidos a partir do disco, além da
definição completa de `window.PontoNative` (os demais métodos postam
mensagens `{method, args}` para o handler `pontoNative`).

Recursos nativos usados:

- **Persistência**: `Application Support/dados.json`, escrita atômica
  (arquivo temporário + replace) mantendo `dados.json.bak` com a versão
  anterior válida. Os dados **não** são excluídos do backup do aparelho —
  são dados do usuário e podem ir junto no backup do iCloud/iTunes.
- **Exportar backup**: escreve o JSON num temporário com o nome sugerido e
  abre o seletor de documentos (`UIDocumentPickerViewController` de
  exportação) para salvar onde o usuário quiser (Arquivos, iCloud Drive…).
- **Importar backup**: seletor de documentos para `.json`/texto, lido com
  acesso security-scoped.
- **PDFs** (os 3 requerimentos de `shared/documentos/`, por whitelist de
  nome): visualizar com QuickLook, compartilhar pela folha de
  compartilhamento, salvar cópia pelo seletor de documentos e imprimir com
  `UIPrintInteractionController`.
- **Copiar/compartilhar texto**, **haptics** e **cor da barra de status**
  conforme o tema escolhido no app.

## Abrir e compilar no Xcode

Requer um Mac com Xcode 15 ou mais novo.

1. Abra `ios/AnotacoesDoPonto.xcodeproj` no Xcode.
2. Selecione o scheme **AnotacoesDoPonto** e um simulador (ou aparelho).
3. ⌘R para rodar. No simulador não é preciso assinatura nenhuma.

Pela linha de comando (é o que o CI em `.github/workflows/ios.yml` faz):

```sh
xcodebuild -project ios/AnotacoesDoPonto.xcodeproj \
  -scheme AnotacoesDoPonto \
  -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' \
  CODE_SIGNING_ALLOWED=NO build
```

## Assinatura e instalação num iPhone de verdade

Para instalar fora do simulador o iOS exige assinatura de código. Duas
opções:

- **Assinatura pessoal gratuita (Apple ID comum)**: em *Signing &
  Capabilities*, marque *Automatically manage signing* e escolha seu
  *Personal Team*. O app instala no seu iPhone, mas a assinatura **expira em
  7 dias** — depois disso é preciso recompilar/reinstalar pelo Xcode. Não
  serve para distribuir para outras pessoas nem para TestFlight. Pode ser
  necessário trocar o Bundle ID se `click.oliveira.anotacoesponto` já
  estiver registrado por outra conta.
- **Conta Apple Developer paga** (US$ 99/ano): assinatura válida por 1 ano,
  permite TestFlight (testadores internos/externos) e publicação na App
  Store. Com a conta configurada no Xcode, o fluxo é o padrão:
  *Product → Archive*, depois *Distribute App* no Organizer para gerar o
  IPA ou enviar ao App Store Connect/TestFlight.

Em linhas gerais, para gerar um IPA distribuível: selecione *Any iOS Device
(arm64)* como destino, *Product → Archive* e, no Organizer, *Distribute
App* escolhendo o método (App Store Connect/TestFlight, Ad Hoc ou
Development, conforme a conta e os perfis de provisionamento).

## Compatibilidade de backup com o Android

O backup é o **mesmo JSON** nas duas plataformas (mesmo formato gerado pelo
núcleo web compartilhado). Um backup exportado no Android pode ser importado
no iOS e vice-versa, pelo seletor de arquivos de cada sistema.

## Limitações

- Este port foi escrito e validado estruturalmente numa VM Linux **sem
  Xcode**: plists, JSON dos asset catalogs, referências do `project.pbxproj`
  e caminhos compartilhados foram conferidos por script, mas o app **ainda
  não foi compilado** — a primeira compilação de verdade acontece no Mac/CI
  (workflow `ios.yml`, runner `macos-14`). Ajustes finos de compilação, se
  aparecerem, são esperados nessa primeira passada.
- Não há testes automatizados da camada Swift; a lógica de negócio é coberta
  pelos testes Node em `tests/logic.test.js` (rodam no CI junto do build).
