import { mainIngredientFor } from './main-ingredients';
import { Offer } from './offers.models';

/** En råvara och det erbjudande den kom från. */
export interface Candidate {
  term: string;
  offer: Offer;
}

/**
 * Hur många råvaror listan som mest tar med.
 *
 * Gränsen sattes när varje råvara kostade ett anrop mot en receptkälla. De
 * anropen är borta — appen länkar i stället — men gränsen står kvar av ett
 * annat skäl: en lista på trettio rader är ingen hjälp, och eftersom
 * erbjudandena kommer med störst rabatt först är det de bästa fynden som
 * blir kvar.
 */
export const MAX_CANDIDATES = 10;

/**
 * De rabatterade huvudråvarorna i en lista erbjudanden: en per råvara, utan
 * dubbletter och i samma ordning som erbjudandena kom.
 *
 * Bara huvudråvaror räknas. En måltid föreslås för att det den byggs kring är
 * nedsatt, inte för att smöret eller grädden råkar vara det — de ingår i
 * nästan varje recept och säger inget om vad man ska laga. Resten av rean
 * sållas därför bort här, hur stor rabatten än är.
 */
export function ingredientCandidates(offers: readonly Offer[], limit: number): Candidate[] {
  const found = new Map<string, Candidate>();

  for (const offer of offers) {
    const term = mainIngredientFor(offer.heading);
    if (!term || found.has(term)) {
      continue;
    }

    found.set(term, { term, offer });
    if (found.size >= limit) {
      break;
    }
  }

  return [...found.values()];
}
