import { ComponentFixture, TestBed } from '@angular/core/testing';
import { IngredientLinksComponent } from './ingredient-links.component';
import { BrowserService } from '../core/browser.service';
import { IngredientLinks } from '../core/recipe-sites';

const LINKS: IngredientLinks[] = [
  {
    ingredient: 'Lax',
    links: [
      { site: 'Arla', url: 'https://www.arla.se/recept/samling/lax/' },
      { site: 'Coop', url: 'https://www.coop.se/recept/lax/' },
      { site: 'ICA', url: 'https://www.ica.se/recept/lax/' },
      { site: 'Köket.se', url: 'https://www.koket.se/mat/ingredienser/fisk/lax' },
      { site: 'Recept.se', url: 'https://recept.se/kategori/lax' },
      { site: 'Tasteline', url: 'https://www.tasteline.com/ingrediens/lax/' },
    ],
  },
  {
    ingredient: 'Sej',
    links: [{ site: 'ICA', url: 'https://www.ica.se/recept/sej/' }],
  },
];

/**
 * Läsartjänsten, utbytt mot en som bara minns vad den ombetts öppna. Den
 * säger också vilken plattform vi låtsas vara på, för det är det som avgör
 * om pillret är en länk eller en knapp till appens läsare.
 */
class FakeBrowser extends BrowserService {
  readonly opened: { url: string; title: string }[] = [];

  constructor(private readonly asApp: boolean) {
    super();
  }

  override inApp(): boolean {
    return this.asApp;
  }

  override open(url: string, title: string): Promise<void> {
    this.opened.push({ url, title });
    return Promise.resolve();
  }
}

describe('IngredientLinksComponent', () => {
  let fixture: ComponentFixture<IngredientLinksComponent>;
  let browser: FakeBrowser;

  function rows(): HTMLElement[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('li'));
  }

  function anchorsIn(row: HTMLElement): HTMLAnchorElement[] {
    return Array.from(row.querySelectorAll<HTMLAnchorElement>('a.chip'));
  }

  beforeEach(() => {
    browser = new FakeBrowser(false);
    TestBed.configureTestingModule({
      imports: [IngredientLinksComponent],
      providers: [{ provide: BrowserService, useValue: browser }],
    });
    fixture = TestBed.createComponent(IngredientLinksComponent);
    fixture.componentInstance.links = LINKS;
    fixture.detectChanges();
  });

  it('visar en rad per råvara, i den ordning de kom', () => {
    expect(rows().map((row) => row.querySelector('.namn')?.textContent?.trim())).toEqual([
      'Lax',
      'Sej',
    ]);
  });

  it('länkar till varje sajt som har råvaran', () => {
    // Samma råvara åt sex håll: det är råvaran som bestämmer, inte butiken.
    expect(anchorsIn(rows()[0]).map((a) => a.getAttribute('href'))).toEqual([
      'https://www.arla.se/recept/samling/lax/',
      'https://www.coop.se/recept/lax/',
      'https://www.ica.se/recept/lax/',
      'https://www.koket.se/mat/ingredienser/fisk/lax',
      'https://recept.se/kategori/lax',
      'https://www.tasteline.com/ingrediens/lax/',
    ]);
  });

  it('ger bara en länk när bara en sajt har råvaran', () => {
    const anchors = anchorsIn(rows()[1]);

    expect(anchors.length).toBe(1);
    expect(anchors[0].textContent?.trim()).toBe('ICA');
  });

  it('öppnar i ny flik utan att lämna över fönstret', () => {
    // rel="noopener" krävs för att målsidan inte ska nå window.opener.
    for (const anchor of rows().flatMap(anchorsIn)) {
      expect(anchor.target).toBe('_blank');
      expect(anchor.rel).toContain('noopener');
    }
  });

  it('säger hela meningen för skärmläsare, för länken är bara sajtens namn', () => {
    expect(anchorsIn(rows()[0])[4].getAttribute('aria-label')).toBe(
      'Laxrecept hos Recept.se, öppnas i ny flik'
    );
  });

  it('skriver Köket utan toppdomän i pillret men säger hela namnet', () => {
    // Pillret bär varumärket, och "Köket" säger sig självt — till skillnad
    // från "Recept". Skärmläsaren ska ändå höra vilken sajt det är.
    const koket = anchorsIn(rows()[0])[3];

    expect(koket.textContent?.trim()).toBe('Köket');
    expect(koket.getAttribute('aria-label')).toBe('Laxrecept hos Köket.se, öppnas i ny flik');
  });

  it('ger varje sajt sin egen färgklass', () => {
    // Sex sajter, sex färger. Klassnamnen är korta av nöden: sajtnamnen har
    // både punkt och å i sig.
    expect(anchorsIn(rows()[0]).map((a) => a.className.replace('chip', '').trim())).toEqual([
      'arla',
      'coop',
      'ica',
      'koket',
      'recept',
      'taste',
    ]);
  });

  it('låter webbläsaren sköta klicket när det inte finns någon läsare', () => {
    // På webben är pillret en vanlig länk: ingen kod lägger sig i, och
    // webbläsaren får öppna fliken själv. Klicket skickas inte in i DOM:en
    // här, för då skulle testet öppna en riktig flik.
    const event = new MouseEvent('click', { cancelable: true });

    fixture.componentInstance.open(event, LINKS[0], LINKS[0].links[2]);

    expect(event.defaultPrevented).toBeFalse();
    expect(browser.opened).toEqual([]);
  });

  it('ritar ingenting när det inte finns några länkar', () => {
    fixture.componentInstance.links = [];
    fixture.detectChanges();

    expect(rows()).toEqual([]);
  });
});

describe('IngredientLinksComponent i appen', () => {
  let fixture: ComponentFixture<IngredientLinksComponent>;
  let browser: FakeBrowser;

  function anchors(): HTMLAnchorElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('li a.chip')
    );
  }

  beforeEach(() => {
    browser = new FakeBrowser(true);
    TestBed.configureTestingModule({
      imports: [IngredientLinksComponent],
      providers: [{ provide: BrowserService, useValue: browser }],
    });
    fixture = TestBed.createComponent(IngredientLinksComponent);
    fixture.componentInstance.links = LINKS;
    fixture.detectChanges();
  });

  it('tar över klicket och öppnar länken i appens läsare', () => {
    // Länken får inte också öppnas utanför appen: då hamnar man i Safari
    // med läsaren kvar bakom sig.
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });

    anchors()[2].dispatchEvent(event);

    expect(event.defaultPrevented).toBeTrue();
    expect(browser.opened).toEqual([{ url: 'https://www.ica.se/recept/lax/', title: 'Lax hos ICA' }]);
  });

  it('skriver råvaran och sajten i läsarens list', () => {
    // Man prövar flera sajter efter varandra, och listen ska svara på vilken
    // av dem man står i.
    anchors()[1].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    expect(browser.opened[0].title).toBe('Lax hos Coop');
  });

  it('säger till skärmläsaren att länken öppnas i läsaren och inte i en flik', () => {
    // Det är skillnad på en flik man stänger och en läsare man backar ur.
    expect(anchors()[4].getAttribute('aria-label')).toBe(
      'Laxrecept hos Recept.se, öppnas i appens läsare'
    );
  });
});
