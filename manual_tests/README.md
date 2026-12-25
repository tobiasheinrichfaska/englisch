# Manuelle Tests — englisch

Anleitungen für eine Person **ohne Entwicklerkenntnisse**, um die Web-App „englisch“ von Hand zu prüfen: das, was
sich nur am Bildschirm und am Gerät feststellen lässt (Anzeige, Ton, Kamera, Mikrofon, mehrere Geräte).

## Umgebung

- iPad (Safari), Android-Tablet oder -Handy (Chrome) oder ein Desktop-Browser (**Edge** oder **Chrome**)
- Ton an; Internet an (die Tondateien werden erst beim Tippen geladen)
- Für `08_netz.md`: ein Lehrergerät (Laptop oder Handy) und ein bis vier iPads im selben WLAN

## App starten

Am einfachsten die veröffentlichte App im Browser öffnen.

Lokal (im Projektordner, Node.js ab Version 22.18):

1. Einmalig die Abhängigkeiten installieren: `npm --prefix app ci`
2. `npm --prefix app run build`
3. `npm --prefix app run preview`
4. Im Browser desselben Rechners `http://localhost:5178` öffnen.

Die lokale Vorschau ist nur auf diesem Rechner erreichbar. Fälle mit iPad oder Android-Gerät (Installieren, Kamera,
Mikrofon, mehrere Geräte) brauchen die veröffentlichte App über `https`.

## Testdateien

| Datei | Bereich |
|---|---|
| [07_app.md](07_app.md) | Web-App: Räder, „Wer macht mit?“, Geschichten reihum, Vorlesen per Tondatei, Gefühle, Rechnen (MT-20 – MT-25); installieren auf iPad und Android, nichts Altes ohne Internet (MT-26 – MT-28); Zeitformen, Erklären, Basiswortschatz, Unregelmäßige Verben, Hinweis ohne Ton, gespeicherte Namen, Aufnahmen, „Klingt falsch?“, „Namen ändern“ mitten in der Übung (MT-40 – MT-49); Gespräche „Sorry? Slowly, please.“ und „How much is it?“ (MT-BF), Gespräche im Hörmodus (MT-HM), Zahlen und Preise (MT-ZP), Wörter in drei Schritten (MT-DS), Bild je Antwort im Gespräch (MT-BA), Zurück-Geste des Systems, Neuladen und Vorwärts (MT-VG), Fokus bleibt in der Übung mit Tastatur und VoiceOver, auch über der unteren Leiste der gemeinsamen Runde (MT-FR), Münze ziehen blättert nicht um (MT-MZ), versteckte Überschriften mit dem VoiceOver-Rotor (MT-UE), Namen der Bedienelemente für VoiceOver und Sprachsteuerung (MT-NM) |
| [08_netz.md](08_netz.md) | Stunde auf mehreren Geräten: verbinden, Kinder zuteilen, Aufgaben, Reihenfolge, Schnappen, „🔊 Für alle“, neu laden und wieder beitreten, Beitreten mit dem Mikrofon, misslungene und zweite Antwort, Einladung an ein Gerät mit eigener Stunde, Kind aus der Reihe nehmen, geheimes Tabu, Doppeltipp und gehaltene Taste blättern nur eine Karte (MT-82), Name mit unsichtbaren Zeichen und abgewähltes Kind herausnehmen (MT-84), Hinweis „Bitte die Seite neu laden“ bei einer anderen App-Version (MT-83), abgewiesenes iPad mit dem richtigen Grund (MT-85), zwei Fenster auf einem iPad (MT-86), Gerät entfernen: Hinweis erst beim Scannen der Einladung (MT-39) (MT-30 – MT-39, MT-59 – MT-86) |
| [09_level.md](09_level.md) | Level wählen und gemerkt, Rechnen wird schwerer, Tabu-Varianten, Geschichte mit Wahl, Deutsch → Englisch, Geschichten schreiben, Zeitformen selbst sagen, Gespräche, die Level am Ende der Übungen (MT-50 – MT-58) |

Die Nummern sind feste Bezeichnungen, keine Reihenfolge: Lücken (z. B. MT-29) und eine abweichende Reihenfolge in den Dateien sind Absicht, weil an anderen Stellen auf die Nummern verwiesen wird.
