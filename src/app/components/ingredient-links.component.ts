import { CommonModule } from '@angular/common';
import { Component, Input, inject } from '@angular/core';
import { BrowserService } from '../core/browser.service';
import { IngredientLinks, RecipeSite, SiteLink } from '../core/recipe-sites';

/**
 * Klassen som ger pillret sajtens färg. Sajtnamnen duger inte som klasser —
 * de har punkt och å i sig — så varje sajt har ett kort namn här, samma som
 * fältnamnen i länktabellen.
 */
const KLASS: Record<RecipeSite, string> = {
  ICA: 'ica',
  Coop: 'coop',
  'Recept.se': 'recept',
  'Köket.se': 'koket',
  Tasteline: 'taste',
  Arla: 'arla',
};

/**
 * Receptsidorna som har en egen sida för de råvaror som är nedsatta.
 *
 * Det här är appens innehåll: rean avgör vilka råvaror som står här, och
 * sajterna står för recepten. Appen hämtar inga recept själv och lagrar
 * ingenting från sajterna — bara sökvägen till deras egna sidor.
 *
 * Råvaran är rubriken och sajterna är länkarna under den, för det är råvaran
 * som avgör vad man kan laga. Var man tänkt handla styr ingenting: har alla
 * sex recept på kyckling står alla sex där, och man går till den man vill.
 * Varje sajt bär sin egen färg, så att man hittar tillbaka till den man
 * brukar välja utan att läsa hela raden.
 */
@Component({
  selector: 'app-ingredient-links',
  imports: [CommonModule],
  template: `
    <ul class="varor">
      <li *ngFor="let row of links; trackBy: trackByIngredient">
        <span class="namn">{{ row.ingredient }}</span>

        <span class="sajter">
          <a
            *ngFor="let link of row.links; trackBy: trackByUrl"
            class="chip"
            [ngClass]="siteClass(link)"
            [href]="link.url"
            target="_blank"
            rel="noopener noreferrer"
            [attr.aria-label]="label(row, link)"
            (click)="open($event, row, link)"
          >
            {{ short(link) }}
          </a>
        </span>
      </li>
    </ul>
  `,
  styles: [
    `
      .varor {
        margin: 2px 0 0;
        padding: 0;
        list-style: none;
      }

      /* Råvaran står över sina länkar i stället för bredvid dem. Sex piller
         ryms inte på en rad bredvid ett namn på en telefon, och hellre ett
         litet block per råvara än en rad som bryts ojämnt på mitten. */
      .varor li {
        display: flex;
        flex-direction: column;
        gap: 7px;
        padding: 11px 0;
      }

      .varor li + li {
        border-top: 1px solid var(--border);
      }

      .namn {
        font-family: var(--font-label);
        font-weight: 560;
        font-size: 14.5px;
      }

      .sajter {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }

      /* Pillerform, och färgen kommer av sajtklassen nedan. Varje sajt bär
         sin egen ton ur appens palett: kedjornas är deras egna, de fyra
         receptsajternas är valda för att gå isär på en rad utan att någon
         blå eller grå sticker ut ur det varma. Tonerna är mörkare än
         paletten anger — --saffron och --herb är för ljusa för text på ljus
         botten — medan bottnen är samma ton utspädd. */
      .chip {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: 38px;
        padding: 0 11px;
        border: 1.5px solid transparent;
        border-radius: 13px;
        font-family: var(--font-label);
        font-size: 12.5px;
        font-weight: 600;
        letter-spacing: 0.3px;
        text-decoration: none;
        white-space: nowrap;
        -webkit-tap-highlight-color: transparent;
        transition: border-color 130ms ease;
      }

      /* Tomat, kedjans egen och appens accent. */
      .chip.ica {
        background: var(--accent-soft);
        color: var(--accent);
      }

      .chip.ica:hover {
        border-color: var(--accent);
      }

      /* Coops gröna, samma som kryssrutan i kedjelistan. */
      .chip.coop {
        background: rgba(0, 106, 77, 0.13);
        color: #006a4d;
      }

      .chip.coop:hover {
        border-color: #006a4d;
      }

      /* Bär. */
      .chip.recept {
        background: rgba(166, 58, 99, 0.13);
        color: var(--berry);
      }

      .chip.recept:hover {
        border-color: var(--berry);
      }

      /* Saffran, mörkad till text. */
      .chip.koket {
        background: rgba(232, 160, 32, 0.18);
        color: #8a5a0c;
      }

      .chip.koket:hover {
        border-color: #8a5a0c;
      }

      /* Örtgrönt, mörkat — och tillräckligt långt från Coops djupa gröna. */
      .chip.taste {
        background: rgba(79, 138, 75, 0.15);
        color: #3f7a3b;
      }

      .chip.taste:hover {
        border-color: #3f7a3b;
      }

      /* Plommon, den enda tonen som inte redan fanns i paletten. Den behövs
         som sjätte färg och är varm nog att höra hemma bland de andra. */
      .chip.arla {
        background: rgba(109, 74, 124, 0.13);
        color: #6d4a7c;
      }

      .chip.arla:hover {
        border-color: #6d4a7c;
      }
    `,
  ],
})
export class IngredientLinksComponent {
  private readonly browser = inject(BrowserService);

  @Input({ required: true }) links: readonly IngredientLinks[] = [];

  /**
   * Var länkarna öppnas: i appens läsare eller i en ny flik. Avgörs en gång
   * och inte per klick — det är plattformen som bestämmer, och den byter
   * inte medan appen är igång.
   */
  private readonly inApp = this.browser.inApp();

  /**
   * Hela meningen för skärmläsare — länken själv är bara sajtens namn. Vart
   * den leder står med, för det är skillnad på en flik man stänger och en
   * läsare man backar ur, och den som inte ser pillret får veta det här.
   */
  label(row: IngredientLinks, link: SiteLink): string {
    const where = this.inApp ? 'öppnas i appens läsare' : 'öppnas i ny flik';
    return `${row.ingredient}recept hos ${link.site}, ${where}`;
  }

  /**
   * Klicket på ett piller. I appen tas länken över av appens egen läsare, så
   * att pilen i läsaren för en tillbaka hit och nästa sajt är ett tryck bort.
   * På webben händer ingenting här: där är pillret en vanlig länk och
   * webbläsaren gör det den ska med den.
   */
  open(event: MouseEvent, row: IngredientLinks, link: SiteLink): void {
    if (!this.inApp) {
      return;
    }

    event.preventDefault();
    void this.browser.open(link.url, `${row.ingredient} hos ${link.site}`);
  }

  /**
   * Namnet i pillret. Varumärket räcker, och toppdomänen står kvar bara där
   * varumärket behöver den: "Recept" ensamt säger ingenting, "Köket" gör det.
   * Med sex sajter är varje sparad bokstav en rad som slipper brytas.
   * Skärmläsaren får hela namnet ur aria-label ändå.
   */
  short(link: SiteLink): string {
    return link.site === 'Köket.se' ? 'Köket' : link.site;
  }

  /** Sajtens färgklass. */
  siteClass(link: SiteLink): string {
    return KLASS[link.site];
  }

  trackByIngredient(_index: number, row: IngredientLinks): string {
    return row.ingredient;
  }

  trackByUrl(_index: number, link: SiteLink): string {
    return link.url;
  }
}
