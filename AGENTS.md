# AGENTS.md — Anotações do Ponto

Guia curto para agentes (humanos ou IA) trabalhando neste repositório.

## Regras que não se quebram
- **Offline e zero permissões**: nada de rede, analytics ou permissões
  novas sem decisão explícita do dono. A CSP em `shared/www/index.html`
  bloqueia conexões de propósito.
- **Dados só no aparelho**, num JSON interno com `.bak` e uma cópia
  dedicada pré-importação (`dados.pre-import.json`) que salvamentos
  comuns nunca sobrescrevem. Toda mudança de
  formato precisa migrar os dados existentes (ver `sanitizeState` em
  `shared/www/logic.js`) e ter teste.
- **Regras de negócio**: fechamento configurável (padrão 17, clamp em
  meses curtos); efetivo tem justificadas + abonada por cota anual;
  temporário/processo seletivo não tem justificadas e a abonada é
  1 a cada N meses **do último gozo**, sem acumular; pendências primeiro;
  avisos de limite nunca bloqueiam.
- **PDFs originais** em `shared/documentos/` são bytes intactos das
  folhas oficiais — nunca recriar, editar ou recomprimir.
- **Chave de assinatura** em `signing/` nunca entra no git nem em zip.

## Onde mexer
- Interface e regras: `shared/www/` (fonte única Android+iOS).
  `logic.js` é puro e testável; `app.js` é DOM + ponte `PontoNative`;
  cores só via tokens de `themes.css` (nada de cor solta em `app.css`).
  Linha de design v2.3.0: navegação inferior fixa (sem FAB), Manrope
  embutida em `shared/www/fonts/` (offline, OFL junto; o build Android
  copia a pasta, o iOS referencia `www` inteira).
- Ponte nativa: mesmo contrato nos dois sistemas (`loadData`,
  `loadBackupData`, `saveData`, `savePreImportSnapshot`,
  `loadPreImportSnapshot`, `copyText`, `shareText`,
  `exportBackup`, `importBackup`, `openPdf`, `sharePdf`, `savePdf`,
  `printPdf`, `setStatusBar`, `haptic`; callbacks `__onImport`,
  `__onImportError`, `__onExportDone`, `__onPdfSaved`). Mudou um lado,
  mude o outro e o README.
- Android: `android/` (Java fino, build manual em `android/build.sh`,
  que sincroniza `shared/` para assets gerados ignorados pelo git).
- iOS: `ios/` (SwiftUI + WKWebView; compila só em Mac/CI).

## Antes de entregar
```bash
node tests/logic.test.js && node tests/themes.test.js
./android/build.sh /tmp/teste.apk   # assinatura + permissões no fim
```
- Tema novo = bloco completo de tokens em `themes.css` + entrada em
  `THEMES` (`logic.js`); o teste de contraste precisa passar.
- Commits lógicos em português; bump de versão nos três lugares
  (manifesto Android, `build.sh`, projeto iOS) **e** nas constantes
  `APP_VERSION`/`APP_VERSION_CODE` de `shared/www/logic.js` (seção
  Sobre dos Ajustes) + `CHANGELOG.md` + tag. O teste de temas confere
  que constante, manifesto e `build.sh` não divergem.
- **Esquema de versão**: major **0** enquanto as funcionalidades
  básicas estão em desenvolvimento (0.3.10, 0.3.11, 0.4.0…); vira
  **1.0.0** quando estabilizarem. O `versionCode`/build **sempre
  cresce**, independente do nome da versão — é ele que o Android usa
  para aceitar a atualização por cima. As tags antigas
  `v1.0.0`–`v2.3.10` são histórico da numeração anterior à
  renumeração para 0.x (2026-12-26): não apagar nem renomear.
- Documentação limpa e sem referência obsoleta: se mudou o
  comportamento, o README muda junto.
