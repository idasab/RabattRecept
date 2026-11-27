import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { OfferCategory, OfferGroup } from '../core/offers.models';
import { normalizeText } from '../core/text';
import { OfferListComponent } from './offer-list.component';

/**
 * Rabatterna som råvarulistan bygger på, en egen sida bakom knappen "Visa
 * rabatter". Recepten är det appen är till för, men ibland vill man se själva
 * rean: vad som är nedsatt och hos vem.
 *
 * Kedjorna ligger hopfällda var för sig, eftersom man handlar i en butik i
 * taget: hela listan får plats på en skärm, och man fäller ut den man är på
 * väg till. Flera får vara öppna samtidigt — att jämföra två butiker är ett
 * riktigt ärende. Ordningen är densamma som i kryssrutelistan, favoriter
 * först och sedan närmast, så att sidan känns igen.
 *
 * En utfälld kedja visar hela sin rea, indelad i varugrupper. Femtio rader i
 * rabattordning blandar kaffe med kotletter, och då är det avdelningarna man
 * saknar — inte en gräns för hur många rader man får se.
 *
 * Varugrupperna ligger öppna: man är här för att se rean, inte för att packa
 * upp den avdelning för avdelning. Den som tycker att en avdelning är
 * ointressant fäller ihop den, och det valet består och gäller alla kedjor —
 * det är hushållsvaror man inte bryr sig om, inte hushållsvaror hos Lidl.
 *
 * "Bara huvudråvaror" sållar bort allt som inte är en råvara man bygger en
 * måltid kring, alltså samma gränsdragning som råvarulistan gör. Den som
 * kommit hit för att se vad som är värt att laga av slipper då bläddra förbi
 * kaffe och tvättmedel. Filtret gäller bara den här sidan: knappen "Visa
 * rabatter" räknar fortfarande hela rean, för det är den man vill veta
 * storleken på innan man går in.
 */
@Component({
  selector: 'app-discount-page',
  imports: [CommonModule, OfferListComponent],
  template: `
    <main class="page">
      <header class="top">
        <button type="button" class="back" (click)="closed.emit()">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M14.5 5.5 8 12l6.5 6.5"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          Recept
        </button>
      </header>

      <div class="title">
        <h1>Rabatter</h1>

        <div class="under">
          <p class="summary">
            {{ total }} {{ total === 1 ? 'vara' : 'varor' }} från
            {{ groups.length }} {{ groups.length === 1 ? 'kedja' : 'kedjor' }}
          </p>

          <!-- Rutan säger vad som gäller, inte bara vad kontrollen gör. Ett
               fyllt piller är svårt att läsa av: man ser en färg, och måste
               veta vilken av de två som betyder på. Ett kryss är entydigt
               utan att man sett det andra läget, och det är samma form som
               kedjefiltret redan använder.

               Det är en riktig kryssruta och inte en knapp med aria-pressed,
               för det är vad den är: ett filter som är i eller ur. Då går den
               också att slå på med mellanslag. -->
          <label *ngIf="groups.length" class="only" [class.on]="onlyMainIngredients">
            <input
              type="checkbox"
              [checked]="onlyMainIngredients"
              (change)="mainIngredientsToggled.emit()"
            />
            Bara huvudråvaror
          </label>
        </div>
      </div>

      <section class="group" *ngFor="let group of groups; trackBy: trackByChain">
        <h2 class="group-head">
          <!-- Tom kedja går inte att öppna: det finns inget bakom fliken, och
               en flik som viker undan för att visa ingenting är ett löfte som
               inte hålls. Antalet säger det i stället. -->
          <button
            type="button"
            class="toggle"
            [disabled]="!group.offers.length"
            [attr.aria-expanded]="isOpen(group)"
            [attr.aria-controls]="panelId(group)"
            (click)="toggle(group)"
          >
            <span class="dot" aria-hidden="true" [style.background]="group.chain.color"></span>
            <!-- &ngsp; behövs: Angular klipper bort blanktecknet mellan taggarna,
                 och utan det läses fliken upp som "Tempo22". -->
            <span class="name card-heading">{{ group.chain.name }}</span>&ngsp;
            <span class="count">{{ count(group) }}</span>
            <svg
              *ngIf="group.offers.length"
              class="chevron"
              [class.open]="isOpen(group)"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                d="M6 9.5 12 15.5 18 9.5"
                fill="none"
                stroke="currentColor"
                stroke-width="1.9"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>
        </h2>

        <div class="panel" [id]="panelId(group)" *ngIf="isOpen(group)">
          <div
            class="category"
            *ngFor="let category of group.categories; trackBy: trackByCategory"
          >
            <h3 class="category-head">
              <button
                type="button"
                class="category-toggle"
                [attr.aria-expanded]="isCategoryOpen(category)"
                [attr.aria-controls]="categoryPanelId(group, category)"
                (click)="categoryToggled.emit(category.name)"
              >
                <span class="category-name">{{ category.name }}</span>&ngsp;
                <span class="count">{{ category.offers.length }}</span>
                <svg
                  class="chevron small"
                  [class.open]="isCategoryOpen(category)"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    d="M6 9.5 12 15.5 18 9.5"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.1"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </button>
            </h3>

            <app-offer-list
              *ngIf="isCategoryOpen(category)"
              [id]="categoryPanelId(group, category)"
              [offers]="category.offers"
              [showChain]="false"
            ></app-offer-list>
          </div>
        </div>
      </section>

      <p class="empty" *ngIf="!groups.length">
        Kryssa i minst en kedja för att se vad som är nedsatt.
      </p>

      <!-- Kedjorna står kvar tomma när filtret tömt dem, och en lista med
           bara nollor förklarar inte sig själv. -->
      <p class="empty" *ngIf="groups.length && !total && onlyMainIngredients">
        Ingen huvudråvara är nedsatt hos de valda kedjorna den här veckan. Stäng av filtret för
        att se resten av rean.
      </p>

      <footer class="foot">
        Rabatterna som råvarulistan bygger på. Uteslutna varor och svenskfiltret gäller även här.
      </footer>
    </main>
  `,
  styles: [
    `
      .page {
        display: grid;
        gap: 14px;
        max-width: 560px;
        margin: 0 auto;
        padding: calc(18px + env(safe-area-inset-top)) calc(16px + env(safe-area-inset-right))
          calc(28px + env(safe-area-inset-bottom)) calc(16px + env(safe-area-inset-left));
      }

      .top {
        padding: 6px 4px 0;
      }

      /* Vägen tillbaka står överst och till vänster, där iPhone själv har sin
         bakåtknapp. Namnet på målet i stället för "Tillbaka": man vet då vad
         man kommer till. */
      .back {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        min-height: 40px;
        padding: 0 12px 0 6px;
        border: 1px solid var(--border);
        border-radius: 999px;
        background: var(--surface);
        box-shadow: var(--shadow);
        color: var(--accent);
        font-family: var(--font-label);
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
      }

      .back svg {
        width: 18px;
        height: 18px;
      }

      .title {
        padding: 0 4px;
      }

      h1 {
        margin: 4px 0 0;
        font-family: var(--font-display);
        font-size: 38px;
        font-weight: 400;
        line-height: 1.05;
        background: linear-gradient(96deg, var(--accent) 12%, var(--saffron) 96%);
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
      }

      /* Sammanfattningen till vänster, filtret till höger. Bryts raden på en
         smal skärm hamnar knappen under och får stå där — den är ett val vid
         sidan av rubriken, inte en del av den. */
      .under {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-top: 4px;
      }

      .summary {
        margin: 0;
        font-size: 13px;
        color: var(--text-muted);
      }

      /* Samma piller som länkarna i råvarulistan, så att "det här går att
         trycka på" ser likadant ut i hela appen. Avstängt är det en kontur:
         ett fyllt piller bredvid en tom lista hade sett ut som ett besked om
         vad man ser, inte som en knapp man kan slå av. */
      .only {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        min-height: 34px;
        /* Mindre luft till vänster: rutan väger tyngre än en bokstav och
           skulle annars se ut att ligga för långt in i pillret. */
        padding: 0 12px 0 10px;
        border: 1.5px solid var(--border-strong);
        border-radius: 13px;
        background: transparent;
        color: var(--text-muted);
        font-family: var(--font-label);
        font-size: 12.5px;
        font-weight: 600;
        letter-spacing: 0.3px;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
        transition: border-color 130ms ease, color 130ms ease, background 130ms ease;
      }

      .only:hover {
        border-color: var(--accent);
        color: var(--accent);
      }

      .only.on {
        border-color: transparent;
        background: var(--accent-soft);
        color: var(--accent);
      }

      /* Samma riktiga ruta som kedjefiltret ritar om, en aning mindre för att
         rymmas i pillret. Krysset ligger i bakgrunden som en SVG, så det
         följer rutans storlek utan ett extra element att hålla i linje. */
      .only input {
        flex: none;
        width: 16px;
        height: 16px;
        margin: 0;
        border: 1.5px solid var(--border-strong);
        border-radius: 5px;
        background: transparent;
        -webkit-appearance: none;
        appearance: none;
        cursor: pointer;
        transition: background-color 130ms ease, border-color 130ms ease;
      }

      .only input:checked {
        border-color: var(--accent);
        background: var(--accent) 50% 50% / 10px 8px no-repeat
          url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 10'%3E%3Cpath d='M1 5.2 4.3 8.5 11 1.5' fill='none' stroke='%23f3f2ef' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
      }

      .only:hover input {
        border-color: var(--accent);
      }

      .group {
        display: grid;
        gap: 10px;
      }

      .group-head {
        margin: 0;
      }

      /* Hela raden är fliken. 52 px är väl över minsta bekväma träffyta på en
         telefon, och raden ska se ut som ett kort man trycker på. */
      .toggle {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        min-height: 52px;
        padding: 0 16px;
        border: 1px solid var(--border);
        border-radius: 16px;
        background: var(--surface);
        box-shadow: var(--shadow);
        text-align: left;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }

      /* En kedja utan rabatter ska stå kvar i listan men inte se ut som en
         knapp: den är ett besked, inte en väg vidare. */
      .toggle:disabled {
        border-style: dashed;
        background: none;
        box-shadow: none;
        cursor: default;
      }

      .dot {
        flex: none;
        width: 9px;
        height: 9px;
        border-radius: 50%;
      }

      .toggle:disabled .dot {
        opacity: 0.45;
      }

      /* Kedjenamnet lånar versalstilen men inte dämpningen: här är det
         rubriken som är själva knappen. */
      .name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--text);
      }

      .toggle:disabled .name {
        color: var(--text-faint);
      }

      .count {
        flex: none;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
        color: var(--text-faint);
      }

      .chevron {
        flex: none;
        width: 18px;
        height: 18px;
        margin-right: -4px;
        color: var(--accent);
        transition: transform 150ms ease;
      }

      .chevron.open {
        transform: rotate(180deg);
      }

      .panel {
        display: grid;
        gap: 14px;
        margin-bottom: 6px;
      }

      .category {
        display: grid;
        gap: 8px;
      }

      .category-head {
        margin: 0;
      }

      /* Varugruppen är en avdelningsskylt inne i kedjan, inte en rubrik som
         konkurrerar med kedjenamnet: linjen bär den, texten är dämpad. Den är
         en flik precis som kedjan, men får inte se ut som ett eget kort —
         nivåskillnaden är hela poängen med två lager. */
      .category-toggle {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        min-height: 40px;
        padding: 0 4px;
        border: 0;
        border-bottom: 1px solid var(--border);
        border-radius: 0;
        background: none;
        text-align: left;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }

      .category-name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-family: var(--font-label);
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 1.1px;
        text-transform: uppercase;
        color: var(--text-muted);
      }

      .chevron.small {
        width: 14px;
        height: 14px;
        margin-right: 0;
        color: var(--text-faint);
      }

      .empty {
        margin: 0 4px;
        font-size: 14px;
        color: var(--text-muted);
      }

      .foot {
        margin: 8px 4px 0;
        font-size: 12px;
        line-height: 1.5;
        color: var(--text-faint);
      }
    `,
  ],
})
export class DiscountPageComponent {
  @Input({ required: true }) groups: readonly OfferGroup[] = [];

  /** Varugrupper som fällts ihop. Ägs och sparas av appen, inte av sidan. */
  @Input() hiddenCategories: ReadonlySet<string> = new Set();

  /**
   * Om bara huvudråvaror visas. Själva sållningen görs av appen, som äger
   * erbjudandena — sidan ritar bara knappen och säger till när den trycks.
   */
  @Input() onlyMainIngredients = false;

  @Output() readonly closed = new EventEmitter<void>();
  @Output() readonly categoryToggled = new EventEmitter<string>();
  @Output() readonly mainIngredientsToggled = new EventEmitter<void>();

  /** Vilka kedjor man öppnat eller stängt. Utan post gäller utgångsläget. */
  private readonly opened = new Map<string, boolean>();

  get total(): number {
    return this.groups.reduce((sum, group) => sum + group.offers.length, 0);
  }

  /**
   * Kedjorna börjar hopfällda, så att man ser dem alla och väljer själv vilken
   * man vill titta i. Är bara en kedja ikryssad finns inget att välja mellan,
   * och då är fliken bara ett klick i vägen — den ligger öppen från början.
   */
  isOpen(group: OfferGroup): boolean {
    return this.opened.get(group.chain.id) ?? this.groups.length === 1;
  }

  toggle(group: OfferGroup): void {
    this.opened.set(group.chain.id, !this.isOpen(group));
  }

  /** Antalet i fliken, eller beskedet att kedjan inte hade något alls. */
  count(group: OfferGroup): string {
    return group.offers.length ? String(group.offers.length) : 'inga rabatter';
  }

  /** Öppen om man inte fällt ihop just den avdelningen. */
  isCategoryOpen(category: OfferCategory): boolean {
    return !this.hiddenCategories.has(category.name);
  }

  panelId(group: OfferGroup): string {
    return 'rabatter-' + group.chain.id;
  }

  /**
   * Kedjan måste ingå i id:t: två kedjor kan visa samma avdelning samtidigt,
   * och då får panelerna inte heta likadant. Själva öppet-läget delas ändå.
   */
  categoryPanelId(group: OfferGroup, category: OfferCategory): string {
    return 'rabatter-' + group.chain.id + '-' + slug(category.name);
  }

  trackByChain(_index: number, group: OfferGroup): string {
    return group.chain.id;
  }

  trackByCategory(_index: number, category: OfferCategory): string {
    return category.name;
  }
}

/** Gör kategorinamnet till en bit som duger i ett id-attribut. */
function slug(name: string): string {
  return normalizeText(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
