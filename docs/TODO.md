# To-do

## Open items

- [ ] The temporary debug start view in `src/main.ts` (`TEMP-DEBUG`: `HEX_SIZE = 11`, offsets 611 / 270) is committed on purpose while debug work continues. Revisit later: restore `HEX_SIZE = DEFAULT_HEX_SIZE` and centred offsets. This also clears the unused `DEFAULT_HEX_SIZE` compile error. It fits the current 31-row map on the 1200x800 canvas.
- [ ] Map alignment with reality (see "Map alignment" below). Poland and the Baltic coast are the worst area.
- [ ] Terrain from the board photos: the northern area (Gdansk - Minsk - Smolensk - Leningrad - Tallinn) was adjusted from `docs/81434784118*.jpeg`: 12 hexes changed (mostly over-forested hexes in Lithuania and around Pskov/Ostrov turned clear, two marsh hexes near Luga/Narva). Method: fit the photo to the cities' real lat/lon (homography, ~0.4 hex mean error), sample the average colour around each hex centre and classify it (dark = forest, blue-grey = marsh, light olive = clear), changing a hex only when the photo is clearly different. City hexes, unit start hexes (both setup files), water and mountain hexes were left alone. The same method could be applied to the rest of the map; the throwaway scripts were not kept in the repo.
- [ ] Optional: waypoint (`--via`) option for `node scripts/river_tool.mjs path`, for real river shapes and fewer equal-length ties. The batch 1-5 rivers were traced with a throwaway script (lat/lon waypoints fitted to the city markers, then shortest corner path); that script could become this option.
- [ ] Rivers: review the least reliable ones against the board photos (`docs/81434*.jpeg`). They were placed from remembered real waypoints, not read off the photos, so they are approximate:
  - Kuma and Terek: very short and approximate; the Kuma used to wind across mountain hexes (the row-18 mountains at q=-3..1 are now clear).
  - Velikaya, Narva and Luga: very short at 80 km/hex; the Luga and Narva mouths touch.
  - Medveditsa, Upper Don and Lower Don all meet at one corner (Stalingrad area); the Southern Bug start touches the Dniester.
  - Tsna, Khoper, Sheksna, Donets (upper reach) and the Daugava source end are rough.
  - Daugava runs along Riga's east/north-east edge (a hex side cannot pass through the hex centre).
  - River mouths just reach the coast: no Dnieper/Danube-style deltas or limans.
- [ ] Rivers not drawn: the Svir and Lake Onega (north of the r=-8 edge), the middle Volga (Kazan-Syzran, east of the q=7 edge, so Upper and Lower Volga are not connected), Sozh/Berezina. Ilmen, Ladoga and Onega are still not water hexes, so the Lovat and Volkhov end at land hexes.
- [ ] Optional: remove the unused parameters `applyRiverData(_hexMap)` in `src/map.ts` and `computeReachableCosts(_owner)` in `src/game.ts`, together with their call sites.

## Map alignment

Reference maps are kept in `docs/`: the photographed EastFront board (`*.jpeg`), `ref_eastern_front_1941.png` and `map_crop.png`. Web reference: [Eastern Front 1941-06 to 1941-12](https://commons.wikimedia.org/wiki/File:Eastern_Front_1941-06_to_1941-12.png) (Wikimedia Commons, User:Gdr, CC BY-SA 3.0).

### Geography discrepancies (visual comparison, low resolution)

1. Black Sea, Crimea and Sea of Azov reworked by hand: Crimea is a land peninsula joined at Perekop, the Karkinit gulf and Sea of Azov are water, and the Kerch strait stays a river hexside. The board was extended to r=22 (Turkish coast beyond r=22 is still cut off; only Sinop shows).
2. Dnieper missing.
3. Rivers: all rivers visible on the board photos and inside the map are drawn. Missing only because they lie off the map or are hard to place: the Svir and Lake Onega (north of the r=-8 edge), the middle Volga (Kazan-Syzran, east of the edge), Sozh/Berezina, and the Ladoga/Ilmen/Onega lakes themselves. Drawn: Daugava, Dniester, Lower Don, Upper Don, Prut, Danube, Dnieper, Desna, Pripet, Vistula, San, Western Bug, Narew, Niemen, Velikaya, Narva, Southern Bug, Donets, Manych, Kuban, Kuma, Terek, Upper Volga, Lower Volga, Oka, Moscow River, Tsna, Khoper, Medveditsa, Volkhov, Luga, Lovat, Sheksna, plus the Kerch strait hexside. The Dnieper and later rivers were placed by tracing real waypoints (lat/lon, fitted to the city markers) onto hexsides; the board photos (`docs/81434*.jpeg`) were used as a sanity check only, since the photographed board uses a different hex orientation. The Prut and Danube were traced from the board photos (`docs/81434775858__*.jpeg`) and placed by geography. The Prut ends at corner `(-16,16)(-16,17)(-15,16)`, where it joins the Danube at Galati; the Danube runs from the Iron Gates along the Bulgaria-Romania border, north at Silistra, then wraps the north and east side of the delta marsh hex `(-15,17)` to the sea. Distributaries of the delta and the Danube west of the map edge are not drawn.
4. No real lakes: Ladoga, Peipus, Ilmen, Onega.
5. Baltic coast reworked by hand from the photos (rows r=-8..-1): Gulf of Riga now two connected water hexes `(-10,-3)` and `(-9,-4)`, Courland tip (Ventspils `(-11,-3)`) and Liepaja `(-12,-1)` are land, Estonian coast (Haapsalu, Parnu) and SW Finland (Turku) are land. Estonian islands (Saaremaa, Hiiumaa) are deliberately left as sea. The Gulf of Finland is a single water row (r=-7), wider than the real ~70 km gulf. Open: `(-14,1)` is sea in reality but stays land because XXXIX and XLI Mot Corps are placed there.
6. Pripet Marshes undersized.
7. Carpathians and Crimean mountains barely represented.
8. Bug displaced (resolved): the former `Bug` block was actually the Dniester course and is renamed `Dniester`; the Western Bug and Southern Bug (ends near Nikolaev) are separate rivers.
9. Poznan-Warsaw spacing was too tight in the original placement; after the marker shifts, their current separation is 320 km versus about 278 km real.
10. Map edges still cut real terrain: north at Leningrad (no Finland/Karelia). The south edge is now r=22, which cuts the Turkish coast, Transcaucasia and the southern Caspian.

### Initial sampled city-pair baseline (before city-marker shifts)

Method:
- City hex coordinates come from `BOARD_CITIES` in `src/map.ts` (28 cities); this initial check sampled 40 pairs spanning regions and lengths.
- Map km = Euclidean distance between hex centres / sqrt(3) * 80. Axial (q, r) to plane: x = sqrt(3)(q + r/2), y = 1.5 r.
- Real km = great-circle (haversine) distance between city-centre lat/lon.
- Discrepancy = (map - real) / real, ranked by absolute value.
- Mean map/real is 1.05, so the 80 km scale is right and the errors are local. Hex rounding alone gives about 40 km error, so only discrepancies above ~25% are truly misplaced.

### Independent alignment script

Run `node scripts/map_alignment.mjs`. It reads city records from `BOARD_CITIES` and independently calculates the geographic projection and hex rounding; it does not call the game map generator. It anchors Moscow at `(0, 0)`, uses a north-up grid at the fixed 80 km center-to-center spacing, reports each city's current and nearest projected hex plus residual distance, and compares current-map distances with great-circle distances for all 406 current city pairs. The fixed anchor avoids recalibrating the projection from the city positions being checked.

Initial run before city-marker shifts: mean absolute all-pairs distance error was 9.9% (mean signed error +0.6%); 345/378 pairs were within 25%. That initial run used an unconstrained fit and its figures are retained only as a historical baseline.

Cities: 29; pairs: 406; assumed hex spacing: 80 km
Projection anchor: Moscow at (0,0); grid orientation: north-up
Mean absolute pair error: 5.5%; mean signed pair error: 0.0%
Pairs within 25% distance error: 400/406; cities whose nearest projected hex differs: 10/29

City offsets (current hex -> nearest geographic projection; residual from current hex center):
City                 Current   Suggested   Offset(q,r)   Residual km
Tallinn              (-7,-6)    (-7,-6)      (0,0)          8.0
Pskov                (-6,-3)    (-6,-3)      (0,0)          28.8
Novgorod             (-3,-4)    (-3,-4)      (0,0)          30.6
Riga                 (-10,-2)   (-10,-2)     (0,0)          35.0
Leningrad            (-2,-7)    (-2,-7)      (0,0)          25.0
Kaunas               (-11,1)    (-11,1)      (0,0)          31.7
Vilnius              (-11,2)    (-11,2)      (0,0)          34.3
Minsk                (-10,3)    (-9,3)       (1,0)          50.7
Vitebsk              (-6,0)     (-6,1)       (0,1)          64.9
Smolensk             (-5,1)     (-5,1)       (0,0)          40.6
Bryansk              (-5,4)     (-5,4)       (0,0)          36.5
Tver                 (0,-2)     (0,-2)       (0,0)          30.8
Moscow               (0,0)      (0,0)        (0,0)          0.0
Gdansk               (-17,2)    (-16,2)      (1,0)          94.6
Poznan               (-20,5)    (-19,5)      (1,0)          108.4
Bialystok            (-14,4)    (-13,4)      (1,0)          57.8
Königsberg           (-15,2)    (-14,2)      (1,0)          51.1
Warsaw               (-16,5)    (-16,6)      (0,1)          61.4
Brest                (-14,6)    (-14,6)      (0,0)          14.4
Lviv                 (-16,9)    (-15,9)      (1,0)          77.8
Zhitomir             (-12,9)    (-12,9)      (0,0)          41.2
Kiev                 (-10,8)    (-10,9)      (0,1)          50.8
Kharkov              (-6,9)     (-6,9)       (0,0)          37.4
Dnepropetrovsk       (-8,12)    (-8,12)      (0,0)          20.7
Odessa               (-13,15)   (-13,15)     (0,0)          11.8
Sevastopol           (-12,18)   (-12,18)     (0,0)          18.1
Bucharest            (-18,18)   (-18,18)     (0,0)          12.7
Rostov               (-5,14)    (-5,14)      (0,0)          37.2
Stalingrad           (0,12)     (0,11)       (0,-1)         68.0
Current run with 29 cities after the Kaunas and Bryansk moves: mean absolute all-pairs distance error is 5.5% (mean signed error +0.0%); 400/406 pairs are within 25%. Under the fixed Moscow anchor, 10/29 current city hexes differ from their nearest geographic projection.

Pairs with |discrepancy| above 9% (75 of 406):

| # | Pair | Hex steps | Map km | Real km | Discrepancy |
|---|---|---:|---:|---:|---:|
| 1 | Bialystok - Brest | 2 | 160 | 121 | +32.0% |
| 2 | Gdansk - Königsberg | 2 | 160 | 123 | +29.9% |
| 3 | Kaunas - Königsberg | 4 | 288 | 222 | +29.8% |
| 4 | Kaunas - Gdansk | 6 | 445 | 344 | +29.6% |
| 5 | Minsk - Vitebsk | 4 | 288 | 223 | +29.4% |
| 6 | Novgorod - Leningrad | 3 | 212 | 165 | +28.2% |
| 7 | Königsberg - Warsaw | 3 | 212 | 278 | -24.0% |
| 8 | Pskov - Vitebsk | 3 | 240 | 314 | -23.6% |
| 9 | Novgorod - Vitebsk | 4 | 288 | 376 | -23.3% |
| 10 | Pskov - Leningrad | 4 | 320 | 262 | +22.1% |
| 11 | Bialystok - Warsaw | 2 | 139 | 177 | -21.6% |
| 12 | Vilnius - Minsk | 2 | 139 | 172 | -19.4% |
| 13 | Kaunas - Minsk | 3 | 212 | 261 | -19.0% |
| 14 | Kaunas - Bialystok | 3 | 240 | 202 | +18.7% |
| 15 | Sevastopol - Bucharest | 6 | 480 | 589 | -18.5% |
| 16 | Odessa - Bucharest | 5 | 349 | 427 | -18.3% |
| 17 | Novgorod - Smolensk | 5 | 349 | 418 | -16.7% |
| 18 | Kaunas - Poznan | 9 | 625 | 537 | +16.4% |
| 19 | Brest - Kiev | 6 | 423 | 506 | -16.4% |
| 20 | Brest - Lviv | 3 | 212 | 252 | -16.0% |
| 21 | Bucharest - Rostov | 13 | 923 | 1097 | -15.9% |
| 22 | Gdansk - Brest | 7 | 487 | 421 | +15.5% |
| 23 | Bialystok - Königsberg | 3 | 212 | 250 | -15.3% |
| 24 | Poznan - Warsaw | 4 | 320 | 278 | +14.9% |
| 25 | Tallinn - Leningrad | 5 | 367 | 319 | +14.8% |
| 26 | Dnepropetrovsk - Bucharest | 10 | 697 | 818 | -14.8% |
| 27 | Bucharest - Stalingrad | 18 | 1270 | 1481 | -14.3% |
| 28 | Riga - Leningrad | 8 | 560 | 492 | +13.8% |
| 29 | Vitebsk - Zhitomir | 9 | 635 | 559 | +13.7% |
| 30 | Warsaw - Brest | 3 | 212 | 186 | +13.7% |
| 31 | Minsk - Smolensk | 5 | 349 | 307 | +13.6% |
| 32 | Pskov - Kaunas | 5 | 367 | 424 | -13.5% |
| 33 | Sevastopol - Rostov | 7 | 487 | 559 | -13.0% |
| 34 | Poznan - Brest | 7 | 525 | 465 | +12.9% |
| 35 | Brest - Kharkov | 11 | 788 | 903 | -12.8% |
| 36 | Brest - Zhitomir | 5 | 349 | 400 | -12.8% |
| 37 | Sevastopol - Stalingrad | 12 | 831 | 953 | -12.7% |
| 38 | Kaunas - Vilnius | 1 | 80 | 91 | -12.4% |
| 39 | Pskov - Tver | 7 | 525 | 467 | +12.3% |
| 40 | Odessa - Rostov | 8 | 604 | 687 | -12.1% |
| 41 | Kharkov - Bucharest | 12 | 865 | 983 | -11.9% |
| 42 | Kaunas - Brest | 5 | 349 | 312 | +11.9% |
| 43 | Vilnius - Gdansk | 6 | 480 | 430 | +11.7% |
| 44 | Pskov - Novgorod | 3 | 212 | 189 | +11.7% |
| 45 | Kharkov - Rostov | 6 | 445 | 399 | +11.7% |
| 46 | Riga - Tver | 10 | 800 | 716 | +11.7% |
| 47 | Königsberg - Lviv | 7 | 525 | 594 | -11.6% |
| 48 | Leningrad - Gdansk | 15 | 1046 | 938 | +11.5% |
| 49 | Minsk - Tver | 10 | 693 | 621 | +11.5% |
| 50 | Rostov - Stalingrad | 5 | 349 | 394 | -11.4% |
| 51 | Minsk - Brest | 4 | 288 | 325 | -11.3% |
| 52 | Vilnius - Warsaw | 5 | 349 | 393 | -11.3% |
| 53 | Leningrad - Königsberg | 13 | 923 | 830 | +11.2% |
| 54 | Zhitomir - Kharkov | 6 | 480 | 540 | -11.2% |
| 55 | Dnepropetrovsk - Odessa | 5 | 349 | 393 | -11.2% |
| 56 | Odessa - Stalingrad | 13 | 943 | 1062 | -11.2% |
| 57 | Kharkov - Dnepropetrovsk | 3 | 212 | 190 | +11.1% |
| 58 | Vilnius - Kiev | 7 | 525 | 589 | -11.0% |
| 59 | Minsk - Warsaw | 6 | 423 | 475 | -10.9% |
| 60 | Kiev - Kharkov | 5 | 367 | 409 | -10.4% |
| 61 | Tver - Gdansk | 17 | 1232 | 1117 | +10.3% |
| 62 | Kiev - Odessa | 7 | 487 | 441 | +10.2% |
| 63 | Pskov - Smolensk | 5 | 367 | 408 | -10.1% |
| 64 | Vitebsk - Smolensk | 2 | 139 | 126 | +10.1% |
| 65 | Kaunas - Bryansk | 9 | 635 | 706 | -10.1% |
| 66 | Riga - Vilnius | 4 | 288 | 262 | +10.1% |
| 67 | Bryansk - Kiev | 5 | 367 | 407 | -10.0% |
| 68 | Bryansk - Brest | 9 | 655 | 727 | -10.0% |
| 69 | Leningrad - Vilnius | 9 | 720 | 658 | +9.5% |
| 70 | Tallinn - Novgorod | 6 | 423 | 387 | +9.3% |
| 71 | Kaunas - Kiev | 8 | 604 | 666 | -9.3% |
| 72 | Smolensk - Zhitomir | 8 | 604 | 553 | +9.2% |
| 73 | Tallinn - Königsberg | 8 | 640 | 586 | +9.2% |
| 74 | Vilnius - Vitebsk | 5 | 349 | 319 | +9.2% |
| 75 | Vilnius - Tver | 11 | 771 | 707 | +9.1% |

Within 9% (331 pairs): not listed individually. Kaunas was moved to `(-11, 1)` and Bryansk to `(-5, 4)`. The Bryansk move fixes its Smolensk, Vitebsk and Minsk discrepancies; the Baltic/Brest-area outliers remain.

### Suggested plan

1. [x] Settle the scale conflict in the docs (80 km per hex).
2. [x] Store approximate present-day city-center lat/lon beside each city in `BOARD_CITIES`.
3. [x] Add an independent repo script that projects lat/lon to the nearest hex and reports per-city offset and all-pairs error.
4. [x] Move 15 city markers to their projected hexes and coordinate the approved Gdansk, Kaunas, and Bialystok counter placements. Königsberg was later moved from `(-16, 3)` to `(-15, 2)` after a water-to-land terrain adjustment.
5. [x] Baltic coast reworked (see discrepancy 5). Königsberg reassessed and kept at `(-15, 2)`: alternatives `(-14,2)`, `(-15,1)` and `(-14,1)` all give a higher mean distance error (11.9% vs 13.1-17.7%).
   - Black Sea reworked (see discrepancy 1) and the board extended to r=22. Neutral ownership for Bulgaria, Turkey and open sea in the new rows; Romania Axis; Caucasus Soviet. Bucharest moved to `(-18, 18)`, its exact projected hex (empty, still Axis). Sevastopol `(-12,18)` and Odessa `(-13,15)` reassessed and kept: already on their projected coastal hexes.
   - Follow-up (resolved): the Caspian was reworked from a rough real-world outline (lat/lon polygon projected onto the grid): the western shore runs continuously from the Volga delta `(1,15)` past Kizlyar `(-2,19)` to Derbent `(-3,22)`, the north shore is at r=14-15, and the east side is now land (steppe/desert, no desert terrain type) instead of sea. The Volga, Kuma and Terek ends were re-routed to the new shore. The Caspian is only 2-4 hexes wide and its outline is approximate (the polygon was not checked against the photos).
   - Follow-up (resolved): terrain around the lower Dnieper/Volga river mouths was adjusted from the board photos. `(-14,16)` and `(-11,15)` are water, `(-12,15)` is marshland, `(1,15)` and `(0,16)` represent the Volga delta marshes, `(-16,19)` is clear terrain at Constanta, and `(-9,18)` is mountainous terrain at the Novorossiysk end of the Caucasus coast.
   - Follow-up: Kuban/Caucasus foothill mountains at r=17-18 (q=-8..-4) predate the new Caucasus rows and were not revisited (the q=-3..1 ones were cleared).
   - Follow-up (resolved): the Bug river ends at Odessa. It is now the `Dniester`; the Southern Bug is a separate river ending near Nikolaev.
   - The debug start view fits the taller map (checked: rows span y≈138–633 of 800, columns stay under x≈960 of 1200).
   - Follow-up (resolved): the Daugava was re-routed through Vitebsk `(-6,1)` and Riga `(-10,-2)`, ending at Riga's Gulf of Riga corner.
   - Follow-up (obsolete): `(-14,1)` is already water in `BOARD_ROWS`, and the Mot Corps have moved.
   - Photo terrain comparison (Poland/Baltic, `docs/81434777592*.jpeg`, fit to city lat/lon, ~0.4 hex accuracy; the photo's hexes are ~1.3x larger than ours, so the comparison is by area): 23 hexes edited in `BOARD_ROWS`. Gulf of Riga `(-9,-3)` and the coastal hexes `(-16,2)`, `(-15,2)`, `(-13,0)`, `(-10,-2)` became water; Courland `(-11,-3)`, `(-12,-2)` and `(-8,-2)` became forest; 15 forest hexes in Latvia, Lithuania, Belarus and East Prussia became clear. `(-15,2)` was later restored to clear when Königsberg moved there. `(-15,2)` and `(-10,-2)` are city hexes, so the city terrain applies. **The Axis counters were re-placed on 2026-11 (see `docs/1941-06-22-OOB-PLACEMENT.md`), so none stand on water any more; Soviet counters on changed hexes were not revisited.** The Pripyat marsh was then re-measured against the photo (area of grey-blue marsh pixels converted to km²; our 6 marsh hexes equal the photo's roughly 2.5-6 hex-equivalents, but two were misplaced): `(-11,5)`, `(-13,7)` marsh→clear; `(-11,7)`, `(-10,5)` →marsh; `(-10,7)`, `(-9,7)`, `(-9,5)` →forest (Polesie forest by the Dnieper). VI Cavalry Corps `(-11,5)` and V Rifle Corps `(-12,6)` stand on affected hexes; `(-11,5)` is now clear.
6. Re-run the pair analysis. Current result: 400/406 pairs are within 25%; the six larger outliers remain open.
7. [x] Confirm setup-counter changes before moving cities with units on their current or destination hexes.
8. Add rivers, using manual start-end hex sides, or using the reference maps.
