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
    /// what is happening, over the page until it has drawn: loading, or why the preview failed (so a failure on a
    /// device shows its reason in the preview, instead of Quick Look's generic one)
    private let status = UILabel()
    private var pageReady = false
    /// the page's last error, shown if it never gets ready
    private var lastPageError: String?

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

        status.translatesAutoresizingMaskIntoConstraints = false
        status.numberOfLines = 0
        status.textAlignment = .center
        status.font = .preferredFont(forTextStyle: .footnote)
        status.textColor = .secondaryLabel
        status.text = "Loading the 3D preview…"
        view.addSubview(status)
        NSLayoutConstraint.activate([
            status.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            status.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            status.leadingAnchor.constraint(greaterThanOrEqualTo: view.layoutMarginsGuide.leadingAnchor),
            status.trailingAnchor.constraint(lessThanOrEqualTo: view.layoutMarginsGuide.trailingAnchor),
        ])
    }

    // on the main thread (WebKit's delegate and message callbacks are), so it can't race the page's ready message
    private func show(_ message: String) {
        NSLog("3D Viewer preview: %@", message)
        status.text = message
        status.isHidden = false
        view.bringSubviewToFront(status)
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        // the message handler keeps this controller alive otherwise
        webView?.configuration.userContentController.removeAllScriptMessageHandlers()
    }

    func preparePreviewOfFile(at url: URL, completionHandler handler: @escaping (Error?) -> Void) {
        schemeHandler.previewedFile = url
        webView?.load(URLRequest(url: URL(string: "\(SchemeHandler.scheme)://app/index.html")!))
        // the preview is this view from now on: it shows "Loading", then the page, or why the page failed. Waiting for
        // the page instead (finishedLoading) risks Quick Look giving up first and showing its generic preview
        handler(nil)
        // still nothing from the page after a while: say so (the page reports its own errors in the status too)
        DispatchQueue.main.asyncAfter(deadline: .now() + 12) { [weak self] in
            guard let self, !self.pageReady else { return }
            self.show("The 3D preview is taking long to load." + (self.lastPageError.map { "\n" + $0 } ?? ""))
        }
    }

    func userContentController(_: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void)
    {
        let body = message.body as? [String: Any]
        switch body?["action"] as? String {
        case "finishedLoading":
            pageReady = true
            status.isHidden = true
            replyHandler(nil, nil)
        case "error":
            let message = String(describing: body?["message"] ?? "")
            NSLog("3D Viewer preview: page error: %@", message)
            // kept for the slow-load message: the page shows its own error cards, and many errors are harmless
            if !message.hasPrefix("warn") { lastPageError = message }
            replyHandler(nil, nil)
        default:
            replyHandler(nil, "unknown message")
        }
    }

    func webView(_: WKWebView, didFailProvisionalNavigation _: WKNavigation!, withError error: Error) {
        show("The 3D preview page did not load: " + error.localizedDescription)
    }

    func webView(_: WKWebView, didFail _: WKNavigation!, withError error: Error) {
        show("The 3D preview page failed: " + error.localizedDescription)
    }

    // the web content process can be ended by the system (memory, GPU): the page is then gone
    func webViewWebContentProcessDidTerminate(_: WKWebView) {
        pageReady = false
        show("The 3D preview stopped: its web process was ended by the system (likely the memory limit of previews).")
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
    // an Error by its message and stack, an object as JSON: String() gives "undefined" or "[object Object]"
    const text = (a) => {
      if (a instanceof Error) return a.message + (a.stack ? "\\n" + a.stack.split("\\n").slice(0, 4).join("\\n") : "");
      if (a && typeof a === "object") { try { return JSON.stringify(a).slice(0, 500); } catch { return String(a); } }
      return String(a);
    };
    for (const level of ["error", "warn"]) {
      const original = console[level].bind(console);
      console[level] = (...args) => {
        original(...args);
        try {
          webkit.messageHandlers.quicklook.postMessage({ action: "error", message: level + ": " + args.map(text).join(" ") });
        } catch {}
      };
    }
    window.addEventListener("error", (event) => {
      webkit.messageHandlers.quicklook.postMessage({ action: "error", message: String(event.message) + " (" + event.filename + ":" + event.lineno + ")" });
    });
    window.addEventListener("unhandledrejection", (event) => {
      webkit.messageHandlers.quicklook.postMessage({ action: "error", message: "unhandled rejection: " + text(event.reason) });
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
