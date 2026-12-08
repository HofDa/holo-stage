# Gestell für den iPhone-Prototyp

Das iPhone liegt mit dem Display nach oben in einer Einschubtasche. Die Rückkamera schaut durch den offenen Boden der Tasche auf den Tisch. Die vier 45°-Scheiben stecken einzeln zwischen zwei offenen X aus Multiplex. Jede Scheibe hängt mit zwei Schultern auf dem unteren X. Die vier Eckführungen und Stützen liegen auf den Diagonalen. Die Mitte jeder Seite bleibt für den Blick auf die Figur offen.

![Explosionszeichnung des Kopfs](out/explosion.svg)
![Schnitt durch die Mitte](out/schnitt.svg)

## 1. Vor dem Schneiden messen

Die Werte oben in `gestell.py` sind Schätzungen. Miss nach und trag die echten Werte ein:

| Wert | Bedeutung | Voreinstellung |
|---|---|---|
| `CASE_L`, `CASE_W` | iPhone **mit Hülle**: Länge und Breite | 150,5 × 75,0 mm |
| `CASE_T` | Dicke von der Hüllenrückseite bis zur Vorderkante (ohne Kamerabuckel) | 10,5 mm |
| `LIP` | wie weit der Hüllenrand über dem Displayglas steht | 0,8 mm |
| `SHEET_T` | **tatsächliche** Stärke des Multiplex (oft 2,7–3,2 mm statt 3,0) | 3,0 mm |
| `DOWEL` / Lochmaße | Rundstab nachmessen, dann den Passungstest schneiden | Ø 8 mm |
| `STAGE_DY` | Versatz der Bühne gegenüber der Handymitte (siehe unten) | 0 |

**Bühnenmitte prüfen:** Öffne Holo Stage als installierte App auf dem iPhone und schalte *Pyramide → Ausrichtungshilfen anzeigen* ein. Miss dann den Abstand von der Bühnenmitte zur oberen und zur unteren Handykante. Sind beide gleich, bleibt `STAGE_DY = 0`. Sonst trägst du die halbe Differenz ein: Liegt die Mitte näher an der Kamera, ist der Wert positiv. Eine Statusleiste kann die Bühne um etwa 4–5 mm verschieben.

Danach neu erzeugen:

```sh
pip install shapely
python3 gestell.py
python3 pruefe_kopf.py
```

Miss auch den höchsten Punkt von Hüllenlippe und Displayschutz sowie Lage und Überstand des Kamerabuckels. Prüfe, dass der Buckel auf dem gesamten Einschubweg durch das U-Fenster passt und die Hülle flach auf beiden Leisten liegt. Ein verkantetes Telefon verringert den Freiraum.

Die Pyramidenmaße folgen *Kachelgröße* und *Mittelloch* aus der App (`TILE`, `HOLE`, Standard je 33 %). Wenn du sie in der App änderst, ändere sie auch hier.

## 2. Dateien

Alle Dateien liegen in `out/`, jeweils als SVG und DXF, in Millimetern.

- `passungstest`: **zuerst schneiden**. Die Löcher sind von links nach rechts Ø 7,7 / 7,8 / 7,9 / 8,0 / 8,1 / 8,2 / 8,3 / 8,4 mm. Für 2-mm-PS in 3-mm-Holz sind die Schlitze gerundet 5,4 / 5,8 / 6,1 / 6,4 mm breit. Beim Materialwechsel skaliert der Generator die Breiten mit. Steck ein PS-Reststück unter 45° hinein; 6,1 mm ist der Sollwert. Je nach Ergebnis passt du `HOLE_*`, `SLOT_CLEAR` oder `KERF` an.
- `sperrholz-1` bis `-8`: alle Holzteile, verteilt auf je 280 × 170 mm (Arbeitsfläche der 3018). Welches Teil auf welcher Platte liegt, steht in `teile.txt`.
- `ps-seiten-1`: die 4 Pyramidenseiten aus 2-mm-PS.

Farben und Layer: **rot / INSIDE** = Innenkonturen, die zuerst geschnitten werden. **Schwarz / OUTSIDE** = Außenkonturen. Bei größerem Laserbett setzt du `BED` hoch, dann passen mehr Teile auf eine Platte.

## 3. Schneiden

| Teil | Maschine | Hinweis |
|---|---|---|
| X-Platte, Deckplatte | **Laser** | Die Schlitze haben spitze 45°-Ecken. Ein 3,175-mm-Fräser rundet sie ab, dann klemmen die PS-Seiten. |
| Klarsichtseiten | CNC oder mechanischer Zuschnitt | Werkstoff und Schutzfolie anhand des Datenblatts identifizieren. Lasern nur bei ausdrücklicher Freigabe für diesen Kunststoff und seine Stärke am eigenen Gerät. |
| Ringe, Boden, Verbinder, Füße | Laser oder 3018 | 3018: Fräser 3,175 mm, Innenkonturen innen, Außenkonturen außen, Haltestege setzen. |

## 4. Einkaufsliste

| Teil | Anzahl | Länge |
|---|---|---|
| Rundstab Buche Ø 8 mm: Beine | 4 | Kamerahöhe + 2 cm, besser länger lassen (z. B. 45 cm, dann geht auch 40 cm) |
| Rundstab Ø 8 mm: waagrechte Arme | 4 | 250 mm (reicht für 30 und 40 cm Kamerahöhe, siehe Tabelle) |
| Rundstab Ø 8 mm: Stützen der Deckplatte | 4 | 34,4 mm (genau; `gestell.py` gibt den Wert aus) |
| Holzleim | | |
| Spax 2,5 × 12 (optional, sichert die Arme von unten) | 4 | |
| USB-C-Kabel ≥ 1 m, am besten mit Winkelstecker | 1 | |
| Mattschwarze Farbe oder Edding für X-Platte und Deckplatte | | |

## 5. Zusammenbau

**Kopf** (von unten nach oben verleimt):

1. **L1 Boden**: Platte mit großem U-Fenster. Darauf liegt die Rückseite der Hülle auf 4,5 mm breiten Auflagen.
2. **3 × Ring mit Kanal**: In den Ohren an den Ecken liegen die Kanäle für die waagrechten Arme.
3. **1 × Ring** (ohne Kanal) deckt die Kanäle ab.
4. **Unteres X** (Platte 6 bei Standardmaßen) mit den Stützen als Passstiften auf die Ringe leimen. Die Aussparungen im Rand öffnen die vier Sichtachsen. Die breiteren Bereiche an den Diagonalen bilden die acht Führungen. Leim und Farbe aus den Schlitzen und von den Auflagekanten fernhalten.

**Oberes X** (Platte 7): Die vier Kappen mittig über die Stützenlöcher leimen, dann das X auf die vier gleich langen Stützen setzen. Es lässt sich für die Einrichtung abheben. Beide X sind aus 3-mm-Multiplex. Sichtbare Holzflächen mattschwarz färben.

**Scheiben einsetzen und Einschub ausprobieren**

1. Zuerst mit leerer Handytasche montieren. Jede Scheibe mit dem schmalen Ende schräg nach unten und innen durch die zwei oberen Eckführungen ihrer Seite schieben. Ihre beiden unteren Ecken in die Führungen des unteren X gleiten lassen.
2. Die seitlichen Absätze der Scheibe liegen links und rechts auf den Holzstegen auf. Bei den Standardmaßen hat jeder Absatz rechnerisch rund 2,24 mm tragende Breite. Alle vier Scheiben müssen frei sitzen und sich einzeln auf demselben Weg wieder herausheben lassen.
3. Eine Schablone in den gemessenen Hüllenmaßen einschließlich Lippe und Kamerabuckel einschieben. Mit dünnem Papier als Fühler prüfen, dass beim Ein- und Ausschieben nichts an den Scheiben streift. Nominal beträgt der Abstand zum Glas 1,3 mm und zur 0,8-mm-Hüllenlippe 0,5 mm. Materialverzug und Höhenspiel können diese Reserve aufbrauchen.
4. Das iPhone mit der Kamera voran einschieben. Das USB-C-Ende bleibt am offenen Ende. Mit den Ausrichtungshilfen der App Zentrierung und Orientierung kontrollieren.

**Beine:**

- Jeder **Verbinder** besteht aus 6 Lagen: *eng – Kanal – Kanal – Kanal – normal – eng*.
- Jeder **Fuß** besteht aus *Boden* plus 3 *Ringen*.
- Die Arme stecken in den Kanälen am Kopf und an den Verbindern. Die Verbinder sitzen auf den Beinen, die Beine in den Füßen.
- Die **Kamerahöhe** stellst du ein, indem du die Verbinder auf den Beinen verschiebst. Die engen Lagen halten sie durch Reibung. Rutschen sie, hilft eine Lage Malerkrepp am Stab, oder du verkleinerst `HOLE_TIGHT`.

**Kamerahöhe und Aufnahmefläche.** Die Kamerahöhe ist der Abstand von der Unterseite von L1 bis zur Tischplatte. Die Werte gelten für die 1×-Hauptkamera (24 mm). Die lange Bildseite liegt in Längsrichtung des iPhones. Welches Seitenverhältnis das iPhone liefert, zeigt das Kamera-Testwerkzeug in der App.

| Kamerahöhe | Fläche 4:3 | Fläche 16:9 | Arme, damit die Beine nicht im Bild sind | Passt zu |
|---|---|---|---|---|
| **30 cm** | **43 × 32 cm** | **43 × 24 cm** | **180 mm** | **Kinder sitzen am Tisch** |
| 40 cm | 58 × 43 cm | 58 × 32 cm | 250 mm | Erwachsene sitzen, Kinder stehen |
| 50 cm | 72 × 54 cm | 72 × 41 cm | 330 mm | |
| 60 cm | 87 × 65 cm | 87 × 49 cm | 410 mm | |
| 75 cm | 108 × 81 cm | 108 × 61 cm | 520 mm | Spieler stehen (wird wackelig) |

Die Pyramide sitzt etwa 1–4 cm über der Kamera. Am besten blicken die Spieler waagrecht auf die Seiten. Sitzende Kinder haben die Augen etwa 25–35 cm über der Tischplatte, Erwachsene etwa 40–45 cm. Für Kinder sind deshalb 30 cm Kamerahöhe der Startwert. Die Bildmitte liegt unter dem Objektiv, nicht unter der Pyramide, also etwa 5 cm zur Kamera-Seite des iPhones versetzt. Ein 30-mm-Stein ist bei 30 cm Höhe und 1280 px Bildbreite etwa 89 px groß. Ø-8-mm-Beine werden ab etwa 70 cm Höhe wackelig.

## 6. Einstellungen in der App und am iPhone

- **Pyramide:** *Kleine Spitze auf dem Display*, Kachelgröße und Mittelloch wie in `gestell.py`.
- **iPhone:** Automatische Sperre aus, Hochformat-Sperre an, Helligkeit auf Maximum, Stromsparmodus aus.

## 7. Grenzen dieses Entwurfs

- Die Geometrie ist nur in Zeichnungen geprüft, noch nicht geschnitten. Schneide zuerst den Passungstest und am besten die X-Platte einmal aus Pappe oder Restholz.
- 2-mm-PS spiegelt an Vorder- und Rückseite. Ein leichtes Doppelbild ist deshalb normal. Für die nächste iPhone-Version empfiehlt sich ein Versuch mit einer ebenen, glänzend klaren 0,5-mm-A-PET-Platte. Dazu `PS_T = 0.5` setzen und beide X, die vier Scheiben und den Passungstest neu erzeugen. Der Sollschlitz beträgt dann rund 4,0 mm. Die geringere Stärke reduziert den Abstand der beiden Reflexbilder. Eine gebogene Scheibe verzerrt das Bild. [LUMEX A, Herstellerinformationen](https://www.display.3acomposites.com/en/products/by-brand/lumex-r/)
- Mit 33 % Kachelgröße wird die Pyramide auf dem iPhone nur 22 mm hoch. Für einen ersten Test reicht das; für Besucher ist später ein Tablet sinnvoll.

[Geprüfte Lichtwege im Mittelschnitt bei Standardmaßen](optik-pruefung.pdf). Der Geometrietest prüft die vier idealisierten Strahlen je Seite, den durchgehenden Einschubweg und den beidseitigen Anschlag. Ein Praxistest mit der tatsächlichen Hülle prüft Sitz, Gleiten und Reflexqualität.
