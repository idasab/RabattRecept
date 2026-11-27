import { provideHttpClient } from '@angular/common/http';
import { ApplicationConfig, isDevMode } from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { Capacitor } from '@capacitor/core';

export const appConfig: ApplicationConfig = {
  providers: [
    provideHttpClient(),
    // Service workern ger appen ett offlineskal. Utan den kräver starten
    // nätverk, vilket är fel felläge för en app man öppnar i butiken.
    // Den är avstängd i utvecklingsläge, där ng serve inte bygger någon.
    //
    // I iOS-appen ligger filerna redan lokalt i paketet, så skalet behövs
    // inte där. Värre: en service worker som cachar dem skulle servera den
    // gamla appen efter en uppdatering från App Store. Bygget för appen
    // (--configuration native) gör ingen ngsw-worker.js, och utan det här
    // villkoret skulle registreringen leta efter en fil som inte finns.
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode() && !Capacitor.isNativePlatform(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
