// Reading aloud: one MP3 file per text (MP3 instead of device voices,
// single words too). No voice of the device ever speaks. Which texts exist is decided in
// src/logic/app_export.py; the files are made by tools/vorlesen.py.
import type { Vorlesen } from './typen';

/** The MP3 for a text, relative to the page (served next to it in vorlesen/), or none. */
export function mp3Fuer(vorlesen: Vorlesen, text: string): string | undefined {
  const datei = vorlesen.dateien[text];
  return datei ? `vorlesen/${datei}` : undefined;
}
