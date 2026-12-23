# Pistenkarte Wilder Kaiser (inoffiziell)

Private Karte mit Pisten, Liften, Hütten, Suche, Standort und Routen. Sie gehört nicht zur SkiWelt Wilder Kaiser – Brixental.

- Reine statische Seite, kein Build-Schritt. `sw.js` speichert alles für den Betrieb ohne Empfang; bei jeder Änderung dort `V` erhöhen.
- `data/map.json`: Pisten, Lifte, Hütten © OpenStreetMap-Mitwirkende, [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
- `data/relief.webp`: Höhen aus Terrain Tiles (offene Daten Österreichs, DGM), Wald und Wasser aus OpenStreetMap.
- `data/status.json` und Live-Abruf: [LiftRadar](https://liftradar.eu) (CC BY 4.0), höchstens einmal pro Stunde.
- Leaflet (BSD-2), Barlow (OFL): Lizenzen in `vendor/`.

`track.js` wertet Aufzeichnungen aus, `tools/test_track.js` prüft das mit simulierten Skitagen. Profile und Standortverläufe liegen nur im Browser (IndexedDB) und gehören nicht in dieses Repository.
