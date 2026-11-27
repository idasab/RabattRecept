import { normalizeText } from './text';

/** Sajterna som har en egen receptsida per råvara att länka till. */
export type RecipeSite = 'ICA' | 'Coop' | 'Recept.se' | 'Köket.se' | 'Tasteline' | 'Arla';

/** En sajts receptsida för en råvara. */
export interface SiteLink {
  site: RecipeSite;
  url: string;
}

/** Sajterna som har recept på en råvara som är nedsatt. */
export interface IngredientLinks {
  /** Råvaran, precis som den heter i main-ingredients.ts. */
  ingredient: string;
  /** Sajterna som har en sida för den, alltid i samma ordning. */
  links: readonly SiteLink[];
}

/** Fältnamnet en sajt har i avvikelsetabellen. */
type SlugField = 'ica' | 'coop' | 'recept' | 'koket' | 'taste' | 'arla';

/**
 * Vad som skiljer en sajt från normalfallet för en råvara.
 *
 * Fältet utelämnat betyder att sajten har råvaran och att sluggen är råvarans
 * eget namn, avdiakritiserat: `flaskfile`, inte `fläskfilé`. En sträng är en
 * annan sökväg, och null betyder att sajten saknar råvaran.
 */
type SiteSlugs = Partial<Record<SlugField, string | null>>;

/**
 * Råvarusidorna, en rad per råvara och bara det som avviker.
 *
 * Appen lagrar ingenting från sajterna, bara sökvägen till deras egna sidor.
 * Att länka är fritt — det slog EU-domstolen fast i Svensson (C-466/12) — och
 * kostar varken lagring, uppdatering eller trafik från deras servrar. Att i
 * stället skörda sidorna och lagra en kopia faller på databasskyddet i 49 §
 * URL, som skyddar sammanställningen även när de enskilda recepten saknar
 * verkshöjd.
 *
 * **Varje adress är provad, ingen är härledd.** Att en rad är tom betyder
 * alltså inte att någon antagit att de sex sajterna har råvaran, utan att
 * alla sex svarat 200 på just den adressen. En ny rad får inte skrivas utan
 * samma koll: ICA, Recept.se, Köket.se och Tasteline svarar 404 på en okänd
 * slug och Arla 301, så alla fem går att fråga. Coop serverar samma skal på
 * varje adress och kan inte svara — deras är tagna ur
 * coop.se/recept/sitemapcategories/, som listar alla 1 024 kategorier de har.
 *
 * Köket.se har två sorters råvarusidor och därmed två sorters slug. De flesta
 * ligger i ett träd under /mat/ingredienser/, ofta med en kategori före
 * råvaran: `fisk/lax`, `notkott/hogrev`. Sex ligger löst på sajtens rot, och
 * en slug som börjar med snedstreck betyder just det: `/torsk` blir
 * koket.se/torsk, för torsken saknas i trädet. Rotnivån delar namnrymd med de
 * enskilda recepten, så de sex är tagna ur koket.se/sitemap.xml och var och en
 * kontrollerad att vara en samlingssida och inte ett recept som råkar heta
 * som råvaran.
 *
 * Saknar en sajt råvaran blir det bara de andras länkar. Har ingen av dem den
 * blir det ingen länk alls — hellre det än en länk till en 404.
 */
const SLUGS = new Map<string, SiteSlugs>([
  ['kyckling', {}],
  ['kalkon', { koket: 'fagel/kalkon' }],
  ['anka', { recept: null, koket: null }],
  ['notfars', { coop: null, recept: null, koket: null }],
  // Blandfärs är en köttfärs, och ICA, Coop och Recept.se skiljer inte på
  // dem. Köttfärsrecepten fungerar med blandfärs, så de får gälla där hellre
  // än ingen länk. Tasteline och Arla har en egen blandfärssida och behöver
  // ingen sådan omväg; Köket.se har ingen färssida alls.
  ['blandfars', { ica: 'kottfars', coop: 'kottfars', recept: 'kottfars', koket: null }],
  ['kottfars', { koket: null }],
  ['hogrev', { recept: null, koket: 'notkott/hogrev' }],
  ['entrecote', { coop: null, recept: null, koket: null }],
  ['oxfile', { koket: '/oxfile' }],
  ['ryggbiff', { ica: null, recept: null, koket: null }],
  // Arla kallar den fläskfilé men skriver sluggen isär, och deras karré och
  // kotlett står utan fläsk framför: det är sajtens egna namn på styckningen,
  // precis som main-ingredients.ts påpekar om söktermerna.
  ['flaskfile', { koket: 'flaskkott/flaskfile', arla: 'flask-file' }],
  ['flaskkarre', { recept: null, koket: 'flaskkott/flaskkarre', arla: 'karre' }],
  ['flaskkotlett', { recept: null, koket: null, arla: 'kotlett' }],
  ['kassler', { koket: '/kassler' }],
  ['revbensspjall', { recept: null, koket: null }],
  ['bacon', { koket: null }],
  ['skinka', { koket: null }],
  ['lamm', {}],
  ['lax', { koket: 'fisk/lax' }],
  ['torsk', { koket: '/torsk' }],
  // Recept.se hann strypa anropen (429) innan sej fick ett rent svar. Null
  // tills någon frågar dem igen: en utebliven länk är billigare än en 404.
  ['sej', { coop: null, recept: null, koket: null }],
  ['kolja', { coop: null, recept: null, koket: null }],
  ['rodspatta', { recept: null, koket: null }],
  ['sill', { koket: '/sill' }],
  ['makrill', { recept: null, koket: null }],
  ['tonfisk', { koket: null }],
  ['rakor', { koket: 'skaldjur/rakor' }],
  ['musslor', { koket: 'skaldjur/musslor' }],
  ['falukorv', { koket: 'korv/falukorv' }],
  ['korv', {}],
  ['tofu', { recept: null }],
  // Tasteline har quornfärs men ingen sida för quorn i stort, och en färssida
  // är inte samma sak som råvaran.
  ['quorn', { recept: null, koket: null, taste: null }],
  ['halloumi', { koket: '/halloumi' }],
  ['linser', { koket: null }],
  ['kikartor', { recept: null, koket: null }],
  ['bonor', { koket: '/bonor' }],
]);

/**
 * Adressen byggs av sajtens rot, dess väg fram till råvarusidorna och
 * sluggen. Recept.se och Köket.se har inget avslutande snedstreck på sina
 * sidor, medan de andra har det, så suffixet står per sajt.
 */
const SITES: Record<RecipeSite, { origin: string; path: string; suffix: string; field: SlugField }> =
  {
    ICA: { origin: 'https://www.ica.se', path: '/recept/', suffix: '/', field: 'ica' },
    Coop: { origin: 'https://www.coop.se', path: '/recept/', suffix: '/', field: 'coop' },
    'Recept.se': { origin: 'https://recept.se', path: '/kategori/', suffix: '', field: 'recept' },
    'Köket.se': {
      origin: 'https://www.koket.se',
      path: '/mat/ingredienser/',
      suffix: '',
      field: 'koket',
    },
    Tasteline: {
      origin: 'https://www.tasteline.com',
      path: '/ingrediens/',
      suffix: '/',
      field: 'taste',
    },
    Arla: { origin: 'https://www.arla.se', path: '/recept/samling/', suffix: '/', field: 'arla' },
  };

/**
 * Alltid samma ordning, så att raden ser likadan ut hela listan igenom.
 *
 * Bokstavsordning, svensk: ingen sajt går före någon annan, och den som letar
 * efter en viss sajt vet var i raden den står utan att läsa hela. Att en rad
 * saknar en sajt flyttar inte de andra — de står kvar i sin ordning.
 */
const ORDER: readonly RecipeSite[] = [
  'Arla',
  'Coop',
  'ICA',
  'Köket.se',
  'Recept.se',
  'Tasteline',
];

/**
 * Sajtens slug för en råvara: det som står i tabellen, annars råvarans eget
 * namn. Null betyder att sajten saknar råvaran.
 */
function slugOf(key: string, slugs: SiteSlugs, site: RecipeSite): string | null {
  const avvikelse = slugs[SITES[site].field];
  return avvikelse === undefined ? key : avvikelse;
}

/**
 * Adressen till en råvarusida.
 *
 * En slug som börjar med snedstreck räknas från sajtens rot i stället för
 * från vägen fram till råvarusidorna. Det är undantaget för Köket.se:s lösa
 * sidor — ingen annan sajt har någon sådan.
 */
function urlFor(site: RecipeSite, slug: string): string {
  const { origin, path, suffix } = SITES[site];
  const vag = slug.startsWith('/') ? slug : `${path}${slug}`;

  return `${origin}${vag}${suffix}`;
}

/**
 * Sajternas recept på en råvara, eller null när ingen av dem har en sida.
 *
 * Varje sajt som har råvaran får en egen länk. Det är råvaran som avgör vad
 * man kan laga, inte var kassan står: har man fått kyckling billigt vill man
 * se kycklingrecept, och då duger allas lika bra. Vilken butik som råkade ha
 * varan nedsatt styr alltså ingenting här.
 */
export function ingredientLinksFor(ingredient: string): IngredientLinks | null {
  const key = normalizeText(ingredient);
  const slugs = SLUGS.get(key);
  if (!slugs) {
    return null;
  }

  const links: SiteLink[] = [];

  for (const site of ORDER) {
    const slug = slugOf(key, slugs, site);
    if (slug) {
      links.push({ site, url: urlFor(site, slug) });
    }
  }

  return links.length ? { ingredient, links } : null;
}

/**
 * Länkarna för en rad nedsatta råvaror, utan dubbletter och i samma ordning
 * som råvarorna kom — alltså störst rabatt först, precis som urvalet.
 */
export function ingredientLinks(ingredients: readonly string[]): IngredientLinks[] {
  const rows: IngredientLinks[] = [];
  const seen = new Set<string>();

  for (const ingredient of ingredients) {
    const key = normalizeText(ingredient);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);

    const row = ingredientLinksFor(ingredient);
    if (row) {
      rows.push(row);
    }
  }

  return rows;
}
