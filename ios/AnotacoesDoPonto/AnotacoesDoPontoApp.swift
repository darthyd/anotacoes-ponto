import SwiftUI

/// Ponto de entrada do app. A interface inteira é o núcleo web compartilhado
/// (shared/www) exibido em tela cheia num WKWebView; ver WebViewController.
@main
struct AnotacoesDoPontoApp: App {
    var body: some Scene {
        WindowGroup {
            WebViewContainer()
                .ignoresSafeArea()
        }
    }
}
