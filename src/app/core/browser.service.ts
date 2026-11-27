import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Reader, ReaderPlugin } from './reader.plugin';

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
  /** Sant när länkar öppnas i appens läsare i stället för i en ny flik. */
  inApp(): boolean {
    return this.native();
  }

  /** Öppnar länken där den hör hemma. */
  async open(url: string): Promise<void> {
    if (!this.inApp()) {
      // noopener krävs för att målsidan inte ska nå window.opener.
      window.open(url, '_blank', 'noopener');
      return;
    }

    await this.reader().open({
      url,
      background: TOOLBAR_COLOR,
      tint: TOOLBAR_TEXT_COLOR,
      labels: LABELS,
    });
  }

  /** Brytbar för test: Karma kör i en webbläsare och aldrig som app. */
  protected native(): boolean {
    return Capacitor.isNativePlatform();
  }

  /** Brytbar för test: läsaren finns bara i appen. */
  protected reader(): ReaderPlugin {
    return Reader;
  }
}
