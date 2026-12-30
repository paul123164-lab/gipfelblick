# Gipfelblick

Kamera auf die Berge halten und live sehen, wie sie heißen. Läuft im Browser, mit GPS, Kompass und Höhenmodell. Abgedeckt: Alpenraum und deutsche Mittelgebirge.

Oben rechts lässt sich auf „Sterne“ umschalten: Sternbilder, helle Sterne, Mond und Planeten, so wie sie gerade über dem Bergkamm stehen. Das läuft ohne Kamera, ohne Netz und auch außerhalb der Bergdaten (dann mit flachem Horizont).

Kamerabilder und Fotos bleiben auf dem Gerät. Für die genaue Kammlinie lädt die App Höhenkacheln rund um den Standort von mapterhorn.com, der Anbieter sieht dabei die ungefähre Gegend. Nicht zur Navigation oder Tourenplanung geeignet.

## Aufbau

- `app.js`: Kamera, Sensoren, GPS, Karte, Zeichnen, Sternansicht
- `align.js`: legt die berechnete Kammlinie auf die Kanten im Kamerabild, sucht den Standort ohne GPS
- `gelaende.js`: Worker, lädt und dekodiert feine Höhenkacheln, rechnet Kammlinie, Grate und Gipfelsicht
- `sterne.js`: 5045 Sterne, 89 Sternbildfiguren, Rechnung für Sterne, Sonne, Mond und Planeten (nachgeprüft gegen astronomy-engine: auf 0,1 Grad genau)
- `geo/`: Grundkarte (16-Bit-PNG, 4-m-Stufen, 104 m je Bildpunkt, Grate beim Verkleinern erhalten), Gipfel, Orte

## Online stellen

Settings → Pages → Branch `main`, Ordner `/ (root)` → Save. Nach ein paar Minuten läuft die App unter `https://NAME.github.io/REPO/`.

## Ändern

Nach jeder Änderung an der App in `sw.js` die Nummer bei `SHELL` erhöhen (`gb-app-3` → `gb-app-4`). Daran erkennen die Geräte, dass es eine neue Fassung gibt.

## Daten

- Gipfel: © OpenStreetMap-Mitwirkende, Lizenz ODbL 1.0 (https://www.openstreetmap.org/copyright). Die Dateien `geo/g*.json` stehen ebenfalls unter der ODbL.
- Orte: GeoNames, CC BY 4.0. `geo/orte.json` enthält zusätzlich Gipfel aus OpenStreetMap (ODbL).
- Höhen: Mapterhorn (https://mapterhorn.com/attribution), mit offenen Daten u. a. von BEV und Ländern (Österreich), Bayerischer Vermessungsverwaltung, LGL Baden-Württemberg und weiteren deutschen Ländern, swisstopo, IGN (Frankreich), Provinzen Bozen und Trient, Regionen Lombardei, Piemont und Aostatal, ARSO (Slowenien), Copernicus GLO-30. `geo/*.png` ist daraus verkleinert.
- Sterne: Hipparcos-Katalog (XHIP), Sternbildlinien und deutsche Namen: d3-celestial, © 2015 Olaf Frohn, BSD-3-Lizenz (`LIZENZ-sterne.txt`).
- Schrift: Barlow Semi Condensed, SIL Open Font License (`fonts/LICENSE.txt`).
