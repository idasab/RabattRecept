import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { AppComponent } from './app.component';
import { GeocodingService } from './core/geocoding.service';
import { LocationError, LocationService } from './core/location.service';
import { Chain, Coordinates, Offer, Place } from './core/offers.models';
import { OffersService } from './core/offers.service';

const PLACE: Place = { name: 'Testköping', latitude: 59, longitude: 18 };

function offer(
  id: string,
  chainId: string,
  chainName: string,
  heading = `Vara ${id}`,
  description = ''
): Offer {
  return {
    id,
    chainId,
    chainName,
    heading,
    description,
    price: 10,
    prePrice: null,
    currency: 'SEK',
    discount: null,
    image: null,
    validUntil: '2099-01-01T00:00:00+0000',
  };
}

const CHAINS: Chain[] = [
    {
      id: 'willys',
      name: 'Willys',
      brand: 'Willys',
      color: '#e60219',
      logo: null,
      distanceKm: 0.4,
    },
    {
      id: 'coop',
      name: 'Coop',
      brand: 'Coop',
      color: '#005537',
      logo: null,
      distanceKm: 1.2,
    },
];

const OFFERS: Offer[] = [
  offer('1', 'willys', 'Willys', 'Kycklinglårfilé', 'Kronfågel. Ursprung Sverige.'),
  offer('2', 'coop', 'Coop', 'Fläskytterfilé', 'Ursprung Tyskland.'),
];

class StubLocationService {
  result: Coordinates | LocationError = { latitude: 59, longitude: 18 };

  current(): Promise<Coordinates> {
    if (this.result instanceof LocationError) {
      return Promise.reject(this.result);
    }
    return Promise.resolve(this.result);
  }
}

class StubGeocodingService {
  /** Vilken ort positionen översätts till. Byts i testet när man "flyttat". */
  described: Place = PLACE;

  describe(): Observable<Place> {
    return of(this.described);
  }
  search(): Observable<Place[]> {
    return of([]);
  }
}

class StubOffersService {
  /** Räknar hur många gånger den tunga hämtningen faktiskt gjordes. */
  offerFetches = 0;

  /** Rean testet ska få. Byts ut när ett test behöver andra varor. */
  list: readonly Offer[] = OFFERS;

  chains(): Observable<Chain[]> {
    return of(CHAINS);
  }

  offers(): Observable<Offer[]> {
    this.offerFetches += 1;
    return of([...this.list]);
  }
}

describe('AppComponent', () => {
  let fixture: ComponentFixture<AppComponent>;
  let location: StubLocationService;
  let geocoding: StubGeocodingService;

  const VALD: Place = { name: 'Valköping', latitude: 58, longitude: 16 };
  const FLYTTAD: Place = { name: 'Flyttköping', latitude: 60, longitude: 17 };

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function element<T extends HTMLElement>(selector: string): T | null {
    return (fixture.nativeElement as HTMLElement).querySelector<T>(selector);
  }

  function stars(): HTMLButtonElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        'app-chain-filter .star'
      )
    );
  }

  function chainNames(): string[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('app-chain-filter .chain .name')
    ).map((element) => element.textContent?.trim() ?? '');
  }

  function restart(): Promise<void> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        { provide: LocationService, useClass: StubLocationService },
        { provide: GeocodingService, useClass: StubGeocodingService },
        { provide: OffersService, useClass: StubOffersService },
      ],
    });
    return create();
  }

  /**
   * Ett finger som tar i vid `fran` och drar till `till`, utan att släppa.
   * Nedåt är växande y, precis som på en skärm.
   */
  function drag(fran: number, till: number): void {
    const app = fixture.componentInstance;

    app.onTouchStart({ touches: [{ clientY: fran }] } as unknown as TouchEvent);
    app.onTouchMove({ touches: [{ clientY: till }], cancelable: false } as unknown as TouchEvent);
    fixture.detectChanges();
  }

  /** Fäller ut plats och avstånd, som ligger hopfällda när platsen är satt. */
  function openPlace(): void {
    element<HTMLButtonElement>('.place-toggle')?.click();
    fixture.detectChanges();
  }

  function checkboxes(): HTMLInputElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>(
        'app-chain-filter input[type="checkbox"]'
      )
    );
  }

  beforeEach(() => {
    localStorage.clear();

    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        { provide: LocationService, useClass: StubLocationService },
        { provide: GeocodingService, useClass: StubGeocodingService },
        { provide: OffersService, useClass: StubOffersService },
      ],
    });

    location = TestBed.inject(LocationService) as unknown as StubLocationService;
    geocoding = TestBed.inject(GeocodingService) as unknown as StubGeocodingService;
  });

  afterEach(() => {
    localStorage.clear();
    // Rabattsidan lägger '#rabatter' på adressen. Utan städning ärver nästa
    // test den vyn och startar på fel sida.
    history.replaceState(null, '', window.location.pathname + window.location.search);
  });

  it('visar platsen med kedjorna listade men ingen ikryssad', async () => {
    await create();

    expect(text()).toContain('Testköping');
    expect(checkboxes().length).toBe(2);
    // Utan favoriter gissar appen inte, den väntar på ett kryss.
    expect(checkboxes().some((box) => box.checked)).toBeFalse();
    expect(fixture.componentInstance.selectedOffers().length).toBe(0);
  });

  it('hämtar inga erbjudanden förrän något är ikryssat', async () => {
    await create();

    // Kedjelistan kommer från butikerna och är billig. Erbjudandena är den
    // tunga hämtningen och ska vänta.
    const offers = TestBed.inject(OffersService) as unknown as StubOffersService;
    expect(offers.offerFetches).toBe(0);

    // Och utan erbjudanden finns inga råvaror att länka till.
    expect(fixture.componentInstance.recipeSiteLinks().length).toBe(0);
  });

  it('hämtar erbjudandena vid första krysset, men inte vid nästa', async () => {
    await create();
    const offers = TestBed.inject(OffersService) as unknown as StubOffersService;

    checkboxes()[0].click();
    await fixture.whenStable();
    expect(offers.offerFetches).toBe(1);

    checkboxes()[1].click();
    await fixture.whenStable();
    // Samma plats och radie: erbjudandena finns redan.
    expect(offers.offerFetches).toBe(1);
  });

  it('tar med kedjans erbjudanden när kryssrutan bockas i', async () => {
    await create();

    checkboxes()[0].click();
    await fixture.whenStable();
    fixture.detectChanges();

    const valda = fixture.componentInstance.selectedOffers();
    expect(valda.length).toBe(1);
    expect(valda[0].chainName).toBe('Willys');
  });

  it('kommer ihåg urvalet till nästa besök när inga favoriter finns', async () => {
    await create();
    checkboxes()[0].click();

    await restart();

    expect(checkboxes().map((box) => box.checked)).toEqual([true, false]);
  });

  it('samlar de ikryssade överst, så att listan kan hållas kort', async () => {
    await create();
    expect(chainNames()).toEqual(['Willys', 'Coop']);

    // Kryssa i Coop, som ligger längst bort.
    checkboxes()[1].click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(chainNames()).toEqual(['Coop', 'Willys']);
  });

  it('lyfter favoriten överst och kryssar i den', async () => {
    await create();
    expect(chainNames()).toEqual(['Willys', 'Coop']);

    // Stjärnmärk Coop, som ligger sist.
    stars()[1].click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(chainNames()).toEqual(['Coop', 'Willys']);
    expect(fixture.componentInstance.favorites().has('coop')).toBeTrue();
    expect(fixture.componentInstance.selected().has('coop')).toBeTrue();
  });

  it('kryssar i exakt favoriterna vid start, inga andra', async () => {
    await create();
    // Inget är ikryssat från början; Coop blir favorit och därmed ikryssad.
    expect(fixture.componentInstance.selected().size).toBe(0);
    stars()[1].click();

    await restart();

    expect(chainNames()).toEqual(['Coop', 'Willys']);
    expect(checkboxes().map((box) => box.checked)).toEqual([true, false]);
    expect(fixture.componentInstance.selectedOffers().map((offer) => offer.chainName)).toEqual(['Coop']);
  });

  it('behåller favoriten men inte ett tillfälligt kryss över en omstart', async () => {
    await create();
    stars()[1].click();
    await restart();
    expect(checkboxes().map((box) => box.checked)).toEqual([true, false]);

    // Willys kryssas i utöver favoriten, alltså bara för det här besöket.
    checkboxes()[1].click();
    await fixture.whenStable();
    expect(fixture.componentInstance.selected().size).toBe(2);

    await restart();

    expect(checkboxes().map((box) => box.checked)).toEqual([true, false]);
  });

  it('tar bort favoritmärkningen när stjärnan trycks igen', async () => {
    await create();
    stars()[1].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.favorites().has('coop')).toBeTrue();

    // Stjärnan sitter nu på Coop, som lyfts till toppen av sitt kryss.
    stars()[0].click();
    fixture.detectChanges();

    expect(fixture.componentInstance.favorites().size).toBe(0);
    // Att ta bort stjärnan kryssar inte ur kedjan, så den ligger kvar överst.
    expect(fixture.componentInstance.selected().has('coop')).toBeTrue();
    expect(chainNames()).toEqual(['Coop', 'Willys']);
  });

  it('utesluter varor man valt bort ur underlaget för recepten', async () => {
    await create();
    fixture.componentInstance.toggleChain('willys');
    fixture.componentInstance.toggleChain('coop');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedOffers().length).toBe(2);

    fixture.componentInstance.excludeFood('fläsk');
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedOffers().map((entry) => entry.heading)).toEqual([
      'Kycklinglårfilé',
    ]);
  });

  it('kommer ihåg de uteslutna varorna till nästa besök', async () => {
    await create();
    fixture.componentInstance.toggleChain('willys');
    fixture.componentInstance.toggleChain('coop');
    await fixture.whenStable();
    fixture.componentInstance.excludeFood('Fläsk');

    await restart();

    expect(fixture.componentInstance.excludedFoods()).toEqual(['Fläsk']);
    await fixture.whenStable();
    expect(fixture.componentInstance.selectedOffers().length).toBe(1);
  });

  it('tar tillbaka varan när uteslutningen ångras', async () => {
    await create();
    fixture.componentInstance.toggleChain('willys');
    fixture.componentInstance.toggleChain('coop');
    await fixture.whenStable();
    fixture.componentInstance.excludeFood('fläsk');
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedOffers().length).toBe(1);

    fixture.componentInstance.allowFood('FLÄSK');
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedOffers().length).toBe(2);
  });

  it('öppnar och stänger inställningsmenyn från kugghjulet', async () => {
    await create();
    expect(fixture.componentInstance.settingsOpen()).toBeFalse();
    expect(element('app-settings-menu .panel')).toBeNull();

    element<HTMLButtonElement>('.icon.settings')?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.settingsOpen()).toBeTrue();
    expect(element('app-settings-menu .panel')).not.toBeNull();

    element<HTMLButtonElement>('app-settings-menu .close')?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.settingsOpen()).toBeFalse();
  });

  it('lämnar fokus på kugghjulet när menyn stängs', async () => {
    await create();
    const gear = element<HTMLButtonElement>('.icon.settings');

    gear?.click();
    fixture.detectChanges();
    fixture.componentInstance.closeSettings();

    expect(document.activeElement).toBe(gear);
  });

  it('säger i klartext vad omladdningen gör, och för vilken ort', async () => {
    await create();

    // Platsen kom från positionen, så knappen hämtar om den också.
    expect(element('.icon.reload')?.getAttribute('aria-label')).toBe(
      'Uppdatera plats och rea, nu Testköping'
    );

    // Har man valt ort själv står den kvar, och texten säger det.
    fixture.componentInstance.choosePlace(VALD);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element('.icon.reload')?.getAttribute('aria-label')).toBe(
      'Hämta rean på nytt för Valköping'
    );
  });

  it('har pennan i knappgruppen, till vänster om ladda om', async () => {
    await create();
    const knappar = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.actions button')
    );

    expect(knappar[0].classList).toContain('edit');
    expect(knappar[1].classList).toContain('reload');
    expect(knappar[2].classList).toContain('settings');
  });

  it('visar pennan vid ortnamnet och säger vilken ort den ändrar', async () => {
    await create();
    const penna = element<HTMLButtonElement>('.edit');

    expect(penna).not.toBeNull();
    expect(penna?.getAttribute('aria-label')).toBe('Ändra ort, nu Testköping');
  });

  it('har inga tooltips, för de syns inte på en pekskärm', async () => {
    await create();

    // title-attributet kräver muspekare. I en app på telefonen finns ingen,
    // och texten blir då osynlig i stället för hjälpsam.
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('[title]').length).toBe(0);
  });

  it('hämtar platsen på nytt när man laddar om en hämtad plats', async () => {
    await create();
    expect(text()).toContain('Testköping');

    // Man har rört sig sedan sist; omladdningen ska följa med.
    geocoding.described = FLYTTAD;
    fixture.componentInstance.refresh();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text()).toContain('Flyttköping');
  });

  it('låter en ort man valt själv stå kvar vid omladdning', async () => {
    await create();
    fixture.componentInstance.choosePlace(VALD);
    await fixture.whenStable();
    fixture.detectChanges();

    // Positionen skulle ge en annan ort, men det egna valet väger tyngre —
    // annars finge man välja om efter varje omladdning.
    geocoding.described = FLYTTAD;
    fixture.componentInstance.refresh();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text()).toContain('Valköping');
  });

  it('kommer ihåg att orten var vald över en omstart', async () => {
    await create();
    fixture.componentInstance.choosePlace(VALD);
    await fixture.whenStable();

    await restart();
    const efter = TestBed.inject(GeocodingService) as unknown as StubGeocodingService;
    efter.described = FLYTTAD;

    fixture.componentInstance.refresh();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text()).toContain('Valköping');
  });

  it('behåller platsen när positionen inte går att få vid omladdning', async () => {
    await create();
    location.result = new LocationError('denied', 'Nekad.');

    fixture.componentInstance.refresh();
    await fixture.whenStable();
    fixture.detectChanges();

    // Vid start är ett felmeddelande rätt, för då finns inget annat. Här
    // finns rean vi redan visar, och den är bättre än en tom sida.
    expect(text()).toContain('Testköping');
    expect(fixture.componentInstance.error()).toBeNull();
  });

  it('fäller ut platsraden och sätter markören i sökfältet från pennan', async () => {
    await create();
    // Raden fälls ihop av sig själv när platsen väl är hämtad.
    expect(fixture.componentInstance.placeOpen()).toBeFalse();
    expect(element('app-place-search input')).toBeNull();

    element<HTMLButtonElement>('.edit')?.click();
    fixture.detectChanges();
    // Fältet finns först efter ritningen, så fokus sätts i nästa tick.
    await new Promise((resolve) => setTimeout(resolve));

    expect(fixture.componentInstance.placeOpen()).toBeTrue();
    expect(document.activeElement).toBe(element('app-place-search input'));
  });

  it('uppdaterar när man drar nedåt från toppen och släpper', async () => {
    await create();
    const omladdning = spyOn(fixture.componentInstance, 'refresh');

    // 170 px finger blir 85 px band, över tröskeln på 80.
    drag(40, 210);
    expect(element('.pull')).not.toBeNull();
    expect(element('.pull-mark.ready')).not.toBeNull();

    fixture.componentInstance.onTouchEnd();
    fixture.detectChanges();

    expect(omladdning).toHaveBeenCalled();
    expect(element('.pull')).toBeNull();
  });

  it('uppdaterar inte när dragningen är för kort', async () => {
    await create();
    const omladdning = spyOn(fixture.componentInstance, 'refresh');

    drag(40, 120);
    // Bandet syns, men märket är inte tänt, så släppet gör ingenting.
    expect(element('.pull')).not.toBeNull();
    expect(element('.pull-mark.ready')).toBeNull();

    fixture.componentInstance.onTouchEnd();

    expect(omladdning).not.toHaveBeenCalled();
  });

  it('tar inte en svepning uppåt för en dragning', async () => {
    await create();
    const omladdning = spyOn(fixture.componentInstance, 'refresh');

    // Uppåt är rullning. Lägger man omladdningen där tar man bort rullningen.
    drag(210, 40);
    fixture.componentInstance.onTouchEnd();

    expect(element('.pull')).toBeNull();
    expect(omladdning).not.toHaveBeenCalled();
  });

  it('drar inte igång omladdningen en bit ned på sidan', async () => {
    await create();
    const omladdning = spyOn(fixture.componentInstance, 'refresh');
    spyOn(
      fixture.componentInstance as unknown as { scrollTop(): number },
      'scrollTop'
    ).and.returnValue(300);

    drag(40, 210);
    fixture.componentInstance.onTouchEnd();

    expect(element('.pull')).toBeNull();
    expect(omladdning).not.toHaveBeenCalled();
  });

  it('markerar kugghjulet med en prick när något är påslaget', async () => {
    await create();
    expect(element('.badge')).toBeNull();

    fixture.componentInstance.excludeFood('fläsk');
    fixture.detectChanges();

    // En prick, ingen siffra: antalet står i den upplästa etiketten.
    expect(element('.badge')).not.toBeNull();
    expect(element('.badge')?.textContent?.trim()).toBe('');
  });

  it('tar bort pricken när inställningarna nollställs', async () => {
    await create();
    fixture.componentInstance.excludeFood('fläsk');
    fixture.detectChanges();
    expect(element('.badge')).not.toBeNull();

    fixture.componentInstance.allowFood('fläsk');
    fixture.detectChanges();

    expect(element('.badge')).toBeNull();
  });

  it('säger i klartext hur många inställningar som är aktiva', async () => {
    await create();
    const gear = () => element<HTMLButtonElement>('.icon.settings');
    expect(gear()?.getAttribute('aria-label')).toBe('Inställningar');

    fixture.componentInstance.excludeFood('fläsk');
    fixture.detectChanges();
    expect(gear()?.getAttribute('aria-label')).toBe('Inställningar, 1 aktiv');

    fixture.componentInstance.chooseSwedishMeat(true);
    fixture.detectChanges();
    expect(gear()?.getAttribute('aria-label')).toBe('Inställningar, 2 aktiva');
  });

  it('kräver svenskmärkning av kött när filtret är på', async () => {
    await create();
    fixture.componentInstance.toggleChain('willys');
    fixture.componentInstance.toggleChain('coop');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedOffers().length).toBe(2);

    fixture.componentInstance.chooseSwedishMeat(true);
    fixture.detectChanges();

    // Kycklingen är märkt svensk; fläsket kommer från Tyskland.
    expect(fixture.componentInstance.selectedOffers().map((entry) => entry.heading)).toEqual([
      'Kycklinglårfilé',
    ]);
  });

  it('kommer ihåg köttfiltret till nästa besök', async () => {
    await create();
    fixture.componentInstance.toggleChain('willys');
    fixture.componentInstance.toggleChain('coop');
    await fixture.whenStable();
    fixture.componentInstance.chooseSwedishMeat(true);

    await restart();

    expect(fixture.componentInstance.onlySwedishMeat()).toBeTrue();
    await fixture.whenStable();
    expect(fixture.componentInstance.selectedOffers().length).toBe(1);
  });

  it('hämtar om först när avståndsreglaget släpps', async () => {
    await create();
    expect(fixture.componentInstance.radiusKm()).toBe(5);

    // Under dragningen ändras bara det som visas.
    fixture.componentInstance.dragRadius('3');
    fixture.detectChanges();
    expect(fixture.componentInstance.shownRadiusKm()).toBe(25);
    expect(fixture.componentInstance.radiusKm()).toBe(5);

    fixture.componentInstance.commitRadius();

    expect(fixture.componentInstance.radiusKm()).toBe(25);
  });

  it('visar reglagets läge som avstånd, inte som index', async () => {
    await create();
    openPlace();
    const slider = element<HTMLInputElement>('#app-radius');

    expect(slider?.value).toBe('1');
    expect(slider?.getAttribute('aria-valuetext')).toBe('5 kilometer från platsen');
    expect(element('.radius-head output')?.textContent?.trim()).toBe('5 km');
  });

  it('har en platsknapp bredvid sökfältet som hämtar positionen', async () => {
    location.result = { latitude: 59, longitude: 18 };
    await create();
    openPlace();

    const button = element<HTMLButtonElement>('.place-row .locate');
    expect(button?.textContent?.trim()).toContain('Min plats');

    // Knappen låses medan hämtningen pågår, så den inte trycks två gånger.
    fixture.componentInstance.loading.set(true);
    fixture.detectChanges();
    expect(element<HTMLButtonElement>('.place-row .locate')?.disabled).toBeTrue();
  });

  it('fäller ihop platsvalet när platsen är satt, och visar radien i raden', async () => {
    await create();

    // Något man ställer in sällan ska inte ta plats varje gång.
    expect(element('#app-place-body')).toBeNull();
    expect(element('.place-label')?.textContent?.trim()).toBe('Inom 5 km');

    openPlace();
    expect(element('#app-place-body')).not.toBeNull();
  });

  it('har platsvalet framme när platsen inte gick att hämta', async () => {
    location.result = new LocationError('denied', 'Nekad.');

    await create();

    // Sökfältet är det enda som återstår, så det får inte ligga hopfällt.
    expect(element('#app-place-body')).not.toBeNull();
    expect(element('.place-label')?.textContent?.trim()).toBe('Välj plats');
  });

  it('erbjuder ortssökning när platsen nekas', async () => {
    location.result = new LocationError('denied', 'Appen fick inte tillgång till din plats.');

    await create();

    expect(text()).toContain('Appen fick inte tillgång till din plats.');
    expect(fixture.componentInstance.canSearchInstead()).toBeTrue();
  });

  it('visar vägen till rabatterna först när något är ikryssat', async () => {
    await create();
    expect(element('.discounts')).toBeNull();

    checkboxes()[0].click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element('.discounts')?.textContent).toContain('Visa rabatter');
  });

  it('byter till rabattsidan och grupperar dem på kedja', async () => {
    await create();
    checkboxes()[0].click();
    checkboxes()[1].click();
    await fixture.whenStable();
    fixture.detectChanges();

    element<HTMLButtonElement>('.discounts')?.click();
    fixture.detectChanges();

    // Recepten är borta, rabatterna framme — det är en sida, inte ett utfäll.
    expect(element('app-chain-filter')).toBeNull();
    expect(
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll(
          'app-discount-page .toggle .name'
        )
      ).map((heading) => heading.textContent?.trim())
    ).toEqual(['Willys', 'Coop']);
  });

  it('lägger rabattsidan i historiken, så att bakåt tar en till recepten', async () => {
    await create();
    checkboxes()[0].click();
    await fixture.whenStable();
    fixture.detectChanges();

    element<HTMLButtonElement>('.discounts')?.click();
    expect(window.location.hash).toBe('#rabatter');

    // Bakåtgesten på telefonen ger popstate, precis som knappen i sidan.
    history.replaceState(null, '', window.location.pathname + window.location.search);
    fixture.componentInstance.syncView();
    fixture.detectChanges();

    expect(fixture.componentInstance.view()).toBe('recept');
    expect(element('app-chain-filter')).not.toBeNull();
  });

  it('tar bara med ikryssade kedjor bland rabatterna', async () => {
    await create();
    checkboxes()[1].click();
    await fixture.whenStable();
    fixture.detectChanges();

    const grupper = fixture.componentInstance.offerGroups();
    expect(grupper.map((group) => group.chain.name)).toEqual(['Coop']);
    expect(grupper[0].offers.length).toBe(1);
  });

  it('kommer ihåg vilka varugrupper som gömts, till nästa besök', async () => {
    await create();
    checkboxes()[0].click();
    await fixture.whenStable();
    fixture.detectChanges();

    element<HTMLButtonElement>('.discounts')?.click();
    fixture.detectChanges();

    // Willys enda erbjudande är kycklinglårfilé, alltså avdelningen fågel.
    const fågel = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        'app-discount-page .category-toggle'
      )
    ).find((tab) => tab.textContent?.includes('Kyckling'));
    expect(fågel?.getAttribute('aria-expanded')).toBe('true');

    fågel?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.hiddenCategories().has('Kyckling & fågel')).toBeTrue();

    // En avdelning man valt bort ska inte behöva väljas bort igen varje gång.
    await restart();
    expect(fixture.componentInstance.hiddenCategories().has('Kyckling & fågel')).toBeTrue();
  });

  it('sållar rabattsidan till huvudråvaror, men bara rabattsidan', async () => {
    const offers = TestBed.inject(OffersService) as unknown as StubOffersService;
    offers.list = [
      offer('1', 'willys', 'Willys', 'Kycklinglårfilé', 'Kronfågel. Ursprung Sverige.'),
      offer('2', 'willys', 'Willys', 'Kaffe Zoégas', 'Mellanrost.'),
    ];

    await create();
    checkboxes()[0].click();
    await fixture.whenStable();
    fixture.detectChanges();

    const app = fixture.componentInstance;
    expect(app.offerGroups()[0].offers.length).toBe(2);

    app.toggleMainIngredients();
    fixture.detectChanges();

    // Kaffet faller bort ur rabattsidan — det är inget man bygger en måltid
    // kring, och det är samma gräns som råvarulistan drar.
    expect(app.offerGroups()[0].offers.map((entry) => entry.heading)).toEqual([
      'Kycklinglårfilé',
    ]);

    // Men filtret är en lins på en sida, inte ett urval i appen: knappen
    // "Visa rabatter" räknar fortfarande hela rean.
    expect(app.selectedOffers().length).toBe(2);
    expect(app.recipeSiteLinks().map((row) => row.ingredient)).toEqual(['Kyckling']);
  });

  it('kommer ihåg filtret till nästa besök', async () => {
    await create();
    fixture.componentInstance.toggleMainIngredients();

    await restart();
    expect(fixture.componentInstance.onlyMainIngredients()).toBeTrue();
  });
});
