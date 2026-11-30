import UIKit
import WebKit

/**
 Läsaren: en webbvy med en egen list ovanför.

 Listen har fyra knappar och ingen titel, för mitten är upptagen:

     jordglob          ‹   ›          ✕

 **Pilarna i mitten rör sig inuti sajten** — ett steg i webbvyns egen historik,
 samma sak som svepen från vänster- och högerkanten. Var och en är nedtonad så
 länge det inte finns någon sida åt det hållet, vilket gör framåtpilen nedtonad
 tills man backat minst en gång. Att de inte sitter till vänster är avsiktligt:
 där hade bakåtpilen sett ut som iOS egen bakåtknapp, och den tar en ur vyn i
 stället för en sida tillbaka.

 De två delar mitten mellan sig, en på var sida om listens mittlinje. Paret
 sitter då centrerat utan att någondera knappen tappar sin egen träffyta.

 **Krysset till höger stänger läsaren** och lämnar en i råvarulistan igen, med
 de andra sajterna kvar att pröva.

 **Jordgloben till vänster flyttar över sidan till Safari.** Den tar med sig
 sidan man läser och inte den man gick in på — har man klickat sig vidare från
 råvarusidan till ett recept är det receptet som ska över — och stänger
 läsaren på vägen, för en läsare kvar bakom Safari är en sida man redan gått
 vidare från.
 */
final class ReaderViewController: UIViewController {
    /// Körs när läsaren stängts, så att plugin:et släpper taget om den.
    var onClose: (() -> Void)?

    private let address: URL
    private let background: UIColor
    private let tint: UIColor

    private let bar = UIView()
    private let line = UIView()
    private let progress = UIProgressView(progressViewStyle: .bar)
    private let globeButton = UIButton(type: .system)
    private let backButton = UIButton(type: .system)
    private let forwardButton = UIButton(type: .system)
    private let closeButton = UIButton(type: .system)

    private var webView: WKWebView!
    private var loading: NSKeyValueObservation?
    private var backward: NSKeyValueObservation?
    private var forward: NSKeyValueObservation?

    init(
        url: URL,
        background: UIColor,
        tint: UIColor,
        backLabel: String,
        forwardLabel: String,
        closeLabel: String,
        externalLabel: String
    ) {
        self.address = url
        self.background = background
        self.tint = tint
        super.init(nibName: nil, bundle: nil)

        // Knapparna är ikoner utan text, så skärmläsaren har bara det här att
        // gå på. Orden kommer från appen, där resten av texterna står.
        backButton.accessibilityLabel = backLabel
        forwardButton.accessibilityLabel = forwardLabel
        closeButton.accessibilityLabel = closeLabel
        globeButton.accessibilityLabel = externalLabel
    }

    required init?(coder: NSCoder) {
        fatalError("Läsaren byggs i kod, inte ur en storyboard.")
    }

    /// Gräddvit list under ett ljust gränssnitt: mörk text i statusfältet.
    override var preferredStatusBarStyle: UIStatusBarStyle {
        return .darkContent
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = background

        buildBar()
        buildWebView()

        webView.load(URLRequest(url: address))
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        if isBeingDismissed {
            onClose?()
        }
    }

    private func buildBar() {
        bar.backgroundColor = background
        bar.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bar)

        line.backgroundColor = tint.withAlphaComponent(0.12)
        line.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(line)

        progress.progressTintColor = tint
        progress.trackTintColor = .clear
        progress.alpha = 0
        progress.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(progress)

        let buttons: [(UIButton, String, Selector)] = [
            (globeButton, "globe", #selector(handOver)),
            (backButton, "chevron.left", #selector(goBack)),
            (forwardButton, "chevron.right", #selector(goForward)),
            (closeButton, "xmark", #selector(closeReader))
        ]

        for (button, symbol, action) in buttons {
            button.setImage(UIImage(systemName: symbol), for: .normal)
            button.tintColor = tint
            button.addTarget(self, action: action, for: .touchUpInside)
            button.translatesAutoresizingMaskIntoConstraints = false
            bar.addSubview(button)

            // 44 punkter är minsta träffyta ett finger ska behöva sikta på.
            NSLayoutConstraint.activate([
                button.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
                button.widthAnchor.constraint(equalToConstant: 44),
                button.heightAnchor.constraint(equalToConstant: 44)
            ])
        }

        NSLayoutConstraint.activate([
            bar.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            bar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            bar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            bar.heightAnchor.constraint(equalToConstant: 52),

            globeButton.leadingAnchor.constraint(equalTo: bar.leadingAnchor, constant: 10),
            // Paret står grensle över mittlinjen, en knapp på var sida, i stället
            // för att den ena centreras och den andra hängs på. Då sitter mitten
            // mitt, och båda behåller sina 44 punkter.
            backButton.trailingAnchor.constraint(equalTo: bar.centerXAnchor),
            forwardButton.leadingAnchor.constraint(equalTo: bar.centerXAnchor),
            closeButton.trailingAnchor.constraint(equalTo: bar.trailingAnchor, constant: -10),

            line.topAnchor.constraint(equalTo: bar.bottomAnchor),
            line.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            line.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            line.heightAnchor.constraint(equalToConstant: 0.5),

            progress.topAnchor.constraint(equalTo: bar.bottomAnchor),
            progress.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            progress.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ])

        enable(backButton, false)
        enable(forwardButton, false)
    }

    private func buildWebView() {
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true

        webView = WKWebView(frame: .zero, configuration: configuration)
        webView.allowsBackForwardNavigationGestures = true
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.insertSubview(webView, belowSubview: bar)

        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: bar.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])

        // Receptsidorna är tunga och laddar långsamt på mobilnät. Utan ett
        // strå som rör sig ser läsaren ut att ha hängt sig.
        loading = webView.observe(\.estimatedProgress, options: [.new]) { [weak self] webView, _ in
            self?.showProgress(Float(webView.estimatedProgress), loading: webView.isLoading)
        }

        backward = webView.observe(\.canGoBack, options: [.new]) { [weak self] webView, _ in
            guard let self = self else { return }
            self.enable(self.backButton, webView.canGoBack)
        }

        forward = webView.observe(\.canGoForward, options: [.new]) { [weak self] webView, _ in
            guard let self = self else { return }
            self.enable(self.forwardButton, webView.canGoForward)
        }
    }

    private func showProgress(_ value: Float, loading: Bool) {
        progress.setProgress(value, animated: true)
        UIView.animate(withDuration: 0.2) {
            self.progress.alpha = loading ? 1 : 0
        }
    }

    /// Nedtonad när det inte finns någon sida åt det hållet.
    private func enable(_ button: UIButton, _ possible: Bool) {
        button.isEnabled = possible
        button.alpha = possible ? 1 : 0.3
    }

    @objc private func goBack() {
        if webView.canGoBack {
            webView.goBack()
        }
    }

    @objc private func goForward() {
        if webView.canGoForward {
            webView.goForward()
        }
    }

    @objc private func closeReader() {
        dismiss(animated: true)
    }

    @objc private func handOver() {
        let target = webView.url ?? address
        dismiss(animated: true) {
            UIApplication.shared.open(target, options: [:], completionHandler: nil)
        }
    }
}

extension ReaderViewController: WKUIDelegate {
    /**
     Sajtens egna länkar med target="_blank" stannar i läsaren.

     Utan det här händer ingenting alls när receptsajten försöker öppna ett
     nytt fönster: WebKit frågar oss om en ny vy att lägga sidan i, och ett
     nej utan vidare åtgärd blir ett dött klick.
     */
    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if navigationAction.targetFrame == nil {
            webView.load(navigationAction.request)
        }
        return nil
    }
}

extension ReaderViewController: WKNavigationDelegate {
    /**
     Webbsidor visas här, allt annat hör till systemet.

     tel: och mailto: på receptsajterna, och appslänkar, kan webbvyn inte göra
     något med. Lämnas de inte vidare dör de tyst.
     */
    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = navigationAction.request.url, let scheme = url.scheme?.lowercased() else {
            decisionHandler(.allow)
            return
        }

        if ["http", "https", "about", "data", "blob"].contains(scheme) {
            decisionHandler(.allow)
            return
        }

        UIApplication.shared.open(url, options: [:], completionHandler: nil)
        decisionHandler(.cancel)
    }
}

extension UIColor {
    /// Tolkar "#rrggbb". Appens palett står i CSS och skickas hit som sträng.
    convenience init?(hex: String?) {
        guard var value = hex else {
            return nil
        }
        if value.hasPrefix("#") {
            value.removeFirst()
        }
        guard value.count == 6, let number = UInt32(value, radix: 16) else {
            return nil
        }

        self.init(
            red: CGFloat((number & 0xFF0000) >> 16) / 255,
            green: CGFloat((number & 0x00FF00) >> 8) / 255,
            blue: CGFloat(number & 0x0000FF) / 255,
            alpha: 1
        )
    }
}
