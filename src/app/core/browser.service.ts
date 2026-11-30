import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { READER, Reader, ReaderPlugin } from './reader.plugin';

/**
 * Listens färger, samma gräddvita och mörkbruna som appens egna. Tonerna står
 * som hexkoder och inte som --bg och --text, för listen ritas av iOS och inte
 * av webbvyn: den ser inga CSS-variabler. Ändras paletten i styles.css ska de
 * två följas åt.
 */
const TOOLBAR_COLOR = '#fff6ec';
const TOOLBAR_TEXT_COLOR = '#3b2418';

/** Knapparnas namn för skärmläsaren. Ikonerna säger ingenting själva. */
const LABELS = {
  back: 'Tillbaka en sida',
  forward: 'Framåt en sida',
  close: 'Stäng läsaren',
  external: 'Öppna sidan i Safari',
};

/**
 * Var en receptlänk öppnas.
 *
 * I appen öppnas den i appens egen läsare ovanpå råvarulistan. Det normala är
 * att pröva två eller tre sajter innan man hittar ett recept man vill laga,
 * och med en länk som lämnar appen kostar varje sådant försök en resa ut till
 * Safari och tillbaka igen. Krysset i läsaren stänger den, och då står man i
 * listan med de andra länkarna kvar.
 *
 * På webben öppnas länken i en ny flik som förut. En webbsida kan inte visa
 * en annan sajt inuti sig — receptsajterna förbjuder det med X-Frame-Options
 * och frame-ancestors — och fliken man stänger för att komma tillbaka är
 * webbläsarens egen version av samma sak.
 *
 * Tjänsten är tunn med flit. Bakåtknappen, krysset och jordgloben sköts i
 * Swift av den som ritar dem, för en knapp som måste fråga JavaScript om lov
 * svarar långsammare än ett finger förväntar sig — och jordgloben kunde inte
 * ha frågat: WKWebView släpper bara igenom nya fönster som ett finger öppnat,
 * och fingret var i läsarens list och inte i appens webbvy.
 */
@Injectable({ providedIn: 'root' })
export class BrowserService {
  /**
   * Sant när länkar öppnas i appens läsare i stället för i en ny flik.
   *
   * Både plattformen och läsaren måste svara ja. Läsaren ligger i app-målet
   * och anmäls för hand när rotvyn byggs i SceneDelegate.swift — Capacitor
   * hittar den inte själv — och blir den inte anmäld finns den inte. Då ska
   * pillret förbli en vanlig länk i stället för att tas över av en knapp som
   * inte gör något: ett tryck som inte leder någonstans är värre än en flik.
   */
  inApp(): boolean {
    return this.native() && this.available();
  }

  /** Öppnar länken där den hör hemma. */
  async open(url: string): Promise<void> {
    if (!this.inApp()) {
      if (this.native()) {
        // I appen men utan läsare. Utan den här raden syns ingenting alls av
        // det: länken hamnar i Safari precis som på webben, och den som letar
        // efter felet letar i webbkoden i stället för i SceneDelegate.swift.
        console.warn(
          `Läsaren (${READER}) är inte anmäld på native-sidan, se SceneDelegate.swift. Länken går till Safari i stället.`
        );
      }

      this.openOutside(url);
      return;
    }

    try {
      await this.reader().open({
        url,
        background: TOOLBAR_COLOR,
        tint: TOOLBAR_TEXT_COLOR,
        labels: LABELS,
      });
    } catch (error) {
      // Läsaren finns men svarade med ett fel. Felet ska synas i konsolen,
      // och sidan försöker vi ändå få fram: fliken kan vara spärrad så här
      // långt efter fingret, men ett försök är bättre än ingenting.
      console.error('Läsaren kunde inte öppnas.', error);
      this.openOutside(url);
    }
  }

  /** Ut ur appen. noopener krävs för att målsidan inte ska nå window.opener. */
  private openOutside(url: string): void {
    window.open(url, '_blank', 'noopener');
  }

  /** Brytbar för test: Karma kör i en webbläsare och aldrig som app. */
  protected native(): boolean {
    return Capacitor.isNativePlatform();
  }

  /** Brytbar för test: säger om läsaren blivit anmäld på native-sidan. */
  protected available(): boolean {
    return Capacitor.isPluginAvailable(READER);
  }

  /** Brytbar för test: läsaren finns bara i appen. */
  protected reader(): ReaderPlugin {
    return Reader;
  }
}
