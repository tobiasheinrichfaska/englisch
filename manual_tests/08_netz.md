# 08 — Gerät aufnehmen: Stunde auf mehreren Geräten

> Zweck: prüfen, ob sich das Lehrergerät und die iPads **im WLAN direkt** verbinden (ohne Server) und die gemeinsame
> Runde über mehrere iPads funktioniert.
> Das iPad scannt die Einladung mit der **Kamera-App** und tippt „Beitreten ▶“ (das gibt die Kamera frei, bevor es
> antwortet); „Beitreten“ in der App ist der zweite Weg. Die Codes sind grob (Einladung 49×49, Antwort 37×37
> Kästchen), das Lehrergerät liest jede Antwort mit seiner Kamera und zeigt danach gleich die Einladung für das
> nächste iPad.

**Voraussetzungen für alle Fälle:** Lehrergerät (Laptop oder Handy) und die iPads im **selben WLAN** (nicht
Mobilfunk). Auf dem Lehrergerät die App geöffnet; auf den iPads die App **in Safari** (die Kamera-App öffnet die
Einladung in Safari, nicht in einer installierten App – nur dort liegen dann die gespeicherten Namen).

## MT-30: Einladen am Lehrergerät

**Schritte:**
1. Auf dem Lehrergerät im oberen Rad auf den runden Knopf **„QR aufnehmen“** tippen.
   Danach: Die Seite **„Gerät aufnehmen“** mit den Knöpfen „Einladen (Lehrergerät)“ und „Beitreten (iPad)“.
2. Auf **„Einladen (Lehrergerät)“** tippen.
   Danach: „Kamera wird gestartet – bitte erlauben …“ und die Frage des Browsers nach der Kamera.
3. Die Kamera **erlauben**.
   Danach: Rechts das Kamerabild („Hier die Antwort des iPads vor die Kamera halten.“), links nach ein bis vier Sekunden ein QR-Code mit „Einladung für das 1. iPad“. **Nicht offensichtlich:** Die Kamera kommt absichtlich zuerst – mit ihrer Freigabe nennt der Browser seine echte Adresse im WLAN statt eines Tarnnamens, den manche WLANs nicht auflösen.

## MT-31: iPad tritt mit der Kamera-App bei

**Voraussetzungen:** MT-30, die Einladung ist zu sehen.

**Schritte:**
1. Auf dem iPad die **Kamera-App** öffnen, auf den Code des Lehrergeräts halten und den gelben Hinweis antippen.
   Danach: Safari öffnet die App auf der Seite „Beitreten“: „Das Lehrergerät lädt dieses iPad in die Stunde ein.“ und der Knopf **„Beitreten ▶“**. **Nicht offensichtlich:** Es erscheint noch kein Antwort-Code – erst nach dem Tipp.
2. Auf **„Beitreten ▶“** tippen und die Kamera **erlauben**.
   Danach: Kurz „Antwort wird vorbereitet …“, dann ein QR-Code und „Diesen Code vor die Kamera des Lehrergeräts halten:“, darunter „Warte, bis das Lehrergerät die Antwort gelesen hat …“ und der Knopf **„Noch einmal scannen“** (MT-77). **Nicht offensichtlich:** Die Kamera läuft nur, bis die Antwort fertig ist (kein Kamerabild) – mit ihrer Freigabe nennt Safari die echte Adresse des iPads im WLAN statt eines Tarnnamens.
3. Den Code des iPads vor die Kamera des Lehrergeräts halten (etwa 30 cm, Bildschirm hell).
   Danach: Auf dem Lehrergerät grün „Verbunden mit **iPad 1** ✓ (direkt im WLAN)“; auf dem iPad „Dieses Gerät heißt jetzt „iPad 1“.“ und „Verbunden mit Lehrergerät ✓“. **Nicht offensichtlich:** Auf dem Lehrergerät steht sofort ein neuer Code – „Einladung für das 2. iPad“.
4. Auf dem Lehrergerät bei iPad 1 auf **„Ping senden“** tippen.
   Danach: Dort „Antwort auf Ping 1 nach … ms“, auf dem iPad „Ping 1 von Lehrergerät beantwortet“.

**Wichtiges Ergebnis:** Erscheint stattdessen auf dem Lehrergerät rot „Keine direkte Verbindung möglich – trennt das
WLAN die Geräte voneinander? Am iPad „Noch einmal scannen“ antippen und den neuen Einladungscode scannen.“ oder „Die Verbindung kam nicht zustande (20 s). Am iPad „Noch einmal scannen“ antippen und den neuen Einladungscode scannen.“, lässt das WLAN keine
direkten Verbindungen zwischen den Geräten zu. Bitte notieren: verbunden ja/nein, Antwortzeit, Lehrergerät (Laptop oder Handy).

**Alter Code nach Schlaf oder WLAN-Wechsel:** Lässt man das Lehrergerät mit offener Einladung über 30 Sekunden schlafen (Bildschirm aus) oder wechselt das WLAN und kehrt zurück, zeigt es von selbst eine frische Einladung (neuer Code). Ein vorher gescannter Code wäre veraltet; das iPad sollte den neuen Code scannen.

## MT-32: Das nächste iPad, „Beitreten“ in der App und der Weg ohne Kamera

**Voraussetzungen:** MT-31, auf dem Lehrergerät steht „Einladung für das 2. iPad“.

**Schritte:**
1. Ein zweites iPad tritt wie in MT-31 bei.
   Danach: Auf dem Lehrergerät zusätzlich „Verbunden mit **iPad 2** ✓“, auf diesem iPad „Dieses Gerät heißt jetzt „iPad 2“.“
2. Ein drittes iPad tritt **in der App** bei: im oberen Rad **„QR aufnehmen“** › **„Beitreten (iPad)“**, die Kamera erlauben und auf den Code des Lehrergeräts halten.
   Danach: Kurz „Antwort wird vorbereitet …“, dann sein Antwort-Code wie in MT-31.
3. Ein viertes iPad (oder eines, auf dem die Kamera für die Seite abgelehnt ist) scannt mit der Kamera-App, tippt „Beitreten ▶“ und **lehnt die Kamera ab**.
   Danach: Der Antwort-Code erscheint trotzdem, darunter rot „Ohne Kamera findet das iPad das Lehrergerät im WLAN vielleicht nicht …“. **Nicht offensichtlich:** Ob es dann verbindet, hängt am WLAN – bitte notieren.
4. Auf einem Gerät, das die Kamera **ablehnt**, „Einladen (Lehrergerät)“ antippen.
   Danach: Rot „Die Kamera ist hier nicht erlaubt … Die Antwort des iPads kann dann als Text eingefügt werden.“; der Bereich „Antwort als Text einfügen“ ist aufgeklappt, die Einladung erscheint trotzdem. **Nicht offensichtlich:** Dieser rote Satz bleibt stehen, solange die Seite offen ist – auch neben einer von selbst erneuerten Einladung, neben anderen roten Meldungen und nach jedem iPad. Hat man die Kamera später erlaubt: „← Zurück zum Rad“ und „QR aufnehmen“ noch einmal öffnen, dann ist er weg.
5. Auf dem iPad **„Code als Text“** › **„Kopieren“**, den Text zum Lehrergerät bringen (AirDrop, Nachricht an sich selbst), in „Antwort des iPads“ einsetzen und **„Verbinden“** antippen.
   Danach: „Verbunden mit **iPad …** ✓“ wie oben.

## MT-33: Falsche oder alte Antwort

**Schritte:**
1. Auf dem Lehrergerät „Antwort als Text einfügen“ aufklappen, `hallo` eintragen und **„Verbinden“** antippen.
   Danach: Rot „Das ist keine Antwort auf diese Einladung. Am iPad „Noch einmal scannen“ antippen und den neuen Einladungscode scannen.“ – sonst passiert nichts.
2. Die Antwort eines iPads einfügen, das schon verbunden ist (seine alte Antwort), und **„Verbinden“** antippen.
   Danach: Ebenfalls „Das ist keine Antwort auf diese Einladung. Am iPad „Noch einmal scannen“ antippen und den neuen Einladungscode scannen.“ **Nicht offensichtlich:** Jede Einladung hat ihre eigene Kennung; eine Antwort passt nur zu der Einladung, die sie beantwortet.

## MT-34: Kinder an den Geräten – das Lehrergerät teilt zu

**Voraussetzungen:** Auf iPad 1 sind vorher `Mia` und `Lea` gespeichert, auf iPad 2 `Tom` und `Mia` (je über „Wer macht mit?“ in einer Übung, MT-21). Dann MT-31 und MT-32: iPad 1 und iPad 2 sind mit dem Lehrergerät verbunden.

**Schritte:**
1. Auf das Lehrergerät schauen, Abschnitt **„Geräte und Kinder“**.
   Danach: Unter „iPad 1“ stehen Mia und Lea, unter „iPad 2“ Tom und **„Mia (iPad 2)“**, jeweils mit Haken, Namensfeld, Geräte-Auswahl und „✕“. **Nicht offensichtlich:** Die iPads bringen die bei ihnen gespeicherten Namen mit; einen Namen, den schon ein anderes iPad hat, bekommt das zweite iPad mit seinem Gerätenamen dahinter – zum Umbenennen.
2. Im Feld „Mia (iPad 2)“ den Namen durch `Ben` ersetzen und die Eingabetaste drücken.
   Danach: Auf iPad 2 steht unter „Kinder an diesem Gerät“ „Tom, Ben“.
3. Bei Lea in der Geräte-Auswahl **„iPad 2“** wählen.
   Danach: Lea steht jetzt unter iPad 2; iPad 1 zeigt nur noch „Mia“, iPad 2 „Lea, Tom, Ben“. **Nicht offensichtlich:** Die Liste behält die Reihenfolge, in der die Kinder zuerst eingetragen wurden (Mia, Lea, Tom, Ben) – Lea steht daher vor Tom und Ben.
4. Bei Lea wieder **„iPad 1“** wählen.
   Danach: Lea sitzt wieder an iPad 1.
5. Auf iPad 1 zurück zu den Rädern, eine Übung öffnen und oben rechts **„Namen ändern“** antippen.
   Danach: „Wer macht mit?“ zeigt Mia und Lea – genau die Namen vom Lehrergerät. **Nicht offensichtlich:** Eine Änderung hier geht an das Lehrergerät; es gibt nur noch eine Liste, wer an welchem iPad sitzt.
6. Ohne etwas zu ändern zurück zu den Rädern.
   Danach: Die Räder wie vorher.

## MT-35: Aufgabe zuteilen mit „Erst zuhören“

**Voraussetzungen:** MT-34: Mia und Lea an iPad 1, Tom und Ben an iPad 2. Kopfhörer an den iPads helfen (die MP3 hört dann nur das lesende Kind).

**Schritte:**
1. Auf dem Lehrergerät bei **Lea** den Haken entfernen.
   Danach: Unter „Aufgabe zuteilen“ steht „Reihenfolge: Mia → Tom → Ben“. **Nicht offensichtlich:** Gelesen wird abwechselnd je iPad; der Haken bei „iPad 1 macht mit“ ist jetzt leer, weil nicht alle Kinder dort mitmachen.
2. Unter **„Aufgabe zuteilen“** bei „Übung“ **„Lesen › Geschichten“** wählen.
   Danach: Level „Level 1: A Day at the Zoo“; der Haken bei **„Erst zuhören – die anderen sehen den Text erst nach „Vorgelesen ✓““** ist gesetzt.
3. Auf **„Für 3 Kinder starten ▶“** tippen.
   Danach: iPad 1: groß und grün „Du bist dran, Mia!“, die erste Zeile der Geschichte mit Deutsch darunter, „🔊 Anhören“ und **„Vorgelesen ✓“**. iPad 2: das Bild (wenn die Zeile eines hat) und „Hör zu – Mia ist dran“ – **kein** Knopf „Aufdecken“. Das Lehrergerät zeigt dasselbe wie iPad 1 (die Zeile, „🔊 Anhören“, „Vorgelesen ✓“) und unter der Karte den Kasten **„Reihenfolge ab der nächsten Karte“**: „1. Tom (iPad 2)“, „2. Ben (iPad 2)“, „3. Mia (iPad 1)“.
4. Auf iPad 1 **„🔊 Anhören“** tippen.
   Danach: Die MP3 spielt nur auf iPad 1.
5. Mia liest laut vor; dann auf iPad 1 **„Vorgelesen ✓“** tippen.
   Danach: iPad 2 zeigt **sofort** die Zeile mit Deutsch und „🔊 Anhören“. **Nicht offensichtlich:** Antwortet das Lehrergerät nicht binnen 4 Sekunden, steht auf iPad 1 „Das Lehrergerät hat nicht geantwortet – bitte noch einmal „Vorgelesen ✓“ tippen.“
6. Auf iPad 1 **„Weiter ▶“** tippen.
   Danach: iPad 2 zeigt „Du bist dran, Tom!“; iPad 1 zeigt „Hör zu – Tom ist dran“. **Nicht offensichtlich:** Vor „Vorgelesen ✓“ heißt der Knopf am lesenden iPad „Erst „Vorgelesen ✓““ und ist gesperrt; das Lehrergerät darf trotzdem weiterblättern.
7. Tom liest vor; diesmal auf dem **Lehrergerät** „Vorgelesen ✓“ tippen.
   Danach: iPad 1 zeigt sofort Toms Zeile. **Nicht offensichtlich:** Das Lehrergerät sieht immer, was das vorlesende Kind sieht.
8. Auf dem Lehrergerät zweimal **„Weiter ▶“** tippen, mit etwa einer Sekunde Pause dazwischen (zwei Tipps in weniger als einer halben Sekunde zählen als einer, siehe MT-82).
   Danach: Erst „Du bist dran, Ben!“ auf iPad 2, dann wieder „Du bist dran, Mia!“ auf iPad 1.
9. Auf dem Lehrergerät **„Aufgabe beenden“** tippen.
   Danach: Die iPads zeigen wieder, was sie vorher zeigten; das Lehrergerät „Geräte und Kinder“ und „Aufgabe zuteilen“.

## MT-36: Aufgabe nur für ein iPad – Geschichte mit Wahl

**Voraussetzungen:** MT-35.

**Schritte:**
1. Auf dem Lehrergerät den Haken bei **„iPad 1 macht mit“** entfernen, „Lesen › Geschichten“, Level **4** wählen, den Haken „Erst zuhören“ entfernen und **„Für 2 Kinder starten ▶“** tippen.
   Danach: iPad 2 zeigt „Du bist dran, Tom!“ und die erste Zeile. **iPad 1 zeigt keine Aufgabe** – dort können Mia und Lea mit den Rädern ganz normal weiterarbeiten.
2. Mit „Weiter ▶“ (an iPad 2 oder am Lehrergerät) bis zur Frage weitertippen.
   Danach: Auf iPad 2 und dem Lehrergerät stehen bei A und B die Knöpfe „A wählen“ und „B wählen“. Das Lehrergerät zeigt oben „… wählt“ (das Kind, das dran ist) und unten „Jetzt wählt:“ (**nicht** „liest“) – wie in der Runde auf einem Gerät.
3. Auf iPad 2 **„A wählen“** antippen.
   Danach: Auf iPad 2 und dem Lehrergerät ist A grün mit „A gewählt ✓“; „Weiter ▶“ führt in den Teil der Geschichte, der zu A gehört.
4. Bis zum Ende weitertippen.
   Danach: „Geschafft! 🎉“ – auf iPad 2 mit dem Knopf **„Zurück zu den Übungen“**, auf dem Lehrergerät mit „Nächstes Level ▶“, „Noch einmal ▶“ und „Aufgabe beenden“.
   **Nicht offensichtlich:** Mit eingeschaltetem VoiceOver sagt jedes iPad „Geschafft!“ an, auch die, auf denen nicht getippt wurde (dort bleibt der Fokus, wo er war).
5. Auf iPad 2 **„Zurück zu den Übungen“** tippen.
   Danach: iPad 2 arbeitet wieder normal. **Nicht offensichtlich:** Tippt das Lehrergerät danach „Noch einmal ▶“, holt es iPad 2 wieder in die Aufgabe.
6. Auf dem Lehrergerät **„Aufgabe beenden“** tippen.
   Danach: Alle Kinder an beiden iPads haben wieder einen Haken, auch „iPad 1 macht mit“ – nichts ist neu zu setzen. **Nicht offensichtlich:** Die Abwahl gilt nur für diese eine Aufgabe; nach „Aufgabe beenden“ beginnt die Seite „Geräte und Kinder“ mit lauter Haken. Ein Tipp auf einen Haken nimmt ihn jetzt weg.

## MT-37: Ein iPad lädt neu und behält seinen Platz

> iPad 2 kommt nach Schritt 1 meist **von selbst** zurück („Verbinde wieder …“, MT-67) – dann endet MT-37
> dort. Die Schritte 2–8 (zwei Codes) gelten, wenn es von selbst nicht klappt: nach dem ersten misslungenen Versuch
> steht „Noch nicht zurück – das iPad versucht es gleich noch einmal.“; erst nach allen 11 Versuchen (etwa 7 Minuten)
> „Von selbst ging es nicht zurück in die Stunde.“ Die Knöpfe „Code scannen“ und „Noch einmal versuchen“ sind schon
> vorher da. In Schritt 3 steht dann bei iPad 2 auch sein Code „iPad 2 wieder aufnehmen“ (MT-68); für diesen Test die
> Einladung scannen.

**Voraussetzungen:** MT-34 (Mia und Lea an iPad 1, Tom und Ben an iPad 2), eine Aufgabe für alle vier läuft (wie MT-35 Schritt 2–3, Lea mit Haken).

**Schritte:**
1. Auf iPad 2 die Seite neu laden (in Safari: auf das Neuladen-Symbol neben der Adresse tippen).
   Danach: iPad 2 zeigt **„Wieder in die Stunde?“** und „Dieses iPad war eben „iPad 2“ in der Stunde.“ **Nicht offensichtlich:** In der installierten App gibt es kein Neuladen durch Herunterziehen; im Browser auf dem PC fragt die Seite vorher „Seite verlassen?“ – Safari auf dem iPad fragt nicht.
2. Auf das Lehrergerät schauen.
   Danach: Oben steht rot „Getrennt: iPad 2 – über „iPad aufnehmen“ wieder beitreten lassen …“. Tom bleibt in der Reihe; ist er dran, blättert das Lehrergerät mit „Weiter ▶“ weiter. Es kann einige Sekunden dauern, bis die Zeile erscheint.
3. Auf dem Lehrergerät oben **„iPad aufnehmen“** tippen.
   Danach: Die Seite „Einladen“ mit einem neuen Code; darunter „Verbindung zu iPad 2 beendet“ mit dem Knopf „iPad 2 entfernen“.
4. Auf iPad 2 **„Code scannen“** tippen.
   Danach: Die Kamera des iPads startet.
5. Mit iPad 2 den Code des Lehrergeräts scannen.
   Danach: iPad 2 zeigt seine Antwort als Code.
6. Die Antwort vor die Kamera des Lehrergeräts halten.
   Danach: Auf dem Lehrergerät „Verbunden mit iPad 2 ✓“ – **nicht** „iPad 3“; unter „Geräte und Kinder“ sitzen Tom und Ben weiterhin an iPad 2.
7. Auf iPad 2 schauen.
   Danach: Es zeigt wieder die laufende Übung, oben „… · iPad 2“, an derselben Stelle wie die anderen Geräte.
8. Auf dem Lehrergerät **„← Zurück zum Rad“** tippen.
   Danach: Das Lehrergerät zeigt wieder die laufende Übung.

## MT-38: Das Lehrergerät lädt neu und behält die Stunde

> Die iPads versuchen es zuerst von selbst (bis 8 s „Verbinde wieder …“), dann „Wieder beitreten“. In
> Schritt 3 steht bei jedem iPad sein Code „iPad 1 wieder aufnehmen“ – der Weg mit einem Scan ist MT-68; die Schritte 4–6
> hier prüfen die zwei Codes über die Einladung, die bleiben.

**Voraussetzungen:** MT-34, eine Aufgabe läuft (wie bei MT-37).

**Schritte:**
1. Auf dem Lehrergerät die Seite neu laden.
   Danach: Das Lehrergerät zeigt sofort wieder die laufende Übung an derselben Stelle (dieselbe Karte, dasselbe Kind ist dran). **Nicht offensichtlich:** Oben steht „Getrennt: iPad 1, iPad 2“ – nach dem Neuladen hat das Lehrergerät keine Verbindung mehr.
2. Auf die iPads schauen.
   Danach: Beide zeigen nach einigen Sekunden „Die Verbindung zum Lehrergerät ist beendet.“ und den Knopf **„Wieder beitreten“** (oder „Wieder in die Stunde?“).
3. Auf dem Lehrergerät **„iPad aufnehmen“** tippen.
   Danach: Die Seite „Einladen“ mit einem Code.
4. Auf iPad 1 **„Wieder beitreten“** (oder „Code scannen“) tippen.
   Danach: Die Kamera des iPads startet. **Nicht offensichtlich:** Auch „Code scannen“ auf „Wieder in die Stunde?“ startet sie sofort, wenn das iPad nicht neu geladen hat – nicht erst die Seite mit „Wieder beitreten“.
5. Mit iPad 1 den Code scannen, dann die Antwort vor die Kamera des Lehrergeräts halten.
   Danach: „Verbunden mit iPad 1 ✓“; Mia sitzt weiter an iPad 1.
6. Für iPad 2 die Schritte 4 und 5 wiederholen (der nächste Code steht schon da).
   Danach: „Verbunden mit iPad 2 ✓“; Tom sitzt weiter an iPad 2, alle Geräte zeigen dieselbe Karte.

## MT-39: Gerät entfernen und Stunde beenden

**Voraussetzungen:** MT-34; iPad 2 ist getrennt (z. B. Safari auf iPad 2 geschlossen).

**Schritte:**
1. Auf dem Lehrergerät unter „Verbindung zu iPad 2 beendet“ auf **„iPad 2 entfernen“** tippen.
   Danach: iPad 2 verschwindet aus der Liste; Tom und Ben stehen unter „Ohne Gerät“ – das Lehrergerät kann sie in der Geräte-Auswahl an ein anderes iPad setzen.
2. iPad 2 in Safari wieder öffnen (Seite neu laden).
   Danach: iPad 2 zeigt „Wieder in die Stunde?“. Darunter steht „Verbinde wieder mit dem Lehrergerät …“, nach bis zu 8 Sekunden „Noch nicht zurück – das iPad versucht es gleich noch einmal.“ Es versucht es nach 5, 10, 20, 40 und dann alle 60 Sekunden (etwa 7 Minuten), danach steht „Von selbst ging es nicht zurück in die Stunde.“ iPad 2 erscheint auf dem Lehrergerät nicht wieder in der Liste. **Nicht offensichtlich:** Das iPad war beim Entfernen getrennt, deshalb erfährt es dort noch nichts davon.
3. Die Einladung steht auf dem Lehrergerät schon auf der Seite „Einladen“. Auf iPad 2 „Beitreten“ öffnen (dort steht noch „Dieses iPad war „iPad 2“ in der Stunde: …“), die Einladung scannen und die Antwort von iPad 2 (es zeigt „Warte, bis das Lehrergerät die Antwort gelesen hat …“) vor die Kamera des Lehrergeräts halten.
   Danach: Sobald das Lehrergerät die Antwort gelesen hat, zeigt iPad 2 „Das Lehrergerät hat dieses iPad aus der Stunde genommen.“; auf der Beitreten-Seite steht weder „Wieder beitreten“ noch „… wieder aufnehmen“. Danach erneut per Einladung beitreten (Einladung scannen, dann die Antwort von iPad 2 vor die Kamera des Lehrergeräts halten): iPad 2 kommt als **neues** iPad (nächste Nummer). **Nicht offensichtlich:** Tom und Ben sitzen jetzt **automatisch** an diesem neuen iPad – iPad 2 hat „Tom, Ben“ noch gespeichert und schickt die Namen an das Lehrergerät, das die Kinder „Ohne Gerät“ dorthin setzt.
4. Ganz unten auf **„Stunde beenden“** tippen.
   Danach: Die Rückfrage „Die Stunde auf allen Geräten beenden? Kinder und Plätze werden vergessen.“ mit „Ja, Stunde beenden“ und „Nein“.
5. Auf **„Ja, Stunde beenden“** tippen.
   Danach: Das Lehrergerät zeigt wieder „Einladen (Lehrergerät)“ / „Beitreten (iPad)“; iPad 1 (am Rad) und iPad 2 (noch auf der Beitreten-Seite von Schritt 3) zeigen „Das Lehrergerät hat die Stunde beendet.“ Auf der Beitreten-Seite von iPad 2 steht weder „Wieder beitreten“ noch „… wieder aufnehmen“.
   Nun auf dem Lehrergerät **„Einladen (Lehrergerät)“** tippen und auf iPad 2, ohne die Beitreten-Seite zu verlassen, die neue Einladung scannen.
   Danach: iPad 2 zeigt seine Antwort. Die Antwort **nicht** vor das Lehrergerät halten.
6. Auf iPad 1 und iPad 2 die Seite neu laden.
   Danach: Auf beiden die Räder – **kein** „Wieder in die Stunde?“.
7. Eine neue Stunde: iPad 1 tritt über die **Kamera-App** bei (den Code des Lehrergeräts mit der Kamera-App scannen, den
   Link öffnen, „Beitreten ▶“, die Antwort vor die Kamera des Lehrergeräts halten). Eine Aufgabe für die Kinder an iPad 1
   starten. Auf dem Lehrergerät oben „iPad aufnehmen“, dann ganz unten „Stunde beenden“ › „Ja, Stunde beenden“.
   Danach: iPad 1 verlässt die Aufgabe und zeigt die Seite „Gerät aufnehmen“ mit „Das Lehrergerät hat die Stunde
   beendet.“ und „Einladen (Lehrergerät)“ / „Beitreten (iPad)“ – **nicht** „Das Lehrergerät lädt dieses iPad in die Stunde ein.“ mit „Beitreten ▶“. **Nicht offensichtlich:**
   Die Einladung des Links ist mit dem Beitreten verbraucht. Dasselbe gilt, wenn iPad 1 mit dem Code „iPad 1 wieder
   aufnehmen“ über die Kamera-App zurückkam: nach dem Ende versucht es nicht von selbst, in die beendete Stunde zu kommen.
8. Auf iPad 1 etwa eine halbe Minute warten (die Seite „Gerät aufnehmen“ bleibt offen).
   Danach: „Das Lehrergerät hat die Stunde beendet.“ ist verschwunden, wie am Rad – die Meldung steht nur eine Weile.
   Nun „Beitreten (iPad)“ tippen, dann „← Zurück zum Rad“ und wieder „Per QR aufnehmen“.
   Danach: Auch auf der Beitreten-Seite steht die alte Meldung **nicht** mehr.
   Nun auf iPad 1 „Einladen (Lehrergerät)“ tippen.
   Danach: iPad 1 lädt selbst ein; unter „Geräte und Kinder“ steht **keine** rote Meldung der alten Stunde, und es gibt
   **keinen** Kasten „Verbindung zu Lehrergerät beendet“ (kein „Lehrergerät entfernen“, kein „Getrennt: Lehrergerät“ in
   einer Aufgabe).
9. Auf iPad 1 ganz unten „Stunde beenden“ › „Ja, Stunde beenden“ tippen.
   Danach: Wieder „Einladen (Lehrergerät)“ / „Beitreten (iPad)“. **Nicht offensichtlich:** Ohne diesen Schritt leitet
   iPad 1 weiter seine eigene Stunde und tritt in den folgenden Fällen keiner Einladung bei (MT-79).

## MT-60: Bildschirm bleibt an

**Voraussetzungen:** MT-34; am iPad ist die automatische Sperre kurz eingestellt (z. B. 1 Minute).

**Schritte:**
1. Das iPad in der Stunde einmal antippen (eine leere Stelle genügt), dann zwei Minuten nicht berühren.
   Danach: Der Bildschirm bleibt an, solange die Stunde läuft. **Nicht offensichtlich:** Safari erlaubt das erst nach einem Tipp – nach dem Beitreten, nach dem Neuladen und nach dem automatischen Wiederkommen also einmal tippen (vor iPadOS 17 auch nach jedem Wechsel in eine andere App). iPads vor iPadOS 16.4 kennen es gar nicht, die installierte App (Home-Bildschirm) erst ab iPadOS 18.4 – dort geht der Bildschirm aus, und das iPad kommt danach von selbst zurück (sonst mit „Wieder beitreten“).

## MT-61: Zwei Aufgaben gleichzeitig – und wer dran ist, steht unten

**Voraussetzungen:** MT-34: Mia und Lea an iPad 1, Tom und Ben an iPad 2; gerade läuft keine Aufgabe.

**Schritte:**
1. Auf dem Lehrergerät den Haken bei **„iPad 2 macht mit“** entfernen, „Lesen › Geschichten“ wählen, „Erst zuhören“ ausschalten, bei „Wer ist dran?“ **„Reihum“** lassen und **„Für 2 Kinder starten ▶“** tippen.
   Danach: iPad 1 zeigt „Du bist dran, Mia!“. Das Lehrergerät zeigt oben den Reiter **„Aufgabe 1: Geschichten · iPad 1“** und den Knopf **„＋ Weitere Aufgabe“**. iPad 2 zeigt keine Aufgabe.
2. Auf dem Lehrergerät **„＋ Weitere Aufgabe“** tippen.
   Danach: Darunter erscheinen „Geräte und Kinder“ und „Aufgabe zuteilen“. Bei iPad 1 steht **„macht Aufgabe 1“**, die Haken bei Mia und Lea sind grau. Unter „Aufgabe zuteilen“ steht „Reihenfolge: Tom → Ben“. **Nicht offensichtlich:** Ein iPad macht immer nur eine Aufgabe – eine weitere geht nur an die iPads, die frei sind.
3. „Sprechen › Gespräche“ wählen und **„Für 2 Kinder starten ▶“** tippen.
   Danach: iPad 2 zeigt „Du bist dran, Tom!“ mit den (zuerst verdeckten) Antworten und den Knöpfen „A sagen“ und „B sagen“; iPad 1 zeigt weiter seine Geschichte. Auf dem Lehrergerät gibt es jetzt zwei Reiter, **„Aufgabe 2: Gespräche · iPad 2“** ist grün.
4. Auf iPad 2 abwechselnd einen Satz anhören oder mit „Text zeigen“ aufdecken, wählen („A sagen“), vorlesen und **„Weiter ▶“** tippen – so lange, bis das Gespräch länger ist als der Bildschirm (am schnellsten mit dem iPad quer).
   Danach: Ganz unten steht immer **„Jetzt spricht: Ben – du bist dran!“** (bzw. Tom), direkt über „◀ Zurück“ und „Weiter ▶“ – ohne zu scrollen. Auf dem Lehrergerät steht unten „Jetzt spricht:“ mit einer Auswahl. Auf dem iPad und am Lehrergerät rollt die Seite bei jeder neuen Zeile von selbst so weit, dass die Antworten darüber zu sehen sind. **Nicht offensichtlich:** Die Zeile bleibt auch beim Scrollen unten stehen; ganz oben auf der Seite (nach oben rollen) steht zusätzlich weiter „Du bist dran, Ben!“ bzw. „Ben spricht“. Nur wenn drei Antworten höher sind als der Bildschirm, ist die dritte erst nach dem Rollen ganz zu sehen.
5. Auf dem Lehrergerät den Reiter **„Aufgabe 1: Geschichten · iPad 1“** tippen, dann **„Weiter ▶“**.
   Danach: iPad 1 zeigt „Du bist dran, Lea!“; iPad 2 bleibt im Gespräch genau an seiner Stelle.
6. Auf dem Lehrergerät oben **„Aufgabe beenden“** zweimal schnell hintereinander tippen.
   Danach: Nur Aufgabe 1 endet: iPad 1 zeigt wieder, was es vorher zeigte; iPad 2 spricht weiter; das Lehrergerät hat nur noch den Reiter „Aufgabe 2“. **Nicht offensichtlich:** „Aufgabe beenden“ ist direkt nach dem ersten Tipp knapp eine Sekunde blass – der zweite Tipp beendet Aufgabe 2 nicht mit.
7. Warten, bis der Knopf wieder kräftig ist, dann noch einmal **„Aufgabe beenden“** tippen.
   Danach: Das Lehrergerät zeigt wieder „Geräte und Kinder“ und „Aufgabe zuteilen“.

## MT-62: Reihenfolge während der Aufgabe ändern

**Voraussetzungen:** MT-34. Auf dem Lehrergerät haben alle vier Kinder einen Haken; „Lesen › Geschichten“, „Erst zuhören“ aus, „Reihum“, **„Für 4 Kinder starten ▶“** – die Reihenfolge ist Mia → Tom → Lea → Ben.

**Schritte:**
1. Auf dem Lehrergerät unter der Zeile den Kasten **„Reihenfolge ab der nächsten Karte“** ansehen.
   Danach: „1. Tom (iPad 2) 2. Lea (iPad 1) 3. Ben (iPad 2) 4. Mia (iPad 1)“, jeweils mit ↑ und ↓. **Nicht offensichtlich:** Die Liste beginnt mit dem Kind, das als Nächstes liest – Mia liest gerade und steht deshalb unten.
2. Bei Ben zweimal **„↑“** tippen.
   Danach: „1. Ben 2. Tom 3. Lea 4. Mia“. Mia liest weiter (iPad 1 „Du bist dran, Mia!“) – die neue Reihenfolge gilt erst ab der nächsten Karte.
3. **„Weiter ▶“** tippen.
   Danach: iPad 2 zeigt „Du bist dran, Ben!“.
4. **„◀ Zurück“** tippen.
   Danach: Wieder ist Mia dran. **Nicht offensichtlich:** Wer eine Karte schon gelesen hat, behält sie – auch nach dem Umstellen.
5. Zweimal **„Weiter ▶“** tippen, mit etwa einer Sekunde Pause dazwischen (siehe MT-82).
   Danach: Erst Ben, dann „Du bist dran, Tom!“ auf iPad 2; oben auf dem Lehrergerät „3 von 26“.

## MT-63: Eine Karte einem anderen Kind geben

**Voraussetzungen:** MT-62, Tom ist dran (Karte 3).

**Schritte:**
1. Auf dem Lehrergerät unten bei **„Jetzt liest:“** die Auswahl öffnen und **„Lea (iPad 1)“** wählen.
   Danach: iPad 1 zeigt „Du bist dran, Lea!“, iPad 2 oben „Lea liest“ und unten „Jetzt liest: Lea (iPad 1)“. **Nicht offensichtlich:** Läuft die Aufgabe mit „Erst zuhören“, gilt die Karte danach als noch nicht vorgelesen – Lea liest sie neu.
2. Im Kasten **„Nächste Karten“** bei „Karte 4“ **„Mia (iPad 1)“** wählen.
   Danach: Die Auswahl zeigt „Mia (iPad 1)“.
3. Auf iPad 1 **„Weiter ▶“** tippen.
   Danach: „Du bist dran, Mia!“. Danach geht es wieder nach der Reihenfolge weiter. **Nicht offensichtlich:** In der Auswahl nimmt „… · nach Reihenfolge“ eine vergebene Karte zurück.
4. Auf dem Lehrergerät **„Aufgabe beenden“** tippen.

## MT-80: „Reihum“ – ein Kind während der Aufgabe aus der Stunde nehmen

**Voraussetzungen:** Wie MT-62 vor Schritt 1: „Lesen › Geschichten“, „Erst zuhören“ aus, „Reihum“, für alle vier Kinder gestartet. Mia liest die erste Karte, die Reihenfolge ist Mia → Tom → Lea → Ben.

**Schritte:**
1. Auf dem Lehrergerät **„＋ Weitere Aufgabe“** tippen.
   Danach: „Geräte und Kinder“ erscheint, bei jedem Kind ein **„✕“**.
2. Bei **Ben** (er liest gerade nicht) auf **„✕“** tippen.
   Danach: Ben ist weg. Mia liest dieselbe Karte weiter (iPad 1 „Du bist dran, Mia!“). Im Kasten „Reihenfolge ab der nächsten Karte“ steht „1. Tom (iPad 2) 2. Lea (iPad 1) 3. Mia (iPad 1)“.
3. Bei **Mia** (sie liest gerade) auf **„✕“** tippen.
   Danach: Auf derselben Karte ist jetzt das nächste Kind der Reihe dran: iPad 2 „Du bist dran, Tom!“. Im Kasten steht „1. Lea (iPad 1) 2. Tom (iPad 2)“.
4. **„Weiter ▶“** tippen.
   Danach: iPad 1 „Du bist dran, Lea!“.
5. Auf dem Lehrergerät **„Aufgabe beenden“** tippen.
   Danach: „Geräte und Kinder“ ohne Mia und Ben. Ohne externe Tastatur gleich weiter mit Schritt 8.
6. **Mit externer Tastatur:** Erst Mia an iPad 1, dann Ben an iPad 2 wieder eintragen und die Aufgabe wie in den Voraussetzungen starten.
   Danach: Wieder eingetragene Kinder stehen hinten in der Liste, deshalb ist die Reihenfolge jetzt **Lea → Tom → Mia → Ben**: Lea liest die erste Karte, im Kasten steht „1. Tom (iPad 2) 2. Mia (iPad 1) 3. Ben (iPad 2) 4. Lea (iPad 1)“.
7. **Mit externer Tastatur:** „＋ Weitere Aufgabe“ öffnen, mit Tab zu **Leas** **„✕“** gehen (sie liest gerade) und Eingabe drücken.
   Danach: Lea ist weg, auf derselben Karte ist Tom dran (iPad 2 „Du bist dran, Tom!“). Der Fokus liegt in „Geräte und Kinder“ (z. B. auf „Dazu“), **nicht** auf einem „↑“/„↓“ im Kasten „Reihenfolge ab der nächsten Karte“. **Nicht offensichtlich:** Tom rückt im Kasten vom ersten auf den letzten Platz („1. Mia 2. Ben 3. Tom“), dadurch wird sein „↑“ frei (das „↑“ von Mia, jetzt vorn, wird gesperrt); läge der Fokus auf Toms „↑“, würde eine zweite Eingabe die Kinder umsortieren. Wer Mia statt Lea herausnimmt, prüft nichts: Dann bleibt Tom vorn und kein Knopf wird frei.
8. Läuft noch eine Aufgabe, **„Aufgabe beenden“** tippen. Dann alle Kinder mit **„✕“** herausnehmen und neu eintragen („＋ Kind an iPad …“, „Dazu“), genau in dieser Reihenfolge: Mia und Lea an iPad 1, dann Tom und Ben an iPad 2.
   Danach: Die Kinder sitzen wieder wie in MT-34, die Reihenfolge ist Mia → Tom → Lea → Ben. Die folgenden Fälle setzen das voraus.

## MT-64: Schnappen – wer zuerst „Ich lese!“ tippt

**Voraussetzungen:** MT-34, gerade läuft keine Aufgabe. Kopfhörer an den iPads helfen.

**Schritte:**
1. Auf dem Lehrergerät alle vier Kinder mit Haken, „Lesen › Geschichten“ („Erst zuhören“ ist gesetzt), bei „Wer ist dran?“ **„Schnappen“** wählen und **„Für 4 Kinder starten ▶“** tippen.
   Danach: Beide iPads zeigen die erste Zeile mit Deutsch, oben „Wer liest? Schnapp dir den Text!“, unten „Noch offen – wer liest?“; iPad 1 hat **„Ich lese! (Mia)“** und **„Ich lese! (Lea)“**, iPad 2 „Ich lese! (Tom)“ und „Ich lese! (Ben)“. Das Lehrergerät zeigt oben „Wer liest? Noch offen – die Kinder schnappen.“ (**nicht** „Schnapp dir den Text!“ – es hat kein „Ich lese!“), unten „Jetzt liest: — offen —“ und „Dürfen schnappen: Mia (iPad 1), Tom (iPad 2), Lea (iPad 1), Ben (iPad 2)“.
2. Tom und Mia tippen möglichst gleichzeitig auf ihr „Ich lese!“.
   Danach: Wessen Tipp zuerst beim Lehrergerät ankam, ist dran (z. B. iPad 2 „Du bist dran, Tom!“); das andere iPad zeigt „Hör zu – Tom ist dran“, und war es zu spät, rot „Zu spät – Tom ist schon dran.“
3. War Mia schneller, auf dem Lehrergerät unten bei „Jetzt liest:“ zuerst **„Tom (iPad 2)“** wählen. Tom liest vor, dann auf iPad 2 **„Vorgelesen ✓“** und **„Weiter ▶“**.
   Danach: Auf iPad 2 steht „Tom war in dieser Runde schon dran – erst die anderen.“ und nur noch „Ich lese! (Ben)“; auf iPad 1 haben Mia und Lea „Ich lese!“. Hätte ein iPad kein Kind mehr, das schnappen darf, stünde dort oben nur „Wer liest? Noch offen.“.
4. Mia schnappt die nächste Karte, danach Ben die übernächste (jeweils vorlesen, „Vorgelesen ✓“, „Weiter ▶“).
   Danach: Bei der vierten Karte ist **Lea von selbst dran** („Du bist dran, Lea!“) – niemand muss schnappen. **Nicht offensichtlich:** Wer als Letzter übrig ist, bekommt die Karte; danach beginnt eine neue Runde, und alle vier dürfen wieder schnappen.
4a. Lea liest vor, **„Vorgelesen ✓“**, **„Weiter ▶“**. Dann auf dem Lehrergerät **„◀ Zurück“** und gleich wieder **„Weiter ▶“** (je eine halbe Sekunde warten).
   Danach: Bei der fünften Karte dürfen wieder alle vier schnappen, auch Lea („Dürfen schnappen: Mia (iPad 1), Tom (iPad 2), Lea (iPad 1), Ben (iPad 2)“). **Nicht offensichtlich:** Eine fertige Runde bleibt fertig, auch wenn man zurückblättert.
5. Mia schnappt und liest die fünfte Karte, **„Weiter ▶“**. Bei der nächsten, offenen Karte auf dem Lehrergerät unten bei „Jetzt liest:“ wieder **Mia** wählen (sie hat in dieser Runde schon gelesen).
   Danach: Dieses Kind ist dran – das Lehrergerät darf jede Karte jedem Kind der Aufgabe geben.
6. Bei einer offenen Karte, die niemand schnappt, auf dem Lehrergerät **„Weiter ▶“** tippen.
   Danach: Die nächste Karte; die übersprungene zählt für niemanden. **Nicht offensichtlich:** Auf den iPads gibt es „Weiter ▶“ erst, wenn ein Kind die Karte hat.
   **Nicht offensichtlich:** Kann gerade kein Kind schnappen (z. B. alle iPads der Aufgabe aus der Stunde genommen), zeigt das Lehrergerät oben „Noch offen – kein Kind kann schnappen. Unten ein Kind wählen oder weiterblättern.“ und unten „Niemand darf gerade schnappen.“ – nicht „die Kinder schnappen“.
7. Auf dem Lehrergerät **„Aufgabe beenden“** tippen.

## MT-65: Das Lehrergerät lädt mit zwei Aufgaben neu

**Voraussetzungen:** MT-61 Schritt 1–3: Aufgabe 1 läuft auf iPad 1, Aufgabe 2 auf iPad 2.

**Schritte:**
1. Auf dem Lehrergerät die Seite neu laden.
   Danach: Beide Reiter sind wieder da, jede Aufgabe an derselben Karte; oben „Getrennt: iPad 1, iPad 2“.
2. Beide iPads wieder aufnehmen: auf „Einladen“ mit dem Code „iPad 1 wieder aufnehmen“ bzw. „iPad 2 wieder aufnehmen“ (ein Scan, MT-68) – oder wie in MT-38 Schritt 3–6 mit der Einladung.
   Danach: iPad 1 zeigt wieder seine Geschichte, iPad 2 sein Gespräch – jedes an seiner Stelle.
3. Auf dem Lehrergerät **„← Zurück zum Rad“** tippen (es zeigt wieder die Aufgaben), dann beide Aufgaben mit „Aufgabe beenden“ beenden (nach dem ersten Tipp etwa eine Sekunde warten).

## MT-59: „🔊 Für alle“ und Meldungen von den iPads

**Voraussetzungen:** Lehrergerät und zwei iPads sind verbunden, eine Aufgabe für Kinder an beiden iPads läuft (MT-35), ohne „Erst zuhören“. Ton an allen drei Geräten.

**Schritte:**
1. Auf dem Lehrergerät über der Karte **„🔊 Für alle“** ankreuzen und auf **„🔊 Anhören“** tippen.
   Danach: Nach knapp einer Sekunde klingt der Satz auf dem Lehrergerät und auf beiden iPads **gleichzeitig** – kein Echo, das man deutlich hört. **Nicht offensichtlich:** Jedes iPad misst, wie weit seine Uhr von der des Lehrergeräts abweicht, und startet zur selben Zeit; ein iPad, auf dem seit dem Laden noch niemand getippt hat, darf auf iPadOS keinen Ton von selbst abspielen – dann einmal irgendwo auf dem iPad tippen und es noch einmal versuchen.
2. Ein Wort der Karte antippen.
   Danach: Auch das Wort klingt auf allen drei Geräten.
3. **„🔊 Für alle“** wieder abwählen und auf **„🔊 Anhören“** tippen.
   Danach: Nur das Lehrergerät spielt.
3a. iPad 2 neu laden („Wieder in die Stunde?“ – es kommt von selbst zurück), dort **einmal irgendwo** tippen, aber nicht auf ein 🔊. Dann am Lehrergerät „🔊 Für alle“ ankreuzen und **„🔊 Anhören“** tippen.
   Danach: Auch iPad 2 spielt mit. **Nicht offensichtlich:** Das prüft, ob ein gewöhnlicher Tipp den Ton auf dem iPad freischaltet (iPadOS) – klingt iPad 2 nicht, bitte melden.
4. Auf iPad 1 auf **„🔊 Anhören“** tippen und dann auf **„⚑ Klingt falsch?“**.
   Danach: „Gemeldet ✓ – danke! Die Meldung geht ans Lehrergerät.“
5. Auf dem Lehrergerät oben **„iPad aufnehmen“** tippen (die Seite „Einladen“) und dort **„⚑ Gemeldete Aussprachen“** tippen.
   Danach: Die Meldung steht dort mit **„iPad 1“**.

## MT-66: Verbindung bricht ab – das iPad kommt von selbst zurück

> Das Lehrergerät hält für jedes iPad einen Platz bereit und schickt ihn dem iPad; mit ihm kommt das iPad ohne Code
> zurück.

**Voraussetzungen:** MT-34 (Mia und Lea an iPad 1, Tom und Ben an iPad 2), seit dem Beitreten sind ein paar Sekunden
vergangen; eine Aufgabe für alle vier läuft (wie MT-35).

**Schritte:**
1. Auf iPad 2 das WLAN ausschalten (Kontrollzentrum), 15 Sekunden warten.
   Danach: Auf dem Lehrergerät nach spätestens etwa 12 Sekunden „Getrennt: iPad 2 …“. Auf iPad 2 „Wieder in die Stunde?“ mit „Verbinde wieder mit dem Lehrergerät …“, nach höchstens 8 Sekunden (erster Versuch) grau „Noch nicht zurück – das iPad versucht es gleich noch einmal.“ mit dem Knopf „Noch einmal versuchen“; das iPad versucht es weiter mit wachsenden Pausen (etwa 5, 10, 20, 40, dann 60 Sekunden). „Von selbst ging es nicht zurück in die Stunde.“ steht erst nach allen 11 Versuchen (etwa 7 Minuten). **Nicht offensichtlich:** Eine schweigende Verbindung gilt nicht lange als „verbunden“, sie endet nach wenigen Sekunden.
2. Das WLAN wieder einschalten und warten, bis das WLAN-Symbol da ist.
   Danach: iPad 2 versucht es von selbst noch einmal (beim Wieder-Online); sonst **„Noch einmal versuchen“** tippen. Nach wenigen Sekunden zeigt iPad 2 wieder die laufende Übung, oben „… · iPad 2“ – **ohne** Code. Auf dem Lehrergerät verschwindet „Getrennt: iPad 2“; Tom und Ben sitzen weiter an iPad 2.
3. Auf iPad 1 Safari 20 Sekunden in den Hintergrund schicken (zum Home-Bildschirm), dann zurück.
   Danach: Ist die Verbindung dabei abgerissen, steht kurz „Verbinde wieder …“, dann wieder die Übung als „iPad 1“; sonst geht es einfach weiter.

**Wichtiges Ergebnis:** Bitte notieren, ob Schritt 2 ohne Scan zurückkam (ja/nein, nach wie vielen Sekunden) – das ist
die Prüfung, ob Safari auf dem iPad die feste Identität annimmt.

## MT-67: Ein iPad lädt neu und kommt ohne Scan zurück

**Voraussetzungen:** MT-34, eine Aufgabe läuft; iPad 2 ist seit mindestens fünf Sekunden verbunden.

**Schritte:**
1. Auf iPad 2 die Seite neu laden (Neuladen-Symbol neben der Adresse).
   Danach: Kurz „Wieder in die Stunde?“ mit „Verbinde wieder mit dem Lehrergerät …“, nach ein bis zwei Sekunden wieder die laufende Übung als „iPad 2“. Kein Code, keine Kamera. **Nicht offensichtlich:** Auf dem Lehrergerät erscheint „Getrennt: iPad 2“ vielleicht gar nicht oder nur einen Augenblick.
2. Auf dem Lehrergerät **„＋ Weitere Aufgabe“** tippen und unter „Geräte und Kinder“ schauen.
   Danach: Tom und Ben an iPad 2, **kein** „iPad 3“.
3. Schritt 1 gleich noch einmal.
   Danach: Wieder ohne Scan zurück – nach jedem Zurückkommen bekommt das iPad einen neuen Platz (ein Platz gilt nur einmal).

## MT-68: Das Lehrergerät lädt neu – jedes iPad mit einem Scan, ohne Antwort

**Voraussetzungen:** MT-34, eine Aufgabe läuft.

**Schritte:**
1. Auf dem Lehrergerät die Seite neu laden.
   Danach: Es zeigt die laufende Übung, oben „Getrennt: iPad 1, iPad 2“. Die iPads zeigen bis zu 8 Sekunden „Verbinde wieder …“, dann „Wieder beitreten“ bzw. „Wieder in die Stunde?“ mit „Code scannen“. **Nicht offensichtlich:** Von selbst geht es hier nicht – die bereitgehaltenen Plätze gingen mit der alten Seite des Lehrergeräts verloren.
2. Auf dem Lehrergerät oben **„iPad aufnehmen“** tippen und die Kamera erlauben.
   Danach: Die Seite „Einladen“; unter „Verbindung zu iPad 1 beendet“ steht **„iPad 1 wieder aufnehmen:“** mit einem eigenen QR-Code, ebenso für iPad 2. **Nicht offensichtlich:** Die Codes erscheinen erst, wenn die Kamera läuft – mit ihr nennt das Lehrergerät seine echte Adresse im WLAN.
3. Mit der **Kamera-App** von iPad 1 den Code „iPad 1 wieder aufnehmen“ scannen und den gelben Hinweis antippen.
   Danach: „Verbinde wieder mit dem Lehrergerät …“, dann springt iPad 1 gleich in die laufende Übung, an dieselbe Karte, mit „… · iPad 1“ in der Kopfzeile – ohne „Beitreten ▶“, ohne Antwort-Code (die Meldung „Dieses Gerät heißt jetzt „iPad 1“.“ bleibt dabei praktisch unsichtbar). Auf dem Lehrergerät „Verbunden mit iPad 1 ✓“, der Code von iPad 1 verschwindet.
4. Auf iPad 2 „Code scannen“ (oder „Wieder beitreten“) tippen und in der App den Code „iPad 2 wieder aufnehmen“ scannen.
   Danach: Ebenso zurück als „iPad 2“, Tom und Ben sitzen dort, alle Geräte zeigen wieder dieselbe Karte.
5. Während die Übung auf iPad 2 läuft, das Lehrergerät noch einmal neu laden (oder an iPad 2 kurz das WLAN aus- und wieder einschalten).
   Danach: iPad 2 zeigt „Verbinde wieder …“ und kommt von selbst zurück oder zeigt danach „Wieder beitreten“. **Nicht offensichtlich:** Die Kamera startet dabei nicht von selbst – „Code scannen“ aus Schritt 4 gilt nur einmal.

**Wichtiges Ergebnis:** Klappt Schritt 3 nicht („Das Lehrergerät hat nicht geantwortet.“), bitte notieren, ob der Code
des Lehrergeräts mit Kamera entstand (Schritt 2) – ohne Kamera muss das WLAN `.local`-Namen auflösen.

## MT-69: Der Code eines anderen iPads

**Voraussetzungen:** wie MT-68 nach Schritt 2 (beide Codes „… wieder aufnehmen“ zu sehen).

**Schritte:**
1. Mit iPad 1 den Code **„iPad 2 wieder aufnehmen“** scannen (Kamera-App).
   Danach: Sofort rot „Dieser Code ist für ein anderes iPad – oder dieses iPad kennt die Stunde nicht mehr. Bitte am Lehrergerät „Einladen“ wählen und den Code der Einladung scannen.“ **Nicht offensichtlich:** iPad 1 versucht gar nicht erst, sich zu verbinden – der Code von iPad 2 bleibt gültig.
2. Mit iPad 2 seinen Code scannen.
   Danach: iPad 2 ist wieder „iPad 2“ (wie MT-68 Schritt 4).

## MT-70: Gesperrtes iPad

**Voraussetzungen:** MT-34; an iPad 1 ist die automatische Sperre kurz (z. B. 1 Minute) – oder iPad 1 mit der Seitentaste sperren.

**Schritte:**
1. iPad 1 sperren und zwei Minuten liegen lassen.
   Danach: Auf dem Lehrergerät nach einigen Sekunden „Getrennt: iPad 1“ (bzw. „Verbindung zu iPad 1 beendet“).
2. iPad 1 entsperren.
   Danach: Safari zeigt die App wieder; nach höchstens ein paar Sekunden „Verbinde wieder …“ und dann wieder die Übung bzw. die Räder als „iPad 1“ – ohne Code. **Nicht offensichtlich:** Hat iPadOS die Seite verworfen, lädt Safari sie neu – auch dann kommt iPad 1 von selbst zurück (MT-67).

**Wichtiges Ergebnis:** Für eine Runde trotzdem „Automatische Sperre: Nie“ einstellen (Hinweis „Damit die
Verbindung hält“ auf „Einladen“) – ein gesperrtes iPad fehlt in der Runde, bis es entsperrt ist.

## MT-71: Kamera-App und installierte App

**Voraussetzungen:** Auf iPad 2 ist die App installiert („Zum Home-Bildschirm“) und in der installierten App beigetreten (MT-32); das Lehrergerät hat neu geladen (MT-68 Schritte 1–2).

**Schritte:**
1. Mit der **Kamera-App** von iPad 2 den Code „iPad 2 wieder aufnehmen“ scannen.
   Danach: Safari öffnet sich (nicht die installierte App) und meldet „Dieser Code ist für ein anderes iPad – oder dieses iPad kennt die Stunde nicht mehr …“. **Nicht offensichtlich:** Safari und die installierte App haben getrennten Speicher; Safari kennt die Identität der App nicht.
2. Safari schließen, die **installierte App** öffnen, auf „Code scannen“ tippen (auf der Seite „Wieder in die Stunde?“; oder auf der Beitreten-Seite „Wieder beitreten“) und den Code „iPad 2 wieder aufnehmen“ scannen.
   Danach: iPad 2 ist wieder „iPad 2“, ohne Antwort-Code.

## MT-72: Letztes Kind entfernen und abgelehnter Name

**Voraussetzungen:** Lehrergerät und iPad 1 sind verbunden (MT-31), an iPad 1 sitzt nur „Mia“, an keinem Gerät läuft eine Aufgabe; auf dem Lehrergerät gibt es außerdem „Tom“ ohne Gerät.

**Schritte:**
1. Lehrergerät, „Geräte und Kinder“: ins Namensfeld von Mia „Tom“ schreiben und Enter drücken.
   Danach: Eine Meldung sagt, dass „Tom“ schon dabei ist; im Feld steht wieder „Mia“.
2. In „＋ Kind an iPad 1“ „Tom“ eintippen und „Dazu“ tippen.
   Danach: Die Meldung erscheint, „Tom“ bleibt im Eingabefeld stehen.
3. iPad 1: eine Übung öffnen, „Namen ändern“, bei Mia ✕ tippen (liegt auf dem iPad noch eine Geschichte aus Schreiben, danach **„Ja, Geschichte löschen“**).
   Danach: Die Liste ist leer, der Start-Knopf ist gesperrt. Auf dem Lehrergerät ist Mia verschwunden (nur Tom steht noch ohne Gerät), und die Meldung aus Schritt 2 ist weg – eine Änderung von einem iPad ersetzt sie wie auf dem iPad. **Nicht offensichtlich:** Nur ein Kind mit laufender Aufgabe bliebe ohne Gerät stehen.
4. iPad 1: `Ida` eintippen, **nicht** auf „Dazu“ tippen, und **einmal** auf **„Los geht's mit 1 Person ▶“** tippen.
   Danach: Nach einem Augenblick startet die Runde mit „Es fängt an: **Ida**“ – ein zweiter Tipp ist nicht nötig. Auf dem Lehrergerät sitzt Ida an iPad 1. **Nicht offensichtlich:** Der Name geht erst an das Lehrergerät; bis er zurückkommt, ist die Liste auf dem iPad kurz leer.
5. iPad 1: **Schreiben** öffnen und mit „Fertig ✓“ einen Satz schreiben. Lehrergerät: Ida in der Geräte-Auswahl auf **„kein Gerät“** stellen, dann wieder auf **„iPad 1“**.
   Danach: Auf iPad 1 kommt erst „Wer macht mit?“, dann steht Ida wieder da; nach „Los geht's“ hat die Geschichte noch 1 Teil. **Nicht offensichtlich:** Kommt statt Ida ein anderes Kind an das iPad oder endet die Stunde ohne ein Kind am iPad, ist die Geschichte gelöscht – ohne Frage, auch das Lehrergerät sagt es nicht.

## MT-73: Hinweise auf dem iPad sind zu sehen

**Voraussetzungen:** Lehrergerät und iPad 1 sind verbunden (MT-31); iPad 1 zeigt die Räder.

**Schritte:**
1. Auf dem Lehrergerät **„Stunde beenden“** und **„Ja, Stunde beenden“** tippen.
   Danach: Auf iPad 1 steht am Rad (kleine Zeile) „Das Lehrergerät hat die Stunde beendet.“
2. Eine halbe Minute warten.
   Danach: Die Zeile ist wieder verschwunden.

## MT-75: Kinder von einem abwesenden iPad nehmen

**Voraussetzungen:** MT-34; an iPad 1 sitzen Mia und Lea, keine Aufgabe läuft.

**Schritte:**
1. Auf iPad 1 Safari schließen (App wegwischen).
2. Auf dem Lehrergerät unter „Geräte und Kinder“ bei Mia und Lea **„kein Gerät“** wählen.
3. Auf iPad 1 die App wieder öffnen und warten, bis es zurück ist.
4. Auf iPad 1 eine Übung öffnen.
   Danach: „Wer macht mit?“ mit leerer Liste – Mia und Lea stehen nicht mehr da.

## MT-76: Beitreten mit dem Mikrofon

**Voraussetzungen:** Die veröffentlichte App (https) ist offen, die Seite darf das Mikrofon verwenden; Lehrergerät und iPad im selben WLAN. Für die Schritte 5–10 ein iPad, das noch nicht in der Stunde ist.

**Schritte:**
1. Lehrergerät: **„Einladen (Lehrergerät)“**, dann unter dem Code **„🔊 Einladung als Ton senden“** tippen.
   Danach: Ein sich wiederholendes Zwitschern; Ton laut stellen.
   Danach: Das Lehrergerät sperren (Seitentaste), wieder entsperren oder kurz zu einer anderen App wechseln und zurückkehren; das Zwitschern ist weiter zu hören (ohne neues Tippen). Bitte notieren, falls es still bleibt.
2. iPad: **„QR aufnehmen“** › **„Beitreten (iPad)“** › **„🎤 Mit dem Mikrofon hören“**, das Mikrofon erlauben.
   Danach: „Gehört: … von … Teilen“, nach etwa 5–15 Sekunden der Antwort-Code. Bitte die Dauer und den Abstand notieren.
   Danach: Der grüne Punkt für die **Kamera** (oben am Bildschirm) ist aus; der orange Punkt für das Mikrofon darf leuchten. Bitte auch einmal sehr schnell tippen, bevor das Kamerabild erscheint: Bleibt der grüne Punkt an, bitte notieren.
3. Den Antwort-Code vor die Kamera des Lehrergeräts halten.
   Danach: „Verbunden mit iPad … ✓“. **Wichtig:** Klappt es hier nicht, obwohl es mit der Kamera klappt, bitte notieren.
4. Schritt 2 mit einem zweiten iPad, dabei im Raum sprechen.
   Danach: Auch dieses tritt bei (es darf länger dauern).
5. Auf dem Lehrergerät **„🔇 Ton aus“** tippen.
   Danach: Das Zwitschern hört auf.
6. Auf dem weiteren iPad **„QR aufnehmen“** › **„Beitreten (iPad)“** › **„🎤 Mit dem Mikrofon hören“** tippen.
   Danach: „Das Mikrofon hört zu. …“ mit „Noch nichts gehört.“ (oder „Ton kommt an – noch keine Einladung erkannt.“).
7. Auf diesem iPad Siri aufrufen (Seitentaste bzw. obere Taste gedrückt halten), etwa fünf Sekunden warten, Siri wieder schließen.
   Danach: Eins von beidem: Das iPad hört weiter, **oder** rot „Das Mikrofon liefert nichts mehr – bitte neu starten.“ mit „Noch einmal von vorn“ und „🎤 Mit dem Mikrofon hören“.
8. Steht die rote Meldung da, am iPad **„🎤 Mit dem Mikrofon hören“** tippen.
   Danach: Das iPad hört wieder zu (ohne Meldung war nichts zu tun).
9. Auf dem iPad für etwa zehn Sekunden in eine andere App wechseln und zurückkommen.
   Danach: Wie in Schritt 7: Das iPad hört weiter oder zeigt die rote Meldung; bei der Meldung wieder **„🎤 Mit dem Mikrofon hören“** tippen.
10. Auf dem Lehrergerät **„🔊 Einladung als Ton senden“** tippen.
    Danach: „Gehört: … von … Teilen“, dann der Antwort-Code. **Wichtig:** Zeigt das iPad „Das Mikrofon hört zu“, bleibt aber trotz Ton taub („Noch nichts gehört.“), ist das ein Fehler. Bitte notieren, was bei Siri und beim App-Wechsel passiert ist.
11. Auf dem Lehrergerät mit externer Tastatur (oder VoiceOver) den Fokus auf **„🔇 Ton aus“** legen, ohne zu drücken. Dann den Antwort-Code aus Schritt 10 vor die Kamera des Lehrergeräts halten.
    Danach: „Verbunden mit iPad … ✓“, ein neuer Code erscheint, das Zwitschern läuft weiter. Der Fokus liegt weiter auf **„🔇 Ton aus“** (Eingabe bzw. Doppeltippen schaltet den Ton aus). Er springt **nicht** an den Seitenanfang. **Nicht offensichtlich:** Mit jedem angenommenen iPad wird die Einladung ersetzt, ohne dass jemand tippt; der Knopf bleibt dabei stehen. Lag der Fokus im aufgeklappten „Code als Text“, geht er in die Einladung, nicht an den Seitenanfang.

## MT-74: Eine Aufgabe von „iPad aufnehmen“ aus starten

**Voraussetzungen:** MT-34; eine Aufgabe läuft nur für iPad 1.

**Schritte:**
1. Auf dem Lehrergerät in der Aufgabe **„iPad aufnehmen“** tippen.
   Danach: Die Seite „Einladen“.
2. Unter „Aufgabe zuteilen“ für die Kinder von iPad 2 eine Übung wählen und **„Für … Kinder starten“** tippen.
   Danach: Sofort die Ansicht der neuen Aufgabe.

## MT-77: Verbindung kommt nicht zustande – kein Code, kein Ton, „Noch einmal scannen“

**Voraussetzungen:** Auf dem Lehrergerät „Einladen“ (MT-30), Kamera erlaubt; ein iPad, das noch nicht in der Stunde ist. Ton am Lehrergerät laut. Die Schritte 3 und 4 zügig machen (nach 2 Minuten gibt das iPad selbst auf).

**Schritte:**
1. Auf dem Lehrergerät **„🔊 Einladung als Ton senden“** tippen.
   Danach: Ein sich wiederholendes Zwitschern.
2. Auf dem iPad **„QR aufnehmen“** › **„Beitreten (iPad)“** tippen und den Code des Lehrergeräts scannen.
   Danach: Der Antwort-Code, darunter **„Noch einmal scannen“**.
3. Auf dem iPad im Kontrollzentrum das WLAN ausschalten.
   Danach: Der Antwort-Code ist weiter zu sehen.
4. Die Antwort vor die Kamera des Lehrergeräts halten.
   Danach: „Verbinde …“. Solange das dasteht, gibt es **keinen** Einladungs-QR-Code (dort „Einladung wird vorbereitet …“) und **kein** Zwitschern. Der Knopf heißt weiter **„🔇 Ton aus“**, aber „Der Ton läuft in Schleife …“ steht **nicht** da (es läuft ja nichts).
5. Warten (bis etwa 20 Sekunden).
   Danach: Rot der Grund, z. B. „Die Verbindung kam nicht zustande (20 s). Am iPad „Noch einmal scannen“ antippen und den neuen Einladungscode scannen.“ Ein **neuer** Einladungscode erscheint und das Zwitschern beginnt wieder. Unter dem Knopf steht wieder „Der Ton läuft in Schleife …“. **Nicht offensichtlich:** Lässt sich gar keine Einladung machen (rot ein Grund und „Noch einmal“ statt des Codes), steht dort „Noch kein Ton: Er startet, sobald es eine Einladung gibt („Noch einmal“).“
6. Auf dem iPad das WLAN einschalten und warten, bis das WLAN-Symbol da ist.
   Danach: Das iPad ist wieder im WLAN.
7. Auf dem iPad **„Noch einmal scannen“** tippen.
   Danach: „Die Kamera auf den Code des Lehrergeräts halten.“ mit Kamerabild. **Nicht offensichtlich:** Steht dort inzwischen „Das Lehrergerät hat die Antwort nicht eingelesen (2 Minuten) …“, stattdessen **„Noch einmal von vorn“** tippen.
8. Den neuen Code scannen und die Antwort vor die Kamera des Lehrergeräts halten.
   Danach: „Verbunden mit iPad … ✓“.

## MT-78: Zweite Antwort, während das Lehrergerät noch verbindet

**Voraussetzungen:** Wie MT-77, aber mit zwei iPads (A und B), die noch nicht in der Stunde sind.

**Schritte:**
1. Auf iPad A **„QR aufnehmen“** › **„Beitreten (iPad)“** tippen und den Code des Lehrergeräts scannen.
   Danach: iPad A zeigt seinen Antwort-Code.
2. Auf iPad B dasselbe mit **demselben** Einladungscode.
   Danach: iPad B zeigt seinen Antwort-Code.
3. Auf iPad A das WLAN ausschalten.
   Danach: Sein Antwort-Code bleibt stehen.
4. Die Antwort von iPad A vor die Kamera des Lehrergeräts halten.
   Danach: „Verbinde …“, kein Einladungs-QR-Code.
5. Solange „Verbinde …“ dasteht, die Antwort von iPad B vor die Kamera halten und dort lassen.
   Danach: Zuerst passiert nichts. Nach spätestens etwa 20 Sekunden erscheinen ein neuer Einladungscode und rot „Das ist keine Antwort auf diese Einladung. Am iPad „Noch einmal scannen“ antippen und den neuen Einladungscode scannen.“
6. Auf iPad B **„Noch einmal scannen“** tippen.
   Danach: Das Kamerabild.
7. Den neuen Code scannen und die neue Antwort vor die Kamera des Lehrergeräts halten.
   Danach: „Verbunden mit iPad … ✓“.
8. Auf iPad A das WLAN wieder einschalten.
   Danach: Das iPad ist wieder im WLAN.

## MT-79: Ein Gerät mit eigener Stunde öffnet eine Einladung

**Voraussetzungen:** Auf dem Lehrergerät „Einladen“ mit einem Code (MT-30). Ein zweites Gerät (iPad), auf dem gerade keine Stunde läuft.

**Schritte:**
1. Auf dem zweiten Gerät **„QR aufnehmen“** › **„Einladen (Lehrergerät)“** tippen und die Kamera erlauben.
   Danach: Es zeigt eine eigene Einladung – es leitet jetzt selbst eine Stunde.
2. Auf dem zweiten Gerät den Safari-Tab schließen.
   Danach: Die App ist zu.
3. Mit der **Kamera-App** des zweiten Geräts den Code des Lehrergeräts scannen und den gelben Hinweis antippen.
   Danach: Die Seite „Einladen“, darin ein rot umrandeter Kasten „Dieses Gerät leitet selbst eine Stunde und tritt deshalb der Einladung nicht bei. Beim Beenden werden ihre Kinder und Plätze vergessen.“ mit dem Knopf **„Eigene Stunde beenden und beitreten“**. **Nicht offensichtlich:** Von selbst wird die eigene Stunde nie beendet.
4. Auf **„Eigene Stunde beenden und beitreten“** tippen.
   Danach: Die Seite „Beitreten“ mit **„Beitreten ▶“**.
5. Auf **„Beitreten ▶“** tippen.
   Danach: Der Antwort-Code.
6. Die Antwort vor die Kamera des Lehrergeräts halten.
   Danach: „Verbunden mit iPad … ✓“ auf dem Lehrergerät, „Verbunden mit Lehrergerät ✓“ auf dem zweiten Gerät.

## MT-81: Geheimes Tabu – nur das erklärende Kind sieht die Karte

**Voraussetzungen:** MT-34. Auf dem Lehrergerät haben alle vier Kinder einen Haken (Mia und Lea auf iPad 1, Tom und Ben auf iPad 2). Ton an.

**Schritte:**
1. Auf dem Lehrergerät **Sprechen › Erklären**, ein Level wählen und **„Für 4 Kinder starten ▶“** tippen. Auf iPad 1 und iPad 2 nachsehen, welches Kind erklärt.
   Danach: Auf dem Lehrergerät und auf dem iPad des erklärenden Kindes steht die Karte mit Bild und Wort. **Nicht offensichtlich:** Das Lehrergerät sieht die Karte immer, damit es helfen kann.
2. Auf einem iPad, auf dem **kein** erklärendes Kind sitzt, die Seite ansehen.
   Danach: Nur „🤫 Rate mit – … erklärt. Du siehst die Karte nicht.“ – **kein** Wort, **keine** verbotenen Wörter, **kein** Bild, keine Sätze.
3. Auf dem Lehrergerät das Feld **„🔊 Für alle“** suchen.
   Danach: Bei Erklären gibt es dieses Feld nicht. **Nicht offensichtlich:** Sonst würde ein 🔊 auf dem Lehrergerät das gesuchte Wort laut auf allen iPads sagen.
4. Auf dem Lehrergerät bei einem Satz oder Wort der Karte **„🔊 Anhören“** tippen.
   Danach: Es klingt nur auf dem Lehrergerät, auf den anderen iPads bleibt es still.
5. Auf dem Lehrergerät **„Weiter ▶“** tippen.
   Danach: Das nächste Kind erklärt; die Karte ist jetzt auf seinem iPad zu sehen, auf allen anderen verborgen.
6. Auf dem Lehrergerät „Aufgabe beenden“, dann Erklären noch einmal mit **„Schnappen“** starten. Auf beiden iPads die Seite ansehen, bevor jemand schnappt.
   Danach: „🤫 Wer „Ich erkläre!“ tippt, sieht die Karte – die anderen raten.“, unten „Noch offen – wer erklärt?“ und „Ich erkläre!“-Knöpfe; **kein** „Rate mit – … erklärt“, keine Karte. Bei der Auswahl auf dem Lehrergerät hieß „Schnappen“: „… ist dran und sieht die Karte“ (nicht „alle sehen den Text“).
7. Auf iPad 1 **„Ich erkläre! (Mia)“** tippen.
   Danach: iPad 1 zeigt die Karte, iPad 2 „🤫 Rate mit – Mia erklärt. Du siehst die Karte nicht.“
8. Auf dem Lehrergerät „Aufgabe beenden“, dann bei **Sprechen › Erklären** die Auswahl ansehen und jedes Level einmal wählen.
   Danach: Es gibt **kein** Kästchen „Erst zuhören“. Nach dem Start hat das iPad des erklärenden Kindes **keinen** „Vorgelesen ✓“-Knopf, und „Weiter ▶“ ist sofort frei (nicht „Erst „Vorgelesen ✓““). **Nicht offensichtlich:** Die Ratenden sehen die Karte nie, es gibt nichts vorzulesen.

## MT-82: Doppeltipp auf „Weiter ▶“ blättert nur eine Karte

**Voraussetzungen:** MT-34. Eine Aufgabe mit mehreren Karten läuft (zum Beispiel Lesen › Geschichten, Level 1, „Erst zuhören“ an – die Schritte 2, 3 und 5 brauchen „Vorgelesen ✓“). Oben auf dem Lehrergerät steht „… · 2 von 26“.

**Schritte:**
1. Auf dem Lehrergerät **zweimal schnell hintereinander** auf **„Weiter ▶“** tippen (wie ein Doppelklick).
   Danach: Oben steht „3 von 26“, nicht „4 von 26“. **Nicht offensichtlich:** Der neue „Weiter ▶“-Knopf sitzt an derselben Stelle wie der alte; ein zweiter Tipp unter 350 Millisekunden wird bewusst ignoriert.
2. Auf iPad 2 (ein Kind ist dran und hat „Vorgelesen ✓“ getippt) **zweimal schnell** auf **„Weiter ▶“** tippen.
   Danach: Genau eine Karte weiter, kein Kind wird übersprungen.
3. Auf dem Lehrergerät bei einer Karte, bei der „Vorgelesen ✓“ noch fehlt, **zweimal schnell** auf **„Vorgelesen ✓“** tippen.
   Danach: Die Karte bleibt; „◀ Zurück“ wurde nicht mitgetippt. **Nicht offensichtlich:** Sobald „Vorgelesen ✓“ gilt, rutscht die Knopfreihe nach oben unter den Finger.
4. Eine Sekunde warten und **einmal** „Weiter ▶“ tippen.
   Danach: Es geht normal weiter.
5. Mit der externen Tastatur auf dem Lehrergerät mit Tab zu **„Weiter ▶“** gehen und **Eingabe bzw. Leertaste gedrückt halten** (zwei bis drei Sekunden), dann loslassen. Dasselbe bei **„◀ Zurück“** und **„Vorgelesen ✓“**.
   Danach: Es geht genau eine Karte weiter (bzw. zurück); „Vorgelesen ✓“ wird einmal gesendet. **Nicht offensichtlich:** Die Tastenwiederholung beginnt nach etwa einer halben Sekunde, später als die Sperre von 350 Millisekunden; sie wird deshalb auf allen Knöpfen der gemeinsamen Runde verworfen, nicht nur verlangsamt. In den Feldern der Steuerung (Namen, Auswahl) wirkt Halten weiter normal.

## MT-83: Hinweis „Bitte die Seite neu laden“ bei einer anderen App-Version

**Voraussetzungen:** MT-34. iPad 2 hat noch eine ältere App-Version offen (zum Beispiel nach einer Veröffentlichung, ohne neu zu laden), die Übung auf dem Lehrergerät hat dort eine andere Zahl an Karten oder Schritten.

**Schritte:**
1. Auf dem Lehrergerät die Aufgabe starten und bis zu einer Karte blättern, die es auf iPad 2 nicht gibt.
   Danach: Auf iPad 2 steht rot „Diese Aufgabe passt nicht zur App-Version dieses iPads. Bitte die Seite neu laden.“ mit dem Knopf **„Neu laden“**, keine leere Seite. Der Hinweis wird nicht vorgelesen. Fehlt die Übung auf dem iPad ganz, steht „Diese Übung gibt es auf diesem Gerät nicht – bitte die Seite neu laden.“
2. Auf iPad 2 **„Neu laden“** tippen.
   Danach: Die aktuelle App wird geladen; iPad 2 kommt ohne Scan wieder in die Stunde (MT-67) und zeigt die Karte.
3. Umgekehrt das Lehrergerät mit der älteren Version: Auf dem Lehrergerät läuft eine Aufgabe, die es nach der Veröffentlichung nicht mehr gibt oder deren Level jetzt weniger Karten hat, als die Aufgabe gerade zeigt. Das Lehrergerät neu laden.
   Danach: Die Aufgabe ist beendet, das Lehrergerät zeigt die Räder. Am Rad steht in der kleinen grauen Zeile, nur etwa 20 Sekunden, „Aufgabe 1 ist beendet: Die Übung hat sich mit einer neuen App-Version geändert.“ Kein „Bitte die Seite neu laden“ auf dem Lehrergerät.
4. Auf dem Lehrergerät **„Per QR aufnehmen“** tippen.
   Danach: Die Stunde ist noch da: Unter „Geräte und Kinder“ stehen die iPads und Kinder wie vorher, darunter rot derselbe Satz. Die iPads der Aufgabe zeigen nach ihrem Wiederbeitritt wieder ihre Übungen. Ein weiteres Neuladen bringt die Aufgabe nicht zurück und zeigt den Satz nicht noch einmal.
5. **Andere Karten bei gleicher Anzahl:** iPad 2 hat noch die ältere App-Version offen (vor einer Veröffentlichung geöffnet, danach nicht neu geladen), Lehrergerät und iPad 1 haben die neue. Eine Übung starten, deren Karten sich geändert haben (zum Beispiel **Rechnen › Plus**, Level 2), für Kinder an beiden iPads.
   Danach: Auf dem Lehrergerät steht rot über der Karte „Andere App-Version: iPad 2. Die Karten können dort anders sein. Bitte dort die Seite neu laden; hilft das nicht, dieses Lehrergerät neu laden.“ Auf iPad 2 steht rot „Dieses iPad hat eine andere App-Version als das Lehrergerät. …“ mit **„Neu laden“** über der Karte; iPad 1 zeigt nichts davon. Die Übung läuft weiter, der Satz bleibt beim Blättern stehen. **Nicht offensichtlich:** Kennt die App auf iPad 2 diesen Hinweis noch nicht (Veröffentlichung vom 16.12.2026 und älter), steht dort nur bei der ersten Karte unten „Dieses iPad hat eine ältere App-Version. …“, ohne Knopf, und das Lehrergerät nennt das iPad auch bei Übungen, deren Karten gleich sind.
6. Auf iPad 2 die Seite neu laden.
   Danach: iPad 2 kommt ohne Scan zurück und zeigt dieselbe Karte wie das Lehrergerät; der Satz ist auf beiden Geräten weg.
7. Umgekehrt: Das Lehrergerät hat die ältere Version offen, die iPads die neue. Dieselbe Übung starten.
   Danach: Auf den iPads steht rot „Das Lehrergerät hat eine ältere App-Version. Die Karten können anders sein. Bitte das Lehrergerät neu laden.“ (oder, wenn beide den Hinweis kennen, der Satz aus Schritt 5 auf beiden Seiten). Nach dem Neuladen des Lehrergeräts und dem Wiederaufnehmen der iPads (MT-68) ist er weg.
8. Mit VoiceOver Schritt 5 wiederholen und dreimal weiterblättern.
   Danach: Der Satz wird auf jedem Gerät einmal angesagt, nicht bei jeder Karte.

## MT-84: Name mit unsichtbaren Zeichen und ein abgewähltes Kind herausnehmen

**Voraussetzungen:** MT-31: ein iPad ist mit dem Lehrergerät verbunden, Abschnitt „Geräte und Kinder“ zeigt mindestens ein Kind an diesem iPad.

**Schritte:**
1. Im Feld „＋ Kind an iPad 1“ einen Namen eintippen, in den ein unsichtbares Zeichen eingefügt ist (zum Beispiel einen Namen aus einem anderen Text kopieren, der ein Leerzeichen ohne Breite enthält), und **„Dazu“** tippen.
   Danach: Unter dem Abschnitt steht rot **„Im Namen stehen Zeichen, die nicht gehen.“** und es kommt kein Kind dazu.
2. Einen Namen mit Emoji eintippen, zum Beispiel `👨‍👩‍👧`, und **„Dazu“** tippen.
   Danach: Das Kind kommt dazu; **nicht offensichtlich:** Emoji aus mehreren Teilen (Familie, Flagge) gehen, nur unsichtbare Zeichen nicht.
3. Beim zuletzt hinzugefügten Kind den Haken **„macht mit“** wegnehmen und danach bei diesem Kind **„✕“** antippen.
   Danach: Das Kind ist weg.
4. Ein neues Kind an dasselbe iPad setzen (zum Beispiel `Neu`).
   Danach: Das neue Kind hat den Haken und zählt bei „Für N Kinder starten ▶“ (bei einem Kind „Für 1 Kind starten ▶“) mit. **Nicht offensichtlich:** Das herausgenommene Kind hinterlässt keine Abwahl; sonst käme das neue Kind ohne Haken.

## MT-85: Ein iPad wird abgewiesen – und sieht den richtigen Grund

**Voraussetzungen:** MT-31: ein Lehrergerät mit offener Stunde; so viele iPads, dass die Stunde voll ist (19 iPads), oder – zum Probieren mit weniger Geräten – dieselben iPads mehrfach nacheinander beigetreten (siehe Schritt 3).

**Schritte:**
1. Die Stunde mit 19 iPads füllen (Lehrergerät eingerechnet 20 Geräte). Ein weiteres iPad per Einladung beitreten lassen.
   Danach: Das iPad zeigt **„Die Stunde ist voll – es passen höchstens 19 iPads. Bitte beim Lehrergerät nachfragen.“**; es versucht nicht von selbst, wieder beizutreten. Das Lehrergerät zeigt „Mehr als 20 Geräte gehen nicht.“
2. Ein iPad trennen (Safari dort schließen oder die Seite neu laden) und auf dem Lehrergerät unter „Verbindung zu iPad N beendet“ auf **„iPad N entfernen“** tippen (siehe MT-39); dann dasselbe weitere iPad neu beitreten lassen.
   Danach: Es kommt in die Stunde.
3. Nur mit viel Geduld von Hand zu prüfen: In derselben Stunde 99 Mal ein iPad beitreten lassen und jedes, nachdem es getrennt ist, mit „iPad N entfernen“ wieder herausnehmen, dann ein weiteres einladen.
   Danach: Das iPad zeigt **„Diese Stunde hat schon sehr viele iPads gesehen. Das Lehrergerät muss die Stunde neu starten und neu einladen.“** (nicht den Satz von Schritt 1, denn es sind nur wenige iPads da); das Lehrergerät zeigt „Mehr als 99 iPads gehen in einer Stunde nicht – bitte „Stunde beenden“ und neu einladen.“ Dieser Schritt ist von einem Test mit 99 Beitritten abgedeckt (`tests/logic/stunde/anbieter.test.ts`) und darf bei der Handprüfung ausgelassen werden.

## MT-86: Zwei Fenster der App auf einem iPad

**Voraussetzungen:** MT-34: iPad 1 ist in Safari (nicht in der installierten App) in der Stunde, zwei Kinder sitzen dort.

**Schritte:**
1. Auf iPad 1 ein zweites Safari-Fenster daneben öffnen (Split View) und dort die Adresse der App eingeben.
   Danach: Das neue Fenster zeigt „Wieder in die Stunde?“ und „Die Stunde läuft in einem anderen Fenster auf diesem iPad. …“. Das erste Fenster bleibt in der Stunde, auch nach einer Minute.
2. Im neuen Fenster **„Noch einmal versuchen“** tippen.
   Danach: Die Stunde ist jetzt dort; das erste Fenster sagt, dass sie in einem anderen Fenster läuft. Es wechselt danach nicht mehr von selbst hin und her.
3. Das neue Fenster schließen.
   Danach: Das erste Fenster ist nach etwa 5 bis 10 Sekunden von selbst wieder in der Stunde, ohne Scan.
4. **„Stunde beenden“** auf dem Lehrergerät, neu einladen. Auf iPad 1 einen Safari-Tab mit der App am Rad offen lassen und den Einladungscode mit der Kamera-App scannen (öffnet einen neuen Tab), beitreten, dann diesen Tab schließen. Im alten Tab **„Per QR aufnehmen“ › „Beitreten (iPad)“** und die Einladung scannen, die das Lehrergerät jetzt zeigt.
   Danach: Es heißt wieder „iPad 1“, die zwei Kinder stehen auf dem Lehrergerät nur einmal (kein „Mia (iPad 2)“).
