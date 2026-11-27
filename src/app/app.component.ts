import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  HostListener,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ChainFilterComponent } from './components/chain-filter.component';
import { DiscountPageComponent } from './components/discount-page.component';
import { IngredientLinksComponent } from './components/ingredient-links.component';
import { SettingsMenuComponent } from './components/settings-menu.component';
import { PlaceSearchComponent } from './components/place-search.component';
import { addExclusion, removeExclusion, withoutExcluded } from './core/food-exclusions';
import { GeocodingService } from './core/geocoding.service';
import { MAX_CANDIDATES, ingredientCandidates } from './core/ingredient-candidates';
import { mainIngredientFor, mainIngredientNames } from './core/main-ingredients';
import { onlySwedishMeat } from './core/origin';
import { LocationError, LocationService } from './core/location.service';
import { byCategory } from './core/offer-categories';
import { filterOffers } from './core/offer-filter';
import { Chain, Offer, OfferGroup, Place } from './core/offers.models';
import { OffersService } from './core/offers.service';
import { IngredientLinks, ingredientLinks } from './core/recipe-sites';

/**
 * Versionen i nycklarna gör att sparat från en äldre datamodell ignoreras.
 * v2 bytte urvalet från "kedjor jag kryssat ur" till "kedjor jag kryssat i",
 * eftersom favoriter innebär att utgångsläget är omarkerat.
 */
const SETTINGS_KEY = 'rabatt-recept.settings.v2';
/** Kedjelistan sparas så att appen har innehåll direkt när den öppnas. */
const CHAINS_KEY = 'rabatt-recept.chains.v1';

/**
 * Adressen rabattsidan lägger på i historiken. En fragmentdel och ingen egen
 * sökväg: GitHub Pages serverar bara index.html, så en riktig sökväg hade gett
 * 404 om man laddade om eller öppnade appen från hemskärmen där den stod.
 */
const DISCOUNTS_HASH = '#rabatter';

/** Avstånden man kan välja mellan, i kilometer. */
const RADII = [2, 5, 10, 25];

/**
 * Hur långt fingret ska dra nedåt från toppen innan omladdningen utlöses.
 *
 * Dragningen räknas halverad (se PULL_RESISTANCE), så det här motsvarar
 * ungefär 160 px faktisk rörelse. Kortare än så och gesten utlöses av en
 * slarvig scroll uppåt när man redan ligger högst upp.
 */
const PULL_THRESHOLD_PX = 80;

/** Bandet följer fingret halvvägs, så att dragningen känns som ett motstånd. */
const PULL_RESISTANCE = 0.5;

interface StoredSettings {
  radiusKm: number;
  /** Kedjorna som är ikryssade. */
  selected: string[];
  /** Kedjorna som stjärnmärkts: alltid överst och alltid ikryssade vid start. */
  favorites: string[];
  /** Matvaror man inte vill ha receptförslag på. */
  excludedFoods: string[];
  /** Kräv svenskmärkning av kött, chark och fågel. */
  onlySwedishMeat: boolean;
  /** Varugrupper man fällt ihop på rabattsidan. */
  hiddenCategories: string[];
  /** Om rabattsidan bara visar huvudråvaror. */
  onlyMainIngredients: boolean;
  place: Place | null;
  /**
   * Sant när platsen är vald för hand. Då står den kvar vid omladdning; kommer
   * den från positionen hämtas den om. Saknas fältet i gammalt sparat läge
   * räknas platsen som hämtad, för det är så de allra flesta fick sin.
   */
  placeChosen: boolean;
}

@Component({
  selector: 'app-root',
  imports: [
    CommonModule,
    ChainFilterComponent,
    DiscountPageComponent,
    IngredientLinksComponent,
    PlaceSearchComponent,
    SettingsMenuComponent,
  ],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
})
export class AppComponent implements OnInit {
  private readonly offers = inject(OffersService);
  private readonly location = inject(LocationService);
  private readonly geocoding = inject(GeocodingService);

  readonly radii = RADII;

  /**
   * Radien man drar fram medan man håller i reglaget, innan den släppts.
   * Null när ingen drar. Hämtningen väntar tills man släpper — annars skulle
   * varje steg på vägen bli ett anrop.
   */
  private readonly dragged = signal<number | null>(null);
  /** Råvarorna appen känner igen, som förslag i uteslutningsfältet. */
  readonly knownFoods = mainIngredientNames();

  readonly place = signal<Place | null>(null);
  /** Om platsen är vald för hand. Styr vad omladdningen gör med den. */
  private readonly placeChosen = signal(false);

  /**
   * Hur långt dragbandet överst är utdraget, i pixlar. Noll när ingen drar.
   *
   * Gesten är att dra nedåt när man redan ligger högst upp — samma grepp som
   * alla andra appar använder. Att dra uppåt går inte att ta: det är rullning,
   * och en sida som slutar rulla när man sveper uppåt är trasig.
   */
  readonly pullDistance = signal(0);

  /** Sant när man dragit tillräckligt långt för att släppet ska uppdatera. */
  readonly pullReady = computed(() => this.pullDistance() >= PULL_THRESHOLD_PX);

  /** Var fingret tog i, eller null när dragningen inte räknas. */
  private pullStartY: number | null = null;
  /** Kedjorna som butikerna gav, i källans ordning. */
  private readonly nearbyChains = signal<readonly Chain[]>([]);
  /**
   * Erbjudandena, hämtade först när en kedja är ikryssad. Nyckeln säger vilken
   * plats och radie de gäller, så att ett nytt kryss inte hämtar om dem.
   */
  private readonly offersHeld = signal<readonly Offer[]>([]);
  private readonly offersKey = signal<string | null>(null);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  /** Sant när felet beror på platsen, då hjälper det att peka på sökfältet. */
  readonly canSearchInstead = signal(false);

  readonly radiusKm = signal(5);
  readonly selected = signal<ReadonlySet<string>>(new Set());
  readonly favorites = signal<ReadonlySet<string>>(new Set());
  readonly excludedFoods = signal<readonly string[]>([]);
  readonly onlySwedishMeat = signal(false);
  readonly settingsOpen = signal(false);
  /**
   * Om platsvalet är utfällt. Plats och avstånd ställer man in sällan, så de
   * ligger hopfällda bakom en rad när det finns en plats att fälla ihop till.
   * Utan plats står de öppna: det är det första man behöver göra.
   */
  readonly placeOpen = signal(true);
  /**
   * Varugrupperna man fällt ihop på rabattsidan. De ligger bland de sparade
   * inställningarna och inte i sidan själv, för att en avdelning är
   * ointressant på ett bestående sätt: den som inte bryr sig om hushållsvaror
   * ska slippa fälla ihop dem varje gång appen öppnas. Av samma skäl gäller
   * de alla kedjor — det är avdelningen man valt bort, inte butikshyllan.
   */
  readonly hiddenCategories = signal<ReadonlySet<string>>(new Set());

  /**
   * Om rabattsidan bara visar huvudråvaror. Sparas av samma skäl som de
   * hopfällda varugrupperna: den som kommit hit för att laga mat vill se
   * samma sak nästa gång och ska slippa trycka på knappen varje besök.
   */
  readonly onlyMainIngredients = signal(false);

  /**
   * Vilken av appens två sidor som visas. Rabattsidan är en egen vy och inte
   * ett utfällt kort, för listan är lång och råvarorna med sina receptlänkar
   * är det man normalt är här för.
   */
  readonly view = signal<'recept' | 'rabatter'>('recept');

  @ViewChild('settingsButton') private settingsButton?: ElementRef<HTMLButtonElement>;
  @ViewChild(PlaceSearchComponent) private placeSearch?: PlaceSearchComponent;

  /** Sant medan rean hämtas. Kedjelistan har sin egen `loading`. */
  readonly offersLoading = signal(false);
  readonly offersError = signal<string | null>(null);

  /** Radien som ska visas: den man drar fram, annars den som gäller. */
  readonly shownRadiusKm = computed(() => this.dragged() ?? this.radiusKm());

  /** Reglagets läge som index i RADII, eftersom stegen inte är jämnt fördelade. */
  readonly radiusIndex = computed(() => RADII.indexOf(this.shownRadiusKm()));

  /** Hur stor del av reglaget som är ifylld, som procent. */
  readonly radiusFill = computed(
    () => `${(this.radiusIndex() / (RADII.length - 1)) * 100}%`
  );

  /**
   * De ikryssade först, favoriterna näst. I övrigt behålls källans ordning,
   * som redan är närmast först — sorteringen är stabil, så oavgjort lämnar
   * raderna i fred.
   *
   * Att samla de ikryssade överst håller listan kort. Annars måste den fällas
   * ut ända ned till den kedja som ligger längst bort av dem man valt, bara
   * för att den inte får ligga dold, och då visas en rad ointressanta kedjor
   * på vägen dit. Priset är att en rad hoppar uppåt när man kryssar i den.
   */
  readonly chains = computed<readonly Chain[]>(() => {
    const selected = this.selected();
    const favorites = this.favorites();

    return [...this.nearbyChains()].sort(
      (a, b) =>
        Number(!selected.has(a.id)) - Number(!selected.has(b.id)) ||
        Number(!favorites.has(a.id)) - Number(!favorites.has(b.id))
    );
  });

  /**
   * Erbjudandena från de ikryssade kedjorna, störst rabatt först, minus det
   * man valt bort. De visas inte längre utan ligger bakom recepten: det är de
   * här varorna som är söktermerna. Störst rabatt först är därför inte pynt
   * utan urvalsordning — det är de varorna det är värt att laga mat av.
   */
  readonly selectedOffers = computed<readonly Offer[]>(() => {
    const fromChains = filterOffers(this.offersHeld(), {
      chainIds: this.selected(),
      query: '',
      sort: 'discount',
    });

    const allowed = withoutExcluded(fromChains, this.excludedFoods());
    return this.onlySwedishMeat() ? onlySwedishMeat(allowed) : allowed;
  });

  /**
   * Rabatterna grupperade på kedja, i samma ordning som kryssrutelistan, och
   * inuti varje kedja indelade i varugrupper. Ikryssade kedjor utan rabatter
   * är med och tomma: att kedjan inte bidrog med något är ett svar, medan en
   * kedja som bara försvann är en gåta.
   *
   * Filtret "Bara huvudråvaror" slår till här och ingen annanstans. Det är en
   * lins på rabattsidan, inte ett urval i appen: råvarulistan och antalet på
   * knappen "Visa rabatter" räknar hela rean oavsett hur filtret står.
   */
  readonly offerGroups = computed<readonly OfferGroup[]>(() => {
    const selected = this.selected();
    const byChain = new Map<string, Offer[]>();

    const shown = this.onlyMainIngredients()
      ? this.selectedOffers().filter((offer) => mainIngredientFor(offer.heading))
      : this.selectedOffers();

    for (const offer of shown) {
      const held = byChain.get(offer.chainId);
      if (held) {
        held.push(offer);
      } else {
        byChain.set(offer.chainId, [offer]);
      }
    }

    return this.chains()
      .filter((chain) => selected.has(chain.id))
      .map((chain) => {
        const offers = byChain.get(chain.id) ?? [];
        return { chain, offers, categories: byCategory(offers) };
      });
  });

  /**
   * Appens innehåll: de nedsatta råvarorna, var och en med länkar till
   * receptsidorna hos ICA, Coop, Recept.se, Köket.se, Tasteline och Arla.
   *
   * Råvarorna står i rabattordning, störst rabatt först, så listan speglar
   * vad som faktiskt är billigt. Varje sajt som har råvaran får en länk —
   * vilken butik som råkade ha varan nedsatt avgör ingenting, för det är
   * råvaran man ska laga mat av och då är allas recept lika användbara.
   */
  readonly recipeSiteLinks = computed<readonly IngredientLinks[]>(() =>
    ingredientLinks(
      ingredientCandidates(this.selectedOffers(), MAX_CANDIDATES).map(
        (candidate) => candidate.term
      )
    )
  );

  /**
   * Hur många inställningar som är påslagna, som siffra på kugghjulet. Både
   * uteslutna varor och svenskfiltret räknas, för båda ändrar hela listan
   * och ingen av dem syns när menyn är stängd.
   */
  readonly settingsCount = computed(
    () => this.excludedFoods().length + (this.onlySwedishMeat() ? 1 : 0)
  );

  /**
   * Kugghjulets upplästa etikett. Siffran på knappen säger ingenting i en
   * skärmläsare, så antalet måste stå i klartext.
   */
  readonly settingsLabel = computed(() => {
    const count = this.settingsCount();
    if (!count) {
      return 'Inställningar';
    }

    return `Inställningar, ${count} ${count === 1 ? 'aktiv' : 'aktiva'}`;
  });

  /** Vad den hopfällda raden säger: radien, eller uppmaningen att välja plats. */
  readonly placeLabel = computed(() =>
    this.place() ? `Inom ${this.radiusKm()} km` : 'Välj plats'
  );

  /**
   * Vad omladdningen gör, utskrivet med orten i.
   *
   * Texten skiljer på de två fallen, för knappen gör olika saker: en hämtad
   * plats hämtas om, en vald står kvar. En pil i en cirkel säger ingetdera,
   * och den som ser fel ort ska kunna läsa sig till om knappen rättar den
   * eller om det är pennan vid rubriken som gäller.
   */
  readonly refreshLabel = computed(() => {
    const place = this.place();
    if (!place) {
      return 'Hämta erbjudanden på nytt';
    }

    return this.placeChosen()
      ? `Hämta rean på nytt för ${place.name}`
      : `Uppdatera plats och rea, nu ${place.name}`;
  });

  /** Pennan vid ortnamnet, med orten i så att den säger vad den ändrar. */
  readonly editPlaceLabel = computed(() => {
    const place = this.place();
    return place ? `Ändra ort, nu ${place.name}` : 'Ändra ort';
  });

  async ngOnInit(): Promise<void> {
    this.syncView();

    const settings = this.readSettings();
    if (settings) {
      this.radiusKm.set(settings.radiusKm);
      this.selected.set(new Set(settings.selected));
      this.favorites.set(new Set(settings.favorites));
      this.excludedFoods.set(settings.excludedFoods);
      this.onlySwedishMeat.set(settings.onlySwedishMeat);
      this.hiddenCategories.set(new Set(settings.hiddenCategories));
      this.onlyMainIngredients.set(settings.onlyMainIngredients);
      this.placeChosen.set(settings.placeChosen);
    }

    // Den sparade kedjelistan visas direkt, så att appen har innehåll redan
    // innan nätet svarat — och något att visa alls när det inte svarar.
    const cached = this.readChains();
    if (cached) {
      this.nearbyChains.set(cached);
      this.reconcile(cached);
    }

    const place = settings?.place ?? null;
    if (place) {
      await this.load(place);
      return;
    }

    await this.useMyLocation();
  }

  async useMyLocation(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    this.canSearchInstead.set(false);

    try {
      const coordinates = await this.location.current();
      const place = await firstValueFrom(this.geocoding.describe(coordinates));
      this.placeChosen.set(false);
      await this.load(place);
    } catch (error) {
      this.loading.set(false);
      if (error instanceof LocationError) {
        this.error.set(error.message);
        this.canSearchInstead.set(true);
        // Sökfältet måste vara framme när det är det enda som återstår.
        this.placeOpen.set(true);
        return;
      }
      this.error.set('Något gick fel när platsen skulle hämtas.');
    }
  }

  choosePlace(place: Place): void {
    // Ett eget val ska inte kunna skrivas över av nästa omladdning.
    this.placeChosen.set(true);
    void this.load(place);
  }

  /** Under dragningen: visa bara det nya värdet, hämta inget. */
  dragRadius(index: string): void {
    this.dragged.set(RADII[Number(index)] ?? this.radiusKm());
  }

  /** När reglaget släpps: nu hämtas erbjudandena om. */
  commitRadius(): void {
    const radiusKm = this.dragged();
    this.dragged.set(null);

    if (radiusKm !== null) {
      this.chooseRadius(radiusKm);
    }
  }

  chooseRadius(radiusKm: number): void {
    if (radiusKm === this.radiusKm()) {
      return;
    }
    this.radiusKm.set(radiusKm);

    const place = this.place();
    if (place) {
      void this.load(place);
    }
  }

  /**
   * Ladda om: rean på nytt, och platsen med den.
   *
   * Platsen hämtas om så att listan följer med när man rört sig — en sparad
   * plats från förra veckans resa är annars kvar tills man märker det. Men
   * en ort man valt själv står kvar: att låta knappen dra tillbaka valet till
   * där telefonen står vore att ta bort det man nyss ställt in, och då finge
   * man göra om det efter varje omladdning.
   */
  refresh(): void {
    const place = this.place();
    if (place && this.placeChosen()) {
      void this.load(place);
      return;
    }

    void this.refreshLocation();
  }

  /**
   * Positionen på nytt, utan att tappa den plats vi redan har.
   *
   * useMyLocation lämnar appen i ett felläge när positionen nekas, vilket är
   * rätt vid start när det inte finns något annat. Vid en omladdning finns
   * det: rean vi redan visar. Då är en tyst omhämtning för den gamla platsen
   * bättre än ett felmeddelande över en lista som fungerade nyss.
   */
  private async refreshLocation(): Promise<void> {
    const known = this.place();
    if (!known) {
      await this.useMyLocation();
      return;
    }

    this.loading.set(true);

    try {
      const coordinates = await this.location.current();
      const place = await firstValueFrom(this.geocoding.describe(coordinates));
      this.placeChosen.set(false);
      await this.load(place);
    } catch {
      await this.load(known);
    }
  }

  toggleChain(id: string): void {
    const next = new Set(this.selected());
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    this.selected.set(next);
    this.saveSettings();
    void this.ensureOffers();
  }

  /** Stjärnan flyttar kedjan överst. Att märka en kedja kryssar också i den. */
  toggleFavorite(id: string): void {
    const favorites = new Set(this.favorites());

    if (favorites.has(id)) {
      favorites.delete(id);
    } else {
      favorites.add(id);
      const selected = new Set(this.selected());
      selected.add(id);
      this.selected.set(selected);
      void this.ensureOffers();
    }

    this.favorites.set(favorites);
    this.saveSettings();
  }

  /**
   * Rabattsidan läggs på historiken, så att telefonens bakåtgest tar en
   * tillbaka till råvarulistan i stället för att lämna appen.
   */
  openDiscounts(): void {
    this.view.set('rabatter');
    history.pushState({ vy: 'rabatter' }, '', DISCOUNTS_HASH);
  }

  /** Knappen i sidan gör samma sak som bakåtgesten: ett steg bakåt. */
  closeDiscounts(): void {
    if (location.hash === DISCOUNTS_HASH) {
      history.back();
      return;
    }
    this.view.set('recept');
  }

  /**
   * Dragningen räknas bara från absolut toppen, i receptvyn, och inte medan
   * något redan hämtas. Allt annat är vanlig rullning.
   */
  @HostListener('touchstart', ['$event'])
  onTouchStart(event: TouchEvent): void {
    const touch = event.touches[0];
    const atTop = this.scrollTop() <= 0;

    this.pullStartY =
      touch && atTop && this.view() === 'recept' && !this.loading() ? touch.clientY : null;
    this.pullDistance.set(0);
  }

  @HostListener('touchmove', ['$event'])
  onTouchMove(event: TouchEvent): void {
    if (this.pullStartY === null) {
      return;
    }

    const touch = event.touches[0];
    const dragged = touch ? touch.clientY - this.pullStartY : 0;

    // Uppåt eller bortrullat: det här är rullning, inte en dragning.
    if (dragged <= 0 || this.scrollTop() > 0) {
      this.pullStartY = null;
      this.pullDistance.set(0);
      return;
    }

    // Håller kvar gesten hos oss, så att den inte också blir en rullning.
    if (event.cancelable) {
      event.preventDefault();
    }

    this.pullDistance.set(
      Math.min(dragged * PULL_RESISTANCE, PULL_THRESHOLD_PX * 1.3)
    );
  }

  @HostListener('touchend')
  @HostListener('touchcancel')
  onTouchEnd(): void {
    const ready = this.pullReady();

    this.pullStartY = null;
    this.pullDistance.set(0);

    if (ready) {
      this.refresh();
    }
  }

  /** Brytbar för test: jsdom och Karma rullar inte riktigt. */
  protected scrollTop(): number {
    return window.scrollY;
  }

  @HostListener('window:popstate')
  syncView(): void {
    this.view.set(location.hash === DISCOUNTS_HASH ? 'rabatter' : 'recept');
  }

  togglePlace(): void {
    this.placeOpen.set(!this.placeOpen());
  }

  /**
   * Pennan vid ortnamnet: fäller ut platsraden och sätter markören i
   * sökfältet, så att man kan skriva orten direkt i stället för att först
   * hitta raden och sedan fältet.
   *
   * Fältet finns inte förrän raden är utfälld, så fokus får vänta till efter
   * nästa ritning. Samma grepp som inställningsmenyn använder.
   */
  editPlace(): void {
    this.placeOpen.set(true);
    setTimeout(() => this.placeSearch?.focusInput());
  }

  openSettings(): void {
    this.settingsOpen.set(true);
  }

  closeSettings(): void {
    this.settingsOpen.set(false);
    // Fokus tillbaka dit det kom ifrån, annars hamnar den som navigerar med
    // tangentbord högst upp på sidan igen varje gång menyn stängs.
    this.settingsButton?.nativeElement.focus();
  }

  excludeFood(entry: string): void {
    this.excludedFoods.set(addExclusion(this.excludedFoods(), entry));
    this.saveSettings();
  }

  /** Fäller ihop eller ut en varugrupp på rabattsidan, för alla kedjor. */
  toggleOfferCategory(name: string): void {
    const next = new Set(this.hiddenCategories());
    if (next.has(name)) {
      next.delete(name);
    } else {
      next.add(name);
    }
    this.hiddenCategories.set(next);
    this.saveSettings();
  }

  /** Slår på eller av rabattsidans filter för huvudråvaror. */
  toggleMainIngredients(): void {
    this.onlyMainIngredients.set(!this.onlyMainIngredients());
    this.saveSettings();
  }

  chooseSwedishMeat(only: boolean): void {
    this.onlySwedishMeat.set(only);
    this.saveSettings();
    void this.ensureOffers();
  }

  allowFood(entry: string): void {
    this.excludedFoods.set(removeExclusion(this.excludedFoods(), entry));
    this.saveSettings();
  }

  clearChains(): void {
    this.selected.set(new Set());
    this.saveSettings();
  }

  private async load(place: Place): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    this.canSearchInstead.set(false);

    try {
      const chains = await firstValueFrom(this.offers.chains(place, this.radiusKm()));
      this.place.set(place);
      this.placeOpen.set(false);
      this.nearbyChains.set(chains);
      this.reconcile(chains);
      this.saveChains(chains);
      this.saveSettings();

      // Erbjudandena är den tunga hämtningen och behövs bara när något är
      // ikryssat. Utan kryss stannar det här.
      this.offersHeld.set([]);
      this.offersKey.set(null);
      await this.ensureOffers();
    } catch {
      this.error.set(
        this.nearbyChains().length
          ? 'Erbjudandena kunde inte uppdateras. Listan nedan bygger på den senast hämtade rean.'
          : 'Erbjudandena kunde inte hämtas. Kontrollera uppkopplingen och försök igen.'
      );
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Vad som ska vara ikryssat bland de kedjor som faktiskt finns här.
   *
   * Regeln är: finns det favoriter är det precis de som är ikryssade när appen
   * öppnas, ingen annan. Finns inga favoriter är ingen ikryssad — appen gissar
   * inte, den väntar på att man kryssar i något eller stjärnmärker en kedja.
   * Kryssar man i en till under besöket gäller det tills appen öppnas nästa
   * gång; favoriterna är det som består.
   *
   * Kedjor som inte finns i närheten faller bort ur urvalet men ligger kvar som
   * favoriter, ifall man kommer tillbaka.
   */
  private reconcile(chains: readonly Chain[]): void {
    const present = new Set(chains.map((chain) => chain.id));
    const favorites = this.favorites();

    if (favorites.size > 0) {
      this.selected.set(new Set([...favorites].filter((id) => present.has(id))));
      return;
    }

    this.selected.set(new Set([...this.selected()].filter((id) => present.has(id))));
  }

  private saveSettings(): void {
    const settings: StoredSettings = {
      radiusKm: this.radiusKm(),
      selected: [...this.selected()],
      favorites: [...this.favorites()],
      excludedFoods: [...this.excludedFoods()],
      onlySwedishMeat: this.onlySwedishMeat(),
      hiddenCategories: [...this.hiddenCategories()],
      onlyMainIngredients: this.onlyMainIngredients(),
      place: this.place(),
      placeChosen: this.placeChosen(),
    };

    this.write(SETTINGS_KEY, settings);
  }

  private saveChains(chains: readonly Chain[]): void {
    this.write(CHAINS_KEY, chains);
  }

  /**
   * Hämtar erbjudandena om det behövs: bara när en kedja är ikryssad, och bara
   * en gång per plats och radie. Att kryssa i en kedja till ändrar bara vilka
   * av de redan hämtade varorna som räknas, och kostar därför ingen hämtning.
   */
  private async ensureOffers(): Promise<void> {
    const place = this.place();
    if (!place || !this.selected().size) {
      return;
    }

    const key = `${place.latitude},${place.longitude}:${this.radiusKm()}`;
    if (this.offersKey() === key) {
      return;
    }

    this.offersLoading.set(true);
    this.offersError.set(null);

    try {
      const offers = await firstValueFrom(this.offers.offers(place, this.radiusKm()));
      this.offersHeld.set(offers);
      this.offersKey.set(key);
    } catch {
      this.offersError.set('Erbjudandena kunde inte hämtas. Försök igen om en stund.');
    } finally {
      this.offersLoading.set(false);
    }
  }

  private readSettings(): StoredSettings | null {
    const stored = this.read<StoredSettings>(SETTINGS_KEY);
    if (!stored || !RADII.includes(stored.radiusKm) || !Array.isArray(stored.selected)) {
      return null;
    }
    return {
      ...stored,
      favorites: stored.favorites ?? [],
      excludedFoods: stored.excludedFoods ?? [],
      onlySwedishMeat: stored.onlySwedishMeat ?? false,
      hiddenCategories: stored.hiddenCategories ?? [],
      onlyMainIngredients: stored.onlyMainIngredients ?? false,
      placeChosen: stored.placeChosen ?? false,
    };
  }

  private readChains(): readonly Chain[] | null {
    const stored = this.read<Chain[]>(CHAINS_KEY);
    return Array.isArray(stored) && stored.length ? stored : null;
  }

  private read<T>(key: string): T | null {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      // Privat läge kan neka läsning. Appen fungerar ändå, bara utan minne.
      return null;
    }
  }

  private write(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Fullt eller nekat lagringsutrymme får inte stoppa hämtningen.
    }
  }
}
