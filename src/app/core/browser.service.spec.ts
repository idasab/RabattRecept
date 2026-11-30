import { BrowserService } from './browser.service';
import { ReaderOptions, ReaderPlugin } from './reader.plugin';

const URL = 'https://www.ica.se/recept/lax/';

/** Läsaren, utbytt mot en attrapp som minns vad den blivit ombedd att visa. */
class FakeReader implements ReaderPlugin {
  readonly opened: ReaderOptions[] = [];
  closed = 0;

  open(options: ReaderOptions): Promise<void> {
    this.opened.push(options);
    return Promise.resolve();
  }

  close(): Promise<void> {
    this.closed += 1;
    return Promise.resolve();
  }
}

/** En läsare som finns men vägrar öppna sig. */
class BrokenReader implements ReaderPlugin {
  open(): Promise<void> {
    return Promise.reject(new Error('Läsaren gick sönder.'));
  }

  close(): Promise<void> {
    return Promise.resolve();
  }
}

/** Tjänsten med plattformen och läsaren utbytta. */
class TestBrowser extends BrowserService {
  constructor(
    private readonly asApp: boolean,
    private readonly fake: ReaderPlugin,
    private readonly anmald = true
  ) {
    super();
  }

  protected override native(): boolean {
    return this.asApp;
  }

  protected override available(): boolean {
    return this.anmald;
  }

  protected override reader(): ReaderPlugin {
    return this.fake;
  }
}

describe('BrowserService', () => {
  let reader: FakeReader;
  let opened: jasmine.Spy;

  beforeEach(() => {
    reader = new FakeReader();
    opened = spyOn(window, 'open').and.returnValue(null);
  });

  describe('på webben', () => {
    let browser: TestBrowser;

    beforeEach(() => {
      browser = new TestBrowser(false, reader);
    });

    it('säger att länkarna inte tas över', () => {
      expect(browser.inApp()).toBeFalse();
    });

    it('öppnar länken i en ny flik, utan att lämna över fönstret', async () => {
      // rel="noopener" på pillret räcker inte här: fliken öppnas av koden.
      await browser.open(URL);

      expect(opened).toHaveBeenCalledWith(URL, '_blank', 'noopener');
      expect(reader.opened).toEqual([]);
    });
  });

  describe('i appen, men utan anmäld läsare', () => {
    // Läsaren ligger i app-målet och anmäls för hand i ViewController.swift.
    // Uteblir den anmälan finns inget plugin att anropa, och då ska pillret
    // förbli en vanlig länk i stället för en knapp som inte gör något.
    let browser: TestBrowser;

    beforeEach(() => {
      browser = new TestBrowser(true, reader, false);
    });

    it('säger att länkarna inte tas över', () => {
      expect(browser.inApp()).toBeFalse();
    });

    it('lämnar länken till systemet i stället för till läsaren', async () => {
      await browser.open(URL);

      expect(reader.opened).toEqual([]);
      expect(opened).toHaveBeenCalledWith(URL, '_blank', 'noopener');
    });
  });

  describe('i appen', () => {
    let browser: TestBrowser;

    beforeEach(() => {
      browser = new TestBrowser(true, reader);
    });

    it('säger att länkarna tas över', () => {
      expect(browser.inApp()).toBeTrue();
    });

    it('öppnar länken i läsaren i stället för utanför appen', async () => {
      await browser.open(URL);

      expect(opened).not.toHaveBeenCalled();
      expect(reader.opened.length).toBe(1);
      expect(reader.opened[0].url).toBe(URL);
    });

    it('ger läsaren appens egna färger', async () => {
      // Listen ritas av iOS och ser inga CSS-variabler, så tonerna måste
      // följa med anropet för att den ska höra ihop med resten av appen.
      await browser.open(URL);

      expect(reader.opened[0].background).toBe('#fff6ec');
      expect(reader.opened[0].tint).toBe('#3b2418');
    });

    it('faller tillbaka på en flik när läsaren svarar med ett fel', async () => {
      // Ett tryck som inte leder någonstans är värre än en flik, och felet
      // ska synas i konsolen i stället för att slukas.
      const trasig = new TestBrowser(true, new BrokenReader());
      const logged = spyOn(console, 'error');

      await trasig.open(URL);

      expect(logged).toHaveBeenCalled();
      expect(opened).toHaveBeenCalledWith(URL, '_blank', 'noopener');
    });

    it('namnger alla tre knapparna för skärmläsaren', async () => {
      // Knapparna är ikoner utan text. Utan de här orden är listen tyst.
      await browser.open(URL);
      const labels = reader.opened[0].labels;

      expect(labels.back).toBeTruthy();
      expect(labels.close).toBeTruthy();
      expect(labels.external).toBeTruthy();
    });
  });
});
