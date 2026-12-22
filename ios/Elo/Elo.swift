import SwiftUI
import WebKit

@main
struct EloApp: App {
    var body: some Scene {
        WindowGroup { FamilyView() }
    }
}

struct FamilyView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> FamilyController { FamilyController() }
    func updateUIViewController(_ controller: FamilyController, context: Context) {}
}

final class FamilyController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private let server = URL(string: "https://elo.paxa.dev")!
    private var web: WKWebView!

    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        config.applicationNameForUserAgent = "EloNative"
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        view = web
        reloadServer()
    }

    private func reloadServer() {
        web.load(URLRequest(url: server))
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, url.scheme == "https", url.host == server.host,
              (url.port ?? 443) == (server.port ?? 443) else {
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
                 withError error: Error) {
        guard (error as NSError).code != NSURLErrorCancelled else { return }
        let alert = UIAlertController(title: "Confira a conexão com o Elo", message: nil, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Tentar novamente", style: .default) { [weak self] _ in
            self?.reloadServer()
        })
        present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: message, message: nil, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "Confirmar", style: .destructive) { _ in completionHandler(true) })
        present(alert, animated: true)
    }
}
