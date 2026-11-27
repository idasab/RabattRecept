import { Injectable } from '@angular/core';
import { AppLauncher } from '@capacitor/app-launcher';
import { Capacitor } from '@capacitor/core';
import { InAppBrowser } from '@capgo/inappbrowser';
import type { OpenWebViewOptions } from '@capgo/inappbrowser';

/**
 * Listens färg, samma gräddvita och mörkbruna som appens egen. Tonerna står
 * som hexkoder och inte som --bg och --text, för listen ritas av iOS och inte
 * av webbvyn: den ser inga CSS-variabler. Ändras paletten i styles.css ska de
 * två följas åt.
 */
const TOOLBAR_COLOR = '#fff6ec';
const TOOLBAR_TEXT_COLOR = '#3b2418';

/**
 * Den del av läsarens API som appen använder. Egen i stället för hela
 * InAppBrowserPlugin — plugin-gränssnittet har trettio metoder för cookies,
 * skärmbilder och proxyregler som inte hör hit, och ett smalt gränssnitt går
 * att ersätta med en attrapp i testerna utan att de trettio skrivs av.
 */
export interface Reader {
  openWebView(options: OpenWebViewOptions): Promise<{ id: string }>;
  close(): Promise<unknown>;
  addListener(event: 'urlChangeEvent', listener: (state: { url: string }) => void): Promise<unknown>;
  addListener(event: 'buttonNearDoneClick', listener: () => void): Promise<unknown>;
}

/**
 * Den del av systemets API som appen använder för att lämna ifrån sig en
 * länk. Samma skäl som till Reader: ett smalt gränssnitt går att byta ut i
 * testerna.
 */
export interface Launcher {
  openUrl(options: { url: string }): Promise<{ completed: boolean }>;
}

/**
 * Var en receptlänk öppnas.
 *
 * I appen öppnas den i en egen läsare ovanpå råvarulistan. Det normala är att
 * pröva två eller tre sajter innan man hittar ett recept man vill laga, och
 * med en länk som lämnar appen kostar varje sådant försök en resa ut till
 * Safari och tillbaka igen. Läsaren har en pil som stänger den, och då står
 * man i listan med de andra länkarna kvar.
 *
 * Jordgloben till höger i listen lämnar över sidan till Safari. Den behövs
 * för det läsaren inte är byggd för: spara sidan, dela den, eller logga in
 * hos sajten med lösenordet som ligger i Safari och inte här.
 *
 * På webben öppnas länken i en ny flik som förut. En webbsida kan inte visa
 * en annan sajt inuti sig — receptsajterna förbjuder det med X-Frame-Options
 * och frame-ancestors — och fliken man stänger för att komma tillbaka är
 * webbläsarens egen version av samma sak.
 */
@Injectable({ providedIn: 'root' })
export class BrowserService {
  /**
   * Adressen läsaren står på just nu. Jordgloben ska lämna över sidan man
   * läser, inte den man gick in på: har man klickat sig vidare från
   * råvarusidan till ett recept är det receptet man vill ha i Safari.
   */
  private shown = '';

  /** Sant när lyssnarna är satta. De sätts en gång och lever med appen. */
  private listening = false;

  /** Sant när länkar öppnas i appens läsare i stället för i en ny flik. */
  inApp(): boolean {
    return this.native();
  }

  /** Öppnar länken där den hör hemma. Titeln står i läsarens list. */
  async open(url: string, title: string): Promise<void> {
    if (!this.inApp()) {
      await this.openOutside(url);
      return;
    }

    this.shown = url;
    await this.listen();

    await this.reader().openWebView({
      url,
      title,
      // Pil i stället för kryss. Knappen för en tillbaka till råvarulistan,
      // och det är en bakåtgång och inte ett avbrott.
      showArrow: true,
      toolbarColor: TOOLBAR_COLOR,
      toolbarTextColor: TOOLBAR_TEXT_COLOR,
      // Jordgloben, längst till höger och mitt emot pilen: den läggs till
      // bland de högra knapparna när vyn visas, oavsett var stängknappen
      // sitter. Den ritas av systemet: på iOS ur SF
      // Symbols, på Android ur en egen fil. Projektet bygger bara iOS, men
      // båda grenarna krävs av plugin-gränssnittet och ikonen ligger därför
      // i assets så att raden är sann den dag Android läggs till.
      buttonNearDone: {
        ios: { iconType: 'sf-symbol', icon: 'globe' },
        android: { iconType: 'asset', icon: 'public/assets/icons/globe.svg', width: 24, height: 24 },
      },
      // Receptsajternas egna länkar med target="_blank" stannar i läsaren.
      // Utan den öppnas de i fönster ovanpå läsaren, och då stänger pilen
      // fönstret i stället för att ta en tillbaka till listan.
      openBlankTargetInWebView: true,
    });
  }

  /**
   * Lyssnarna sätts första gången en länk öppnas, inte vid varje öppning:
   * de hör till läsaren och inte till sidan som visas i den, och en ny
   * uppsättning per länk hade lämnat de gamla kvar.
   */
  private async listen(): Promise<void> {
    if (this.listening) {
      return;
    }
    this.listening = true;

    const reader = this.reader();
    await reader.addListener('urlChangeEvent', (state) => {
      if (state.url) {
        this.shown = state.url;
      }
    });
    await reader.addListener('buttonNearDoneClick', () => void this.handOver());
  }

  /**
   * Jordgloben: sidan flyttas över till systemets webbläsare, och läsaren
   * stängs. Att lämna den öppen bakom Safari vore att komma tillbaka till en
   * sida man redan gått vidare från.
   */
  private async handOver(): Promise<void> {
    const url = this.shown;
    await this.reader().close();
    await this.openOutside(url);
  }

  /**
   * Ut ur appen.
   *
   * I appen går länken till Safari genom systemet och inte genom
   * window.open. WKWebView släpper bara igenom nya fönster som ett finger
   * öppnat, och jordgloben trycks i läsarens list — inte i appens webbvy.
   * Fönstret hade därför tyst uteblivit, och jordgloben bara stängt läsaren.
   *
   * På webben är det en ny flik som förut, och noopener krävs för att
   * målsidan inte ska nå window.opener.
   */
  private async openOutside(url: string): Promise<void> {
    if (this.native()) {
      await this.system().openUrl({ url });
      return;
    }

    window.open(url, '_blank', 'noopener');
  }

  /** Brytbar för test: Karma kör i en webbläsare och aldrig som app. */
  protected native(): boolean {
    return Capacitor.isNativePlatform();
  }

  /** Brytbar för test: läsaren finns bara i appen. */
  protected reader(): Reader {
    return InAppBrowser;
  }

  /** Brytbar för test: systemet finns bara i appen. */
  protected system(): Launcher {
    return AppLauncher;
  }
}
