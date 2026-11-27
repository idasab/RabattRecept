import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import { Coordinates, Place } from './offers.models';

interface SearchResponse {
  results?: {
    name: string;
    admin1?: string;
    country?: string;
    latitude: number;
    longitude: number;
  }[];
}

interface ReverseResponse {
  features?: {
    properties?: {
      city?: string;
      county?: string;
      country?: string;
    };
  }[];
}

@Injectable({ providedIn: 'root' })
export class GeocodingService {
  private readonly http = inject(HttpClient);

  /** Fritextsökning på ortsnamn, används när positionen inte är tillgänglig. */
  search(query: string): Observable<Place[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return of([]);
    }

    const params = new HttpParams({
      fromObject: { name: trimmed, count: 6, language: 'sv', format: 'json' },
    });

    return this.http
      .get<SearchResponse>('https://geocoding-api.open-meteo.com/v1/search', { params })
      .pipe(
        map((response) =>
          (response.results ?? []).map((result) => ({
            name: result.name,
            admin1: result.admin1,
            country: result.country,
            latitude: result.latitude,
            longitude: result.longitude,
          }))
        ),
        catchError(() => of([]))
      );
  }

  /**
   * Sätter ett namn på koordinaterna vi fick från GPS:en. Misslyckas det får
   * platsen heta "Din plats" — namnet är trevligt men inte nödvändigt.
   *
   * Källan är Photon, som läser OpenStreetMap. Den föregående källan svarade
   * på kommunnivå: i Huskvarna, Gränna och Bankeryd hette platsen "Jönköping",
   * eftersom de ligger i Jönköpings kommun. Det är fel svar på frågan appen
   * ställer — man handlar i sin tätort, inte i sin kommun, och det är tätorten
   * man känner igen som "här är jag".
   *
   * Photon är gratis och utan avtal om tillgänglighet, så fallbacket nedan är
   * inte en formalitet. Slutar den svara ska appen fortsätta fungera med
   * "Din plats"; erbjudandena hämtas på koordinaterna och bryr sig inte om
   * vad platsen heter.
   */
  describe(coordinates: Coordinates): Observable<Place> {
    const fallback: Place = { ...coordinates, name: 'Din plats' };
    const params = new HttpParams({
      fromObject: {
        lat: coordinates.latitude,
        lon: coordinates.longitude,
        // Photon kan inte svenska som språkkod, men 'default' ger det lokala
        // namnet — vilket i Sverige är det svenska. 'sv' ger ett tomt svar.
        lang: 'default',
      },
    });

    return this.http.get<ReverseResponse>('https://photon.komoot.io/reverse', { params }).pipe(
      map((response) => {
        // city är tätorten. properties.name är närmaste adresspunkt, alltså
        // gatan man står på, och district är stadsdelen — båda för smala för
        // en rubrik som ska säga vilken ort erbjudandena gäller.
        const properties = response.features?.[0]?.properties;
        if (!properties?.city) {
          return fallback;
        }

        return {
          ...coordinates,
          name: properties.city,
          admin1: properties.county,
          country: properties.country,
        };
      }),
      catchError(() => of(fallback))
    );
  }
}
