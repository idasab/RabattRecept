import Capacitor

/**
 Appens brovy, till för en enda rad.

 Capacitor letar inte efter plugin i app-målet. Den registrerar de inbyggda och
 sedan dem som står i `packageClassList` i capacitor.config.json — en lista som
 `cap sync` skriver ur de npm-paket som är plugin. Läsaren är varken det ena
 eller det andra, den ligger i app-målet, så den måste anmälas för hand.

 Utan raden nedan avvisas `Reader.open()` med att plugin:et saknas, och ett
 tryck på ett råvarupiller gör ingenting alls.

 `registerPluginInstance` och inte `registerPluginType`: den senare backar ur
 direkt när `autoRegisterPlugins` är på, vilket den är som förval. Bron finns
 redan när `capacitorDidLoad` körs — den skapas raden innan — men webbvyn är
 ännu inte inlagd i vyhierarkin, så här hör ingenting annat hemma.

 Storyboarden pekar på den här klassen i stället för på CAPBridgeViewController.
 Byts den tillbaka försvinner läsaren utan att något annat går sönder, vilket
 gör felet svårt att hitta — därför står det här.
 */
class ViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(ReaderPlugin())
    }
}
