import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { Coordinates } from './offers.models';

export type LocationErrorKind = 'denied' | 'unavailable' | 'timeout' | 'unsupported';

export class LocationError extends Error {
  constructor(readonly kind: LocationErrorKind, message: string) {
    super(message);
    this.name = 'LocationError';
  }
}

/**
 * Positionen kommer från webbläsarens geolocation-API. På iPhone frågar Safari
 * om lov första gången och kommer ihåg svaret per webbplats, även när appen
 * ligger på hemskärmen — så ett nekat lov behöver en väg runt, inte en ny fråga.
 *
 * I iOS-appen går samma fråga genom Capacitors plugin i stället. Webbvyn där
 * är en WKWebView inuti appen, och navigator.geolocation svarar inte pålitligt
 * i den: lovet hör till appen och ska frågas av appen. Svaret är detsamma åt
 * båda hållen, bara vägen dit skiljer.
 */
@Injectable({ providedIn: 'root' })
export class LocationService {
  async current(): Promise<Coordinates> {
    if (Capacitor.isNativePlatform()) {
      return this.fromPlugin();
    }

    return this.fromBrowser();
  }

  /**
   * iOS visar systemdialogen vid första anropet, så lovet behöver inte begäras
   * separat. Ett nekat lov kommer tillbaka som ett fel utan kod, och vilket
   * fel det var går bara att se genom att fråga efter lovets status efteråt.
   */
  private async fromPlugin(): Promise<Coordinates> {
    try {
      const position = await Geolocation.getCurrentPosition({
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 15 * 60 * 1000,
      });

      return {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
    } catch (error) {
      throw await this.translatePlugin(error);
    }
  }

  private async translatePlugin(error: unknown): Promise<LocationError> {
    const status = await Geolocation.checkPermissions().catch(() => null);

    if (status?.location === 'denied') {
      return new LocationError(
        'denied',
        'Appen fick inte tillgång till din plats. Sök på en ort i stället, eller slå på platstjänster i inställningarna.'
      );
    }

    const message = error instanceof Error ? error.message.toLowerCase() : '';

    if (message.includes('time')) {
      return new LocationError(
        'timeout',
        'Det tog för lång tid att hitta din position. Försök igen eller sök på en ort.'
      );
    }

    return new LocationError(
      'unavailable',
      'Din position går inte att läsa av just nu. Sök på en ort i stället.'
    );
  }

  private async fromBrowser(): Promise<Coordinates> {
    if (!('geolocation' in navigator)) {
      throw new LocationError(
        'unsupported',
        'Den här webbläsaren kan inte lämna ut din position. Sök på en ort i stället.'
      );
    }

    const position = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: false,
        timeout: 10000,
        // Erbjudanden byts en gång i veckan, så en position från senaste
        // kvarten är lika användbar som en ny och sparar en GPS-fix.
        maximumAge: 15 * 60 * 1000,
      });
    }).catch((error) => {
      throw this.translate(error);
    });

    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    };
  }

  private translate(error: unknown): LocationError {
    const raw = error as GeolocationPositionError | undefined;

    // 1 nekad, 2 otillgänglig, 3 timeout.
    if (raw?.code === 1) {
      return new LocationError(
        'denied',
        'Appen fick inte tillgång till din plats. Sök på en ort i stället, eller slå på platstjänster i inställningarna.'
      );
    }

    if (raw?.code === 3) {
      return new LocationError(
        'timeout',
        'Det tog för lång tid att hitta din position. Försök igen eller sök på en ort.'
      );
    }

    return new LocationError(
      'unavailable',
      'Din position går inte att läsa av just nu. Sök på en ort i stället.'
    );
  }
}
