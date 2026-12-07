import QuickLook
import UIKit
import WebKit

/// The 3D Viewer page as the Quick Look preview of 3D files (Files, Mail, Messages, WhatsApp): the iOS counterpart of
/// the Mac app's quicklookjs extension, with the same page API (window.quicklook.getPreviewedFile, finishedLoading),
/// so the page's QuickLook mode (src/main.ts, checkQL) runs unchanged.
///
/// The page (the app's web build, dist/ bundled into this extension) and the previewed file are both served from
/// one custom scheme (ql3d://), so the page fetches the file itself: iOS has no file input to click for it (the way
/// quicklookjs hands the file over on macOS), and the web content process never needs file:// access.
final class PreviewViewController: UIViewController, QLPreviewingController, WKScriptMessageHandlerWithReply,
    WKNavigationDelegate
{
    private var webView: WKWebView?
    private let schemeHandler = SchemeHandler()
    private var completion: ((Error?) -> Void)?
    private var timeout: DispatchWorkItem?

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground

        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(schemeHandler, forURLScheme: SchemeHandler.scheme)
        let content = configuration.userContentController
        content.addScriptMessageHandler(self, contentWorld: .page, name: "quicklook")
        content.addUserScript(WKUserScript(source: Self.pageBridge, injectionTime: .atDocumentStart,
                                           forMainFrameOnly: true))

        let webView = WKWebView(frame: view.bounds, configuration: configuration)
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.scrollView.isScrollEnabled = false // the page is the 3D view; dragging turns the model
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.navigationDelegate = self
        view.addSubview(webView)
        self.webView = webView
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        // the message handler keeps this controller alive otherwise
        webView?.configuration.userContentController.removeAllScriptMessageHandlers()
    }

    func preparePreviewOfFile(at url: URL, completionHandler handler: @escaping (Error?) -> Void) {
        schemeHandler.previewedFile = url
        completion = handler
        // Quick Look shows the preview once the page is ready (finishedLoading: the model, or after a second its
        // spinner, see src/main.ts); if the page never says so, it is shown as it is after 10 s
        let timeout = DispatchWorkItem { [weak self] in self?.finish(nil) }
        self.timeout = timeout
        DispatchQueue.main.asyncAfter(deadline: .now() + 10, execute: timeout)
        webView?.load(URLRequest(url: URL(string: "\(SchemeHandler.scheme)://app/index.html")!))
    }

    private func finish(_ error: Error?) {
        timeout?.cancel()
        timeout = nil
        let completion = self.completion
        self.completion = nil
        completion?(error)
    }

    func userContentController(_: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void)
    {
        let body = message.body as? [String: Any]
        switch body?["action"] as? String {
        case "finishedLoading":
            finish(nil)
            replyHandler(nil, nil)
        case "error":
            NSLog("3D Viewer preview: page error: %@", String(describing: body?["message"] ?? ""))
            replyHandler(nil, nil)
        default:
            replyHandler(nil, "unknown message")
        }
    }

    func webView(_: WKWebView, didFailProvisionalNavigation _: WKNavigation!, withError error: Error) {
        NSLog("3D Viewer preview: the page did not load: %@", error.localizedDescription)
        finish(CocoaError(.fileReadUnknown))
    }

    func webView(_: WKWebView, didFail _: WKNavigation!, withError error: Error) {
        NSLog("3D Viewer preview: the page failed: %@", error.localizedDescription)
        finish(CocoaError(.fileReadUnknown))
    }

    /// window.quicklook, as quicklookjs defines it on macOS; getPreviewedFile fetches the file from the scheme
    private static let pageBridge = """
    window.quicklook = {
      async finishedLoading() {
        return webkit.messageHandlers.quicklook.postMessage({ action: "finishedLoading" });
      },
      async getPreviewedFile() {
        const response = await fetch("\(SchemeHandler.previewedFilePath)");
        if (!response.ok) throw new Error("could not read the previewed file (" + response.status + ")");
        const path = decodeURIComponent(response.headers.get("X-File-Path") || "");
        const name = path.split("/").pop() || "model";
        return { file: new File([await response.blob()], name), path };
      },
    };
    // the page's errors and warnings go to the system log (Console.app, xcrun simctl spawn booted log stream)
    for (const level of ["error", "warn"]) {
      const original = console[level].bind(console);
      console[level] = (...args) => {
        original(...args);
        try {
          webkit.messageHandlers.quicklook.postMessage({ action: "error", message: level + ": " + args.map(String).join(" ") });
        } catch {}
      };
    }
    window.addEventListener("error", (event) => {
      webkit.messageHandlers.quicklook.postMessage({ action: "error", message: String(event.message) });
    });
    window.addEventListener("unhandledrejection", (event) => {
      webkit.messageHandlers.quicklook.postMessage({ action: "error", message: String(event.reason) });
    });
    """
}

/// ql3d://app/<path>: the page's files, from dist/ in this extension's bundle, and the previewed file at
/// previewedFilePath: on the page's own origin (another host would be another origin, and its fetch blocked)
private final class SchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "ql3d"
    static let previewedFilePath = "/.quicklook/previewed-file"
    var previewedFile: URL?
    private let pageRoot = Bundle.main.resourceURL!.appendingPathComponent("dist", isDirectory: true)
        .standardizedFileURL

    func webView(_: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        var headers: [String: String] = [:]
        let file: URL?
        if url.path == Self.previewedFilePath {
            file = previewedFile
            if let path = previewedFile?.path {
                headers["X-File-Path"] = path.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed)
            }
        } else {
            let resolved = pageRoot.appendingPathComponent(url.path).standardizedFileURL
            // only files inside dist/
            file = resolved.path.hasPrefix(pageRoot.path + "/") ? resolved : nil
        }
        guard let file, let data = try? Data(contentsOf: file, options: .mappedIfSafe) else {
            task.didReceive(HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: nil)!)
            task.didFinish()
            return
        }
        headers["Content-Type"] = Self.mimeType(file.pathExtension)
        headers["Content-Length"] = String(data.count)
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_: WKWebView, stop _: WKURLSchemeTask) {}

    private static func mimeType(_ ext: String) -> String {
        switch ext.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript"
        case "css": return "text/css"
        case "json": return "application/json"
        case "wasm": return "application/wasm"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "webp": return "image/webp"
        default: return "application/octet-stream"
        }
    }
}
