import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import agcSetupData from './data/agc-barbarossa-setup.json';
import defaultSetupData from './data/default-setup.json';
import { hexKey, hexSideKey } from './hex';
import { TerrainType, type Hex } from './map';
import {
    GameState,
    Player,
    TurnPhase,
    UnitType,
    type GameSetupData,
    type SetupUnitData,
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
    parentHqName?: string;
    hqSymbol?: string;
    independent?: boolean;
    motorization?: number;
    carriedSupply?: number;
    maxCarriedSupply?: number;
    supplyRange?: number;
    supplyPoints?: number;
    maxSupplyPoints?: number;
    outOfSupply?: boolean;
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

    describe('T3.1-T3.10 <- AC3.1-AC3.10 - deterministic movement', () => {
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

        it('T3.6 <- AC3.6 - allows transit through a full friendly stack without allowing it as a destination', () => {
            const start = { q: 0, r: 0 };
            const fullStack = { q: 1, r: 0 };
            const destination = { q: 2, r: 0 };
            const game = new GameState(
                makeMap(start, fullStack, destination),
                { units: [
                    makeUnit({ name: 'Moving Corps', position: start }),
                    makeUnit({ name: 'Stacked Corps 1', position: fullStack }),
                    makeUnit({ name: 'Stacked Corps 2', position: fullStack }),
                ] } as unknown as GameSetupData,
            );
            const mover = unitNamed(game, 'Moving Corps');

            expect(game.selectUnit(mover.id)).toBe(true);
            expect(game.lastMoveCosts.has(hexKey(fullStack))).toBe(false);
            expect(game.lastMoveCosts.get(hexKey(destination))).toBe(2);
            expect(game.moveUnit(fullStack)).toBe(false);
            expect(game.moveUnit(destination)).toBe(true);
            expect(mover.position).toEqual(destination);
        });

        it('T3.7 <- AC3.7 - applies movement Readiness loss rates from the phase-start band', () => {
            const cases = [
                { startingReadiness: 20, loss: 0.25 },
                { startingReadiness: 21, loss: 0.75 },
                { startingReadiness: 80, loss: 0.25 },
            ];

            for (const testCase of cases) {
                const game = makeState([makeUnit({
                    readiness: {
                        preparedness: testCase.startingReadiness,
                        resources: testCase.startingReadiness,
                        cohesion: testCase.startingReadiness,
                    },
                })]);
                const unit = unitNamed(game, 'Test Corps');

                expect(game.selectUnit(unit.id)).toBe(true);
                expect(game.moveUnit({ q: 1, r: 0 })).toBe(true);
                expect(unit.readiness).toEqual({
                    preparedness: testCase.startingReadiness - testCase.loss,
                    resources: testCase.startingReadiness - testCase.loss,
                    cohesion: testCase.startingReadiness - testCase.loss,
                });
            }
        });

        it('T3.8 <- AC3.8 - keeps the phase-start Readiness band and effective MP budget fixed', () => {
            const start = { q: 0, r: 0 };
            const firstStep = { q: 1, r: 0 };
            const secondStep = { q: 2, r: 0 };
            const game = new GameState(
                makeMap({ q: -1, r: 0 }, start, firstStep, secondStep, { q: 3, r: 0 }),
                { units: [
                    makeUnit({ name: 'Axis HQ', type: UnitType.HEADQUARTERS, hqSymbol: 'A', position: { q: -1, r: 0 }, movement: 3, maxMovement: 3 }),
                    makeUnit({ name: 'Moving Corps', position: start, commandHqName: 'Axis HQ', readiness: { preparedness: 21, resources: 21, cohesion: 21 } }),
                ] } as unknown as GameSetupData,
            );
            const mover = unitNamed(game, 'Moving Corps');

            expect(game.getUnitMovementAllowance(mover)).toBe(4);
            expect(game.selectUnit(mover.id)).toBe(true);
            expect(game.moveUnit(firstStep)).toBe(true);
            expect(game.selectUnit(mover.id)).toBe(true);
            expect(game.moveUnit(secondStep)).toBe(true);
            expect(mover.readiness).toEqual({ preparedness: 19.5, resources: 19.5, cohesion: 19.5 });

            const fullReadinessGame = new GameState(
                makeMap({ q: -1, r: 0 }, { q: 0, r: 0 }, { q: 1, r: 0 }, { q: 2, r: 0 }, { q: 3, r: 0 }),
                { units: [
                    makeUnit({ name: 'Axis HQ', type: UnitType.HEADQUARTERS, hqSymbol: 'A', position: { q: -1, r: 0 }, movement: 3, maxMovement: 3 }),
                    makeUnit({ name: 'Full Corps', position: { q: 0, r: 0 }, commandHqName: 'Axis HQ' }),
                ] } as unknown as GameSetupData,
            );
            const fullUnit = unitNamed(fullReadinessGame, 'Full Corps');

            expect(fullReadinessGame.selectUnit(fullUnit.id)).toBe(true);
            expect(fullReadinessGame.moveUnit({ q: 3, r: 0 })).toBe(true);
            expect(fullReadinessGame.getUnitMovementAllowance(fullUnit)).toBe(3);
            expect(fullUnit.readiness).toEqual({ preparedness: 99.25, resources: 99.25, cohesion: 99.25 });
        });

        it('T3.9 <- AC3.9 - charges HQ Readiness only for successful movement', () => {
            const game = makeState([makeUnit({
                name: 'Axis HQ',
                type: UnitType.HEADQUARTERS,
                position: { q: 0, r: 0 },
                movement: 3,
                maxMovement: 3,
                readiness: { preparedness: 80, resources: 80, cohesion: 80 },
            })]);
            const hq = unitNamed(game, 'Axis HQ');

            expect(game.selectUnit(hq.id)).toBe(true);
            expect(game.moveUnit({ q: 0, r: 1 })).toBe(false);
            expect(hq.readiness).toEqual({ preparedness: 80, resources: 80, cohesion: 80 });
            expect(game.moveUnit({ q: 1, r: 0 })).toBe(true);
            expect(hq.readiness).toEqual({ preparedness: 79.75, resources: 79.75, cohesion: 79.75 });
        });

        it('T3.10 <- AC3.10 - refreshes the Readiness band at the next movement phase', () => {
            const firstStep = { q: 1, r: 0 };
            const secondStep = { q: 2, r: 0 };
            const game = new GameState(
                makeMap({ q: -1, r: 0 }, { q: 0, r: 0 }, firstStep, secondStep, { q: 5, r: 0 }),
                { units: [
                    makeUnit({ name: 'Axis HQ', type: UnitType.HEADQUARTERS, hqSymbol: 'A', position: { q: -1, r: 0 }, movement: 3, maxMovement: 3 }),
                    makeUnit({ name: 'Axis Corps', position: { q: 0, r: 0 }, commandHqName: 'Axis HQ', readiness: { preparedness: 21, resources: 21, cohesion: 21 } }),
                    makeUnit({ name: 'Soviet Corps', owner: Player.SOVIET, position: { q: 5, r: 0 } }),
                ] } as unknown as GameSetupData,
            );
            const axisUnit = unitNamed(game, 'Axis Corps');

            expect(game.selectUnit(axisUnit.id)).toBe(true);
            expect(game.moveUnit(firstStep)).toBe(true);
            expect(axisUnit.readiness).toEqual({ preparedness: 20.25, resources: 20.25, cohesion: 20.25 });

            game.advancePhase();
            game.advancePhase();
            game.advancePhase();
            game.advancePhase();

            expect(game.currentPlayer).toBe(Player.AXIS);
            expect(game.selectUnit(axisUnit.id)).toBe(true);
            expect(game.moveUnit(secondStep)).toBe(true);
            expect(axisUnit.readiness).toEqual({ preparedness: 20, resources: 20, cohesion: 20 });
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
                makeUnit({ name: 'Axis HQ', type: UnitType.HEADQUARTERS, hqSymbol: 'A', position: { q: -1, r: 0 }, strength: 20 }),
                makeUnit({ name: 'Axis Corps', position: { q: 0, r: 0 }, strength: 60 }),
                makeUnit({ name: 'Soviet Corps', owner: Player.SOVIET, position: { q: 1, r: 0 }, strength: 30 }),
                makeUnit({ name: 'Soviet HQ', owner: Player.SOVIET, type: UnitType.HEADQUARTERS, hqSymbol: 'S', position: { q: 2, r: 0 }, strength: 20 }),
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
                makeUnit({ name: 'Axis HQ', type: UnitType.HEADQUARTERS, hqSymbol: 'A', position: { q: -1, r: 0 }, strength: 20 }),
                makeUnit({ name: 'Axis Corps', position: { q: 0, r: 0 }, strength: 60, movement: 1, maxMovement: 6 }),
                makeUnit({ name: 'Soviet Corps', owner: Player.SOVIET, position: { q: 1, r: 0 }, strength: 30 }),
                makeUnit({ name: 'Soviet HQ', owner: Player.SOVIET, type: UnitType.HEADQUARTERS, hqSymbol: 'S', position: { q: 2, r: 0 }, strength: 20 }),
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

        it('T5.8 <- AC2 - charges Readiness for a successful combat advance', () => {
            const game = makeState([
                makeUnit({ name: 'Axis HQ', type: UnitType.HEADQUARTERS, hqSymbol: 'A', position: { q: -1, r: 0 }, strength: 20 }),
                makeUnit({ name: 'Axis Corps', position: { q: 0, r: 0 }, strength: 60, movement: 6, maxMovement: 6 }),
                makeUnit({ name: 'Soviet Corps', owner: Player.SOVIET, position: { q: 1, r: 0 }, strength: 30 }),
                makeUnit({ name: 'Soviet HQ', owner: Player.SOVIET, type: UnitType.HEADQUARTERS, hqSymbol: 'S', position: { q: 2, r: 0 }, strength: 20 }),
            ]);
            const attacker = unitNamed(game, 'Axis Corps');
            const target = unitNamed(game, 'Soviet Corps');

            game.phase = TurnPhase.ATTACK;
            expect(game.recordAttack(attacker.id, target.id)).toBe(true);
            game.advancePhase();

            expect(game.units.has(target.id)).toBe(false);
            expect(attacker.position).toEqual({ q: 1, r: 0 });
            expect(attacker.readiness).toEqual({ preparedness: 99.75, resources: 99.75, cohesion: 99.75 });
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

describe('Gateway 5 - Supply rules acceptance tests', () => {
    function supplyState(units: TestUnit[]): GameState {
        const line = Array.from({ length: 15 }, (_, index) => ({ q: index - 5, r: 0 }));
        return new GameState(
            makeMap(...line, ...units.map(unit => unit.position)),
            { units } as unknown as GameSetupData,
        );
    }

    it('T5.1 <- AC1/AC6 - initializes carried stock and HQ capacity without exposing enemy stock', () => {
        const game = supplyState([
            makeUnit({ name: 'Axis HQ', type: UnitType.HEADQUARTERS, hqSymbol: 'A', position: { q: -1, r: 0 } }),
            makeUnit({ name: 'Axis Corps', commandHqName: 'Axis HQ' }),
            makeUnit({ name: 'Soviet Corps', owner: Player.SOVIET, position: { q: 5, r: 0 } }),
        ]);
        const hq = unitNamed(game, 'Axis HQ');
        const axis = unitNamed(game, 'Axis Corps');
        const soviet = unitNamed(game, 'Soviet Corps');

        expect(hq.supplyPoints).toBe(146.5);
        expect(hq.maxSupplyPoints).toBe(150);
        expect(hq.supplyRange).toBe(3);
        expect(hq.carriedSupply).toBe(0);
        expect(game.getUnitIntelView(hq.id, Player.AXIS)?.supplyText).toBe('Not carried');
        expect(axis.carriedSupply).toBe(14);
        expect(axis.maxCarriedSupply).toBe(14);
        expect(axis.motorization).toBe(0);
        expect(game.getUnitIntelView(axis.id, Player.AXIS)?.supplyText).toBe('14/14');
        expect(game.getUnitCommandView(axis).commandRange).toBe(4);

        const enemyIntel = game.getUnitIntelView(soviet.id, Player.AXIS);
        expect(enemyIntel?.supplyText).toBe('Unknown');
        expect(enemyIntel?.outOfSupply).toBeUndefined();
        hq.supplyPoints = 0;
        expect(game.getUnitCommandView(axis).commandRange).toBe(2);
    });

    it('T5.2 <- AC2 - charges a partial motorized move to the HQ at the action start', () => {
        const game = supplyState([
            makeUnit({ name: 'Axis HQ', type: UnitType.HEADQUARTERS, hqSymbol: 'A', position: { q: -1, r: 0 } }),
            makeUnit({ name: 'Motor Corps', position: { q: 0, r: 0 }, commandHqName: 'Axis HQ', motorization: 0.5 }),
        ]);
        const hq = unitNamed(game, 'Axis HQ');
        const corps = unitNamed(game, 'Motor Corps');

        expect(hq.supplyPoints).toBe(146.5);
        expect(game.selectUnit(corps.id)).toBe(true);
        expect(game.moveUnit({ q: 3, r: 0 })).toBe(true);

        expect(corps.position).toEqual({ q: 3, r: 0 });
        expect(corps.carriedSupply).toBe(14);
        expect(hq.supplyPoints).toBeCloseTo(143.875);
    });

    it('T5.3 <- AC2 - charges an out-of-range move to carried stock even when it enters range', () => {
        const game = supplyState([
            makeUnit({ name: 'Axis HQ', type: UnitType.HEADQUARTERS, hqSymbol: 'A', position: { q: 0, r: 0 } }),
            makeUnit({ name: 'Axis Corps', position: { q: 4, r: 0 }, commandHqName: 'Axis HQ' }),
        ]);
        const hq = unitNamed(game, 'Axis HQ');
        const corps = unitNamed(game, 'Axis Corps');

        expect(corps.carriedSupply).toBe(10.5);
        expect(game.selectUnit(corps.id)).toBe(true);
        expect(game.moveUnit({ q: 3, r: 0 })).toBe(true);

        expect(corps.carriedSupply).toBeCloseTo(10.5 - (3.5 / 6));
        expect(hq.supplyPoints).toBe(150);
    });

    it('T5.4 <- AC2 - falls back to carried stock when the in-range HQ cannot cover a movement cost', () => {
        const game = supplyState([
            makeUnit({ name: 'Axis HQ', type: UnitType.HEADQUARTERS, hqSymbol: 'A', position: { q: -1, r: 0 } }),
            makeUnit({ name: 'Axis Corps', position: { q: 0, r: 0 }, commandHqName: 'Axis HQ' }),
        ]);
        const hq = unitNamed(game, 'Axis HQ');
        const corps = unitNamed(game, 'Axis Corps');
        hq.supplyPoints = 1;

        expect(game.selectUnit(corps.id)).toBe(true);
        expect(game.moveUnit({ q: 6, r: 0 })).toBe(true);

        expect(hq.supplyPoints).toBe(0);
        expect(corps.carriedSupply).toBeCloseTo(11.5);
        expect(corps.outOfSupply).toBe(false);
    });

    it('T5.5 <- AC2/AC3 - charges attack and defense costs and applies OOS strength in that battle', () => {
        const game = supplyState([
            makeUnit({ name: 'Axis Corps', position: { q: 0, r: 0 }, strength: 40 }),
            makeUnit({ name: 'Soviet Corps', owner: Player.SOVIET, position: { q: 1, r: 0 }, strength: 30 }),
        ]);
        const attacker = unitNamed(game, 'Axis Corps');
        const defender = unitNamed(game, 'Soviet Corps');

        expect(attacker.carriedSupply).toBe(10.5);
        expect(defender.carriedSupply).toBe(14);
        game.phase = TurnPhase.ATTACK;
        expect(game.recordAttack(attacker.id, defender.id)).toBe(true);
        game.advancePhase();

        expect(attacker.carriedSupply).toBe(0);
        expect(attacker.outOfSupply).toBe(true);
        expect(game.getUnitCombatStrength(attacker)).toBe(20);
        expect(defender.carriedSupply).toBe(3.5);
        expect(game.units.has(attacker.id)).toBe(false);
        expect(game.units.has(defender.id)).toBe(true);
    });

    it('T5.6 <- AC3/AC4 - applies repeated OOS Readiness loss at post-movement checks but not at exact zero', () => {
        const exactZeroGame = supplyState([
            makeUnit({ carriedSupply: 3.5, readiness: { preparedness: 80, resources: 80, cohesion: 80 } }),
        ]);
        const exactZeroUnit = unitNamed(exactZeroGame, 'Test Corps');
        expect(exactZeroUnit.carriedSupply).toBe(0);
        expect(exactZeroUnit.outOfSupply).toBe(false);
        exactZeroGame.advancePhase();
        expect(exactZeroUnit.readiness).toEqual({ preparedness: 80, resources: 80, cohesion: 80 });

        const outOfSupplyGame = supplyState([
            makeUnit({ carriedSupply: 2, readiness: { preparedness: 80, resources: 80, cohesion: 80 } }),
        ]);
        const outOfSupplyUnit = unitNamed(outOfSupplyGame, 'Test Corps');
        expect(outOfSupplyUnit.outOfSupply).toBe(true);
        expect(outOfSupplyGame.getUnitIntelView(outOfSupplyUnit.id, Player.AXIS)?.supplyText).toBe('0/14 (Out of Supply)');
        outOfSupplyGame.advancePhase();
        expect(outOfSupplyUnit.readiness).toEqual({ preparedness: 77, resources: 77, cohesion: 77 });

        outOfSupplyGame.advancePhase();
        outOfSupplyGame.advancePhase();
        outOfSupplyGame.advancePhase();
        outOfSupplyGame.advancePhase();
        expect(outOfSupplyGame.currentPlayer).toBe(Player.AXIS);
        outOfSupplyGame.advancePhase();
        expect(outOfSupplyUnit.readiness).toEqual({ preparedness: 68, resources: 68, cohesion: 68 });
    });

    it('T5.7 <- AC4/AC5 - refills HQ capacity and prioritizes the unit with the least carried stock', () => {
        const game = supplyState([
            makeUnit({ name: 'Axis HQ', type: UnitType.HEADQUARTERS, hqSymbol: 'A', position: { q: 0, r: 0 }, maxSupplyPoints: 5 }),
            makeUnit({ name: 'Low Supply Corps', position: { q: 1, r: 0 }, commandHqName: 'Axis HQ' }),
            makeUnit({ name: 'Higher Supply Corps', position: { q: 2, r: 0 }, commandHqName: 'Axis HQ' }),
        ]);
        const hq = unitNamed(game, 'Axis HQ');
        const lowSupply = unitNamed(game, 'Low Supply Corps');
        const higherSupply = unitNamed(game, 'Higher Supply Corps');
        lowSupply.carriedSupply = 2;
        lowSupply.outOfSupply = true;
        higherSupply.carriedSupply = 5;
        hq.supplyPoints = 0;
        game.phase = TurnPhase.ATTACK;
        game.advancePhase();

        expect(hq.supplyPoints).toBe(0);
        expect(lowSupply.carriedSupply).toBe(7);
        expect(lowSupply.outOfSupply).toBe(false);
        expect(higherSupply.carriedSupply).toBe(5);
    });

    it('T5.9 <- AC3 - keeps OOS combat strength at a minimum of one', () => {
        const game = supplyState([makeUnit({ strength: 1, outOfSupply: true })]);
        const unit = unitNamed(game, 'Test Corps');

        expect(game.getUnitCombatStrength(unit)).toBe(1);
    });
});

describe('Gateway 6 - OOB assessment acceptance tests', () => {
    const units = agcSetupData.units as unknown as SetupUnitData[];

    it('T6.1 <- AC1/AC4 - documents every setup unit exactly once with sources and one-sentence assessments', () => {
        const assessment = readFileSync(new URL('../docs/OOB_UNIT_ASSESSMENTS_1941.md', import.meta.url), 'utf8');
        const keys = units.map(unit => `${unit.owner}:${unit.name ?? unit.type}`);
        expect(units).toHaveLength(111);
        expect(new Set(keys).size).toBe(keys.length);

        for (const unit of units) {
            const name = unit.name ?? unit.type;
            const row = assessment.split('\n').find(line => line.startsWith(`| ${name} | ${unit.owner} |`));
            expect(row, `${name} assessment row`).toBeDefined();
            const columns = row!.split('|');
            expect(columns[9]?.trim(), `${name} source`).not.toBe('');
            expect(columns[10]?.trim(), `${name} assessment sentence`).toMatch(/\.$/);
            const sourceIds = Array.from(columns[9].matchAll(/\]\(#(s\d+)\)/g), match => match[1]);
            expect(sourceIds.length, `${name} linked sources`).toBeGreaterThan(0);
            for (const sourceId of sourceIds) {
                expect(assessment).toContain(`<a id="${sourceId}"></a>`);
            }
        }
    });

    it('T6.2 <- AC2 - assigns every unit motorization in tenths within 0-1', () => {
        for (const unit of units) {
            expect(unit.motorization, unit.name).toBeGreaterThanOrEqual(0);
            expect(unit.motorization, unit.name).toBeLessThanOrEqual(1);
            expect(unit.motorization! * 10, unit.name).toBeCloseTo(Math.round(unit.motorization! * 10), 8);
        }
    });

    it('T6.3 <- AC2/AC3 - assigns role-consistent movement and complete Readiness/Strength values', () => {
        for (const unit of units) {
            expect(unit.movement, unit.name).toBeGreaterThan(0);
            expect(unit.movement).toBe(unit.maxMovement);
            expect(unit.strength, unit.name).toBeGreaterThanOrEqual(10);
            expect(unit.strength, unit.name).toBeLessThanOrEqual(80);
            expect(unit.readiness, unit.name).toBeDefined();

            const readiness = unit.readiness!;
            expect(readiness.preparedness, unit.name).toBeGreaterThanOrEqual(0);
            expect(readiness.preparedness, unit.name).toBeLessThanOrEqual(100);
            expect(readiness.resources, unit.name).toBeGreaterThanOrEqual(0);
            expect(readiness.resources, unit.name).toBeLessThanOrEqual(100);
            expect(readiness.cohesion, unit.name).toBeGreaterThanOrEqual(0);
            expect(readiness.cohesion, unit.name).toBeLessThanOrEqual(100);

            const name = unit.name ?? '';
            if (unit.type === UnitType.HEADQUARTERS) {
                expect(unit.movement, name).toBe(2);
            } else if (/cavalry|\bcav\b/i.test(name)) {
                expect(unit.movement, name).toBe(5);
            } else if (unit.type === UnitType.INFANTRY) {
                expect(unit.movement, name).toBe(unit.motorization! <= 0.2 ? 2 : 3);
            } else if (/mechanis|motorized rifle/i.test(name)) {
                expect(unit.movement, name).toBe(unit.motorization! <= 0.6 ? 4 : 5);
            } else if (unit.owner === Player.AXIS && name === 'XLVIII Mot Corps') {
                expect(unit.movement, name).toBe(4);
            } else {
                expect(unit.movement, name).toBe(unit.motorization! <= 0.8 ? 5 : 6);
            }
        }
    });

    it('T6.4 <- AC2/AC4 - differentiates Axis motorized corps by subordinate division mix', () => {
        const profiles = new Map(units.map(unit => [`${unit.owner}:${unit.name}`, unit]));
        const expected = [
            { name: 'XXIV Mot Corps', motorization: 0.9, movement: 6 },
            { name: 'XLI Mot Corps', motorization: 0.8, movement: 5 },
            { name: 'LVI Mot Corps', motorization: 0.8, movement: 5 },
            { name: 'XLVIII Mot Corps', motorization: 0.7, movement: 4 },
            { name: 'XXXIX Mot Corps', motorization: 0.9, movement: 6 },
        ];

        for (const profile of expected) {
            const unit = profiles.get(`axis:${profile.name}`);
            expect(unit, profile.name).toBeDefined();
            expect(unit!.motorization, profile.name).toBe(profile.motorization);
            expect(unit!.movement, profile.name).toBe(profile.movement);
        }

        const report = readFileSync(new URL('../docs/OOB_UNIT_ASSESSMENTS_1941.md', import.meta.url), 'utf8');
        const xlviLine = report.split('\n').find(line => line.startsWith('| XLVIII Mot Corps | axis |'));
        const xliLine = report.split('\n').find(line => line.startsWith('| XLI Mot Corps | axis |'));
        const infantryLine = report.split('\n').find(line => line.startsWith('| V Corps | axis |'));
        expect(xlviLine).toContain('11th Panzer Division and the 57th and 75th Infantry Divisions');
        expect(xliLine).toContain('1st and 6th Panzer Divisions, 36th Motorized Infantry Division, and 269th Infantry Division');
        expect(infantryLine).toContain('5th and 35th Infantry Divisions');
        expect(infantryLine).toContain('motorized reconnaissance and communications elements coexist with horse-dependent divisional logistics');
    });

    it('T6.5 <- AC2 - preserves the user-provided Motorization scale and unit-type guidance', () => {
        const report = readFileSync(new URL('../docs/OOB_UNIT_ASSESSMENTS_1941.md', import.meta.url), 'utf8');
        const examples = [
            '| 0 | No motorization to speak of. |',
            '| 0.2 | The most vital logistical functions are motorized. |',
            '| 0.4 | Logistical functions are reasonably motorized, some additional elements of motorization. |',
            '| 0.6 | Logistical functions are mostly motorized, some front units are motorized (recon, indirect fire units, QRF). |',
            '| 0.8 | Logistical functions are completely motorized, most front units are motorized, and some are armored. |',
            '| 1.0 | All relevant functions are sufficiently motorized. |',
        ];

        for (const example of examples) expect(report).toContain(example);
        expect(report).toContain('motorized-rifle units: assume 0.4-0.6');
        expect(report).toContain('armored units: assume 0.7-1.0');
        expect(report).toContain('foot infantry: assume 0.0-0.6');
        expect(report).toContain('Well-equipped units tend toward the high end');
    });

    it('T6.6 <- AC2/AC4 - separates Soviet mechanized motorization from tank-based combat estimates', () => {
        const mechanized = units.filter(unit => unit.owner === Player.SOVIET && /Mechanised Corps/.test(unit.name ?? ''));
        const fullyFormed = new Set(['IV Mechanised Corps', 'VI Mechanised Corps']);
        const report = readFileSync(new URL('../docs/OOB_UNIT_ASSESSMENTS_1941.md', import.meta.url), 'utf8');

        expect(mechanized).toHaveLength(18);
        expect(report).toContain('Tank totals inform Combat Value and Readiness, not Motorization.');
        for (const unit of mechanized) {
            const isFullyFormed = fullyFormed.has(unit.name ?? '');
            expect(unit.motorization, unit.name).toBe(isFullyFormed ? 0.7 : 0.6);
            expect(unit.movement, unit.name).toBe(isFullyFormed ? 5 : 4);
            const row = report.split('\n').find(line => line.startsWith(`| ${unit.name} | soviet |`));
            expect(row, `${unit.name} report row`).toContain('[S12](#s12)');
            expect(row, `${unit.name} report row`).toContain('[S13](#s13)');
            if (isFullyFormed) {
                expect(unit.readiness).toEqual({ preparedness: 75, resources: 65, cohesion: 70 });
                expect(unit.strength).toBe(45);
            }
        }

        const understrength = units.find(unit => unit.name === 'XVII Mechanised Corps' && unit.owner === Player.SOVIET)!;
        expect(understrength.motorization).toBe(0.6);
        expect(understrength.strength).toBe(28);
        expect(understrength.readiness).toEqual({ preparedness: 45, resources: 35, cohesion: 40 });

        const rifleRow = report.split('\n').find(line => line.startsWith('| X Rifle Corps | soviet |'));
        const mechanizedRow = report.split('\n').find(line => line.startsWith('| XII Mechanised Corps | soviet |'));
        expect(rifleRow).toContain('10th, 48th, and 90th Rifle Divisions');
        expect(mechanizedRow).toContain('23rd and 28th Tank Divisions and 202nd Mechanized Division');
    });

    it('T7 <- AC1/AC2 - lowers readiness for poorly staffed mechanized corps', () => {
        const xvii = units.find(unit => unit.name === 'XVII Mechanised Corps' && unit.owner === Player.SOVIET)!;
        const xx = units.find(unit => unit.name === 'XX Mechanised Corps' && unit.owner === Player.SOVIET)!;

        expect(xvii.readiness).toEqual({ preparedness: 45, resources: 35, cohesion: 40 });
        expect(xx.readiness).toEqual({ preparedness: 50, resources: 40, cohesion: 45 });
        expect(xvii.strength).toBe(28);
        expect(xx.strength).toBe(30);
        expect(xvii.motorization).toBe(0.6);
        expect(xx.motorization).toBe(0.6);

        const report = readFileSync(new URL('../docs/OOB_UNIT_ASSESSMENTS_1941.md', import.meta.url), 'utf8');
        const xviiRow = report.split('\n').find(line => line.startsWith('| XVII Mechanised Corps | soviet |'));
        const xxRow = report.split('\n').find(line => line.startsWith('| XX Mechanised Corps | soviet |'));
        expect(xviiRow).toContain('36 tanks');
        expect(xviiRow).toContain('[S12](#s12)');
        expect(xviiRow).toContain('[S13](#s13)');
        expect(xviiRow).toContain('incomplete formation');
        expect(xxRow).toContain('94 tanks');
        expect(xxRow).toContain('[S12](#s12)');
        expect(xxRow).toContain('[S13](#s13)');
        expect(xxRow).toContain('incomplete formation');
    });

    it('T7.1 <- AC1/AC2 - documents the infantry comparison and HQ C2 proposal', () => {
        const report = readFileSync(new URL('../docs/OOB_UNIT_ASSESSMENTS_1941.md', import.meta.url), 'utf8');
        expect(report).toContain('## German Infantry Corps vs Soviet Rifle Corps');
        expect(report).toContain('### Suggested game representation');
        expect(report).toContain('Preparedness/cohesion');
        expect(report).toContain('### Army and Army-Group C2');
        expect(report).toContain('HQ quality');
        expect(report).toContain('[S9](#s9)');
        expect(report).toContain('[S13](#s13)');
    });

    it('T7.2 <- AC1-AC4 - inherits C2 through named Army and Army-Group HQ links', () => {
        const game = makeState([
            makeUnit({
                name: 'Army Group HQ',
                type: UnitType.HEADQUARTERS,
                position: { q: -1, r: 0 },
                commandControl: 90,
                strength: 20,
            }),
            makeUnit({
                name: 'Army HQ',
                type: UnitType.HEADQUARTERS,
                position: { q: 0, r: 0 },
                parentHqName: 'Army Group HQ',
                commandControl: 70,
                strength: 20,
            }),
            makeUnit({
                name: 'Test Corps',
                position: { q: 1, r: 0 },
                commandHqName: 'Army HQ',
                commandControl: 100,
            }),
        ]);

        const armyGroup = unitNamed(game, 'Army Group HQ');
        const army = unitNamed(game, 'Army HQ');
        const corps = unitNamed(game, 'Test Corps');

        expect(game.getUnitCommandControl(armyGroup)).toBe(90);
        expect(game.getUnitCommandControl(army)).toBe(70);
        expect(game.getUnitCommandControl(corps)).toBe(70);

        const setupAgc = units.find(unit => unit.name === 'AGC HQ' && unit.owner === Player.AXIS);
        const setupArmy = units.find(unit => unit.name === '9th Army HQ' && unit.owner === Player.AXIS);
        expect(setupAgc?.commandControl).toBe(92);
        expect(setupArmy?.parentHqName).toBe('AGC HQ');

        corps.position = { q: 5, r: 0 };
        expect(game.getUnitCommandControl(corps)).toBe(45);
    });
});
