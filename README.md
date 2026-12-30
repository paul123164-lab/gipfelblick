# Gipfelblick

Kamera auf die Berge halten und live sehen, wie sie heißen. Läuft im Browser, mit GPS, Kompass und Höhenmodell. Abgedeckt: Alpenraum und deutsche Mittelgebirge.

Kamerabilder und Fotos bleiben auf dem Gerät. Für die genaue Kammlinie lädt die App Höhenkacheln rund um den Standort von mapterhorn.com, der Anbieter sieht dabei die ungefähre Gegend. Nicht zur Navigation oder Tourenplanung geeignet.

## Aufbau

- `app.js`: Kamera, Sensoren, GPS, Karte, Zeichnen
- `align.js`: legt die berechnete Kammlinie auf die Kanten im Kamerabild, sucht den Standort ohne GPS
- `gelaende.js`: Worker, lädt und dekodiert feine Höhenkacheln, rechnet Kammlinie, Grate und Gipfelsicht
- `geo/`: Grundkarte (16-Bit-PNG, 4-m-Stufen, 104 m je Bildpunkt, Grate beim Verkleinern erhalten), Gipfel, Orte

## Online stellen

Settings → Pages → Branch `main`, Ordner `/ (root)` → Save. Nach ein paar Minuten läuft die App unter `https://NAME.github.io/REPO/`.

## Ändern

Nach jeder Änderung an der App in `sw.js` die Nummer bei `SHELL` erhöhen (`gb-app-2` → `gb-app-3`). Daran erkennen die Geräte, dass es eine neue Fassung gibt.

## Daten

- Gipfel: © OpenStreetMap-Mitwirkende, Lizenz ODbL 1.0 (https://www.openstreetmap.org/copyright). Die Dateien `geo/g*.json` stehen ebenfalls unter der ODbL.
- Orte: GeoNames, CC BY 4.0. `geo/orte.json` enthält zusätzlich Gipfel aus OpenStreetMap (ODbL).
- Höhen: Mapterhorn (https://mapterhorn.com/attribution), mit offenen Daten u. a. von BEV und Ländern (Österreich), Bayerischer Vermessungsverwaltung, LGL Baden-Württemberg und weiteren deutschen Ländern, swisstopo, IGN (Frankreich), Provinzen Bozen und Trient, Regionen Lombardei, Piemont und Aostatal, ARSO (Slowenien), Copernicus GLO-30. `geo/*.png` ist daraus verkleinert.
- Schrift: Barlow Semi Condensed, SIL Open Font License (`fonts/LICENSE.txt`).
