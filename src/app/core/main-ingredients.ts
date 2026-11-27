import { normalizeText } from './text';

interface MainIngredient {
  /** Söktermen som skickas till receptkällan. */
  name: string;
  /** Ord i erbjudandets rubrik som pekar ut råvaran. */
  stems: string[];
  /**
   * Ordbörjan som gör att ordet inte räknas, trots att en stam matchar.
   * Kaffebönor är inte bönor, korvbröd är inte korv, och "färsk" börjar på
   * "färs" utan att ha med köttfärs att göra.
   *
   * Undantaget gäller ordet, inte rubriken: "Färsk köttfärs" är fortfarande
   * köttfärs, för det är bara ordet "färsk" som stryks.
   */
  except?: string[];
  /**
   * Ord som var som helst i rubriken gör att posten inte gäller alls.
   *
   * Behövs när sammansättningen skrivs isär. "Kaffebönor" fångas av except,
   * men "Kaffe Hela bönor" har kaffet i ett eget ord och bönorna i ett annat,
   * och då är varje ord för sig oskyldigt — det är rubriken som helhet som
   * avslöjar att det är kaffe. Eftersom det slår ut hela posten får det bara
   * användas när ordet aldrig kan stå bredvid råvaran på riktigt.
   */
  notWith?: string[];
  /**
   * Kött, chark och fågel. Det är för de här varorna ursprunget brukar stå
   * utskrivet, och det är dem svenskfiltret gäller. Fisk, ägg och det
   * vegetariska räknas inte som kött här — det är den svenska betydelsen av
   * ordet, och den som vill ha svensk lax får söka på annat sätt.
   */
  meat?: boolean;
}

/**
 * Råvaror som en maträtt byggs kring.
 *
 * Poängen med appen är att huvudråvaran ska vara nedsatt — kyckling,
 * fläskytterfilé, köttfärs — inte smör eller grädde, som är en liten del av
 * rätten och finns i nästan varje recept. Bara varor i den här listan blir
 * söktermer; resten av rean används inte för att leta recept, hur stor
 * rabatten än är.
 *
 * Ordningen avgör: den första posten som matchar vinner, så mer specifika
 * råvaror står före de allmänna. Annars skulle falukorv bli "korv" och
 * fläskkotlett bli "kotlett".
 *
 * Varje namn är kontrollerat mot receptkällans ingredienslista och finns där
 * som en egen term. Lägger man till en rad bör den kontrolleras på samma sätt,
 * annars blir varan en sökning som aldrig ger träff.
 */
const MAIN_INGREDIENTS: MainIngredient[] = [
  // Fågel
  { name: 'Kyckling', stems: ['kyckling'], except: ['kycklingbuljong', 'kycklingfond'], meat: true },
  { name: 'Kalkon', stems: ['kalkon'], meat: true },
  { name: 'Anka', stems: ['anka'], meat: true },

  // Nöt — färsvarianterna före den allmänna "färs".
  { name: 'Nötfärs', stems: ['nötfärs'], meat: true },
  { name: 'Blandfärs', stems: ['blandfärs'], meat: true },
  { name: 'Köttfärs', stems: ['köttfärs', 'färs'], except: ['färsk'], meat: true },
  { name: 'Högrev', stems: ['högrev'], meat: true },
  { name: 'Entrecôte', stems: ['entrecôte', 'entrecote'], meat: true },
  { name: 'Oxfilé', stems: ['oxfilé', 'oxfile'], meat: true },
  { name: 'Ryggbiff', stems: ['ryggbiff'], meat: true },

  // Fläsk — de sammansatta före karré och kotlett.
  { name: 'Fläskfilé', stems: ['fläskfilé', 'fläskfile', 'ytterfilé', 'ytterfile'], meat: true },
  { name: 'Fläskkarré', stems: ['fläskkarré', 'karré'], meat: true },
  { name: 'Fläskkotlett', stems: ['fläskkotlett', 'kotlett'], meat: true },
  { name: 'Kassler', stems: ['kassler'], meat: true },
  { name: 'Revbensspjäll', stems: ['revbensspjäll', 'revben'], meat: true },
  { name: 'Bacon', stems: ['bacon'], meat: true },
  { name: 'Skinka', stems: ['skinka'], meat: true },

  { name: 'Lamm', stems: ['lamm'], meat: true },

  // Fisk och skaldjur
  { name: 'Lax', stems: ['lax'] },
  { name: 'Torsk', stems: ['torsk'] },
  { name: 'Sej', stems: ['sej'] },
  { name: 'Kolja', stems: ['kolja'] },
  { name: 'Rödspätta', stems: ['rödspätta'] },
  { name: 'Sill', stems: ['sill'] },
  { name: 'Makrill', stems: ['makrill'] },
  { name: 'Tonfisk', stems: ['tonfisk'] },
  { name: 'Räkor', stems: ['räkor', 'räka'] },
  { name: 'Musslor', stems: ['musslor', 'mussla'] },

  // Korv — falukorven före den allmänna korven.
  { name: 'Falukorv', stems: ['falukorv'], meat: true },
  { name: 'Korv', stems: ['korv'], except: ['korvbröd'], meat: true },

  // Vegetariska huvudråvaror
  { name: 'Tofu', stems: ['tofu'] },
  { name: 'Quorn', stems: ['quorn'] },
  { name: 'Halloumi', stems: ['halloumi'] },
  { name: 'Linser', stems: ['linser'], except: ['kontaktlins'] },
  { name: 'Kikärtor', stems: ['kikärtor', 'kikärter'] },
  // "Kaffe Hela bönor" står i rean just nu, och kaffet är ett eget ord där.
  // Bara kaffet är sett isär; dyker kakao eller vanilj upp på samma sätt är
  // det ett ord till i notWith.
  {
    name: 'Bönor',
    stems: ['bönor'],
    except: ['kaffebön', 'kakaobön', 'vaniljbön'],
    notWith: ['kaffe'],
  },
];

/** Stammarna avdiakritiserade en gång, så att jämförelsen slipper göra om det. */
const PREPARED = MAIN_INGREDIENTS.map((entry) => ({
  name: entry.name,
  stems: entry.stems.map(normalizeText),
  except: (entry.except ?? []).map(normalizeText),
  notWith: (entry.notWith ?? []).map(normalizeText),
}));

const MEAT = new Set(MAIN_INGREDIENTS.filter((entry) => entry.meat).map((entry) => entry.name));

/** Sant för kött, chark och fågel — inte för fisk, ägg eller vegetariskt. */
export function isMeatIngredient(name: string | null): boolean {
  return name !== null && MEAT.has(name);
}

/** Alla huvudråvaror appen känner till, i listans ordning. */
export function mainIngredientNames(): string[] {
  return MAIN_INGREDIENTS.map((entry) => entry.name);
}

/**
 * Huvudråvaran ett erbjudande gäller, som sökterm, eller null när varan inte
 * är något man bygger en måltid kring.
 *
 * Matchningen görs per ord och godtar både början och slutet av ordet, för
 * svenska varunamn sätter ihop råvaran åt båda hållen: "kycklinglårfilé"
 * börjar med råvaran, "blandfärs" slutar med den.
 */
export function mainIngredientFor(heading: string): string | null {
  const words = normalizeText(heading)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

  if (!words.length) {
    return null;
  }

  for (const entry of PREPARED) {
    // Rubriken kan vara diskvalificerad i sin helhet innan orden alls vägs.
    if (entry.notWith.some((blocked) => words.some((word) => word.startsWith(blocked)))) {
      continue;
    }

    const usable = words.filter(
      (word) => !entry.except.some((excluded) => word.startsWith(excluded))
    );

    for (const stem of entry.stems) {
      if (usable.some((word) => word.startsWith(stem) || word.endsWith(stem))) {
        return entry.name;
      }
    }
  }

  return null;
}
