import SwiftUI
import UIKit
import UniformTypeIdentifiers
import WebKit
import QuickLook

/// Ponte SwiftUI → UIKit: apresenta o WebViewController em tela cheia.
struct WebViewContainer: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> WebViewController {
        WebViewController()
    }

    func updateUIViewController(_ uiViewController: WebViewController, context: Context) {}
}

/// Proxy fraco para o WKScriptMessageHandler: o WKUserContentController retém
/// o handler, e o handler (este view controller) retém o WKWebView — sem o
/// proxy haveria um ciclo de retenção.
private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var delegate: WKScriptMessageHandler?

    init(delegate: WKScriptMessageHandler) {
        self.delegate = delegate
    }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        delegate?.userContentController(userContentController, didReceive: message)
    }
}

/// Tela única do app: WKWebView em tela cheia carregando www/index.html do
/// bundle, com a ponte `window.PontoNative` injetada via WKUserScript.
///
/// Contrato da ponte (compartilhado com o Android):
/// - JS → nativo: loadData()/loadBackupData() síncronos (resolvidos com os
///   dados injetados na abertura), saveData, copyText, shareText,
///   exportBackup, importBackup, savePreImportSnapshot (síncrono via
///   prompt, para falhar antes de importar), loadPreImportSnapshot,
///   openPdf, sharePdf, savePdf, printPdf,
///   setStatusBar, haptic — via postMessage {method, args} no handler
///   "pontoNative".
/// - Nativo → JS: window.__onImport(text), __onImportError(msg),
///   __onExportDone(bool), __onPdfSaved(bool).
final class WebViewController: UIViewController {
    /// Whitelist dos PDFs embutidos (shared/documentos). Qualquer outro nome
    /// pedido pela ponte é recusado.
    private static let allowedPDFs: Set<String> = [
        "Autorizacao_Hora_Extra_nova_2026.pdf",
        "Requerimento_Compensacao_de_Horas.pdf",
        "Requerimento_Falta_Justificada.pdf",
    ]

    private let store = DataStore()
    private var webView: WKWebView!
    private var statusBarStyle: UIStatusBarStyle = .lightContent

    private enum PickerAction {
        case exportBackup
        case importBackup
        case savePDF
    }

    private var pendingPickerAction: PickerAction?
    private var pendingTempDirectory: URL?
    private var previewURL: URL?

    override var preferredStatusBarStyle: UIStatusBarStyle { statusBarStyle }

    override func viewDidLoad() {
        super.viewDidLoad()

        // Cor inicial igual ao topo do tema, para não piscar branco.
        let initialColor = UIColor(red: 0x0d / 255, green: 0x4d / 255,
                                   blue: 0x5c / 255, alpha: 1)
        view.backgroundColor = initialColor

        let contentController = WKUserContentController()
        contentController.add(WeakScriptMessageHandler(delegate: self),
                              name: "pontoNative")
        contentController.addUserScript(
            WKUserScript(source: bridgeScript(),
                         injectionTime: .atDocumentStart,
                         forMainFrameOnly: true))

        let configuration = WKWebViewConfiguration()
        configuration.userContentController = contentController
        configuration.allowsInlineMediaPlayback = true

        webView = WKWebView(frame: view.bounds, configuration: configuration)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.backgroundColor = initialColor
        webView.scrollView.backgroundColor = initialColor
        webView.scrollView.bounces = false
        webView.scrollView.showsHorizontalScrollIndicator = false
        webView.scrollView.showsVerticalScrollIndicator = false
        // Tela cheia de verdade: o CSS compartilhado cuida das safe areas
        // com env(safe-area-inset-*), então o scroll view não ajusta insets.
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.allowsBackForwardNavigationGestures = false
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.topAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])

        loadSharedWebApp()
    }

    private func loadSharedWebApp() {
        guard let wwwURL = Bundle.main.resourceURL?.appendingPathComponent("www"),
              let indexURL = Bundle.main.url(forResource: "index",
                                             withExtension: "html",
                                             subdirectory: "www") else {
            return
        }
        webView.loadFileURL(indexURL, allowingReadAccessTo: wwwURL)
    }

    // MARK: - Script da ponte injetado

    /// Monta o WKUserScript com os dados iniciais e window.PontoNative.
    /// As strings JSON são escapadas via JSONSerialization, então qualquer
    /// conteúdo (aspas, quebras de linha, unicode) entra com segurança.
    private func bridgeScript() -> String {
        let initial = Self.jsStringLiteral(store.loadData())
        let backup = Self.jsStringLiteral(store.loadBackupData())
        let preImport = Self.jsStringLiteral(store.loadPreImportSnapshot())
        return """
        (function () {
          window.__PONTO_INITIAL_DATA__ = \(initial);
          window.__PONTO_BACKUP_DATA__ = \(backup);
          window.__PONTO_PRE_IMPORT_DATA__ = \(preImport);
          function post(method, args) {
            window.webkit.messageHandlers.pontoNative.postMessage(
              { method: method, args: args });
          }
          window.PontoNative = {
            loadData: function () { return window.__PONTO_INITIAL_DATA__ || ""; },
            loadBackupData: function () { return window.__PONTO_BACKUP_DATA__ || ""; },
            saveData: function (json) {
              window.__PONTO_INITIAL_DATA__ = json;
              post("saveData", [json]);
            },
            copyText: function (text) { post("copyText", [text]); },
            shareText: function (text, title) { post("shareText", [text, title || ""]); },
            exportBackup: function (json, suggestedName) {
              post("exportBackup", [json, suggestedName || ""]);
            },
            importBackup: function () { post("importBackup", []); },
            savePreImportSnapshot: function (json) {
              var r = window.prompt("pontoNative:savePreImportSnapshot", json);
              if (r === "1") { window.__PONTO_PRE_IMPORT_DATA__ = json; return true; }
              return false;
            },
            loadPreImportSnapshot: function () {
              return window.__PONTO_PRE_IMPORT_DATA__ || "";
            },
            openPdf: function (fileName, title) { post("openPdf", [fileName, title || ""]); },
            sharePdf: function (fileName, title) { post("sharePdf", [fileName, title || ""]); },
            savePdf: function (fileName) { post("savePdf", [fileName]); },
            printPdf: function (fileName, title) { post("printPdf", [fileName, title || ""]); },
            setStatusBar: function (hexColor, darkIcons) {
              post("setStatusBar", [hexColor, !!darkIcons]);
            },
            haptic: function (kind) { post("haptic", [kind]); }
          };
        })();
        """
    }

    /// Literal de string JS seguro para qualquer texto (via JSONSerialization).
    private static func jsStringLiteral(_ value: String) -> String {
        guard let data = try? JSONSerialization.data(withJSONObject: [value]),
              let array = String(data: data, encoding: .utf8),
              array.count >= 2 else {
            return "\"\""
        }
        return String(array.dropFirst().dropLast())
    }

    /// Chama uma função global do JS com argumentos escapados via
    /// JSONSerialization (nunca interpolação crua de texto do usuário).
    private func callJS(_ function: String, args: [Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: args),
              let json = String(data: data, encoding: .utf8) else { return }
        let script = "window.\(function) && window.\(function).apply(null, \(json));"
        webView.evaluateJavaScript(script, completionHandler: nil)
    }

    // MARK: - Apresentação de telas nativas

    private var topViewController: UIViewController {
        var top: UIViewController = self
        while let presented = top.presentedViewController {
            top = presented
        }
        return top
    }

    private func present(_ controller: UIViewController) {
        if let popover = controller.popoverPresentationController {
            // iPad exige âncora para activity view / print / popovers.
            popover.sourceView = view
            popover.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY,
                                        width: 1, height: 1)
            popover.permittedArrowDirections = []
        }
        topViewController.present(controller, animated: true)
    }

    // MARK: - Ações da ponte

    private func handle(method: String, args: [Any]) {
        func stringArg(_ index: Int) -> String {
            (args.indices.contains(index) ? args[index] as? String : nil) ?? ""
        }

        switch method {
        case "saveData":
            store.saveData(stringArg(0))

        case "copyText":
            UIPasteboard.general.string = stringArg(0)

        case "shareText":
            let activity = UIActivityViewController(
                activityItems: [stringArg(0)], applicationActivities: nil)
            present(activity)

        case "exportBackup":
            exportBackup(json: stringArg(0), suggestedName: stringArg(1))

        case "importBackup":
            importBackup()

        case "openPdf":
            openPDF(fileName: stringArg(0), title: stringArg(1))

        case "sharePdf":
            guard let url = bundledPDFURL(fileName: stringArg(0)) else { return }
            let activity = UIActivityViewController(
                activityItems: [url], applicationActivities: nil)
            present(activity)

        case "savePdf":
            savePDF(fileName: stringArg(0))

        case "printPdf":
            printPDF(fileName: stringArg(0), title: stringArg(1))

        case "setStatusBar":
            let darkIcons = (args.indices.contains(1) ? args[1] as? Bool : nil) ?? false
            setStatusBar(hexColor: stringArg(0), darkIcons: darkIcons)

        case "haptic":
            haptic(kind: stringArg(0))

        default:
            break
        }
    }

    private func exportBackup(json: String, suggestedName: String) {
        var name = (suggestedName as NSString).lastPathComponent
        if name.isEmpty { name = "anotacoes-do-ponto-backup.json" }
        if !name.lowercased().hasSuffix(".json") { name += ".json" }

        guard let fileURL = writeTempFile(name: name,
                                          data: Data(json.utf8)) else {
            callJS("__onExportDone", args: [false])
            return
        }
        pendingPickerAction = .exportBackup
        let picker = UIDocumentPickerViewController(forExporting: [fileURL],
                                                    asCopy: true)
        picker.delegate = self
        present(picker)
    }

    private func importBackup() {
        pendingPickerAction = .importBackup
        let picker = UIDocumentPickerViewController(
            forOpeningContentTypes: [.json, .plainText], asCopy: false)
        picker.delegate = self
        picker.allowsMultipleSelection = false
        present(picker)
    }

    /// URL do PDF no bundle, ou nil se o nome não estiver na whitelist.
    private func bundledPDFURL(fileName: String) -> URL? {
        guard Self.allowedPDFs.contains(fileName) else { return nil }
        let base = (fileName as NSString).deletingPathExtension
        return Bundle.main.url(forResource: base, withExtension: "pdf",
                               subdirectory: "documentos")
    }

    private func openPDF(fileName: String, title: String) {
        guard let url = bundledPDFURL(fileName: fileName) else { return }
        previewURL = url
        let preview = QLPreviewController()
        preview.dataSource = self
        if !title.isEmpty { preview.title = title }
        present(preview)
    }

    private func savePDF(fileName: String) {
        guard let source = bundledPDFURL(fileName: fileName),
              let data = try? Data(contentsOf: source),
              let fileURL = writeTempFile(name: fileName, data: data) else {
            callJS("__onPdfSaved", args: [false])
            return
        }
        pendingPickerAction = .savePDF
        let picker = UIDocumentPickerViewController(forExporting: [fileURL],
                                                    asCopy: true)
        picker.delegate = self
        present(picker)
    }

    private func printPDF(fileName: String, title: String) {
        guard let url = bundledPDFURL(fileName: fileName),
              let data = try? Data(contentsOf: url) else { return }
        let printController = UIPrintInteractionController.shared
        let printInfo = UIPrintInfo(dictionary: nil)
        printInfo.jobName = title.isEmpty ? fileName : title
        printInfo.outputType = .general
        printController.printInfo = printInfo
        printController.printingItem = data
        if traitCollection.userInterfaceIdiom == .pad {
            printController.present(
                from: CGRect(x: view.bounds.midX, y: view.bounds.midY,
                             width: 1, height: 1),
                in: view, animated: true, completionHandler: nil)
        } else {
            printController.present(animated: true, completionHandler: nil)
        }
    }

    private func setStatusBar(hexColor: String, darkIcons: Bool) {
        if let color = Self.color(fromHex: hexColor) {
            view.backgroundColor = color
            webView.backgroundColor = color
            webView.scrollView.backgroundColor = color
            view.window?.backgroundColor = color
        }
        // Ícones escuros pedem interface clara, e vice-versa.
        let style: UIUserInterfaceStyle = darkIcons ? .light : .dark
        overrideUserInterfaceStyle = style
        view.window?.overrideUserInterfaceStyle = style
        statusBarStyle = darkIcons ? .darkContent : .lightContent
        setNeedsStatusBarAppearanceUpdate()
    }

    private static func color(fromHex hex: String) -> UIColor? {
        var text = hex.trimmingCharacters(in: .whitespacesAndNewlines)
        if text.hasPrefix("#") { text.removeFirst() }
        if text.count == 3 {
            text = text.map { "\($0)\($0)" }.joined()
        }
        guard text.count == 6, let value = UInt64(text, radix: 16) else {
            return nil
        }
        return UIColor(red: CGFloat((value >> 16) & 0xff) / 255,
                       green: CGFloat((value >> 8) & 0xff) / 255,
                       blue: CGFloat(value & 0xff) / 255,
                       alpha: 1)
    }

    private func haptic(kind: String) {
        switch kind {
        case "success":
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "warning":
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
        default: // "light" e qualquer outro valor
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
    }

    /// Escreve um arquivo temporário com o nome pedido (numa pasta própria,
    /// para o nome sugerido aparecer no seletor de documentos) e guarda a
    /// pasta para limpeza depois que o seletor fechar.
    private func writeTempFile(name: String, data: Data) -> URL? {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("ponto-export-\(UUID().uuidString)")
        do {
            try FileManager.default.createDirectory(at: dir,
                                                    withIntermediateDirectories: true)
            let fileURL = dir.appendingPathComponent(name)
            try data.write(to: fileURL)
            pendingTempDirectory = dir
            return fileURL
        } catch {
            try? FileManager.default.removeItem(at: dir)
            return nil
        }
    }

    private func cleanupTempDirectory() {
        if let dir = pendingTempDirectory {
            try? FileManager.default.removeItem(at: dir)
            pendingTempDirectory = nil
        }
    }
}

// MARK: - WKScriptMessageHandler

extension WebViewController: WKScriptMessageHandler {
    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard message.name == "pontoNative",
              let body = message.body as? [String: Any],
              let method = body["method"] as? String else { return }
        let args = body["args"] as? [Any] ?? []
        handle(method: method, args: args)
    }
}

// MARK: - Navegação restrita ao bundle (app 100% offline)

extension WebViewController: WKNavigationDelegate, WKUIDelegate {
    func webView(_ webView: WKWebView,
                 decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        // Única saída externa: o e-mail do desenvolvedor (seção Sobre),
        // aberto no app de e-mail do aparelho. Só este endereço;
        // qualquer outro mailto continua bloqueado.
        if let url = navigationAction.request.url,
           url.absoluteString.hasPrefix("mailto:lucasoliveira.dev@pm.me") {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        guard let url = navigationAction.request.url,
              url.isFileURL,
              let bundlePath = Bundle.main.resourceURL?.standardizedFileURL.path,
              url.standardizedFileURL.path.hasPrefix(bundlePath) else {
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    /// Ponte síncrona mínima: window.prompt com o marcador da cópia
    /// pré-importação grava no DataStore e responde "1"/"0" na hora,
    /// para a importação só acontecer se a cópia dedicada existir.
    /// Qualquer outro prompt é recusado (retorna nil).
    func webView(_ webView: WKWebView,
                 runJavaScriptTextInputPanelWithPrompt prompt: String,
                 defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (String?) -> Void) {
        guard prompt == "pontoNative:savePreImportSnapshot" else {
            completionHandler(nil)
            return
        }
        let ok = store.savePreImportSnapshot(defaultText ?? "")
        completionHandler(ok ? "1" : "0")
    }

    /// Sem janelas novas (window.open / target=_blank são ignorados).
    func webView(_ webView: WKWebView,
                 createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction,
                 windowFeatures: WKWindowFeatures) -> WKWebView? {
        nil
    }
}

// MARK: - Seletor de documentos (exportar/importar backup, salvar PDF)

extension WebViewController: UIDocumentPickerDelegate {
    func documentPicker(_ controller: UIDocumentPickerViewController,
                        didPickDocumentsAt urls: [URL]) {
        let action = pendingPickerAction
        pendingPickerAction = nil
        defer { cleanupTempDirectory() }

        switch action {
        case .exportBackup:
            callJS("__onExportDone", args: [true])

        case .savePDF:
            callJS("__onPdfSaved", args: [true])

        case .importBackup:
            guard let url = urls.first else {
                callJS("__onImportError", args: ["Nenhum arquivo selecionado"])
                return
            }
            let scoped = url.startAccessingSecurityScopedResource()
            defer { if scoped { url.stopAccessingSecurityScopedResource() } }
            do {
                let text = try String(contentsOf: url, encoding: .utf8)
                callJS("__onImport", args: [text])
            } catch {
                callJS("__onImportError",
                       args: ["Não consegui ler o arquivo selecionado"])
            }

        case nil:
            break
        }
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        let action = pendingPickerAction
        pendingPickerAction = nil
        cleanupTempDirectory()
        switch action {
        case .exportBackup:
            callJS("__onExportDone", args: [false])
        case .savePDF:
            callJS("__onPdfSaved", args: [false])
        case .importBackup, nil:
            // Cancelar a importação é silencioso (sem toast de erro).
            break
        }
    }
}

// MARK: - QuickLook (visualizar PDF)

extension WebViewController: QLPreviewControllerDataSource {
    func numberOfPreviewItems(in controller: QLPreviewController) -> Int {
        previewURL == nil ? 0 : 1
    }

    func previewController(_ controller: QLPreviewController,
                           previewItemAt index: Int) -> QLPreviewItem {
        // previewURL só é nil antes do primeiro openPdf, quando
        // numberOfPreviewItems retorna 0 e este método não é chamado.
        (previewURL ?? URL(fileURLWithPath: "/")) as NSURL
    }
}
