import { ingredientLinks, ingredientLinksFor } from './recipe-sites';
import { mainIngredientNames } from './main-ingredients';

describe('ingredientLinksFor', () => {
  /** En sajts adress för en råvara, eller undefined när de saknar den. */
  const urlHos = (name: string, site: string): string | undefined =>
    ingredientLinksFor(name)?.links.find((link) => link.site === site)?.url;

  const sajter = (name: string): string[] =>
    (ingredientLinksFor(name)?.links ?? []).map((link) => link.site);

  it('ger en länk till varje sajt som har råvaran', () => {
    // Det är råvaran som bestämmer, inte var man handlar: har alla sex
    // kycklingrecept ska alla sex stå där.
    expect(ingredientLinksFor('Kyckling')).toEqual({
      ingredient: 'Kyckling',
      links: [
        { site: 'Arla', url: 'https://www.arla.se/recept/samling/kyckling/' },
        { site: 'Coop', url: 'https://www.coop.se/recept/kyckling/' },
        { site: 'ICA', url: 'https://www.ica.se/recept/kyckling/' },
        { site: 'Köket.se', url: 'https://www.koket.se/mat/ingredienser/kyckling' },
        { site: 'Recept.se', url: 'https://recept.se/kategori/kyckling' },
        { site: 'Tasteline', url: 'https://www.tasteline.com/ingrediens/kyckling/' },
      ],
    });
  });

  it('hoppar över sajten som saknar råvaran', () => {
    // Coop har ingen sida för sej, Recept.se hann aldrig svara, och Köket.se
    // har bara ett fåtal fiskar.
    expect(sajter('Sej')).toEqual(['Arla', 'ICA', 'Tasteline']);

    // Ryggbiff finns hos Coop men inte hos ICA.
    expect(sajter('Ryggbiff')).toEqual(['Arla', 'Coop', 'Tasteline']);

    // Och quorn saknas hos tre av sex: Tasteline har bara quornfärs.
    expect(sajter('Quorn')).toEqual(['Arla', 'Coop', 'ICA']);
  });

  it('håller samma sajtordning i hela listan', () => {
    // Bokstavsordning, och att en rad saknar en sajt flyttar inte de andra.
    const ordning: string[] = ['Arla', 'Coop', 'ICA', 'Köket.se', 'Recept.se', 'Tasteline'];

    for (const name of mainIngredientNames()) {
      const platser = sajter(name).map((site) => ordning.indexOf(site));

      expect(platser).toEqual([...platser].sort((a, b) => a - b));
    }
  });

  it('ger sluggen råvarans eget namn när sajten inte avviker', () => {
    // Tabellen skriver bara ut det som skiljer. Lamm avviker ingenstans, och
    // då ska alla sex adresser byggas av råvarunamnet.
    expect(ingredientLinksFor('Lamm')?.links.map((link) => link.url)).toEqual([
      'https://www.arla.se/recept/samling/lamm/',
      'https://www.coop.se/recept/lamm/',
      'https://www.ica.se/recept/lamm/',
      'https://www.koket.se/mat/ingredienser/lamm',
      'https://recept.se/kategori/lamm',
      'https://www.tasteline.com/ingrediens/lamm/',
    ]);
  });

  it('låter Recept.se och Köket.se slippa det avslutande snedstrecket', () => {
    // De andra fyra har det på sina råvarusidor.
    expect(urlHos('Lax', 'ICA')).toBe('https://www.ica.se/recept/lax/');
    expect(urlHos('Lax', 'Tasteline')).toBe('https://www.tasteline.com/ingrediens/lax/');
    expect(urlHos('Lax', 'Arla')).toBe('https://www.arla.se/recept/samling/lax/');
    expect(urlHos('Lax', 'Recept.se')).toBe('https://recept.se/kategori/lax');
    expect(urlHos('Lax', 'Köket.se')).toBe('https://www.koket.se/mat/ingredienser/fisk/lax');
  });

  it('lägger Köket.se:s råvaror på rätt gren av deras träd', () => {
    // Köket.se nästlar råvaran under en kategori, och vilken gren det blir
    // är deras sak: laxen ligger under fisk, högreven under nötkött.
    expect(urlHos('Högrev', 'Köket.se')).toBe(
      'https://www.koket.se/mat/ingredienser/notkott/hogrev'
    );
    expect(urlHos('Räkor', 'Köket.se')).toBe(
      'https://www.koket.se/mat/ingredienser/skaldjur/rakor'
    );
  });

  it('tar Köket.se:s lösa sidor från roten i stället för från trädet', () => {
    // Sex råvaror saknas i råvaruträdet men har en egen samlingssida direkt
    // på sajtens rot. Sluggens inledande snedstreck är det som skiljer dem
    // från de andra, och det är bara Köket.se som har sådana.
    expect(urlHos('Torsk', 'Köket.se')).toBe('https://www.koket.se/torsk');
    expect(urlHos('Halloumi', 'Köket.se')).toBe('https://www.koket.se/halloumi');
    expect(urlHos('Bönor', 'Köket.se')).toBe('https://www.koket.se/bonor');

    // Undantaget gäller den sajten och den råvaran, inte raden i stort.
    expect(urlHos('Torsk', 'ICA')).toBe('https://www.ica.se/recept/torsk/');
    expect(urlHos('Torsk', 'Arla')).toBe('https://www.arla.se/recept/samling/torsk/');
  });

  it('följer Arlas egna namn på styckningarna', () => {
    // Arla skriver fläskfilé isär och kallar karrén och kotletten vid bara
    // styckningsnamnet. Stavningen är sajtens, inte vår.
    expect(urlHos('Fläskfilé', 'Arla')).toBe('https://www.arla.se/recept/samling/flask-file/');
    expect(urlHos('Fläskkarré', 'Arla')).toBe('https://www.arla.se/recept/samling/karre/');
    expect(urlHos('Fläskkotlett', 'Arla')).toBe('https://www.arla.se/recept/samling/kotlett/');

    // Och de andra sajterna skriver den som råvaran heter.
    expect(urlHos('Fläskfilé', 'Tasteline')).toBe(
      'https://www.tasteline.com/ingrediens/flaskfile/'
    );
  });

  it('bryr sig varken om versaler eller diakriter', () => {
    const med = ingredientLinksFor('fläskfilé')?.links;
    expect(ingredientLinksFor('FLASKFILE')?.links).toEqual(med!);
    expect(med?.[0].url).toBe('https://www.arla.se/recept/samling/flask-file/');
  });

  it('skickar blandfärs till köttfärsrecepten bara där den behövs', () => {
    // ICA, Coop och Recept.se skiljer inte på färserna, och köttfärsrecept
    // fungerar med blandfärs — bättre än ingen länk alls. Tasteline och Arla
    // har en egen blandfärssida och ska inte skickas omvägen. Köket.se saknas
    // i raden: de har ingen färssida över huvud taget.
    expect(ingredientLinksFor('Blandfärs')?.links.map((link) => link.url)).toEqual([
      'https://www.arla.se/recept/samling/blandfars/',
      'https://www.coop.se/recept/kottfars/',
      'https://www.ica.se/recept/kottfars/',
      'https://recept.se/kategori/kottfars',
      'https://www.tasteline.com/ingrediens/blandfars/',
    ]);
  });

  it('svarar null på en råvara ingen av sajterna har', () => {
    expect(ingredientLinksFor('Struts')).toBeNull();
    expect(ingredientLinksFor('')).toBeNull();
  });

  it('har en länk för varje huvudråvara appen söker på', () => {
    // Faller det här har main-ingredients.ts fått en rad som tabellen inte
    // känner till, och den varan skulle bli en rea utan länk.
    const utan = mainIngredientNames().filter((name) => !ingredientLinksFor(name));
    expect(utan).toEqual([]);
  });
});

describe('ingredientLinks', () => {
  it('behåller ordningen från råvarorna', () => {
    // Råvarorna kommer med störst rabatt först, och det är urvalsordningen.
    const rows = ingredientLinks(['Lax', 'Kyckling', 'Korv']);
    expect(rows.map((row) => row.ingredient)).toEqual(['Lax', 'Kyckling', 'Korv']);
  });

  it('tar bort dubbletter', () => {
    expect(ingredientLinks(['Lax', 'lax', 'LAX']).length).toBe(1);
  });

  it('hoppar över råvaror utan länk', () => {
    const rows = ingredientLinks(['Kyckling', 'Struts']);
    expect(rows.map((row) => row.ingredient)).toEqual(['Kyckling']);
  });

  it('klarar en tom lista', () => {
    expect(ingredientLinks([])).toEqual([]);
  });
});
