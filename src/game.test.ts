import { describe, expect, it } from 'vitest';
import agcSetupData from './data/agc-barbarossa-setup.json';
import defaultSetupData from './default-setup.json';
import { hexKey, hexSideKey } from './hex';
import { TerrainType, type Hex } from './map';
import {
    GameState,
    Player,
    TurnPhase,
    UnitType,
    type GameSetupData,
    type Unit,
} from './game';

interface TestReadiness {
    preparedness: number;
    resources: number;
    cohesion: number;
}

interface TestUnit {
    name?: string;
    type: UnitType;
    owner: Player;
    position: { q: number; r: number };
    strength: number;
    quality?: number;
    movement: number;
    maxMovement: number;
    readiness?: TestReadiness;
    commandControl?: number;
    lastObservedTurn?: number;
    commandHqName?: string;
    hqSymbol?: string;
    independent?: boolean;
}

interface CombatUnit extends Unit {
    readiness: TestReadiness;
    commandControl: number;
}

function makeMap(...coords: Array<{ q: number; r: number }>): Map<string, Hex> {
    const map = new Map<string, Hex>();
    for (const coord of coords) {
        map.set(hexKey(coord), {
            coord,
            terrain: TerrainType.CLEAR,
            terrainName: 'Clear',
            movementCost: 1,
            owner: 'N',
        });
    }
    return map;
}

function fullReadiness(): TestReadiness {
    return { preparedness: 100, resources: 100, cohesion: 100 };
}

function makeUnit(overrides: Partial<TestUnit> = {}): TestUnit {
    return {
        name: 'Test Corps',
        type: UnitType.INFANTRY,
        owner: Player.AXIS,
        position: { q: 0, r: 0 },
        strength: 40,
        movement: 6,
        maxMovement: 6,
        readiness: fullReadiness(),
        commandControl: 100,
        ...overrides,
    };
}

function makeState(units: TestUnit[]): GameState {
    return new GameState(
        makeMap(...units.map(unit => unit.position), { q: -1, r: 0 }, { q: 0, r: 0 }, { q: 1, r: 0 }),
        { units } as unknown as GameSetupData,
    );
}

function unitNamed(game: GameState, name: string): CombatUnit {
    const unit = Array.from(game.units.values()).find(candidate => candidate.name === name);
    if (!unit) throw new Error(`Missing test unit: ${name}`);
    return unit as CombatUnit;
}

function commandedUnit(overrides: Partial<TestUnit> = {}): GameState {
    return makeState([
        makeUnit({
            name: 'Axis HQ',
            type: UnitType.HEADQUARTERS,
            hqSymbol: 'A',
            strength: 20,
            movement: 3,
            maxMovement: 3,
        }),
        makeUnit({
            name: 'Test Corps',
            commandHqName: 'Axis HQ',
            ...overrides,
        }),
    ]);
}

describe('Gateway 3 - combat model acceptance tests', () => {
    describe('T1.1/T1.2 <- AC1.1/AC1.2 - strength migration', () => {
        it('keeps every setup strength within 10-80', () => {
            for (const setup of [defaultSetupData, agcSetupData]) {
                for (const unit of setup.units) {
                    const label = 'name' in unit && typeof unit.name === 'string' ? unit.name : unit.type;
                    expect(unit.strength, `${label} strength`).toBeGreaterThanOrEqual(20);
                    expect(unit.strength, `${label} strength`).toBeLessThanOrEqual(80);
                }
            }
        });

        it('uses varied values for equivalent formation types', () => {
            const strengthsByType = new Map<string, Set<number>>();
            for (const unit of agcSetupData.units) {
                const values = strengthsByType.get(unit.type) ?? new Set<number>();
                values.add(unit.strength);
                strengthsByType.set(unit.type, values);
            }

            for (const type of [UnitType.INFANTRY, UnitType.ARMOR, UnitType.HEADQUARTERS]) {
                expect(strengthsByType.get(type)?.size, `${type} should have multiple strengths`).toBeGreaterThan(1);
            }
        });
    });

    describe('T1.3/T1.4 <- AC1.3/AC1.4 - readiness components', () => {
        it('clamps all readiness components to the 0-100 range', () => {
            const game = commandedUnit({
                readiness: { preparedness: 120, resources: -5, cohesion: 55 },
            });
            const unit = unitNamed(game, 'Test Corps');

            expect(unit.readiness).toEqual({ preparedness: 100, resources: 0, cohesion: 55 });
        });

        it('calculates aggregate readiness as the rounded component average', () => {
            const game = commandedUnit({
                readiness: { preparedness: 90, resources: 60, cohesion: 31 },
            });
            expect(game.getUnitReadiness(unitNamed(game, 'Test Corps'))).toBe(60);
        });
    });

    describe('T2.1-T2.5 <- AC2.1-AC2.5 - effective combat strength', () => {
        it('uses nominal strength at full readiness and command-control', () => {
            const game = commandedUnit();
            expect(game.getUnitCombatStrength(unitNamed(game, 'Test Corps'))).toBe(40);
        });

        it('never increases effective strength when readiness decreases', () => {
            const high = commandedUnit({ readiness: { preparedness: 80, resources: 80, cohesion: 80 } });
            const low = commandedUnit({ readiness: { preparedness: 40, resources: 40, cohesion: 40 } });

            expect(high.getUnitCombatStrength(unitNamed(high, 'Test Corps')))
                .toBeGreaterThan(low.getUnitCombatStrength(unitNamed(low, 'Test Corps')));
        });

        it('does not let command-control improve a fully ready unit', () => {
            const fullCommand = commandedUnit({ commandControl: 100 });
            const lowCommand = commandedUnit({ commandControl: 0 });

            expect(fullCommand.getUnitCombatStrength(unitNamed(fullCommand, 'Test Corps'))).toBe(40);
            expect(lowCommand.getUnitCombatStrength(unitNamed(lowCommand, 'Test Corps'))).toBeLessThanOrEqual(40);
        });

        it('applies the largest command-control penalty at low readiness', () => {
            const lowReadinessHighCommand = commandedUnit({
                readiness: { preparedness: 0, resources: 0, cohesion: 0 },
                commandControl: 100,
            });
            const lowReadinessLowCommand = commandedUnit({
                readiness: { preparedness: 0, resources: 0, cohesion: 0 },
                commandControl: 0,
            });
            const readyHighCommand = commandedUnit({ commandControl: 100 });
            const readyLowCommand = commandedUnit({ commandControl: 0 });

            const lowReadinessLoss = lowReadinessHighCommand.getUnitCombatStrength(unitNamed(lowReadinessHighCommand, 'Test Corps'))
                - lowReadinessLowCommand.getUnitCombatStrength(unitNamed(lowReadinessLowCommand, 'Test Corps'));
            const readyLoss = readyHighCommand.getUnitCombatStrength(unitNamed(readyHighCommand, 'Test Corps'))
                - readyLowCommand.getUnitCombatStrength(unitNamed(readyLowCommand, 'Test Corps'));

            expect(lowReadinessLoss).toBeGreaterThan(readyLoss);
        });

        it('keeps combat-capable units at at least one effective strength', () => {
            const game = commandedUnit({
                strength: 20,
                readiness: { preparedness: 0, resources: 0, cohesion: 0 },
                commandControl: 0,
            });
            expect(game.getUnitCombatStrength(unitNamed(game, 'Test Corps'))).toBeGreaterThanOrEqual(1);
        });
    });

    describe('T3.1-T3.5 <- AC3.1-AC3.5 - deterministic movement', () => {
        it('reduces movement for readiness and command-control while preserving full movement at 100/100', () => {
            const full = commandedUnit();
            const lowReadiness = commandedUnit({ readiness: { preparedness: 0, resources: 0, cohesion: 0 } });
            const lowCommand = commandedUnit({ commandControl: 0 });

            const fullUnit = unitNamed(full, 'Test Corps');
            const lowReadinessUnit = unitNamed(lowReadiness, 'Test Corps');
            const lowCommandUnit = unitNamed(lowCommand, 'Test Corps');

            expect(full.getUnitMovementAllowance(fullUnit)).toBe(6);
            expect(lowReadiness.getUnitMovementAllowance(lowReadinessUnit)).toBeLessThan(6);
            expect(lowCommand.getUnitMovementAllowance(lowCommandUnit)).toBeLessThan(6);
        });

        it('moves only to the selected legal destination', () => {
            const game = commandedUnit({ position: { q: 0, r: 0 } });
            const unit = unitNamed(game, 'Test Corps');
            expect(game.selectUnit(unit.id)).toBe(true);
            expect(game.moveUnit({ q: 1, r: 0 })).toBe(true);

            expect(unit.position).toEqual({ q: 1, r: 0 });
            expect(unit.position).not.toEqual({ q: -1, r: 0 });
        });

        it('uses final movement state before combat is declared or resolved', () => {
            const game = makeState([
                makeUnit({ name: 'Axis HQ', type: UnitType.HEADQUARTERS, hqSymbol: 'A', position: { q: -1, r: 0 }, strength: 20 }),
                makeUnit({ name: 'Axis Corps', commandHqName: 'Axis HQ', position: { q: -1, r: 0 }, strength: 40 }),
                makeUnit({ name: 'Soviet Corps', owner: Player.SOVIET, position: { q: 1, r: 0 }, strength: 30 }),
            ]);
            const attacker = unitNamed(game, 'Axis Corps');
            const target = unitNamed(game, 'Soviet Corps');

            game.selectUnit(attacker.id);
            expect(game.moveUnit({ q: 0, r: 0 })).toBe(true);
            game.advancePhase();
            expect(game.phase).toBe(TurnPhase.ATTACK);
            expect(attacker.position).toEqual({ q: 0, r: 0 });
            expect(game.recordAttack(attacker.id, target.id)).toBe(true);
            game.advancePhase();
            expect(game.units.has(target.id)).toBe(false);
        });
    });

    describe('T4.1-T4.6 <- AC4.1-AC4.6 - player-specific intelligence', () => {
        function enemyIntel(commandControl: number, lastObservedTurn = 1) {
            const game = makeState([
                makeUnit({ name: 'Axis HQ', type: UnitType.HEADQUARTERS, hqSymbol: 'A', strength: 20 }),
                makeUnit({
                    name: 'Soviet HQ',
                    type: UnitType.HEADQUARTERS,
                    owner: Player.SOVIET,
                    hqSymbol: 'S',
                    position: { q: 1, r: 0 },
                    strength: 20,
                    lastObservedTurn,
                }),
                makeUnit({
                    name: 'Enemy Corps',
                    owner: Player.SOVIET,
                    commandHqName: 'Soviet HQ',
                    position: { q: 1, r: 0 },
                    strength: 40,
                    commandControl,
                    lastObservedTurn,
                }),
            ]);
            const enemy = unitNamed(game, 'Enemy Corps');
            return { game, enemy, own: game.getUnitIntelView(enemy.id, Player.SOVIET), intel: game.getUnitIntelView(enemy.id, Player.AXIS) };
        }

        it('shows exact values to the owner but no exact hidden enemy values', () => {
            const { own, intel } = enemyIntel(60);
            expect(own?.exactStrength).toBe(40);
            expect(own?.exactReadiness).toBe(100);
            expect(own?.exactCommandControl).toBe(60);
            expect(intel?.exactStrength).toBeUndefined();
            expect(intel?.exactReadiness).toBeUndefined();
            expect(intel?.exactCommandControl).toBeUndefined();
        });

        it('shows at least four possible enemy strength values', () => {
            const { intel } = enemyIntel(100);
            expect(intel?.strengthEstimate).toBeDefined();
            expect(intel!.strengthEstimate!.max - intel!.strengthEstimate!.min + 1).toBeGreaterThanOrEqual(4);
        });

        it('widens the strength estimate when command-control is poor', () => {
            const highCommand = enemyIntel(100).intel!.strengthEstimate!;
            const lowCommand = enemyIntel(20).intel!.strengthEstimate!;
            expect(lowCommand.max - lowCommand.min).toBeGreaterThan(highCommand.max - highCommand.min);
        });

        it('marks stale estimates while retaining hidden values for combat', () => {
            const { game, enemy, intel } = enemyIntel(20);
            expect(intel?.intelAgeLabel).toBe('fresh');

            game.turn = 5;
            const staleIntel = game.getUnitIntelView(enemy.id, Player.AXIS);

            expect(staleIntel?.intelAgeLabel).not.toBe('fresh');
            expect(game.getUnitCombatStrength(enemy)).toBeGreaterThan(0);
        });
    });

    describe('T5.1-T5.5 <- AC5.1-AC5.5 - combat flow', () => {
        function combatState(attackerStrengths: number[], targetStrength: number): { game: GameState; attackers: CombatUnit[]; target: CombatUnit } {
            const attackerUnits = attackerStrengths.map((strength, index) => makeUnit({
                name: `Axis Corps ${index + 1}`,
                commandHqName: 'Axis HQ',
                position: { q: -index, r: 0 },
                strength,
            }));
            const game = makeState([
                makeUnit({ name: 'Axis HQ', type: UnitType.HEADQUARTERS, hqSymbol: 'A', position: { q: 0, r: 0 }, strength: 20 }),
                ...attackerUnits,
                makeUnit({ name: 'Soviet Corps', owner: Player.SOVIET, position: { q: 1, r: 0 }, strength: targetStrength }),
            ]);
            return {
                game,
                attackers: attackerUnits.map((_, index) => unitNamed(game, `Axis Corps ${index + 1}`)),
                target: unitNamed(game, 'Soviet Corps'),
            };
        }

        it('allows multiple attackers to target one defender and removes the defender on greater strength', () => {
            const { game, attackers, target } = combatState([25, 25], 30);
            game.phase = TurnPhase.ATTACK;
            for (const attacker of attackers) expect(game.recordAttack(attacker.id, target.id)).toBe(true);

            game.advancePhase();
            expect(game.units.has(target.id)).toBe(false);
            expect(game.units.has(attackers[0].id)).toBe(true);
            expect(game.units.has(attackers[1].id)).toBe(true);
        });

        it('removes all attackers when combined strength is lower', () => {
            const { game, attackers, target } = combatState([20], 40);
            game.phase = TurnPhase.ATTACK;
            expect(game.recordAttack(attackers[0].id, target.id)).toBe(true);

            game.advancePhase();
            expect(game.units.has(attackers[0].id)).toBe(false);
            expect(game.units.has(target.id)).toBe(true);
        });

        it('causes no elimination when effective strengths are equal', () => {
            const { game, attackers, target } = combatState([40], 40);
            game.phase = TurnPhase.ATTACK;
            expect(game.recordAttack(attackers[0].id, target.id)).toBe(true);

            game.advancePhase();
            expect(game.units.has(attackers[0].id)).toBe(true);
            expect(game.units.has(target.id)).toBe(true);
        });

        it('combines all defenders in the occupied target hex', () => {
            const defenders = [
                makeUnit({ name: 'Soviet Corps 1', owner: Player.SOVIET, position: { q: 1, r: 0 }, strength: 25 }),
                makeUnit({ name: 'Soviet Corps 2', owner: Player.SOVIET, position: { q: 1, r: 0 }, strength: 25 }),
            ];
            const game = makeState([
                makeUnit({ name: 'Axis Corps', position: { q: 0, r: 0 }, strength: 45 }),
                makeUnit({ name: 'Soviet HQ', type: UnitType.HEADQUARTERS, owner: Player.SOVIET, hqSymbol: 'S', position: { q: 1, r: 0 }, strength: 20 }),
                ...defenders,
            ]);
            const attacker = unitNamed(game, 'Axis Corps');
            const target = unitNamed(game, 'Soviet Corps 1');

            game.phase = TurnPhase.ATTACK;
            expect(game.recordAttack(attacker.id, target.id)).toBe(true);
            game.advancePhase();

            expect(game.units.has(target.id)).toBe(true);
            expect(game.units.has(unitNamed(game, 'Soviet Corps 2').id)).toBe(true);
            expect(game.units.has(attacker.id)).toBe(false);
        });

        it('applies mountain defense double strength', () => {
            const game = makeState([
                makeUnit({ name: 'Axis Corps', position: { q: 0, r: 0 }, strength: 60 }),
                makeUnit({ name: 'Soviet Corps', owner: Player.SOVIET, position: { q: 1, r: 0 }, strength: 30 }),
            ]);
            const targetHex = game.map.get(hexKey({ q: 1, r: 0 }))!;
            targetHex.terrain = TerrainType.MOUNTAIN;
            targetHex.movementCost = 3;
            const attacker = unitNamed(game, 'Axis Corps');
            const target = unitNamed(game, 'Soviet Corps');

            game.phase = TurnPhase.ATTACK;
            expect(game.recordAttack(attacker.id, target.id)).toBe(true);
            game.advancePhase();

            expect(game.units.has(attacker.id)).toBe(true);
            expect(game.units.has(target.id)).toBe(true);
        });

        it('applies forest defense 1.5 strength', () => {
            const game = makeState([
                makeUnit({ name: 'Axis Corps', position: { q: 0, r: 0 }, strength: 40 }),
                makeUnit({ name: 'Soviet Corps', owner: Player.SOVIET, position: { q: 1, r: 0 }, strength: 30 }),
            ]);
            const targetHex = game.map.get(hexKey({ q: 1, r: 0 }))!;
            targetHex.terrain = TerrainType.FOREST;
            targetHex.movementCost = 2;
            const attacker = unitNamed(game, 'Axis Corps');
            const target = unitNamed(game, 'Soviet Corps');

            game.phase = TurnPhase.ATTACK;
            expect(game.recordAttack(attacker.id, target.id)).toBe(true);
            game.advancePhase();

            expect(game.units.has(attacker.id)).toBe(false);
            expect(game.units.has(target.id)).toBe(true);
        });

        it('halves each river-crossing attacker before combining attack strength', () => {
            const riverMap = new Map([[hexSideKey({ q: 0, r: 0 }, { q: 1, r: 0 }), 'river']] as const);
            const game = new GameState(
                makeMap({ q: 0, r: 0 }, { q: 1, r: 0 }),
                { units: [
                    makeUnit({ name: 'Axis Corps', position: { q: 0, r: 0 }, strength: 40 }),
                    makeUnit({ name: 'Soviet Corps', owner: Player.SOVIET, position: { q: 1, r: 0 }, strength: 30 }),
                ] } as unknown as GameSetupData,
                new Map(riverMap),
            );
            const attacker = unitNamed(game, 'Axis Corps');
            const target = unitNamed(game, 'Soviet Corps');

            game.phase = TurnPhase.ATTACK;
            expect(game.recordAttack(attacker.id, target.id)).toBe(true);
            game.advancePhase();

            expect(game.units.has(attacker.id)).toBe(false);
            expect(game.units.has(target.id)).toBe(true);
        });

        it('adds one movement point when crossing a river hex-side', () => {
            const start = { q: 0, r: 0 };
            const target = { q: 1, r: 0 };
            const riverMap = new Map([[hexSideKey(start, target), 'river']] as const);
            const game = new GameState(
                makeMap(start, target),
                { units: [makeUnit({ name: 'Axis Corps', position: start, movement: 4, maxMovement: 4 })] } as unknown as GameSetupData,
                new Map(riverMap),
            );
            const attacker = unitNamed(game, 'Axis Corps');

            expect(game.selectUnit(attacker.id)).toBe(true);
            expect(game.lastMoveCosts.get(hexKey(target))).toBe(2);
        });

        it('only advances a winning attacker with enough remaining movement for the target hex', () => {
            const game = makeState([
                makeUnit({ name: 'Axis Corps', position: { q: 0, r: 0 }, strength: 60, movement: 1, maxMovement: 6 }),
                makeUnit({ name: 'Soviet Corps', owner: Player.SOVIET, position: { q: 1, r: 0 }, strength: 30 }),
            ]);
            const targetHex = game.map.get(hexKey({ q: 1, r: 0 }))!;
            targetHex.terrain = TerrainType.FOREST;
            targetHex.movementCost = 2;
            const attacker = unitNamed(game, 'Axis Corps');
            const target = unitNamed(game, 'Soviet Corps');

            game.phase = TurnPhase.ATTACK;
            expect(game.recordAttack(attacker.id, target.id)).toBe(true);
            game.advancePhase();

            expect(game.units.has(target.id)).toBe(false);
            expect(attacker.position).toEqual({ q: 0, r: 0 });
        });

        it('moves a winning attacker into the now unoccupied hex with sufficient movement', () => {
            const game = makeState([
                makeUnit({ name: 'Axis Corps', position: { q: 0, r: 0 }, strength: 60, movement: 6, maxMovement: 6 }),
                makeUnit({ name: 'Soviet Corps', owner: Player.SOVIET, position: { q: 1, r: 0 }, strength: 30 }),
            ]);
            const attacker = unitNamed(game, 'Axis Corps');
            const target = unitNamed(game, 'Soviet Corps');

            game.phase = TurnPhase.ATTACK;
            expect(game.recordAttack(attacker.id, target.id)).toBe(true);
            game.advancePhase();

            expect(game.units.has(target.id)).toBe(false);
            expect(attacker.position).toEqual({ q: 1, r: 0 });
        });

        it('fills stacking slots with eligible attackers ranked by strongest combat value', () => {
            const game = makeState([
                makeUnit({ name: 'Weak Corps', position: { q: 0, r: 0 }, strength: 20, movement: 6, maxMovement: 6 }),
                makeUnit({ name: 'Strong Corps', position: { q: -1, r: 0 }, strength: 40, movement: 6, maxMovement: 6 }),
                makeUnit({ name: 'Middle Corps', position: { q: 0, r: 1 }, strength: 30, movement: 6, maxMovement: 6 }),
                makeUnit({ name: 'Soviet Corps', owner: Player.SOVIET, position: { q: 1, r: 0 }, strength: 10 }),
            ]);
            const weak = unitNamed(game, 'Weak Corps');
            const strong = unitNamed(game, 'Strong Corps');
            const middle = unitNamed(game, 'Middle Corps');
            const target = unitNamed(game, 'Soviet Corps');

            game.phase = TurnPhase.ATTACK;
            expect(game.recordAttack(weak.id, target.id)).toBe(true);
            expect(game.recordAttack(strong.id, target.id)).toBe(true);
            expect(game.recordAttack(middle.id, target.id)).toBe(true);
            game.advancePhase();

            expect(game.units.has(target.id)).toBe(false);
            expect(strong.position).toEqual({ q: 1, r: 0 });
            expect(middle.position).toEqual({ q: 1, r: 0 });
            expect(weak.position).toEqual({ q: 0, r: 0 });
        });

        it('applies city combat stacking when a winning attacker advances', () => {
            const game = makeState([
                makeUnit({ name: 'Weak Corps', position: { q: 0, r: 0 }, strength: 20, movement: 6, maxMovement: 6 }),
                makeUnit({ name: 'Strong Corps', position: { q: -1, r: 0 }, strength: 40, movement: 6, maxMovement: 6 }),
                makeUnit({ name: 'Soviet Corps', owner: Player.SOVIET, position: { q: 1, r: 0 }, strength: 10 }),
            ]);
            game.map.get(hexKey({ q: 1, r: 0 }))!.terrain = TerrainType.CITY;
            game.map.get(hexKey({ q: 1, r: 0 }))!.movementCost = 1;

            const weak = unitNamed(game, 'Weak Corps');
            const strong = unitNamed(game, 'Strong Corps');
            const target = unitNamed(game, 'Soviet Corps');

            game.phase = TurnPhase.ATTACK;
            expect(game.recordAttack(weak.id, target.id)).toBe(true);
            expect(game.recordAttack(strong.id, target.id)).toBe(true);
            game.advancePhase();

            expect(game.units.has(target.id)).toBe(false);
            expect(strong.position).toEqual({ q: 1, r: 0 });
            expect(weak.position).toEqual({ q: 0, r: 0 });
        });

        it('allows a winning HQ and combat unit to advance together into a city', () => {
            const game = makeState([
                makeUnit({ name: 'Axis HQ', type: UnitType.HEADQUARTERS, hqSymbol: 'A', position: { q: 0, r: 0 }, strength: 20, movement: 6, maxMovement: 6 }),
                makeUnit({ name: 'Axis Corps', position: { q: -1, r: 0 }, strength: 40, movement: 6, maxMovement: 6 }),
                makeUnit({ name: 'Soviet Corps', owner: Player.SOVIET, position: { q: 1, r: 0 }, strength: 10 }),
            ]);
            game.map.get(hexKey({ q: 1, r: 0 }))!.terrain = TerrainType.CITY;
            game.map.get(hexKey({ q: 1, r: 0 }))!.movementCost = 1;

            const hq = unitNamed(game, 'Axis HQ');
            const corps = unitNamed(game, 'Axis Corps');
            const target = unitNamed(game, 'Soviet Corps');

            game.phase = TurnPhase.ATTACK;
            expect(game.recordAttack(hq.id, target.id)).toBe(true);
            expect(game.recordAttack(corps.id, target.id)).toBe(true);
            game.advancePhase();

            expect(game.units.has(target.id)).toBe(false);
            expect(corps.position).toEqual({ q: 1, r: 0 });
            expect(hq.position).toEqual({ q: 1, r: 0 });
        });
    });
});
