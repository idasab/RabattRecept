import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GeocodingService } from './geocoding.service';
import { Place } from './offers.models';

const PHOTON = 'https://photon.komoot.io/reverse';

/**
 * Huskvarna, orten som avslöjade felet: den gamla källan svarade "Jönköping"
 * här, eftersom Huskvarna ligger i Jönköpings kommun. Koordinaterna är ortens
 * mitt och behöver inte vara exakta — testerna matar svaren själva.
 */
const HUSKVARNA = { latitude: 57.79, longitude: 14.277 };

/** De fält tjänsten läser ur Photons svar. */
interface PhotonProperties {
  city?: string;
  county?: string;
  country?: string;
}

describe('GeocodingService', () => {
  let service: GeocodingService;
  let http: HttpTestingController;
  let plats: Place | undefined;

  beforeEach(() => {
    plats = undefined;
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(GeocodingService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** Frågar efter Huskvarnas koordinater och fångar upp platsen som kommer. */
  function fråga(): TestRequest {
    service.describe(HUSKVARNA).subscribe((result) => (plats = result));
    return http.expectOne((request) => request.url === PHOTON);
  }

  /** Samma fråga, besvarad med en träff som bär de angivna fälten. */
  function svara(properties: PhotonProperties): void {
    fråga().flush({ features: [{ properties }] });
  }

  it('frågar Photon om koordinaterna', () => {
    const request = fråga();

    expect(request.request.params.get('lat')).toBe('57.79');
    expect(request.request.params.get('lon')).toBe('14.277');
    // Photon känner inte igen 'sv' som språkkod. 'default' ger det lokala
    // namnet, vilket i Sverige är det svenska.
    expect(request.request.params.get('lang')).toBe('default');

    request.flush({ features: [] });
  });

  it('tar tätorten och inte kommunen', () => {
    svara({ city: 'Huskvarna', county: 'Jönköpings län', country: 'Sverige' });

    expect(plats?.name).toBe('Huskvarna');
  });

  it('tar med län och land, så att platsen ser ut som ett sökträff', () => {
    svara({ city: 'Huskvarna', county: 'Jönköpings län', country: 'Sverige' });

    expect(plats?.admin1).toBe('Jönköpings län');
    expect(plats?.country).toBe('Sverige');
  });

  it('behåller koordinaterna den fick', () => {
    // Namnet är prydnad, koordinaterna är det erbjudandena hämtas på.
    svara({ city: 'Huskvarna' });

    expect(plats?.latitude).toBe(HUSKVARNA.latitude);
    expect(plats?.longitude).toBe(HUSKVARNA.longitude);
  });

  it('ger "Din plats" när svaret saknar träffar', () => {
    fråga().flush({ features: [] });

    expect(plats?.name).toBe('Din plats');
  });

  it('ger "Din plats" när träffen saknar ort', () => {
    // Långt från bebyggelse finns ingen tätort att peka på, och då är
    // landet ensamt inget svar på frågan var man är.
    svara({ country: 'Sverige' });

    expect(plats?.name).toBe('Din plats');
  });

  it('ger "Din plats" när anropet misslyckas', () => {
    fråga().flush('nej', { status: 500, statusText: 'Server Error' });

    expect(plats?.name).toBe('Din plats');
  });
});
