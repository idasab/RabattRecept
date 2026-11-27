import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor packar webbygget i en WKWebView och ger ett Xcode-projekt i ios/.
 * Appen är densamma som på webben — samma kod, samma anrop, samma utseende —
 * men den installeras från App Store i stället för att läggas till på
 * hemskärmen, och får be om platsen som vilken app som helst.
 *
 * webDir pekar på ett eget bygge och inte på dist/ eller docs/. De byggena
 * har base href /RabattRecept/ för GitHub Pages, och i appen ligger filerna i
 * roten. En base href som pekar fel ger en vit skärm utan felmeddelande, så
 * de två hålls isär: `npm run build:ios` skriver till dist/native.
 */
const config: CapacitorConfig = {
  // Bundle-ID:t i Xcode och i App Store Connect. Går att byta nu, men inte
  // efter första uppladdningen — då hör det till appen för all framtid.
  appId: 'se.rabattrecept.app',

  // Namnet under ikonen på hemskärmen, samma som manifestets short_name.
  // "Rabatter nära dig" får inte plats där.
  appName: 'Rabatter',

  webDir: 'dist/native',

  // Samma gräddvita som gränssnittet. Utan den blinkar det vitt mellan
  // startbilden och första renderingen.
  backgroundColor: '#fff6ec',

  ios: {
    // Appen ritar själv under hakan och hemstrecket, med viewport-fit=cover
    // och env(safe-area-inset-*). 'never' låter webbvyn gå kant i kant så att
    // de reglerna har något att räkna på; allt annat lägger på egna marginaler
    // ovanpå appens och ger dubbla luckor upptill.
    contentInset: 'never',
  },

  // Om ett API slutar svara i appen men fungerar på webben är det CORS:
  // anropen kommer från capacitor://localhost där, inte från en vanlig sajt.
  // Då är det här svaret — den lägger om fetch och XHR till native och går
  // förbi CORS helt. Avstängd tills det visar sig behövas, eftersom den byter
  // ut hela HTTP-lagret under HttpClient och det inte går att prova härifrån.
  // plugins: { CapacitorHttp: { enabled: true } },
};

export default config;
