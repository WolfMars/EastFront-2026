# To-do

## Open items

- [ ] Add UI lists of units that have moved and units that have not yet moved.
- [ ] Add an expandable UI list of destroyed units.
- [ ] Add an expandable UI list of units in the game, showing M/S/prep/supply/cohesion.
- [x] Implement hex-ownership changes for movement, combat advances, and vacated targets.
- [x] When an HQ is selected during movement or combat, shade its phase-start C2 and Supply range.
- [ ] When an HQ is selected, highlight its directly subordinate units with a frame.
- [ ] When a unit is selected, highlight it and its HQ.
- [ ] Consider reviewing the stacking rules.
- [ ] Hold a separate design session for the remaining movement-phase chaos, ZOC combat, and retreat rules. Movement orders may pass through a fully stacked friendly hex but may not end there (implemented); enemy-occupied hexes remain impassable. A unit unable to leave it, including because of a ZOC-combat result, must retreat under rules still to be established. Supply shortfalls replace the former post-movement OOS Readiness check.
- [ ] Design and implement the deferred combat-phase flow:
  - HQs have defensive but no offensive combat strength, and a supply capacity for points representing fuel, ammunition, replacement equipment, and troops. Each side allocates supply to its units at the beginning of its turn; defensive supply is what a unit carries. Air-strike capacity is handled separately.
  - Calculate current combat values at the start of combat, accounting for supply, readiness, C2, and other current circumstances.
  - In the attack-order phase, each selected unit may attack one adjacent enemy-occupied hex. HQs may allocate supply to an attacked hex to benefit the attackers. Show a list of planned attacks, participating units, and allocated supply.
  - The game chooses the order and resolves attacks one at a time. Compare combined modified attacking and defending strengths, roll 2d6, and consult the combat results table. Show each detailed result in a pop-up requiring OK before continuing. Apply losses, retreats, and removals, and allow eligible units to advance into the attacked hex.
  - Handle breakthrough opportunities after the attacks. Eligible units receive an additional movement phase, carried out by the player like a normal movement phase. After all phases, adjust supply, readiness, and current combat values to reflect what the units experienced.
  - Supply-allocation effects, the combat results table, retreat rules, advance eligibility, and breakthrough conditions remain to be designed. Implementation is on hold.
- [ ] The temporary debug start view in `src/main.ts` (`TEMP-DEBUG`: `HEX_SIZE = 11`, offsets 611 / 270) is committed on purpose while debug work continues. Revisit later: restore `HEX_SIZE = DEFAULT_HEX_SIZE` and centred offsets. This also clears the unused `DEFAULT_HEX_SIZE` compile error. It fits the current 31-row map on the 1200x800 canvas.
- [ ] Resolve the remaining map-alignment conflicts, especially Poland, the Baltic area, Minsk/Vitebsk and Novgorod/Leningrad. The current full-pair results and projected offsets are below. Ten cities differ from projection, but testing every projected one-hex move found no unambiguous overall winner; retain the current placement until there is a specific design reason to trade one regional relationship for another.
- [ ] Revisit the remaining major terrain simplifications: the Pripet Marshes are undersized, the Crimean and Carpathian mountains are coarse, and the Kuban/Caucasus foothill mountains at r=17-18 need a fresh pass.
- [ ] Decide whether and how to extend the southern map beyond r=22 to show more of Turkey, Transcaucasia and the southern Caspian. This is deliberately deferred; current rows already end with partial Sinop/Georgia coverage.
- [ ] Optional: waypoint (`--via`) option for `node scripts/river_tool.mjs path`, for real river shapes and fewer equal-length ties. The batch 1-5 rivers were traced with a throwaway script (lat/lon waypoints fitted to the city markers, then shortest corner path); that script could become this option.
- [ ] Review the least reliable rivers against the board photos (`docs/81434*.jpeg`):
  - Kuma and Terek: very short and approximate; the Kuma used to wind across mountain hexes (the row-18 mountains at q=-3..1 are now clear).
  - Velikaya, Narva and Luga: very short at 80 km/hex; the Luga and Narva mouths touch.
  - Medveditsa, Upper Don and Lower Don all meet at one corner in the Stalingrad area.
  - Tsna, Khoper, Sheksna, Donets (upper reach) and the Daugava source end are rough.
  - Daugava runs along Riga's east/north-east edge (a hex side cannot pass through the hex centre).
  - River mouths currently end on a single side; Dnieper/Danube-style deltas and limans are simplified.
- [ ] Rivers and lakes not drawn: Svir, middle Volga (Kazan-Syzran, east of q=7), Sozh and Berezina. The current map does not contain water polygons for Ladoga, Ilmen, Onega, Peipus or their detailed shoreline cells, so Lovat and Volkhov still terminate on land and the upper Volga is disconnected from the lower Volga.
- [ ] Optional: remove the unused parameters `applyRiverData(_hexMap)` in `src/map.ts` and `computeReachableCosts(_owner)` in `src/game.ts`, together with their call sites.
- [ ] Design an odds-based combat results table using 2d6, with a more bell-shaped outcome distribution:
  - Units retreating from faster attackers suffer more; lower Readiness and/or Command-Control also worsen retreat outcomes.
  - Units at nominal strength are not normally eliminated outright. Units with diminished strength, whether from losses, lack of supply, or other causes, are more likely to be eliminated.
  - Blitz rules should allow attacking units to continue moving in some way.
  - Decide the table, exact mechanics and thresholds, retreat rules, and loss distribution.
- [ ] Seed scenario-specific Readiness components and Command-Control values in the setup data; the combat model currently defaults missing values to 100.
- [ ] Extend low Command-Control order execution from deterministic movement reduction to delayed, partial, failed, or mistaken orders after a suitable queued-order model exists.
- [ ] Split aggregate Readiness resources into ammunition, water, food, and fuel when those logistics systems are ready to model them separately.
- [x] Implement the supply and recovery design in `Rules.md`, including phase snapshots, HQ and Resources accounting, shortfall penalties and recovery.
- [x] Require a friendly-owned land path within C2 range between units and their assigned HQs for C2 and HQ Supply. Claim occupied starting hexes and reject opposing units in the same starting hex.
- [ ] Add a UI warning before a movement order would incur a supply shortfall.
- [x] Add per-unit Supply and HQ distribution (superseded by the Resources-based model above).
- [ ] Add the strategic master pool, production-based HQ replenishment, strategic cutoff/network tracing, and partial-turn handling. Local unit-to-HQ paths are implemented; HQs are currently treated as strategically connected and refill to capacity after combat.
- [x] Assign per-formation motorization values and movement allowances for all 111 counters in the AGC scenario, assessed by organization and equipment rather than unit type alone. See [OOB_UNIT_ASSESSMENTS_1941.md](OOB_UNIT_ASSESSMENTS_1941.md) for per-unit ratings, evidence, and confidence.
- [x] Use **two calendar weeks per turn** as the working movement-time scale. The AGC scenario uses 10 MP for HQs and foot-heavy corps, 18-22 MP for mixed motorized corps based on subordinate division composition, 26 MP for Panzer-heavy corps, and 22 MP for mounted cavalry.
- [x] Make movement expenditure reduce Readiness non-linearly. At movement-phase start, Readiness 0-20 and 80-100 lose 0.0625 points per MP, while 21-79 loses 0.1875 points per MP. Preparedness and Cohesion decrease equally; Resources track Supply costs. The band and effective MP are fixed for the phase.
- [ ] When Zone of Control (ZOC) is implemented, entering or crossing an enemy ZOC should require extra movement points. Determine the cost and additional effects from the effective strength of both the moving and ZOC-exerting units.

## Current verified state

- The combat model tests cover strength migration, three-component Readiness, Command-Control modifiers, movement, stacking, Supply, friendly C2 paths, HQ coverage, hex ownership, intelligence ranges, Army/Army-Group C2 inheritance, and existing combat outcomes; `npm test` passes all 110 tests.
- Vite is upgraded to 8.4.1; `npm audit` reports 0 vulnerabilities; `npm run build` passes.
- `node scripts/river_tool.mjs validate` reports every stored river as one continuous corner-connected chain.
- The Dniester and Southern Bug have their requested Black Sea endpoints; the Dnieper currently ends at its upper Black Sea/estuary side:
  - Dniester: `-14,16|-13,15`
  - Southern Bug: `-13,15|-12,15`
  - Dnieper: `-10,14|-10,15` (the lower reach to `-12,15|-11,15` is not currently stored)
- Western Bug was rerouted westward and separated visually from the Pripet.
- Current map: 29 named city hexes and 406 city pairs. Mean absolute pair error is 5.5%; 400/406 pairs are within 25%.
- Ten cities differ from the nearest geographic projection. None of the projected one-hex moves is an unambiguous global improvement; six pairs still exceed 25%.

## Map alignment

Reference maps are kept in `docs/`: the photographed EastFront board (`*.jpeg`), `ref_eastern_front_1941.png` and `map_crop.png`. Web reference: [Eastern Front 1941-06 to 1941-12](https://commons.wikimedia.org/wiki/File:Eastern_Front_1941-06_to_1941-12.png) (Wikimedia Commons, User:Gdr, CC BY-SA 3.0).

### Geography discrepancies (visual comparison, low resolution)

1. Black Sea, Crimea and Sea of Azov reworked by hand: Crimea is a land peninsula joined at Perekop, the Karkinit gulf and Sea of Azov are water, and the Kerch strait stays a river hexside. The board was extended to r=22 (Turkish coast beyond r=22 is still cut off; only Sinop shows).
2. The Dnieper is drawn from `-4,1|-4,2` to `-10,14|-10,15`, leaving its lower Dnieper/Dnieper-estuary reach open for a later extension toward `-12,15|-11,15`. Its tributaries Desna and Pripet are present; Sozh and Berezina remain absent.
3. Rivers visible in the map and photos are otherwise mostly represented. Missing only because they lie off-map or remain hard to place are the Svir, middle Volga, Sozh and Berezina. Drawn: Daugava, Dniester, Lower/Upper Don, Prut, Danube, Dnieper, Desna, Pripet, Vistula, San, Western Bug, Narew, Niemen, Velikaya, Narva, Southern Bug, Donets, Manych, Kuban, Kuma, Terek, Upper/Lower Volga, Oka, Moscow River, Tsna, Khoper, Medveditsa, Volkhov, Luga, Lovat, Sheksna and the Kerch strait hexside. The Prut ends at corner `(-16,16)(-16,17)(-15,16)`, where it joins the Danube at Galati; the Danube wraps the north/east side of the delta marsh at `(-15,17)`.
4. Lakes are still schematic: Ladoga, Peipus, Ilmen and Onega do not have realistic water shapes. Svir/Lake Onega and the northeastern waterways are also outside or simplified by the current map edge.
5. The Baltic coast is reworked by hand from the photos. The Gulf of Riga uses connected water hexes `(-10,-3)` and `(-9,-4)`; Courland and Liepaja remain land; the Estonian coast and SW Finland are land; Saaremaa/Hiiumaa are deliberately left as sea. `(-14,1)` is now water after the relevant Mot Corps were moved. The Gulf of Finland remains one water row and is wider than the real gulf.
6. The Pripet marsh area is smaller and more schematic than the board/reference extent.
7. The Carpathian and Crimean mountain systems and the Caucasus foothills are represented with only a few hexes and remain coarse.
8. River naming is resolved: the former Bug course is `Dniester`; Western Bug and Southern Bug are separate chains. Dniester, Southern Bug and Dnieper terminate on separate adjacent Black Sea sides.
9. Poznan-Warsaw remains longer than reality on the hex grid: 320 km versus about 278 km (+14.9%). The projected one-hex move for either city worsens other regional pairs.
10. Map edges still cut real terrain: Finland/Karelia north of Leningrad and Turkish/Transcaucasian/southern Caspian terrain beyond r=22 are omitted.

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

### Completed milestones

- [x] Settle the map scale at 80 km centre-to-centre per hex.
- [x] Store approximate present-day lat/lon beside each `BOARD_CITIES` record.
- [x] Add `node scripts/map_alignment.mjs` for fixed-anchor projection and all-pairs checks.
- [x] Move approved city markers and add Kharkov at `(-6,9)` and Dnepropetrovsk at `(-8,12)`.
- [x] Move Königsberg to `(-15,2)`, Kaunas to `(-11,1)` and Bryansk to `(-5,4)`.
- [x] Rework the Baltic, Black Sea, Crimea, Sea of Azov and Caspian coastlines.
- [x] Extend the map to r=22 and set broad ownership for the new Romanian, Bulgarian, Turkish, Caucasus and open-sea rows.
- [x] Rework the Caspian outline and Lower Volga delta, ending Upper/Lower Volga on the appropriate map edges/shore.
- [x] Add and validate Dnieper, Desna and Pripet; separate Dniester, Western Bug and Southern Bug; route Dniester and Southern Bug to the requested sea sides. The final Dnieper estuary extension remains open.
- [x] Upgrade Vite from 5 to 8.4.1 and clear the audit findings.
- [x] Compare the remaining board-photo areas and apply the conservative central-Russia forest-to-clear suggestions.
- [x] Check setup-counter occupancy before the recent city-marker moves.

### Terrain authoring notes

- Northern photo comparison: 12 early northern hexes were changed, mainly reducing forest around Lithuania/Pskov and adding two marsh hexes near Luga/Narva.
- Poland/Baltic photo comparison: 23 hexes were reviewed and edited. Gulf of Riga and several coastal cells became water; Courland/Baltic interior cells became land or forest; 15 East Prussian/Lithuanian/Belarus forest cells became clear.
- Pripet remeasurement changed `(-11,5)` and `(-13,7)` to clear, `(-11,7)` and `(-10,5)` to marsh, and `(-10,7)`, `(-9,7)`, `(-9,5)` to forest. Soviet counters on affected non-city cells still need to be reviewed only if movement setup assumptions change.
- Dnieper/Black Sea/Volga terrain: `(-14,16)` and `(-11,15)` are water, `(-12,15)` is marsh, `(1,15)` and `(0,16)` are Volga-delta marsh, `(-16,19)` is Constanta land, and `(-9,18)` is Novorossiysk/Caucasus mountain.
- Central Russia photo comparison: `(1,0)`, `(2,0)`, `(2,-1)`, `(3,-2)`, `(2,-2)`, `(4,-3)` and `(5,-3)` changed from forest to clear to open the Moscow-Vladimir/upper-Volga corridor.

### Remaining decision points

1. Choose a specific remaining bad city-pair to improve; current exhaustive one-hex testing found no projected move that improves the map without creating a comparable regional loss.
2. Decide whether to extend beyond r=22 or keep the current cropped south edge.
3. Add missing rivers/lakes only where the 80 km grid can represent them without misleading detail.
