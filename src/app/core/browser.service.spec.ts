import { BrowserService, Launcher, Reader } from './browser.service';
import type { OpenWebViewOptions } from '@capgo/inappbrowser';

const URL = 'https://www.ica.se/recept/lax/';

/** Läsaren, utbytt mot en attrapp som minns vad den blivit ombedd att göra. */
class FakeReader implements Reader {
  readonly opened: OpenWebViewOptions[] = [];
  closed = 0;
  /** Antalet satta lyssnare, för att se att de inte sätts om vid varje länk. */
  listeners = 0;

  private onUrl?: (state: { url: string }) => void;
  private onGlobe?: () => void;

  openWebView(options: OpenWebViewOptions): Promise<{ id: string }> {
    this.opened.push(options);
    return Promise.resolve({ id: 'läsaren' });
  }

  close(): Promise<unknown> {
    this.closed += 1;
    return Promise.resolve(null);
  }

  addListener(event: 'urlChangeEvent', listener: (state: { url: string }) => void): Promise<unknown>;
  addListener(event: 'buttonNearDoneClick', listener: () => void): Promise<unknown>;
  addListener(
    event: 'urlChangeEvent' | 'buttonNearDoneClick',
    listener: ((state: { url: string }) => void) | (() => void)
  ): Promise<unknown> {
    this.listeners += 1;
    if (event === 'urlChangeEvent') {
      this.onUrl = listener;
    } else {
      // Jordglobens lyssnare tar inga argument, men unionen vet inte vilken
      // gren eventet valde.
      this.onGlobe = listener as () => void;
    }
    return Promise.resolve(null);
  }

  /** Som när man klickar sig vidare från råvarusidan till ett recept. */
  navigate(url: string): void {
    this.onUrl?.({ url });
  }

  /** Trycket på jordgloben i listen. */
  tapGlobe(): void {
    this.onGlobe?.();
  }
}

/** Systemet utanför appen, som tar emot det jordgloben lämnar ifrån sig. */
class FakeLauncher implements Launcher {
  readonly launched: string[] = [];

  openUrl(options: { url: string }): Promise<{ completed: boolean }> {
    this.launched.push(options.url);
    return Promise.resolve({ completed: true });
  }
}

/** Tjänsten med plattformen, läsaren och systemet utbytta. */
class TestBrowser extends BrowserService {
  constructor(
    private readonly asApp: boolean,
    private readonly fake: Reader,
    private readonly launcher: Launcher
  ) {
    super();
  }

  protected override native(): boolean {
    return this.asApp;
  }

  protected override reader(): Reader {
    return this.fake;
  }

  protected override system(): Launcher {
    return this.launcher;
  }
}

/** Låter de kedjade löftena i tjänsten gå i mål. */
function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve));
}

describe('BrowserService', () => {
  let reader: FakeReader;
  let system: FakeLauncher;
  let opened: jasmine.Spy;

  beforeEach(() => {
    reader = new FakeReader();
    system = new FakeLauncher();
    opened = spyOn(window, 'open').and.returnValue(null);
  });

  describe('på webben', () => {
    let browser: TestBrowser;

    beforeEach(() => {
      browser = new TestBrowser(false, reader, system);
    });

    it('säger att länkarna inte tas över', () => {
      expect(browser.inApp()).toBeFalse();
    });

    it('öppnar länken i en ny flik, utan att lämna över fönstret', async () => {
      // rel="noopener" på pillret räcker inte här: fliken öppnas av koden.
      await browser.open(URL, 'Lax hos ICA');

      expect(opened).toHaveBeenCalledWith(URL, '_blank', 'noopener');
      expect(reader.opened).toEqual([]);
      expect(system.launched).toEqual([]);
    });
  });

  describe('i appen', () => {
    let browser: TestBrowser;

    beforeEach(() => {
      browser = new TestBrowser(true, reader, system);
    });

    it('säger att länkarna tas över', () => {
      expect(browser.inApp()).toBeTrue();
    });

    it('öppnar länken i läsaren i stället för utanför appen', async () => {
      await browser.open(URL, 'Lax hos ICA');

      expect(opened).not.toHaveBeenCalled();
      expect(reader.opened.length).toBe(1);
      expect(reader.opened[0].url).toBe(URL);
      expect(reader.opened[0].title).toBe('Lax hos ICA');
    });

    it('ger läsaren en pil tillbaka och en jordglob', async () => {
      // Pilen är poängen med läsaren: ett tryck och man står i råvarulistan
      // igen. Jordgloben är vägen ut till Safari för den som vill ha sidan
      // där i stället.
      await browser.open(URL, 'Lax hos ICA');
      const options = reader.opened[0];

      expect(options.showArrow).toBeTrue();
      expect(options.buttonNearDone?.ios).toEqual({ iconType: 'sf-symbol', icon: 'globe' });
    });

    it('håller sajtens egna nya fönster kvar i läsaren', async () => {
      // Annars lägger sig receptsajtens target="_blank" som ett fönster
      // ovanpå läsaren, och pilen stänger fönstret i stället för läsaren.
      await browser.open(URL, 'Lax hos ICA');

      expect(reader.opened[0].openBlankTargetInWebView).toBeTrue();
    });

    it('lämnar över till systemets webbläsare och stänger läsaren på jordgloben', async () => {
      // Genom systemet och inte genom window.open: WKWebView öppnar bara
      // fönster som ett finger öppnat, och fingret var i läsarens list.
      await browser.open(URL, 'Lax hos ICA');

      reader.tapGlobe();
      await flush();

      expect(reader.closed).toBe(1);
      expect(system.launched).toEqual([URL]);
      expect(opened).not.toHaveBeenCalled();
    });

    it('lämnar över sidan man läser, inte den man gick in på', async () => {
      // Har man klickat sig vidare från råvarusidan till ett recept är det
      // receptet man vill ha i Safari.
      const recipe = 'https://www.ica.se/recept/ugnsbakad-lax-523456/';
      await browser.open(URL, 'Lax hos ICA');

      reader.navigate(recipe);
      reader.tapGlobe();
      await flush();

      expect(system.launched).toEqual([recipe]);
    });

    it('sätter lyssnarna en gång, hur många länkar man än öppnar', async () => {
      await browser.open(URL, 'Lax hos ICA');
      await browser.open('https://www.coop.se/recept/lax/', 'Lax hos Coop');

      expect(reader.opened.length).toBe(2);
      expect(reader.listeners).toBe(2);
    });
  });
});
