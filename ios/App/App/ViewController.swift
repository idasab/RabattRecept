import Capacitor

/**
 Appens brovy, till för en enda rad.

 Capacitor letar inte efter plugin i app-målet. Den registrerar de inbyggda och
 sedan dem som står i `packageClassList` i capacitor.config.json — en lista som
 `cap sync` skriver ur de npm-paket som är plugin. Läsaren är varken det ena
 eller det andra, den ligger i app-målet, så den måste anmälas för hand.

 Utan raden nedan avvisas `Reader.open()` med att plugin:et saknas, och
 råvarupillren blir vanliga länkar ut till Safari.

 `registerPluginInstance` och inte `registerPluginType`: den senare backar ur
 direkt när `autoRegisterPlugins` är på, vilket den är som förval. Bron finns
 redan när `capacitorDidLoad` körs — den skapas raden innan — men webbvyn är
 ännu inte inlagd i vyhierarkin, så här hör ingenting annat hemma.

 Klassen kommer till användning i SceneDelegate.swift, som bygger rotvyn i kod.
 Main.storyboard pekar också hit, men bara för att de två inte ska säga emot
 varandra: storyboardens vy skapas och kastas, scenen bygger sin egen. Den som
 rättar här måste alltså rätta där — en storyboard som pekar rätt och en scen
 som pekar fel ger ingen läsare alls, och ingenting som ser ut som ett fel.
 */
class ViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(ReaderPlugin())
    }
}
