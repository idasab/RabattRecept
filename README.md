# Rabatter nära dig

Webbapp som svarar på vad man kan laga av veckans rea. Den hämtar
matvaruerbjudandena från butikerna närmast dig, låter dig kryssa i vilka kedjor
du handlar i, och listar de huvudråvaror som är nedsatta — var och en med
länkar till receptsidorna hos sex svenska sajter. Byggd för att sparas på
hemskärmen på en iPhone, men fungerar lika bra i en vanlig webbläsare.

**Appen hämtar inga recept själv.** Den gjorde det förut, från Tasteline och
Zeta, med betygsgräns, säsongsregel och tidsfilter. Det är borttaget — urvalet
blev sällan bra nog att laga efter — och i stället står råvaran med länkar till
sajternas egna råvarusidor, som har både fler recept och bättre. Vad som
försvann och vad som var värt att behålla står under **Receptlistan som togs
bort**.

Själva erbjudandelistan visas inte heller. Den ligger bakom råvarorna som
underlag — komponenten som ritar den finns kvar i
[offer-list.component.ts](src/app/components/offer-list.component.ts), oanvänd
men kompilerad och lintad, för den dagen den ska fram igen.

## Versioner och varför

| Del | Version | Varför just den |
| --- | --- | --- |
| Angular | 19.2 | Kravet är `^18.19.1 \|\| ^20.11.1 \|\| >=22.0.0`, vilket Node 20.18.0 uppfyller. Angular 20 kräver Node `^20.19.0` och 22 kräver `^22.22.3`, så 19 är den högsta versionen den här maskinen kan köra — det fattas en patchversion av Node till 20. |
| angular-eslint | 19.8.1 | Följer Angulars major. Den godtar ESLint `^8.57.0`, så uppsättningen kunde stanna på eslintrc i stället för flat config. Ett obundet `ng add` drar in senaste majorversionen och kräver då nyare Angular. |
| Erbjudanden | Tjek (`squid-api.tjek.com/v2`) | Samma källa som ereklamblad.se. Gratis, ingen nyckel, och skickar CORS-huvuden — därför kan telefonen hämta direkt utan mellanserver. |
| Recept | ICA (`ica.se/recept/<råvara>/`), Coop (`coop.se/recept/<råvara>/`), Recept.se (`recept.se/kategori/<råvara>`), Köket.se (`koket.se/mat/ingredienser/<råvara>`), Tasteline (`tasteline.com/ingrediens/<råvara>/`) och Arla (`arla.se/recept/samling/<råvara>/`) | Bara länkar, inget hämtas och ingenting lagras. Att länka är fritt; en lagrad kopia faller på databasskyddet. Se **Receptsidor per råvara**. |
| Ortssökning | Open-Meteo Geocoding | Gratis, ingen nyckel. Används bara när positionen inte går att få. |
| Ortsnamn från koordinater | Photon (`photon.komoot.io`) | Gratis utan nyckel, läser OpenStreetMap och svarar på tätortsnivå. Namnet är trevligt men inte nödvändigt — misslyckas det heter platsen "Din plats". |

Uppgraderingen från 16 till 19 gick i tre steg, en major i taget, med hela
testsviten som grind mellan stegen. Källkoden behövde nästan ingenting: appen
hade redan inga NgModules, bara standalone-komponenter, `bootstrapApplication`
och provide-funktioner, vilket är det som blev normen i 17. Det som ändrades
var att `HttpClientTestingModule` byttes mot `provideHttpClientTesting` i två
spec-filer, att två utdata döptes om från `toggle` till `toggled` sedan
angular-eslint 18 påpekat att namnet krockar med DOM:s egen händelse, och att
`standalone: true` togs bort eftersom det är förval från 19.

`@angular/router` och `@angular/animations` är borta ur beroendena, för
ingenting importerar dem. `@angular/platform-browser-dynamic` såg lika oanvänd
ut men står kvar: Karma-byggaren genererar en test-main som importerar
`@angular/platform-browser-dynamic/testing`, och utan paketet vägrar hela
testkörningen starta.

Bygget använder fortfarande webpack-byggaren (`:browser`). Angular 19 erbjuder
en migration till den esbuild-baserade byggaren, men den lägger utdata i en
`browser`-underkatalog, och två ställen pekar på dagens sökvägar: artefakten i
publiceringsworkflowen och `webDir` i `capacitor.config.ts`. Båda skulle få
flyttas med, så migrationen är inte körd.

## Kom igång

```bash
npm install
```

Paketen hämtas från `registry.npmjs.org`, vilket `.npmrc` i projektet slår
fast. Utan den ärver npm registret ur maskinens egen konfiguration, och på en
maskin med ett internt paketregister pekas låsfilens URL:er om till en värd
som bara svarar på det nätet. Då går installationen igenom just där och ingen
annanstans — till exempel inte på Macen som bygger iOS-appen.

```bash
npm start
```

Appen svarar på http://localhost:4200. Testerna, 240 stycken:

```bash
npm run test:ci
```

Produktionsbygge hamnar i `dist/rabatt-recept`:

```bash
npm run build
```

Linting med ESLint och @angular-eslint:

```bash
npm run lint
```

## Så fungerar den

1. **Plats.** Webbläsarens geolocation frågar om lov första gången. Nekas det
   går det att söka på en ort i stället — appen ska aldrig bli oanvändbar för
   att ett lov saknas. Pennan fäller ut sökfältet och sätter markören i det.
   Den står först i knappraden uppe till höger, till vänster om ladda om.

   **Omladdningen hämtar platsen med, men skriver inte över ett eget val.**
   En plats som kommer från positionen hämtas om, så att listan följer med när
   man flyttat sig — annars ligger förra veckans resmål kvar tills man märker
   det. En ort man valt själv med pennan står däremot kvar; att låta knappen
   dra tillbaka valet till där telefonen står vore att ta bort det man nyss
   ställde in. Vilket av fallen som gäller sparas i `placeChosen`, så att det
   överlever en omstart. Går positionen inte att få vid en omladdning behålls
   den plats vi har och rean hämtas om för den — vid start är ett felmeddelande
   rätt, för då finns inget annat, men här finns en lista som fungerade nyss.

   **Dra nedåt från toppen för att uppdatera.** Ett band med en pil glider fram
   ovanför sidan medan man drar, pilen tänds i tomat när man dragit långt nog,
   och släpper man där gör appen samma sak som knappen. Dragningen räknas
   halverad, så tröskeln på 80 px motsvarar ungefär 160 px faktiskt finger —
   kortare än så utlöstes den av en slarvig svepning. Gesten är nedåt och inte
   uppåt: uppåt är rullning, och en sida som slutar rulla när man sveper uppåt
   är trasig. `overscroll-behavior-y: none` låg redan på `body` för att dölja
   gummistudsen, så webbläsarens egen omladdning är ur vägen.

   Inga tooltips någonstans. `title` kräver muspekare, och på en telefon blir
   texten osynlig i stället för hjälpsam; samma text ligger i `aria-label`, där
   den faktiskt når fram. Ett test räknar `[title]` i hela appen och faller om
   någon smyger tillbaka en.

   **Ortnamnet bryts aldrig för att ge plats åt knapparna.** Blir raden för
   trång går knappgruppen upp på en egen rad ovanför, och namnet får hela
   bredden under. Det är `flex-wrap: wrap-reverse` på toppraden som gör det:
   `wrap` hade lagt den utbrutna raden nedanför, alltså namnet överst och
   knapparna under, medan `reverse` vänder radordningen utan att röra
   ordningen i koden, där namnet fortfarande är det första man läser.

   Namnet bryts bara om det inte ryms ens på egen rad, och då med
   `overflow-wrap: break-word`. Den räknas — till skillnad från `anywhere` —
   inte in i rubrikens minsta bredd, och får därför aldrig flexbox att krympa
   namnet så fort något annat vill ha plats. Det var precis vad `anywhere`
   gjorde: "Huskvarna" bröts mitt i ordet för att knapparna skulle rymmas.

   Toppraden håller bara rubriken och knapparna, inget annat. Sammanfattnings-
   raden under ortnamnet låg där en tid, och eftersom dess mening är bredare än
   ortnamnet var det den och inte namnet som avgjorde när knapparna bröts ut —
   de hoppade upp på egen rad redan vid 375 px, där allt egentligen rymdes.
   Raden är borttagen nu, men regeln står kvar: lägger man tillbaka något i
   toppraden är det bredden på det man lägger dit som styr brytpunkten.

   Rubriken skalar dessutom med skärmbredden, så att namnet och de tre
   knapparna ryms på samma rad på en vanlig telefon. Vid 38 px blir raden för
   bred redan vid 375 px.

   Mätt vid 320, 375 och 430 px med ortnamn upp till "Skinnskatteberg": namnet
   står alltid på en rad och sidan går aldrig att dra i sidled.
2. **Hämtning.** [`TjekService`](src/app/core/tjek.service.ts) hämtar fyra sidor
   à 100 erbjudanden inom vald radie. Första sidan får fela vidare; att en
   senare sida saknas ger en kortare lista i stället för ett felmeddelande.
3. **Sållning.** [`OffersService`](src/app/core/offers.service.ts) kastar allt
   som inte är mat. Källan täcker bygg, sport och möbler också, och klassningen
   sker på kedjans domän i
   [`grocery-brands.ts`](src/app/core/grocery-brands.ts) — butiksformaten byter
   namn medan `ica.se` står still.
4. **Uteslutna varor faller bort.** Det man angett under Uteslut matvaror
   sållas ur underlaget innan råvarorna väljs.
5. **Kedjelistan byggs på butikerna.** Butikerna hämtas parallellt med
   erbjudandena och ger både vilka kedjor som finns i närheten och avståndet
   till varje kedjas närmaste butik, räknat med haversine i
   [`distance.ts`](src/app/core/distance.ts).

   **Butikerna och inte erbjudandena, för att listan ska växa monotont.**
   Erbjudandena hämtas kapade till fyra sidor, och API:et returnerar dem varken
   i närhetsordning eller i stabil ordning — en bredare radie ger därför inte
   ett större urval utan ett annat. Mätt kring Huskvarna: vid 5 km finns 549
   erbjudanden och 4 kedjor, vid 25 km finns 1000 erbjudanden och 12 kedjor, men
   Willys och Willys Hemma dyker upp först på sida sex och föll bort ur de
   fyra hämtade sidorna. Kedjelistan tappade alltså kedjor när man drog ut
   reglaget. Butikerna växer däremot alltid med radien.

   Taket för antal sidor följer därför radien: fyra sidor vid 2 km, åtta vid 5,
   tolv vid 10 och sexton vid 25. Sidorna hämtas i omgångar om fyra, och nästa
   omgång begärs bara när hela den förra var full — en halvfull sida betyder att
   erbjudandena tagit slut, så en liten ort betalar fortfarande för fyra anrop.
6. **Kryssrutorna.** Kedjorna listas närmast först, med avstånd. Fyra rader
   visas från början och "Visa fler" lägger till fyra i taget.

   **Erbjudandena hämtas först när en kedja är ikryssad.** Kedjelistan kommer
   från butikerna och är billig — tre anrop — medan erbjudandena är den tunga
   hämtningen, upp till sexton sidor vid 25 km. Utan kryss finns ingen rea att
   visa råvaror ur, och då ska ingenting hämtas. Sedan hämtas de en gång per
   plats och radie: att kryssa i en kedja till ändrar bara vilka av de redan
   hämtade varorna som räknas, och kostar ingen hämtning.
7. **Råvarorna.** De ikryssade kedjornas rabatterade huvudråvaror, störst
   rabatt först, blir listan — som mest tio rader, var och en med länkar till
   de sajter som har en sida för just den råvaran.

## Receptlistan som togs bort

Appen visade länge riktiga receptkort: hämtade från Tasteline och Zeta, sållade
på betyg (minst 3,5 av 5 från minst fem röster), rensade från recept ur säsong
och filtrerade på tillagningstid. Allt det är borttaget, och skälet är enkelt —
recepten var sällan bra nog att laga efter.

Det följde av kraven på en källa, inte av slarv i urvalet. Källan måste ha
betyg på femgradig skala och svara med CORS-huvuden, eftersom appen är en ren
statisk sida utan mellanserver, och efter genomgången nedan återstod två
sajter. Två sajters utbud är inget urval. Zeta är dessutom ett varumärke och
inte en allmän receptsajt, så dess recept lutar åt medelhavsmat och använder
ofta deras egna produkter. Sajternas egna råvarusidor har i stället det som
saknades: fler recept, ordnade av någon som kan sin sajt, och ingen betygsgräns
som tömmer listan just den vecka varan är billig.

Med recepten gick allt som bara fanns för deras skull: receptkorten,
`RecipesService` med sina två källor, säsongsregeln i `seasons.ts`, tidsfiltret
`< 30 / 30–60 / > 60` och betygs- och röstgränsen — arton filer och ett
åttiotal test. Kvar står urvalet av råvaror, som är det som avgör vad listan
visar, samt uteslutningarna och svenskfiltret, som nu bara gäller
erbjudandena. Vill någon tillbaka dit ligger allt i git-historiken; den här
genomgången av källorna är det som annars hade gått förlorat:

- **Tasteline** har ett öppet WP-API med en ingredienstaxonomi, och det var den
  bästa källan av dem som gick att använda. Taxonomin är finkornig och
  sökningen rangordnar dåligt: "lök" ger "bananschalottenlök" långt före själva
  "lök". Fältfiltrering (`_fields`) var en förutsättning — utan den skickas
  hela receptet med steg och näringsvärden, 165 kB för tjugo recept i stället
  för 7 kB — utom på bildendpointen, där `media_details` försvinner så fort
  `_fields` används och man blir sittande med originalet på 2560 px.
- **Zeta** saknar taxonomi, så sökningen var fritext och varje träff fick
  kontrolleras mot receptets egen ingredienslista. Betygen låg som färdig HTML
  med summorna i attribut (`data-total-votes="7" data-total-points="28"`
  betyder 4,0 av 5).
- **Köket.se** har den bästa betygsdatan av alla — `ratingValue` och
  `ratingCount` rakt av — men skickar inga CORS-huvuden på någon endpoint.
  Webbläsaren hämtar sidan men vägrar låta appen läsa svaret, och en
  mellanserver har appen medvetet inte.
- **ICA, Coop, Arla, Recept.se, Allt om Mat, Godare, Mitt kök, Kokaihop och
  Santa Maria** har inget öppet API alls. Fem av dem bidrar ändå, som länkar.
- **Matgeek.se** svarar med CORS och kör WP Recipe Maker, men har betygen
  avstängda (`count: 0`).

## Receptsidor per råvara

Det här är vad appen visar: en rad per nedsatt huvudråvara, och under
råvarunamnet länkarna till de sajter som har en egen sida för just den
råvaran — `ica.se/recept/kyckling/`, `recept.se/kategori/torsk`,
`koket.se/mat/ingredienser/fisk/lax`, `tasteline.com/ingrediens/rakor/`,
`arla.se/recept/samling/karre/`. Tabellen ligger i
[recipe-sites.ts](src/app/core/recipe-sites.ts) och visas av
[ingredient-links.component.ts](src/app/components/ingredient-links.component.ts).

**Raderna står i rabattordning, störst rabatt först** — inte i bokstavsordning,
till skillnad från sajterna inne i raden. Ordningen kommer från
[offer-filter.ts](src/app/core/offer-filter.ts), där erbjudandena sorteras på
rabatt innan råvarorna plockas ut, och den är ett urval och inte pynt: det är
de varorna det är värt att laga mat av. Erbjudanden utan ordinarie pris har
ingen rabattsiffra och hamnar sist i stället för att räknas som noll procent,
och lika stora rabatter faller tillbaka på varurubriken i bokstavsordning.

**Länkar och inte recept.** Att länka är fritt — *Svensson* (C-466/12) — och
kostar varken lagring, uppdatering eller trafik från deras servrar. Att i
stället skörda sidorna vid bygget och lagra en kopia faller på databasskyddet
i 49 § URL, som skyddar sammanställningen även när de enskilda recepten saknar
verkshöjd; att posten bantas till ett par hundra byte hjälper inte, eftersom
det är urvalets omfattning som är det skyddade. Fem av de sex skickar dessutom
inga CORS-huvuden, så appen kan inte hämta deras sidor ens som text — formatet
spelar ingen roll, det är ursprunget webbläsaren stoppar.

Mätningen som ledde hit, för den som vill slippa göra om den: en skörd av
kedjornas receptsidor hade varit 23 350 respektive 41 700 sidor, cirka 15 GB
trafik, och gett ett index på runt 7 MB mot appens hela bygge på 608 kB. Av de
hämtade sidorna klarade 40 % den betygsgräns som då gällde.

**Tabellen skriver bara ut det som avviker.** Normalfallet är att sajten har
råvaran och att sluggen är råvarans eget namn i avdiakritiserad form —
`flaskfile`, inte `fläskfilé` — och det är så fem av sex sajter stavar nästan
alltid. En rad som `['lamm', {}]` betyder alltså inte att någon antagit att de
sex har lamm, utan att alla sex svarat 200 på just den adressen. Det raden
skriver ut är undantagen: en sträng är en annan sökväg hos den sajten, null att
de saknar råvaran.

**Varje adress är provad, ingen är härledd.** Stavningen är sajtens egen,
precis som [main-ingredients.ts](src/app/core/main-ingredients.ts) påpekar om
råvarunamnen. ICA, Recept.se, Köket.se och Tasteline svarar 404 på en okänd
slug och Arla svarar 301, så fem av sex går att fråga rakt av. Coop serverar
samma skal på varje adress och kan alltså inte svara på om en sida finns, så
deras är tagna ur `coop.se/recept/sitemapcategories/`, som listar alla 1 024
kategorier de har.

**Arla och Köket.se kallar saker sitt.** Arla skriver fläskfilén isär
(`flask-file`) och låter karrén och kotletten stå utan fläsk framför (`karre`,
`kotlett`) — det är deras namn på styckningen, och sådant gissar man inte sig
till. Tasteline stavar som råvaran heter överallt utom att de saknar quorn:
de har `quornfars`, men en färssida är inte samma sak som råvaran, så där står
null.

**Köket.se har två sorters råvarusidor, och därmed två sorters slug.** De
flesta ligger i ett träd under `/mat/ingredienser/`, ofta med en kategori före
råvaran: `fisk/lax`, `notkott/hogrev`, `flaskkott/flaskfile`. Sex råvaror
saknas i trädet men har en egen samlingssida direkt på sajtens rot — torsken
är `koket.se/torsk`, för `/mat/ingredienser/fisk/torsk` svarar 404. I tabellen
står de med ett inledande snedstreck (`/torsk`), och det snedstrecket är hela
undantaget: en sådan slug räknas från sajtens rot i stället för från
råvaruträdet. Rotnivån delar namnrymd med de enskilda recepten, så de sex är
tagna ur `koket.se/sitemap.xml` och var och en kontrollerad att vara en
samlingssida (`ItemList` i sidans ld+json) och inte ett recept som råkar heta
som råvaran.

Täckningen av de 36 huvudråvarorna, mätt med skriptet i samma mätning:

| Sajt | Råvaror med länk | Saknas |
| --- | --- | --- |
| ICA | 35 | Ryggbiff |
| Coop | 32 | Nötfärs, entrecôte, sej, kolja |
| Recept.se | 21 | Anka, nötfärs, högrev, entrecôte, ryggbiff, fläskkarré, fläskkotlett, revbensspjäll, sej, kolja, rödspätta, makrill, tofu, quorn, kikärtor |
| Köket.se | 18 | Anka, nötfärs, blandfärs, köttfärs, entrecôte, ryggbiff, fläskkotlett, revbensspjäll, bacon, skinka, sej, kolja, rödspätta, makrill, tonfisk, quorn, linser, kikärtor |
| Tasteline | 35 | Quorn |
| Arla | 36 | — |

Arla har alla trettiosex, så ingen råvara står utan länk; ett test håller fast
vid det. Sej hos Recept.se är obekräftad snarare än saknad — sajten började
strypa anropen (429) innan den frågan fick ett rent svar, och tills någon
frågar igen är ingen länk billigare än en 404. Blandfärs saknar egen sida hos
ICA, Coop och Recept.se och skickas där till köttfärsrecepten, som fungerar
lika bra; Tasteline och Arla har en egen blandfärssida och behöver ingen sådan
omväg, och Köket.se har ingen färssida alls.

**Råvaran bestämmer, inte butiken.** Varje sajt som har råvaran får en egen
länk, så samma rad pekar oftast åt flera håll. Var rean råkade stå styr
ingenting: har man fått kyckling billigt vill man se kycklingrecept, och då
duger allas lika bra. Saknar någon råvaran blir det bara de andras länkar, och
har ingen av dem den blir det ingen länk alls — hellre det än en länk till en
404. Sajterna står alltid i samma ordning, och den är bokstavsordning: Arla,
Coop, ICA, Köket, Recept.se, Tasteline. Ingen sajt går före någon annan, och
den som letar efter en bestämd sajt vet var i raden den står utan att läsa
hela. Saknar en rad en sajt flyttar det inte de andra. Ett test går igenom hela
[`mainIngredientNames()`](src/app/core/main-ingredients.ts) och faller om
tabellen släpar efter när en ny råvara läggs till.

**Sex sajter, sex färger.** Kedjorna bär sin egen — samma tomat och gröna som
de har i kedjelistan ovanför, så att pillret syns höra ihop med butiken man
kryssat i — och receptsajterna har var sin ton ur samma varma palett: bär för
Recept.se, saffran för Köket, örtgrönt för Tasteline och plommon för Arla.
Tonerna är mörkare än palettens egna, eftersom `--saffron` och `--herb` är för
ljusa för text på ljus botten, och bottnen är samma ton utspädd. Plommon är den
enda färgen som inte redan fanns. Ingen blå eller grå: de är de enda som hade
synts som främmande mot det gräddvita.

Pillret bär varumärket och inte adressen, så Köket.se står som **Köket**;
toppdomänen är kvar bara hos Recept.se, där varumärket behöver den för att
betyda något. Skärmläsaren får hela sajtnamnet ur länkens aria-label.

**Råvaran står över sina länkar, inte bredvid dem.** Sex piller behöver omkring
370 px och hade 267 kvar bredvid ett råvarunamn på en telefon, så raden blev
ett litet block i stället: namnet på en rad, länkarna under. Där får de 343 px
och lägger sig på två rader, fyra och två, i stället för att brytas ojämnt
bredvid namnet. På en bredare skärm står alla sex på en rad.
Listan hette tidigare "Fler recept på råvarorna" och stod under receptkorten
som ett komplement. Med korten borta är den inte längre ett komplement utan
innehållet, och rubriken är appens: **Recept på det som är billigt**.

Övriga svenska sajter med samma struktur, om listan ska växa: Receptfavoriter
(`/recept/<råvara>/`). Willys, Hemköp, City Gross och Lidl har ingen — och
Kokaihop, Matklubben och Matgeek ser ut att ha det men serverar ett enskilt
recept på vilken adress som helst.

Recept.se stod först i den sista gruppen, och det var fel: mätningen testade
deras `/recept/`-väg, som mycket riktigt svarar med ett recept på vad som
helst, medan kategorierna ligger under `/kategori/`. Lärdomen är att en sajt
kan ha båda sorternas vägar, och att "serverar allt på vilken adress som
helst" gäller den väg man testade, inte sajten.

Köket.se stod i sin tur i gruppen som "har ingen", och även det var fel: de
har både ett råvaruträd under `/mat/ingredienser/` och lösa sidor på roten.
Samma lärdom åt andra hållet — ett nej gäller den form man provade, och en
sajt kan ha mer än en form. Det misstaget avslöjar sig heller inte självt:
en felaktig slug ger en 404 så fort någon klickar, medan en sajt som
felaktigt sagts sakna sidor bara uteblir ur appen.

## Vilka råvaror som räknas

**Bara rabatterade huvudråvaror kommer med.** En rätt byggs kring något som är
nedsatt — kyckling, fläskfilé, köttfärs — inte kring smöret eller grädden i
den. Sådana ingredienser finns i nästan varje recept och säger inget om vad man
ska laga, så resten av rean sållas bort i
[ingredient-candidates.ts](src/app/core/ingredient-candidates.ts), hur stor
rabatten än är. Som mest tio råvaror visas, och eftersom erbjudandena kommer
med störst rabatt först är det de bästa fynden som blir kvar.

[main-ingredients.ts](src/app/core/main-ingredients.ts) håller listan över
vad som räknas: kött, fisk, fågel, korv och de vegetariska huvudråvarorna.
Ägg stod där till en början men är struket: ett ägg på rea säger inte vad
man ska laga. Matchningen görs per ord och godtar både början och slutet,
för svenska varunamn sätter ihop råvaran åt båda hållen — "kycklinglårfilé"
börjar med den, "blandfärs" slutar med den. Ordningen i listan avgör vid
flera träffar, så falukorv blir Falukorv och inte Korv.

Att godta ordets början och slut kräver undantag, och de står i samma
lista i två former. `except` stryker ordet: kaffebönor är inte bönor,
korvbröd är inte korv, kontaktlinser är inte linser, och "färsk" börjar på
"färs" utan att ha med köttfärs att göra. Att det är ordet och inte
rubriken som stryks är poängen — "Färsk köttfärs" är fortfarande köttfärs.

`notWith` slår i stället ut hela posten när ordet står var som helst i
rubriken, och behövs när sammansättningen skrivs isär. "Kaffebönor" fångas
av `except`, men **"Kaffe Hela bönor" stod i den riktiga rean** och har
kaffet i ett eget ord — varje ord för sig är oskyldigt, och bara rubriken
som helhet avslöjar att det är kaffe. Eftersom det slår ut posten helt
används det bara där ordet aldrig kan stå bredvid råvaran på riktigt.

Alla undantagen har dykt upp i riktiga erbjudanden. Ändringen mättes mot
841 unika varurubriker från Stockholm, Göteborg, Malmö och Uppsala: av de
139 som klassades som en huvudråvara föll exakt en bort, kaffet.

En ny rad i listan behöver en rad i [recipe-sites.ts](src/app/core/recipe-sites.ts)
också, annars blir varan en rea utan länkar. Ett test faller när tabellen
släpar efter.
## Rabattsidan

Knappen **Visa rabatter** vid rubriken leder till rean själv: varorna som
råvarulistan bygger på, en kedja i taget. Kedjorna ligger hopfällda var för
sig — man handlar i en butik åt gången — och en utfälld kedja visar sin rea
indelad i varugrupper. Avdelningar man fäller ihop stannar ihopfällda och
gäller alla kedjor: det är hushållsvaror man inte bryr sig om, inte
hushållsvaror hos Lidl. Sidan ligger i
[discount-page.component.ts](src/app/components/discount-page.component.ts).

**Bara huvudråvaror** är ett filter överst på sidan. Påslaget visas bara det
som [main-ingredients.ts](src/app/core/main-ingredients.ts) känner igen som
något man bygger en måltid kring, alltså exakt samma gräns som råvarulistan
drar — kaffe, tvättmedel och bananer faller bort. Den som kommit hit för att
se vad som är värt att laga av slipper då bläddra förbi resten av rean.

Filtret är en lins på sidan och inte ett urval i appen: siffran på knappen
"Visa rabatter" räknar fortfarande hela rean, för det är den man vill veta
storleken på innan man går in, och råvarulistan rörs inte alls. Själva
sållningen görs ändå i [app.component.ts](src/app/app.component.ts), som äger
erbjudandena; sidan ritar knappen och säger till när den trycks, precis som
den gör med varugrupperna. Valet sparas mellan besöken av samma skäl som de
hopfällda avdelningarna — den som vill se maten vill se maten nästa gång
också.

Kedjorna står kvar i listan även när filtret tömt dem, eftersom en kedja som
försvinner är en gåta medan en kedja med noll är ett svar. Blev allt noll
säger sidan det i klartext och påminner om att filtret går att stänga av.

## Inställningar

Avståndet väljs med ett reglage. Stegen — 2, 5, 10 och 25 km — är inte jämnt
fördelade, så reglaget går på index och siffrorna står som skala under. Under
dragningen ändras bara det som visas; erbjudandena hämtas om först när man
släpper, annars hade varje steg på vägen blivit ett anrop.

Platsknappen sitter på rubrikraden och är fylld som reglaget, eftersom en
textlänk bredvid en versalrubrik lätt läses som ännu en rubrik.

Kugghjulet uppe till höger öppnar inställningsmenyn. En **prick** på kugghjulet
visar att något är påslaget, så att en inställning som ändrar hela listan inte
kan glömmas bort bakom en stängd meny.

Det stod en siffra där först, men den räknade både uteslutna varor och
svenskfiltret och gick därför inte att tolka: tre uteslutna varor plus filtret
blev fyra. Att något är påslaget är det man behöver veta, och hur många säger
inte mer än så. Antalet står kvar i knappens upplästa etikett —
"Inställningar, 4 aktiva" — där det får plats att förklaras.

Menyn stängs med Esc, med krysset eller genom att man trycker utanför. Fokus
flyttas till panelen när den öppnas — inte till textfältet, för då fäller
tangentbordet upp sig och döljer halva menyn — och tillbaka till kugghjulet när
den stängs.

### Bara svenskt kött

Kryssrutan kräver att **kött, chark och fågel** är märkta svenska för att
räknas — i rubriken eller i beskrivningen: "Svensk nötfärs", "Ursprung
Sverige", "Sverige/Kronfågel".

Kravet gäller bara kött. Fisk, ägg, ost och grönsaker släpps igenom oavsett,
eftersom butikerna sällan skriver ut ursprunget på dem. Ett generellt
ursprungskrav hade tagit bort nästan allt utan att säga något om varorna: i en
mätning på 374 erbjudanden i Göteborg var bara 53 svenskmärkta, medan enbart 6
angav ett annat ursprung. Med kravet begränsat till kött föll 21 erbjudanden
bort i stället för 322.

Vad filtret inte gör är att gissa. Kött utan ursprungsuppgift räknas som okänt
och alltså inte som svenskt — det svarar på *vad vi vet är svenskt*, inte på
*vad som är svenskt*.

Vilka råvaror som räknas som kött står som `meat` i
[main-ingredients.ts](src/app/core/main-ingredients.ts). Fisk och skaldjur gör
det inte, i ordets svenska betydelse.

### Uteslutna matvaror

Här anger man varor man inte vill se — för allergier, för att man inte äter
dem, eller för att man tröttnat. Listan sparas mellan besöken och fältet
föreslår de råvaror appen känner igen.

Uteslutningen gäller erbjudandet: är fläsk uteslutet blir fläskfilén aldrig en
rad i listan, hur billig den än är. Den prövade förut också receptens
ingredienslistor — Tastelines termer som id:n, Zetas i klartext, och bådas
rubriker som extra nät — men med receptkorten borta finns inga recept i appen
att pröva, bara varor.

Ett ensamt ord matchar ordets början och slut, precis som råvaruigenkänningen.
Det gör att "fläsk" fångar både "Fläskytterfilé" och "Bacon/Stekfläsk" — vilket
är rätt, för bacon är fläsk — men också att ett kort ord tar med mer än man
tror.

**En uteslutning får bestå av flera ord, och då måste alla finnas i
erbjudandet.** Det är skillnaden mellan att välja bort en råvara och att välja
bort ett visst utförande av den: `kyckling` stoppar all kyckling, medan
`färsk kyckling` lämnar den frysta kvar. Ordföljden spelar ingen roll.

Både rubriken och beskrivningen läses. Det är nödvändigt, för det är i
beskrivningen butikerna skriver om varan är färsk eller fryst — rubriken
"KYCKLINGFILÉ" säger ingenting, beskrivningen "IVARS • 2 kg • Djupfryst" säger
allt. Tjeks egna `category_ids` är tomma på samtliga erbjudanden och går alltså
inte att använda.

Vissa ord räknas som samma sak. **Kyld och färsk är samma tillstånd** för kött
och kyckling — butikerna väljer ord olika, och den som utesluter det ena menar
båda. Detsamma gäller fryst och djupfryst. Synonymerna står i
[food-exclusions.ts](src/app/core/food-exclusions.ts).

Priset för att beskrivningen läses är att den också nämner sådant som inte är
varan — märke, ursprung, jämförpris — så en uteslutning kan träffa bredare än
man tänkt. Att utesluta för mycket är dock det säkra felet när skälet är en
allergi.

## Favoriter

Stjärnan bredvid en kedja gör den till favorit. Favoriter ligger alltid överst
och visas alltid: har du fler än fyra favoriter börjar listan på så många rader
som du har favoriter, annars på fyra. En favorit gömd bakom "Visa fler" vore
ingen favorit.

Regeln för vad som är ikryssat är avsiktligt enkel: **när appen öppnas är
precis dina favoriter ikryssade, ingen annan.** Kryssar du i en kedja till
under besöket gäller det tills appen öppnas nästa gång; favoriterna är det som
består. En favorit som inte finns på orten du är på faller bort ur urvalet men
ligger kvar som favorit till nästa gång.

Utan favoriter finns inget att gå på, och då kryssas allt i första gången —
annars möts en ny användare av en tom skärm och en app som ser trasig ut. En
återvändare utan favoriter får tillbaka sitt senaste urval.

Senast hämtade lista sparas också, så att appen har innehåll direkt när den
öppnas — och något att visa alls när nätet inte svarar.

## På hemskärmen

Öppna appen i Safari på iPhone, tryck på dela-knappen och välj **Lägg till på
hemskärmen**. `apple-mobile-web-app-capable` gör att den startar utan
adressfält, och `viewport-fit=cover` plus `env(safe-area-inset-*)` håller
innehållet fritt från hakskäran och hemindikatorn.

Notera att Safari kommer ihåg platstillståndet per webbplats. Har du nekat
platsen en gång måste den slås på igen under Inställningar → Safari →
Plats, annars är ortssökningen vägen framåt.

**Länkarna lämnar aldrig appen.** Varje piller i råvarulistan har
`target="_blank"`, så receptsidan öppnas vid sidan av i stället för att ersätta
appen. Listan, orten och kryssen står kvar precis som de var när man kommer
tillbaka, och ingenting hämtas om. Hur själva återgången ser ut är plattformens
sak: från hemskärmen lägger iOS receptsidan som ett lager ovanpå appen med en
**Klar**-knapp uppe till vänster, i en vanlig webbläsare blir det en ny flik
att växla till, och i Xcode-appen tar appens egen läsare över — se **Läsaren i
appen**.

Alternativet, att låta länkarna öppnas i samma vy, vore sämre just på
hemskärmen: där finns varken adressfält eller bakåtknapp, så man skulle sitta
fast på receptsajten med bara svepgesten kvar. Och skulle iOS slänga ut appen
ur minnet ändå ligger plats, kedjor, favoriter och uteslutningar i
`localStorage` — man möts av samma inställningar, bara rean hämtas om.

## Läsaren i appen

I appen öppnas receptlänkarna i en läsare ovanpå råvarulistan i stället för i
Safari. Det normala är att pröva två eller tre sajter innan man hittar ett
recept man vill laga, och varje länk som lämnar appen kostar den resan ut och
tillbaka igen.

Listen har fyra knappar och ingen titel, för mitten är upptagen:

| Var | Knapp | Vad den gör |
| --- | --- | --- |
| Vänster | Jordglob | Flyttar över sidan till Safari och stänger läsaren. |
| Mitten, vänster om mittlinjen | Chevron vänster | Backar ett steg inuti sajten. Nedtonad när det inte finns något att backa till. |
| Mitten, höger om mittlinjen | Chevron höger | Går fram ett steg igen. Nedtonad tills man backat minst en gång. |
| Höger | Kryss | Stänger läsaren och lämnar en i råvarulistan, med de andra sajterna kvar att pröva. |

**Pilarna sitter i mitten och inte till vänster.** Till vänster hade bakåtpilen
sett ut som iOS egen bakåtknapp, och de två gör olika saker: den här backar en
sida inuti receptsajten, medan en bakåtknapp på den platsen tar en ur vyn.
Samma två rörelser finns också som svep från vänster- och högerkanten.

De två står grensle över listens mittlinje, en på var sida, i stället för att
den ena centreras och den andra hängs på. Då sitter mitten mitt, och båda
behåller sina 44 punkter att träffa.

**Jordgloben tar med sig sidan man läser**, inte den man gick in på — har man
klickat sig vidare från råvarusidan till ett recept är det receptet som ska
över — och stänger läsaren på vägen, för en läsare kvar bakom Safari är en
sida man redan gått vidare från.

### Varför den är egen kod

Läsaren är skriven för hand i Swift och inte hämtad som ett plugin. Listen
skulle se ut på ett bestämt sätt, och inget färdigt plugin låter en lägga
knapparna där. `@capgo/inappbrowser`, det enda som alls tar emot en egen
extraknapp, lägger den alltid bland de högra, har ingen knappslot i mitten
alls, och avvisar anropet om man ber om extraknappen samtidigt som
bakåtknappen är framme: *buttonNearDone is not compatible with toolbarType:
navigation*. Alla tre delarna av listen stupade alltså på samma plugin.

Tre filer under [ios/App/App](ios/App/App), alla inlagda i Xcode-projektet:

- **ReaderPlugin.swift** är bron. Den tar emot `open` från appen med adress,
  färger och knappnamn, och visar vyn.
- **ReaderViewController.swift** är vyn: webbvyn, listen och de fyra knapparna.
- **ViewController.swift** anmäler bron. Den finns bara för den raden.

### Anmälan är inte valfri

**Capacitor letar inte efter plugin i app-målet.** Den registrerar de inbyggda,
och sedan precis de som står i `packageClassList` i capacitor.config.json — en
lista som `cap sync` skriver ur de npm-paket som är plugin. Läsaren är varken
det ena eller det andra, så den hittas aldrig av sig själv.

Därför ärver `ViewController` av `CAPBridgeViewController` och gör ett enda
anrop i `capacitorDidLoad`:

```swift
bridge?.registerPluginInstance(ReaderPlugin())
```

`registerPluginInstance` och inte `registerPluginType`: den senare backar ur
direkt när `autoRegisterPlugins` är på, vilket den är som förval.

Klassen måste också komma till användning, och det är lättare sagt än gjort:
rotvyn byggs i kod av `SceneDelegate`, inte ur storyboarden. Scenen får visserligen
en vy ur Main.storyboard — `UISceneStoryboardFile` står i Info.plist — men
`scene(_:willConnectTo:options:)` byter ut hela fönstret mot ett eget, så den
vyn kastas innan den hunnit visas. Raden som avgör vilken klass appen kör är
alltså den här, i SceneDelegate.swift:

```swift
window?.rootViewController = ViewController()
```

Main.storyboard pekar på samma klass, men bara för att de två inte ska säga
emot varandra. Pekar en av dem tillbaka på `CAPBridgeViewController`
försvinner läsaren utan att något annat går sönder — och pekar storyboarden
rätt medan scenen pekar fel ser det ut som om rättningen redan är gjord.

Att missa anmälan ser inte ut som ett fel, och det är det som gör den värd ett
eget stycke: `Reader.open()` avvisas med att plugin:et saknas, och ett tryck på
ett piller gör ingenting alls. Appen tar därför reda på saken i förväg med
`Capacitor.isPluginAvailable('Reader')` och låter pillret förbli en vanlig länk
när svaret är nej. Hellre en flik i Safari än en knapp som inte leder
någonstans.

Men en app som tyst beter sig som webben är nästan lika svår att komma
underfund med, så `BrowserService` skriver en varning i konsolen när den är i
appen utan att hitta läsaren. Den nämner SceneDelegate.swift vid namn,
eftersom det är den filen man ska öppna.

Tre saker som plugin:et gjorde åt oss och som därför står här nu:

- **Sajtens egna `target="_blank"` stannar i läsaren.** WebKit frågar
  `createWebViewWith` om en vy att lägga den nya sidan i, och svarar man bara
  nej blir länken ett dött klick.
- **`tel:`, `mailto:` och appslänkar lämnas till systemet.** Webbvyn kan inte
  göra något med dem, och utan överlämningen dör de tyst.
- **Ett laddstrå under listen.** Receptsidorna är tunga på mobilnät, och utan
  något som rör sig ser läsaren ut att ha hängt sig.

Knapparna sköter sig själva i Swift och frågar inte appen om lov. Jordgloben
kunde inte ha frågat: `window.open` från appens webbvy hade uteblivit tyst,
eftersom WKWebView bara släpper igenom nya fönster som ett finger öppnat — och
fingret var i läsarens list, inte i webbvyn. `UIApplication.shared.open` i
Swift har ingen sådan spärr.

Det som ändå skickas med från
[browser.service.ts](src/app/core/browser.service.ts) är de fyra knappnamnen
för skärmläsaren, så att appens svenska texter håller ihop på ett ställe, och
listens två färger: iOS ser inga CSS-variabler, så ändras paletten i
[styles.css](src/styles.css) ska de två följas åt.

**På webben är pillret en vanlig länk som förut.** En webbsida kan inte visa
en annan sajt inuti sig: Recept.se, Köket.se, Arla och Coop förbjuder det med
`X-Frame-Options` och `frame-ancestors`, så en läsare byggd på en `iframe`
hade mött en vit ruta hos fyra av de sex sajterna. Fliken man stänger för att
komma tillbaka är webbläsarens egen version av samma sak, och `rel="noopener"`
står kvar på pillret. Koden känner skillnaden på `Capacitor.isNativePlatform()`,
samma väg som `LocationService` väljer mellan appens plats och webbläsarens.

Skärmläsaren får veta vilket det blev: pillrets aria-label slutar på "öppnas i
appens läsare" i appen och "öppnas i ny flik" på webben. Det är skillnad på en
flik man växlar bort från och en läsare man stänger.

## iPhone-app i Xcode

Genvägen på hemskärmen är en webbsida med en ikon. Ska appen ligga i App
Store, fråga om platsen som en app frågar och synas i appväxlaren, behövs ett
Xcode-projekt runt samma kod. Det gör [Capacitor](https://capacitorjs.com):
webbygget hamnar i en WKWebView och resultatet är en iOS-app, inte en genväg
till en sajt. Koden är densamma — appen och sidan på GitHub Pages byggs ur
samma `src/`, och en rättning i appen är en rättning på webben.

Allt som går att förbereda från Windows är förberett. Resten kräver en Mac,
eftersom Xcode bara finns där.

### Vad som ligger i repot

| Fil eller kommando | Vad den gör |
| --- | --- |
| `capacitor.config.ts` | Bundle-ID, appnamn, bakgrundsfärg och webbvyns kanter. |
| `ios/` | Xcode-projektet. Det ligger i repot, för inställningarna i det är gjorda för hand och ska inte behöva göras om. |
| `npm run build:ios` | Webbygget för appen, till `dist/native`. |
| `npm run sync:ios` | Bygger och kopierar in bygget i `ios/`. Körs före varje körning i Xcode. |
| `npm run open:ios` | Öppnar projektet i Xcode. Bara på macOS. |
| `python tools/generate-ios-assets.py` | Ritar om appikonen och startbilden, när `generate-icons.py` ritat om motivet. |

Bygget för appen är inte samma som det för Pages. Pages-bygget har base href
`/RabattRecept/` eftersom det ligger i en underkatalog; i appen ligger
filerna i roten. En base href som pekar fel ger en vit skärm utan
felmeddelande, så de hålls isär: `--configuration native` sätter `/` och
skriver till `dist/native`, som `webDir` pekar på.

Samma bygge stänger av service workern. I appen ligger filerna redan lokalt i
paketet, så offlineskalet fyller ingen funktion — och en service worker som
cachat dem skulle servera den gamla appen efter en uppdatering från App Store.

### Första gången på Macen

1. Installera Xcode från App Store, och Node 22 eller senare. CocoaPods
   behövs inte: Capacitor 8 drar in plugin-koden med Swift Package Manager.
2. Hämta repot, `npm install`, `npm run sync:ios`, `npm run open:ios`.
3. I Xcode, markera målet **App** → **Signing & Capabilities**: kryssa i
   *Automatically manage signing* och välj ett Team. Ett vanligt Apple-ID
   räcker för att köra appen på sin egen telefon i sju dagar åt gången. För
   TestFlight och App Store krävs Apple Developer Program, 99 dollar om året.
4. Koppla in iPhonen, välj den som mål och tryck på Run. Första gången måste
   utvecklarcertifikatet godkännas på telefonen, under **Inställningar →
   Allmänt → VPN och enhetshantering**.

Sedan är rutinen `npm run sync:ios` efter varje ändring i `src/`, och Run i
Xcode. Webbygget kopieras till `ios/App/App/public`, så ändringar som inte
synkats syns inte i appen.

### Inställningar som är gjorda, och varför

- **Bundle-ID `se.rabattrecept.app`.** Det är gissat och går att byta — men
  bara nu. Efter första uppladdningen till App Store Connect hör det till
  appen för all framtid. Det räcker inte att ändra i `capacitor.config.ts`
  när `ios/` redan finns: det sitter också i Xcode-projektet, under
  **Signing & Capabilities → Bundle Identifier**.
- **Bara iPhone, bara stående.** Manifestet begär stående på webben och
  listorna är ritade för en telefon på höjden. En app som också säger sig
  vara en iPad-app måste klara alla fyra riktningar och en stor skärm, och
  det gör den inte. Ändras i Xcode under **General → Supported Destinations**.
- **Ljust läge, alltid.** Stilmallen sätter `color-scheme: light`, så
  `UIUserInterfaceStyle` är `Light` i `Info.plist`. Utan den ritar iOS
  tangentbord och systemdialoger mörka ovanpå ett gräddvitt gränssnitt.
- **Platsfrågans text.** `NSLocationWhenInUseUsageDescription` är texten i
  systemdialogen. Den måste finnas — utan den kraschar appen i stället för
  att fråga — och den säger vad positionen används till. Koordinaterna
  skickas till erbjudande-API:et för att hitta butikerna, så den lovar inte
  att de stannar i telefonen.
- **Positionen går genom Capacitors plugin i appen.** `LocationService` väljer
  väg med `Capacitor.isNativePlatform()`. I en WKWebView inuti en app svarar
  `navigator.geolocation` inte pålitligt: lovet hör till appen och ska frågas
  av appen. På webben är allt som förut.
- **Receptlänkarna går samma väg.** `BrowserService` väljer med samma fråga
  mellan appens läsare och en ny flik. Läsaren är egen Swift-kod under
  `ios/App/App` och drar inga plugin alls — geolocation är fortfarande det
  enda i `ios/App/CapApp-SPM/Package.swift`. Se **Läsaren i appen**.

### Titta på appbygget utan Mac

Att bygget för appen renderar går att se i en vanlig webbläsare, innan någon
Mac är inblandad:

```bash
npm run build:ios
python -m http.server 4310 --directory dist/native
```

Konsolen klagar då på att `ngsw-worker.js` saknas. Det är väntat och gäller
bara här: appbygget innehåller ingen service worker, och villkoret som hoppar
över registreringen frågar efter appen. En vanlig webbläsare är inte appen, så
den försöker ändå. I iOS-appen svarar `Capacitor.isNativePlatform()` ja och
registreringen uteblir.

### Vad som inte går att prova härifrån

Två saker visar sig först på en riktig telefon:

**Att API:erna svarar.** Anropen kommer från `capacitor://localhost` i appen,
inte från en vanlig sajt, och ett API som är kräset med CORS kan säga nej åt
det hållet fast det säger ja på webben. Slutar erbjudandena eller ortsökningen
fungera i appen men inte på webben är det detta. Svaret ligger färdigt och
utkommenterat i `capacitor.config.ts`: `CapacitorHttp` lägger om `fetch` och
XHR till native och går förbi CORS helt.

**Platsfrågan.** Att dialogen kommer, att ett nej blir rätt felmeddelande och
att "sök på en ort" tar vid.

**Läsaren.** Den är Swift rakt igenom och kompileras först på Macen: att
listen ritas med sina fyra knappar, att jordgloben lämnar över rätt sida, att
pilarna tonas ned när det inte finns någon sida åt det hållet, och hur
receptsajterna beter sig i en webbvy som inte är Safari. Även byggfel visar
sig först i Xcode.

### Innan App Store

Två saker att väga in, utöver koden:

- **Apples regel 4.2 om minsta funktionalitet.** En app som inte är mer än en
  webbsida i ett skal blir avvisad. Den här ber om platsen, minns favoriter
  och har något att visa utan nät, och det är argumenten — men det är Apple
  som avgör, och det är värt att veta innan tiden läggs på en uppladdning.
- **Datakällan.** Erbjudandena och kedjornas namn kommer från Tjeks öppna men
  odokumenterade API, och recepten ligger hos sajterna appen länkar till. Att
  läsa dem i en webbläsare är en sak; att ge ut en app som vilar på dem är en
  annan, och den frågan är värd ett svar innan appen ligger i någon annans
  butik.

## Tester

263 test i tjugo filer:

- **[grocery-brands.spec.ts](src/app/core/grocery-brands.spec.ts)** täcker
  sållningen: att ICA:s och Coops alla butiksformat hittar rätt varumärke, att
  bygg- och möbelkedjor faller bort, och att en domän som bara *slutar* likadant
  inte släpps igenom.
- **[offer-filter.spec.ts](src/app/core/offer-filter.spec.ts)** täcker
  kryssrutornas och sökfältets logik, inklusive att erbjudanden utan ordinarie
  pris hamnar sist i rabattsorteringen i stället för att räknas som noll procent.
- **[distance.spec.ts](src/app/core/distance.spec.ts)** kontrollerar haversine
  mot ett känt avstånd, Göteborg–Stockholm, och att den är symmetrisk.
- **[format.spec.ts](src/app/core/format.spec.ts)** täcker priser, avstånd och
  giltighetstexten, som räknas i hela dygn och därför måste klara årsskiften och
  tidszoner.
- **[offers.service.spec.ts](src/app/core/offers.service.spec.ts)** täcker
  sammanställningen: att icke-mat sållas bort, att kedjelistan byggs på
  butikerna och inte på erbjudandena, att en kedja med erbjudanden men utan
  butik i närheten inte listas, och att den närmaste av flera butiker ger
  avståndet.
- **[chain-filter.component.spec.ts](src/app/components/chain-filter.component.spec.ts)**
  täcker listan: fyra rader från början, fler när favoriterna är fler, fyra till
  per klick, att knappen försvinner när allt visas, och att en utfälld lista
  varken fälls ihop av ett kryss eller av en ny stjärna.
- **[main-ingredients.spec.ts](src/app/core/main-ingredients.spec.ts)** täcker
  vad som räknas som huvudråvara: att råvaran hittas både i början och slutet
  av ett sammansatt varunamn, att den mer specifika vinner, att undantagen
  håller kaffebönor och färskost utanför, och — själva poängen — att smör,
  grädde och bakpulver svarar null.
- **[ingredient-candidates.spec.ts](src/app/core/ingredient-candidates.spec.ts)**
  täcker urvalet av råvaror: att bara huvudråvaror räknas mot gränsen, att
  samma råvara tas en gång, och att erbjudandenas ordning behålls.
- **[recipe-sites.spec.ts](src/app/core/recipe-sites.spec.ts)** täcker
  länktabellen: att en rad utan avvikelser ger alla sex adresserna byggda av
  råvarunamnet, att sajter som saknar råvaran hoppas över, att Köket.se:s
  nästlade grenar och lösa rotsidor blir rätt adresser, att Arlas egna namn på
  styckningarna följs, och — själva skyddsnätet — att varje huvudråvara appen
  känner till har minst en länk.
- **[ingredient-links.component.spec.ts](src/app/components/ingredient-links.component.spec.ts)**
  täcker listan: en rad per råvara i rabattordning, att varje sajt som har
  råvaran får ett piller, att pillren länkar ut med `rel="noopener"`, att
  skärmläsaren får hela meningen med sajtens fulla namn, att kedjorna skiljs
  från receptsajterna med färg, att klicket tas över av appens läsare i appen
  men lämnas åt webbläsaren på webben, och att det är den sajt man tryckte på
  som skickas vidare.
- **[browser.service.spec.ts](src/app/core/browser.service.spec.ts)** täcker
  var länken hamnar: att den blir en ny flik på webben och läsaren i appen,
  att läsaren får appens egna färger med sig, och att alla fyra knapparna får
  var sitt namn för skärmläsaren. Dessutom de två sätt läsaren kan svika på: att en
  oanmäld läsare lämnar pillret som en vanlig länk, och att ett fel ur en
  anmäld läsare loggas och faller tillbaka på en flik i stället för att slukas.
  Vad knapparna sedan *gör* är Swift och ligger utanför testsviten — se
  **Vad som inte går att prova härifrån**.
- **[food-exclusions.spec.ts](src/app/core/food-exclusions.spec.ts)** täcker
  uteslutningarna: att ordet fångas i början och slutet av ett sammansatt
  varunamn, att det matchar via råvaran när rubriken stavar annorlunda, att en
  fras kräver alla sina ord, att färskt och fryst läses ur beskrivningen med
  riktiga butikstexter som underlag — "färsk kyckling" stoppar KYCKLINGSTEAK
  men inte den djupfrysta KYCKLINGFILÉ — och att samma vara inte kan läggas
  till två gånger.
- **[origin.spec.ts](src/app/core/origin.spec.ts)** täcker svenskmärkningen,
  vilka råvaror som räknas som kött, att kött utan ursprungsuppgift räknas som
  okänt och inte som svenskt, och att fisk och grönsaker släpps igenom oavsett.
- **[settings-menu.component.spec.ts](src/app/components/settings-menu.component.spec.ts)**
  täcker menyn: att den är en dialog, att den stängs på tre sätt, att fokus
  hamnar på panelen och inte i fältet, att köttfiltret speglas och skickas
  vidare åt båda hållen, och att ett halvskrivet fält töms när menyn öppnas på
  nytt.
- **[app.component.spec.ts](src/app/app.component.spec.ts)** kör appen med
  stoppade tjänster och kontrollerar det som knyter ihop den: att en urkryssad
  kedja försvinner ur listan, att en favorit lyfts överst och kryssas i, att
  precis favoriterna är ikryssade efter en omstart medan ett tillfälligt kryss
  inte är det, och att ett nekat platstillstånd leder till ortssökningen i
  stället för till en död skärm.

## Design

Paletten är varm och matglad, inte neutral. En receptapp ska göra en sugen på
att laga något, och ett grått gränssnitt gör inte den saken.

Grunden är gräddvit med en mjuk glöd av saffran och tomat i toppen, texten
mörkbrun i stället för grafit, och accenterna hämtade ur maten själv: tomat,
saffran, örtgrönt, bär och plommon. Färgen sitter i accenterna och inte i
ytorna.

Färgen bär också information i stället för att bara dekorera:

- **Kedjornas kryssrutor** fylls med kedjans egen färg, så Coops gröna och
  Willys röda syns direkt i listan.
- **Råvarulänkarna** har en färg per sajt: tomat för ICA och Coops gröna för
  Coop, samma som kedjorna har i kryssrutelistan, och sedan bär för Recept.se,
  saffran för Köket, örtgrönt för Tasteline och plommon för Arla. Färgen gör
  att man hittar tillbaka till den sajt man brukar välja utan att läsa hela
  raden.
- **Priset** på reavaran är det enda i rött på rabattsidan, eftersom det är
  fyndet man är där för.

Ytorna är ljusa och linjerna hårfina — det är accenterna som har fått färg,
inte bakgrunden.

### Typsnitt

Tre nivåer, med olika uppgifter:

| Nivå | Typsnitt | Var |
| --- | --- | --- |
| Störst | **Permanent Marker** | Ortnamnet, inställningsmenyns titel |
| Rubriker | **Commissioner** | Råvarunamnen, pillren, "PLATS", "KEDJOR NÄRA DIG" |
| Allt annat | Systemfonten | Brödtext, priser och siffror |

Markörfonten är för tung för brödtext och för siffror. Commissioner är vald för
att den är smal och lågkontrastig, håller ihop även spärrad i versaler och
fungerar lika bra i ett råvarunamn som i en etikett. Systemfonten får bära brödtext och siffror, där
den redan gör sitt jobb och inte kostar något att ladda.

Fonterna ligger i [src/assets/fonts](src/assets/fonts) i stället för att länkas
från Google. En app som ska öppnas från hemskärmen ska inte behöva vänta på ett
anrop till en tredje part för att kunna rita sina rubriker, och den ska fungera
utan nät — filerna ligger därför i service workerns appskal och laddas med
resten. Licenserna tillåter det. `font-display: swap` gör att rubrikerna visas
i systemfonten tills fonterna laddat, i stället för att vara osynliga.

Bara den latinska delmängden hämtas. Appen är på svenska, och de kyrilliska,
grekiska och vietnamesiska snitten skulle femdubbla vikten utan att någonsin
ritas. Tillsammans väger de två fonterna 66 kB.

Uppdatera fonterna med:

```bash
sh tools/fetch-font.sh
```

## Publicera till GitHub Pages

Det sköter sig själv. En push till `main` kör
[workflowen](.github/workflows/deploy-pages.yml), som bygger appen och lägger
den på Pages. Inget bygge ligger i källträdet och ingen extra gren behövs —
sidan har alltid det som står i `main`.

Testerna körs först, så ett rött bygge publiceras inte. Workflowen går också
att starta för hand under **Actions → Publicera på GitHub Pages → Run
workflow**, vilket är vägen när man vill bygga om utan att ändra något.

Första gången behöver GitHub ställas in: **Settings → Pages → Source: GitHub
Actions**. Appen hamnar på `https://<användare>.github.io/RabattRecept/`.
Pages kräver att repot är publikt, om man inte betalar för planen.

Adressen är skiftlägeskänslig: `/RabattRecept/` fungerar, `/rabattrecept/` ger
404. Det går inte att ändra — det sitter i GitHubs servrar och följer
reponamnet. Lägg appen på hemskärmen en gång med rätt adress, då är det en
engångssak.

Två saker workflowen måste få rätt, och som den sköter:

- **Base href.** Pages serverar projektet i en underkatalog, så appen byggs med
  `--base-href /RabattRecept/`. Utan det pekar alla tillgångar fel. Service
  workern följer med automatiskt: `ngsw.json` får samma prefix.
- **Rätt katalog.** Angulars browser-byggare skriver till `dist/rabatt-recept`,
  namnet ur `angular.json`, och inte till `dist/`. Det är den sökvägen
  artefakten laddas upp från.

`.nojekyll` behövs inte längre. Den krävdes när Pages serverade en mapp i
repot och körde allt genom Jekyll först; en uppladdad artefakt serveras som
den är.

Appen fungerar bra på Pages i övrigt: den har ingen router och behöver därför
ingen 404-omskrivning, och Pages serverar över HTTPS, vilket både geolocation
och service workern kräver.

Rabattsidan är just därför en vy och inte en rutt. Den byter adress till
`#rabatter` via `history.pushState`, så att telefonens bakåtgest tar en tillbaka
till råvarulistan i stället för att lämna appen — men fragmentet skickas aldrig till
servern, så en omladdning på rabattsidan hämtar samma `index.html` som vanligt.
En riktig sökväg hade krävt både `@angular/router` och en 404-omskrivning.

Det finns inget CI-workflow. Ett sådant provades i systerprojektet
WeatherClothing men gick inte att få grönt på GitHub-runnern, och ett trasigt
workflow som körs vid varje push ger bara röda kryss utan nytta.

## Ikoner

```bash
python tools/generate-icons.py
```

Skriptet ritar ikonerna och `favicon.ico` från grunden, utan beroenden utöver
Pythons standardbibliotek. Motivet är ett procenttecken där snedstrecket är en
gaffel, i gräddvitt mot en varm övergång från saffran till tomat — appens egna
accentfärger, så att ikonen på hemskärmen ser ut som det man möts av när man
öppnar den. Appen handlar om att laga mat av rean, så ikonen säger båda
sakerna: procenten känns igen på avstånd, gaffeln på nära håll.

Piggarna är tjocka och glesa med flit. Ritas de smalare blir de en enda klump
när ikonen krymper till 48 px på hemskärmen, och då försvinner hela poängen —
det är i den storleken ikonen ska fungera, inte i 1024.

## Att veta om datakällan

Erbjudandena kommer från butikernas reklamblad, inte från kassasystemen. Priser
och giltighet kan skilja sig mellan butiker i samma kedja, och ordinarie pris
saknas för de flesta erbjudanden — då visas bara priset, utan påhittad
rabattsiffra. API:et är öppet men odokumenterat; går det sönder är det
[`TjekService`](src/app/core/tjek.service.ts) och mappningen i
[`OffersService`](src/app/core/offers.service.ts) som behöver ses över.

Råvaruigenkänningen är en gissning, inte en varukoppling. Appen läser butikens
rubrik och drar slutsatsen att "Kycklinglårfilé" är kyckling, så en vara kan
hamna på fel rad. Vad sajterna sedan har för recept på den råvaran vet appen
ingenting om — den länkar bara dit, och urvalet är sajternas eget.

Ortsnamnet från GPS:en kommer från Photon, som läser OpenStreetMap. Det är
andra källan på den platsen. BigDataCloud svarade på kommunnivå: i Huskvarna,
Gränna och Bankeryd hette platsen "Jönköping", eftersom alla tre ligger i
Jönköpings kommun. Det är fel svar på frågan appen ställer — man handlar i sin
tätort, inte i sin kommun, och det är tätorten man känner igen som "här är
jag".

Photon är gratis och utan avtal om tillgänglighet. Därför faller
[`GeocodingService`](src/app/core/geocoding.service.ts) tillbaka på "Din plats"
i stället för att visa ett fel när den inte svarar: erbjudandena hämtas på
koordinaterna och bryr sig inte om vad platsen heter. Fritextsökningen på
ortsnamn är en annan källa, Open-Meteo, och rörs inte av det här — den tar emot
ett namn och svarar med koordinater, vilket är precis tvärtom.
