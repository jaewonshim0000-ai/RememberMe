import Capacitor
import WebKit

/// YouTube's player, in a web view of its own laid over the space the Music page
/// keeps for it. YouTube asks an app to say which one it is, and an iPhone
/// app's own page can't. See src/components/YouTube.tsx.
class SongPlayerPlugin: CAPPlugin, CAPBridgedPlugin, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    let identifier = "SongPlayerPlugin"
    let jsName = "SongPlayer"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "place", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private static let app = URL(string: "https://com.familiarplace.app")!
    private var player: WKWebView?

    @objc func play(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let page = self.bridge?.webView, let html = call.getString("html") else { return call.reject("Nothing to play.") }
            self.close()
            let settings = WKWebViewConfiguration()
            settings.allowsInlineMediaPlayback = true
            settings.mediaTypesRequiringUserActionForPlayback = []
            // YouTube's cookies go when the song does.
            settings.websiteDataStore = .nonPersistent()
            settings.userContentController.add(self, name: "song")
            let player = WKWebView(frame: Self.box(call), configuration: settings)
            player.navigationDelegate = self
            player.uiDelegate = self
            player.isOpaque = false
            player.backgroundColor = .black
            player.scrollView.isScrollEnabled = false
            player.scrollView.contentInsetAdjustmentBehavior = .never
            player.layer.cornerRadius = 12
            player.clipsToBounds = true
            page.addSubview(player)
            player.loadHTMLString(html, baseURL: Self.app)
            self.player = player
            call.resolve()
        }
    }

    @objc func place(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.player?.frame = Self.box(call)
            call.resolve()
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.close()
            call.resolve()
        }
    }

    private func close() {
        player?.configuration.userContentController.removeAllScriptMessageHandlers()
        player?.stopLoading()
        player?.removeFromSuperview()
        player = nil
    }

    private static func box(_ call: CAPPluginCall) -> CGRect {
        CGRect(x: call.getDouble("x", 0), y: call.getDouble("y", 0), width: call.getDouble("width", 0), height: call.getDouble("height", 0))
    }

    /// What the player says about itself, passed on as it is.
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        if let data = message.body as? String { notifyListeners("message", data: ["data": data]) }
    }

    /// A tap on one of YouTube's own links opens it in YouTube, not here.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard action.targetFrame?.isMainFrame == true, let url = action.request.url, url.host != Self.app.host, url.scheme != "about" else {
            return decisionHandler(.allow)
        }
        UIApplication.shared.open(url)
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { UIApplication.shared.open(url) }
        return nil
    }
}
