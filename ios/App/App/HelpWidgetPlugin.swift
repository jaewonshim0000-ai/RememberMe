import Capacitor
import WidgetKit

/// Lets the web app fill in the Home Screen button, and hear when it's tapped. See src/lib/widget.ts.
class HelpWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "HelpWidgetPlugin"
    let jsName = "HelpWidget"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise)
    ]

    override func load() {
        // The widget opens the app with this address (HelpWidget.swift).
        NotificationCenter.default.addObserver(forName: .capacitorOpenURL, object: nil, queue: .main) { [weak self] note in
            guard let url = (note.object as? [String: Any])?["url"] as? URL, url.host == "help" else { return }
            self?.notifyListeners("help", data: [:], retainUntilConsumed: true)
        }
    }

    @objc func show(_ call: CAPPluginCall) {
        do {
            try HelpWidgetStore.save(name: call.getString("name", ""), photo: Data(base64Encoded: call.getString("photo", "")).flatMap { $0.isEmpty ? nil : $0 })
            WidgetCenter.shared.reloadAllTimelines()
            call.resolve()
        } catch {
            call.reject("The Home Screen button couldn't be filled in.", nil, error)
        }
    }

    @objc func status(_ call: CAPPluginCall) {
        WidgetCenter.shared.getCurrentConfigurations { result in
            call.resolve(["added": ((try? result.get()) ?? []).isEmpty == false])
        }
    }
}
