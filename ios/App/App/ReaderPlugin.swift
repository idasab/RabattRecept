import Capacitor
import UIKit

/**
 Bron mellan appens kod och läsaren.

 Receptlänkarna öppnas i en läsare ovanpå råvarulistan i stället för i Safari.
 Det normala är att pröva två eller tre sajter innan man hittar ett recept man
 vill laga, och varje länk som lämnar appen kostar den resan ut och tillbaka
 igen.

 Läsaren är skriven här och inte hämtad som ett plugin, för listen skulle se ut
 på ett bestämt sätt — jordglob till vänster, bakåt och framåt i mitten, kryss
 till höger — och inget färdigt plugin låter en lägga knapparna där. @capgo/inappbrowser
 lägger alltid sin extraknapp bland de högra, har ingen plats i mitten alls, och
 vägrar ta emot en extraknapp samtidigt som bakåtknappen är framme.

 `open` är allt appen behöver: jordgloben och krysset sköter sig själva i
 ReaderViewController, så ingenting av det behöver gå tillbaka till JavaScript.
 `close` finns för fullständighetens skull, om appen någon gång ska stänga
 läsaren utan att man tryckt på krysset.
 */
@objc(ReaderPlugin)
public class ReaderPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ReaderPlugin"
    public let jsName = "Reader"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "close", returnType: CAPPluginReturnPromise)
    ]

    /// Läsaren som står framme, så att `close` har något att stänga.
    private var shown: ReaderViewController?

    @objc func open(_ call: CAPPluginCall) {
        guard let address = call.getString("url"),
              let url = URL(string: address),
              let scheme = url.scheme?.lowercased(),
              scheme == "http" || scheme == "https" else {
            call.reject("Läsaren öppnar bara http och https.")
            return
        }

        // Färgerna kommer med anropet och inte härifrån: paletten bor i
        // styles.css, och listen ritas av iOS som inte ser CSS-variabler.
        let background = UIColor(hex: call.getString("background")) ?? .systemBackground
        let tint = UIColor(hex: call.getString("tint")) ?? .label
        let labels = call.getObject("labels") ?? [:]

        DispatchQueue.main.async { [weak self] in
            guard let self = self, let host = self.bridge?.viewController else {
                call.reject("Appen har ingen vy att visa läsaren i.")
                return
            }

            let reader = ReaderViewController(
                url: url,
                background: background,
                tint: tint,
                backLabel: labels["back"] as? String ?? "Tillbaka",
                forwardLabel: labels["forward"] as? String ?? "Framåt",
                closeLabel: labels["close"] as? String ?? "Stäng",
                externalLabel: labels["external"] as? String ?? "Öppna i Safari"
            )
            reader.modalPresentationStyle = .fullScreen
            reader.onClose = { [weak self] in self?.shown = nil }

            self.shown = reader
            host.present(reader, animated: true) { call.resolve() }
        }
    }

    @objc func close(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let reader = self?.shown else {
                call.resolve()
                return
            }
            self?.shown = nil
            reader.dismiss(animated: true) { call.resolve() }
        }
    }
}
