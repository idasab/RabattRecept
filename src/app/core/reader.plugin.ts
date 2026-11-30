import { registerPlugin } from '@capacitor/core';

/**
 * Orden på läsarens fyra knappar, för skärmläsaren. De skickas med anropet i
 * stället för att stå i Swift-koden, så att appens texter håller ihop på ett
 * ställe även när vyn de hamnar i ritas av iOS.
 */
export interface ReaderLabels {
  /** Bakåtpilen, vänster om mittlinjen. */
  back: string;
  /** Framåtpilen, höger om mittlinjen. */
  forward: string;
  /** Krysset till höger. */
  close: string;
  /** Jordgloben till vänster. */
  external: string;
}

export interface ReaderOptions {
  url: string;
  /** Listens botten, som hexsträng. */
  background: string;
  /** Knapparnas och strecket färg, som hexsträng. */
  tint: string;
  labels: ReaderLabels;
}

/**
 * Läsaren, skriven i Swift under [ios/App/App](../../../ios/App/App):
 * ReaderPlugin.swift är bron och ReaderViewController.swift är vyn.
 *
 * Den finns bara i appen. På webben är `open` ett löfte som avvisas, så
 * BrowserService frågar efter plattformen innan den kallar hit.
 */
export interface ReaderPlugin {
  open(options: ReaderOptions): Promise<void>;
  close(): Promise<void>;
}

/**
 * Namnet bron registreras under. Det står på tre ställen och måste vara
 * samma på alla tre: här, i `jsName` i ReaderPlugin.swift, och i frågan om
 * plugin:et finns.
 */
export const READER = 'Reader';

export const Reader = registerPlugin<ReaderPlugin>(READER);
