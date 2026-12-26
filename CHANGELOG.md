# Changelog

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
