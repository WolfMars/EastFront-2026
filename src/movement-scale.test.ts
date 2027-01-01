import { describe, expect, it } from 'vitest';
import agcSetup from './data/agc-barbarossa-setup.json';
import defaultSetup from './data/default-setup.json';
import { GameState, Player, UnitType, type GameSetupData, type SetupUnitData } from './game';
import { hexKey, hexSideKey, type AxialCoord } from './hex';
import { getTerrainMovementCost, TerrainType, type Hex, type HexSideMap } from './map';

const start = { q: 0, r: 0 };
const east = { q: 1, r: 0 };
const furtherEast = { q: 2, r: 0 };

function makeHex(coord: AxialCoord, terrain: TerrainType = TerrainType.CLEAR): Hex {
    return { coord, terrain, terrainName: terrain, movementCost: getTerrainMovementCost(terrain), owner: 'N' };
}

function setupUnit(overrides: Partial<SetupUnitData> = {}): SetupUnitData {
    return {
        name: 'Mover',
        type: UnitType.INFANTRY,
        owner: Player.AXIS,
        position: start,
        strength: 40,
        movement: 10,
        maxMovement: 10,
        readiness: { preparedness: 100, resources: 100, cohesion: 100 },
        commandControl: 100,
        ...overrides,
    };
}

function makeGame(
    units: SetupUnitData[],
    hexes: Hex[],
    sides: HexSideMap = new Map(),
): GameState {
    const setup: GameSetupData = { units };
    return new GameState(new Map(hexes.map(hex => [hexKey(hex.coord), hex])), setup, sides);
}

function mover(game: GameState) {
    const unit = Array.from(game.units.values()).find(candidate => candidate.name === 'Mover');
    if (!unit) throw new Error('Missing mover');
    return unit;
}

function river(from: AxialCoord, to: AxialCoord): HexSideMap {
    return new Map([[hexSideKey(from, to), 'river']]);
}

describe('Movement-scale acceptance criteria', () => {
    it('T1.1 <- AC1.1: uses the approved terrain costs and scaled scenario values', () => {
        expect(getTerrainMovementCost(TerrainType.CLEAR)).toBe(4);
        expect(getTerrainMovementCost(TerrainType.CITY)).toBe(4);
        expect(getTerrainMovementCost(TerrainType.FOREST)).toBe(6);
        expect(getTerrainMovementCost(TerrainType.MOUNTAIN)).toBe(8);
        expect(getTerrainMovementCost(TerrainType.MARSHLAND)).toBe(10);
        expect(defaultSetup.units.map(unit => unit.movement)).toEqual([26, 26, 18, 18, 14, 22, 14, 14, 14, 14]);
        for (const setup of [agcSetup, defaultSetup]) {
            for (const unit of setup.units) {
                expect([10, 14, 18, 22, 26]).toContain(unit.movement);
                expect(unit.movement).toBe(unit.maxMovement);
            }
        }
    });

    it('T1.2 <- AC1.2: permits a typical infantry river crossing at its effective allowance', () => {
        const game = makeGame([
            setupUnit({ readiness: { preparedness: 82, resources: 82, cohesion: 82 }, commandControl: 80, commandHqName: 'HQ' }),
            setupUnit({ name: 'HQ', type: UnitType.HEADQUARTERS, position: { q: -1, r: 0 }, commandControl: 80 }),
        ], [makeHex(start), makeHex(east), makeHex({ q: -1, r: 0 })], river(start, east));
        const unit = mover(game);
        expect(game.getUnitMovementAllowance(unit)).toBe(9);
        expect(game.selectUnit(unit.id)).toBe(true);
        expect(game.lastMoveCosts.get(hexKey(east))).toBe(6);
        expect(game.moveUnit(east)).toBe(true);
        expect(game.getUnitMovementAllowance(unit)).toBe(3);
    });

    it('T2.1/T2.2 <- AC2.1/AC2.2: crosses one unaffordable adjacent river hex and charges its full cost', () => {
        const game = makeGame(
            [setupUnit({ movement: 5, maxMovement: 10 })],
            [makeHex(start), makeHex(east, TerrainType.MARSHLAND), makeHex(furtherEast)],
            river(start, east),
        );
        const unit = mover(game);
        expect(game.getUnitMovementAllowance(unit)).toBe(4);
        expect(game.selectUnit(unit.id)).toBe(true);
        expect(game.lastMoveCosts.get(hexKey(east))).toBe(12);
        expect(game.lastMoveCosts.has(hexKey(furtherEast))).toBe(false);
        expect(game.moveUnit(east)).toBe(true);
        expect(game.getUnitMovementAllowance(unit)).toBe(0);
        expect(unit.movement).toBe(0);
        expect(unit.readiness).toEqual({ preparedness: 94.25, resources: 45, cohesion: 99.25 });
        expect(game.selectUnit(unit.id)).toBe(true);
        expect(game.moveUnit(furtherEast)).toBe(false);
    });

    it('T2.2a <- AC2.2: does not charge the exception penalty when the move costs exactly the allowance', () => {
        const game = makeGame([setupUnit({ movement: 5, maxMovement: 10 })], [makeHex(start), makeHex(east)]);
        const unit = mover(game);
        expect(game.getUnitMovementAllowance(unit)).toBe(4);
        expect(game.selectUnit(unit.id)).toBe(true);
        expect(game.moveUnit(east)).toBe(true);
        expect(unit.readiness).toEqual({ preparedness: 99.75, resources: 65, cohesion: 99.75 });
    });

    it('T2.3 <- AC2.2: charges 10 preparedness at zero effective movement and clamps to zero', () => {
        const game = makeGame(
            [setupUnit({ movement: 1, maxMovement: 10, readiness: { preparedness: 4, resources: 100, cohesion: 100 } })],
            [makeHex(start), makeHex(east, TerrainType.MARSHLAND)],
            river(start, east),
        );
        const unit = mover(game);
        expect(game.getUnitMovementAllowance(unit)).toBe(0);
        expect(game.selectUnit(unit.id)).toBe(true);
        expect(game.moveUnit(east)).toBe(true);
        expect(unit.readiness.preparedness).toBe(0);
        expect(unit.readiness.resources).toBe(45);
    });

    it('T2.4 <- AC2.2: charges 10, not 5, preparedness at zero effective movement', () => {
        const game = makeGame([setupUnit({ movement: 1, maxMovement: 10 })], [makeHex(start), makeHex(east, TerrainType.MARSHLAND)]);
        const unit = mover(game);
        expect(game.getUnitMovementAllowance(unit)).toBe(0);
        expect(game.selectUnit(unit.id)).toBe(true);
        expect(game.moveUnit(east)).toBe(true);
        expect(unit.readiness.preparedness).toBe(89.375);
        expect(unit.readiness.resources).toBe(50);
    });

    it('T2.4a <- AC2.2: does not move intrinsically immobile units', () => {
        const game = makeGame([setupUnit({ movement: 0, maxMovement: 0 })], [makeHex(start), makeHex(east)]);
        const unit = mover(game);
        expect(game.selectUnit(unit.id)).toBe(true);
        expect(game.moveUnit(east)).toBe(false);
    });

    it('T2.5 <- AC2.2: cannot enter water, enemy or full friendly stacks', () => {
        for (const blocked of ['water', 'enemy', 'stack'] as const) {
            const units = [setupUnit({ movement: 1 })];
            if (blocked === 'enemy') units.push(setupUnit({ name: 'Enemy', owner: Player.SOVIET, position: east }));
            if (blocked === 'stack') {
                units.push(setupUnit({ name: 'Friend 1', position: east }), setupUnit({ name: 'Friend 2', position: east }));
            }
            const game = makeGame(units, [makeHex(start), makeHex(east, blocked === 'water' ? TerrainType.WATER : TerrainType.CLEAR)]);
            const unit = mover(game);
            expect(game.selectUnit(unit.id)).toBe(true);
            expect(game.lastMoveCosts.has(hexKey(east)), blocked).toBe(false);
            expect(game.moveUnit(east), blocked).toBe(false);
        }
    });

    it('T2.6 <- AC2.3: is unavailable after a prior move and refreshes next turn', () => {
        const game = makeGame([setupUnit()], [makeHex(start), makeHex(east), makeHex(furtherEast, TerrainType.MARSHLAND)]);
        const unit = mover(game);
        expect(game.selectUnit(unit.id)).toBe(true);
        expect(game.moveUnit(east)).toBe(true);
        expect(game.selectUnit(unit.id)).toBe(true);
        expect(game.moveUnit(furtherEast)).toBe(false);
        game.advancePhase();
        game.advancePhase();
        game.advancePhase();
        game.advancePhase();
        expect(game.selectUnit(unit.id)).toBe(true);
        expect(game.moveUnit(furtherEast)).toBe(true);
    });

    it('T2.7 <- AC2.1: does not permit an unaffordable post-combat advance', () => {
        const game = makeGame([
            setupUnit({ movement: 1, maxMovement: 10, strength: 80 }),
            setupUnit({ name: 'Enemy', owner: Player.SOVIET, position: east, strength: 10 }),
        ], [makeHex(start), makeHex(east, TerrainType.MARSHLAND)]);
        const unit = mover(game);
        const enemy = Array.from(game.units.values()).find(candidate => candidate.name === 'Enemy')!;
        game.advancePhase();
        expect(game.recordAttack(unit.id, enemy.id)).toBe(true);
        game.advancePhase();
        expect(game.units.has(enemy.id)).toBe(false);
        expect(unit.position).toEqual(start);
    });

    it.each([
        { readiness: 20, loss: 0.25 },
        { readiness: 21, loss: 0.75 },
        { readiness: 80, loss: 0.25 },
    ])('T3.1 <- AC3.1: normal 4-MP movement at readiness $readiness loses $loss readiness', ({ readiness, loss }) => {
        const game = makeGame([
            setupUnit({ name: 'HQ', type: UnitType.HEADQUARTERS, position: { q: -1, r: 0 }, supplyPoints: 3.5 }),
            setupUnit({ readiness: { preparedness: readiness, resources: readiness, cohesion: readiness } }),
        ], [makeHex({ q: -1, r: 0 }), makeHex(start), makeHex(east)]);
        const unit = mover(game);
        expect(game.selectUnit(unit.id)).toBe(true);
        expect(game.moveUnit(east)).toBe(true);
        expect(unit.readiness).toEqual({ preparedness: readiness - loss, resources: readiness - 10, cohesion: readiness - loss });
    });

    it('T3.2 <- AC3.1: does not apply the former post-movement out-of-supply loss', () => {
        const game = makeGame([setupUnit({ readiness: { preparedness: 100, resources: 0, cohesion: 100 } })], [makeHex(start)]);
        const unit = mover(game);
        expect(unit.readiness).toEqual({ preparedness: 90, resources: 0, cohesion: 95 });
        game.advancePhase();
        expect(unit.readiness).toEqual({ preparedness: 90, resources: 0, cohesion: 95 });
    });
});
