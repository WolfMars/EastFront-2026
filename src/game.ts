import { AxialCoord, axialToCube, hexDistance, hexEqual, hexKey } from './hex';
import { Hex, HexSideMap, TerrainType } from './map';
import { hexSideKey } from './hex';
import defaultSetupData from './data/default-setup.json';
import { globalBus, GameMessage } from './messaging';

export enum Player {
    AXIS = 'axis',
    SOVIET = 'soviet',
}

export enum UnitType {
    INFANTRY = 'infantry',
    ARMOR = 'armor',
    HEADQUARTERS = 'headquarters',
}

export type StrengthBand = 'low' | 'medium' | 'high' | 'elite';
export type QualityBand = 'poor' | 'standard' | 'good' | 'elite';

export interface UnitReadiness {
    preparedness: number;
    resources: number;
    cohesion: number;
}

export interface NumericEstimate {
    min: number;
    max: number;
}

function clampPercent(value: number | undefined, fallback = 100): number {
    return Math.max(0, Math.min(100, Math.round(value ?? fallback)));
}

function clampReadiness(readiness?: Partial<UnitReadiness>): UnitReadiness {
    return {
        preparedness: clampPercent(readiness?.preparedness),
        resources: clampPercent(readiness?.resources),
        cohesion: clampPercent(readiness?.cohesion),
    };
}

function formatSupplyPoints(value: number): string {
    return Number(value.toFixed(2)).toString();
}

export function getStrengthBand(strength: number): StrengthBand {
    if (strength <= 29) return 'low';
    if (strength <= 44) return 'medium';
    if (strength <= 59) return 'high';
    return 'elite';
}

export function getStrengthBandLabel(strength: number): string {
    switch (getStrengthBand(strength)) {
        case 'low':
            return 'Low (10-29)';
        case 'medium':
            return 'Medium (30-44)';
        case 'high':
            return 'High (45-59)';
        case 'elite':
            return 'Elite (60-80)';
    }
}

export function getStrengthBandShortLabel(strength: number): string {
    switch (getStrengthBand(strength)) {
        case 'low':
            return 'L';
        case 'medium':
            return 'M';
        case 'high':
            return 'H';
        case 'elite':
            return 'E';
    }
}

export function getQualityBand(quality: number): QualityBand {
    if (quality <= 2) return 'poor';
    if (quality === 3) return 'standard';
    if (quality === 4) return 'good';
    return 'elite';
}

export function getQualityBandLabel(quality: number): string {
    switch (getQualityBand(quality)) {
        case 'poor':
            return 'Poor';
        case 'standard':
            return 'Standard';
        case 'good':
            return 'Good';
        case 'elite':
            return 'Elite';
    }
}

export function getIntelAgeLabel(currentTurn: number, lastObservedTurn: number): string {
    const age = Math.max(0, currentTurn - lastObservedTurn);
    if (age === 0) return 'fresh';
    if (age === 1) return 'recent';
    if (age <= 3) return 'stale';
    return 'outdated';
}

const COMMAND_RANGE_WITH_SUPPLY = 4;
const COMMAND_RANGE_WITHOUT_SUPPLY = 2;
const DEFAULT_HQ_SUPPLY_POINTS = 150;
const SUPPLY_POINTS_PER_FULL_RESERVE = 14;
const STANDING_SUPPLY_COST = 3.5;
const FULL_MOVEMENT_SUPPLY_COST = 3.5;
const ATTACK_SUPPLY_COST = 14;
const DEFENSE_SUPPLY_COST = 7;

export interface UnitCommandView {
    commandHqId?: string;
    commandHqName?: string;
    hqSymbol?: string;
    commandRange: number;
    commandDistance?: number;
    inCommandRange: boolean;
    movementModifier: number;
    combatModifier: number;
    commandStateLabel: string;
    hqSupplyText?: string;
    independent: boolean;
}

export interface UnitIntelView {
    id: string;
    name?: string;
    type: UnitType;
    owner: Player;
    strengthLabel: string;
    readinessLabel: string;
    commandControlLabel: string;
    qualityLabel: string;
    intelAgeLabel: string;
    movementText: string;
    supplyText: string;
    strengthEstimate?: NumericEstimate;
    readinessEstimate?: NumericEstimate;
    commandControlEstimate?: NumericEstimate;
    exactStrength?: number;
    exactReadiness?: number;
    exactCommandControl?: number;
    exactQuality?: number;
    isOwnerUnit: boolean;
    command: UnitCommandView;
}

export interface Unit {
    id: string;
    name?: string;
    type: UnitType;
    owner: Player;
    position: AxialCoord;
    strength: number;
    quality: number; // 1-5
    readiness: UnitReadiness;
    commandControl: number;
    movement: number;
    maxMovement: number;
    lastObservedTurn: number;
    commandHqId?: string;
    commandHqName?: string;
    parentHqName?: string;
    hqSymbol?: string;
    independent?: boolean;
    supplyPoints: number;
    maxSupplyPoints: number;
    motorization: number;
}

export interface SetupUnitData {
    name?: string;
    type: string;
    owner: string;
    position: AxialCoord;
    strength: number;
    quality?: number;
    readiness?: Partial<UnitReadiness>;
    commandControl?: number;
    movement: number;
    maxMovement: number;
    lastObservedTurn?: number;
    commandHqId?: string;
    commandHqName?: string;
    parentHqName?: string;
    hqSymbol?: string;
    independent?: boolean;
    supplyPoints?: number;
    maxSupplyPoints?: number;
    motorization?: number;
}

export interface GameSetupData {
    units: SetupUnitData[];
}

export enum TurnPhase {
    MOVE = 'move',
    ATTACK = 'attack',
}

export class GameState {
    currentPlayer: Player = Player.AXIS;
    turn: number = 1;
    phase: TurnPhase = TurnPhase.MOVE;
    units: Map<string, Unit> = new Map();
    selectedUnitId: string | null = null;
    validMoves: AxialCoord[] = [];
    selectedHex: AxialCoord | null = null;
    map: Map<string, Hex>;
    lastMoveCosts: Map<string, number> = new Map();
    private lastMovePredecessors: Map<string, string> = new Map();
    // Map of attackerId -> targetUnitId for the current attack phase
    attacks: Map<string, string> = new Map();
    // Last combat resolution messages (UI reads this for debug display)
    lastCombatMessages: string[] = [];
    private setupData: GameSetupData;
    private riverSideMap: HexSideMap;
    private movementPhaseAllowances: Map<string, number> = new Map();
    private movementReadinessLossRates: Map<string, number> = new Map();
    private unitsMovedThisTurn: Set<string> = new Set();
    private phaseSupplyHeadquarters: Map<string, string | undefined> = new Map();
    private phaseCommandControl: Map<string, number> = new Map();
    private phaseCommandViews: Map<string, UnitCommandView> = new Map();
    private phaseHeadquartersCoverage: Map<string, AxialCoord[]> = new Map();
    private combatSnapshots: Map<string, { readiness: UnitReadiness; commandControl: number }> = new Map();
    private initialReadiness: Map<string, UnitReadiness> = new Map();
    private unitsFoughtThisPhase: Set<string> = new Set();

    constructor(map: Map<string, Hex>, setupData: GameSetupData = defaultSetupData as GameSetupData, riverSideMap: HexSideMap = new Map()) {
        this.map = map;
        this.setupData = setupData;
        this.riverSideMap = riverSideMap;
        this.initializeUnits();
        this.assignCommandHeadquarters();
        this.captureSupplyAccess(Player.SOVIET);
        this.captureCombatSnapshots(Player.SOVIET);
        this.beginMovementPhase();
    }

    private initializeUnits(): void {
        const startingOwners = new Map<string, Player>();
        for (const unitData of this.setupData.units) {
            const key = hexKey(unitData.position);
            const owner = unitData.owner === Player.AXIS ? Player.AXIS : Player.SOVIET;
            const existingOwner = startingOwners.get(key);
            if (existingOwner && existingOwner !== owner) {
                throw new Error(`Opposing units cannot start in the same hex: ${key}`);
            }
            startingOwners.set(key, owner);
        }

        this.setupData.units.forEach((unitData) => {
            const type = unitData.type === UnitType.ARMOR
                ? UnitType.ARMOR
                : unitData.type === UnitType.HEADQUARTERS
                    ? UnitType.HEADQUARTERS
                    : UnitType.INFANTRY;
            const owner = unitData.owner === Player.AXIS ? Player.AXIS : Player.SOVIET;
            const hex = this.map.get(hexKey(unitData.position));
            if (hex) hex.owner = owner === Player.AXIS ? 'A' : 'S';

            this.addUnit({
                name: unitData.name,
                type,
                owner,
                position: unitData.position,
                strength: unitData.strength,
                quality: unitData.quality,
                readiness: unitData.readiness,
                commandControl: unitData.commandControl,
                movement: unitData.movement,
                maxMovement: unitData.maxMovement,
                lastObservedTurn: unitData.lastObservedTurn,
                commandHqId: unitData.commandHqId,
                commandHqName: unitData.commandHqName,
                parentHqName: unitData.parentHqName,
                hqSymbol: unitData.hqSymbol,
                independent: unitData.independent,
                supplyPoints: unitData.supplyPoints,
                maxSupplyPoints: unitData.maxSupplyPoints,
                motorization: unitData.motorization,
            });
        });
    }

    private addUnit(props: {
        name?: string;
        type: UnitType;
        owner: Player;
        position: AxialCoord;
        strength: number;
        quality?: number;
        readiness?: Partial<UnitReadiness>;
        commandControl?: number;
        movement: number;
        maxMovement: number;
        lastObservedTurn?: number;
        commandHqId?: string;
        commandHqName?: string;
        parentHqName?: string;
        hqSymbol?: string;
        independent?: boolean;
        supplyPoints?: number;
        maxSupplyPoints?: number;
        motorization?: number;
    }): void {
        const id = `${props.owner}-${this.units.size}`;
        const isHeadquarters = props.type === UnitType.HEADQUARTERS;
        const maxSupplyPoints = isHeadquarters ? (props.maxSupplyPoints ?? DEFAULT_HQ_SUPPLY_POINTS) : 0;
        this.units.set(id, {
            id,
            name: props.name,
            type: props.type,
            owner: props.owner,
            position: props.position,
            strength: props.strength,
            quality: props.quality ?? 3,
            readiness: clampReadiness(props.readiness),
            commandControl: clampPercent(props.commandControl),
            movement: props.movement,
            maxMovement: props.maxMovement,
            lastObservedTurn: props.lastObservedTurn ?? this.turn,
            commandHqId: props.commandHqId,
            commandHqName: props.commandHqName,
            parentHqName: props.parentHqName,
            hqSymbol: props.hqSymbol,
            independent: props.independent ?? false,
            supplyPoints: isHeadquarters ? Math.max(0, Math.min(maxSupplyPoints, props.supplyPoints ?? maxSupplyPoints)) : 0,
            maxSupplyPoints,
            motorization: isHeadquarters ? 0 : Math.max(0, Math.min(1, props.motorization ?? 0)),
        });
        this.initialReadiness.set(id, { ...this.units.get(id)!.readiness });
    }

    private assignCommandHeadquarters(): void {
        const headquarterUnits = Array.from(this.units.values()).filter(unit => unit.type === UnitType.HEADQUARTERS);

        this.units.forEach((unit) => {
            if (unit.type === UnitType.HEADQUARTERS) {
                if (!unit.hqSymbol) {
                    unit.hqSymbol = unit.name ? unit.name.replace(/[^A-Z0-9]/gi, '').charAt(0).toUpperCase() : 'H';
                }
                return;
            }

            if (unit.commandHqId) {
                const explicitHQ = this.units.get(unit.commandHqId);
                if (explicitHQ && explicitHQ.type === UnitType.HEADQUARTERS && explicitHQ.owner === unit.owner) {
                    return;
                }
            }

            const candidateHQs = headquarterUnits.filter(hq => hq.owner === unit.owner);
            if (candidateHQs.length === 0) {
                unit.commandHqId = undefined;
                return;
            }

            if (unit.commandHqName) {
                const namedHQ = candidateHQs.find(hq => hq.name === unit.commandHqName);
                if (namedHQ) {
                    unit.commandHqId = namedHQ.id;
                    if (!unit.hqSymbol) {
                        unit.hqSymbol = namedHQ.hqSymbol ?? namedHQ.name?.replace(/[^A-Z0-9]/gi, '').charAt(0).toUpperCase();
                    }
                    return;
                }
            }

            let bestHQ = candidateHQs[0];
            let bestDistance = hexDistance(axialToCube(unit.position.q, unit.position.r), axialToCube(bestHQ.position.q, bestHQ.position.r));

            for (let index = 1; index < candidateHQs.length; index++) {
                const candidate = candidateHQs[index];
                const distance = hexDistance(axialToCube(unit.position.q, unit.position.r), axialToCube(candidate.position.q, candidate.position.r));
                if (distance < bestDistance) {
                    bestHQ = candidate;
                    bestDistance = distance;
                }
            }

            unit.commandHqId = bestHQ.id;
            if (!unit.hqSymbol) {
                unit.hqSymbol = bestHQ.hqSymbol ?? bestHQ.name?.replace(/[^A-Z0-9]/gi, '').charAt(0).toUpperCase();
            }
        });
    }

    markUnitObserved(unitId: string): void {
        const unit = this.units.get(unitId);
        if (!unit) return;
        unit.lastObservedTurn = this.turn;
    }

    private getCommandHeadquarters(unit: Unit): Unit | undefined {
        if (unit.type === UnitType.HEADQUARTERS) {
            return unit;
        }

        if (unit.commandHqId) {
            const hq = this.units.get(unit.commandHqId);
            if (hq && hq.type === UnitType.HEADQUARTERS && hq.owner === unit.owner) {
                return hq;
            }
        }

        if (unit.independent) {
            const anyHQs = Array.from(this.units.values()).filter(other => other.type === UnitType.HEADQUARTERS && other.owner === unit.owner);
            if (anyHQs.length === 0) return undefined;

            let bestHQ = anyHQs[0];
            let bestDistance = hexDistance(axialToCube(unit.position.q, unit.position.r), axialToCube(bestHQ.position.q, bestHQ.position.r));

            for (let index = 1; index < anyHQs.length; index++) {
                const candidate = anyHQs[index];
                const distance = hexDistance(axialToCube(unit.position.q, unit.position.r), axialToCube(candidate.position.q, candidate.position.r));
                if (distance < bestDistance) {
                    bestHQ = candidate;
                    bestDistance = distance;
                }
            }

            return bestHQ;
        }

        const candidateHQs = Array.from(this.units.values()).filter(other => other.type === UnitType.HEADQUARTERS && other.owner === unit.owner);
        if (candidateHQs.length === 0) return undefined;

        let bestHQ = candidateHQs[0];
        let bestDistance = hexDistance(axialToCube(unit.position.q, unit.position.r), axialToCube(bestHQ.position.q, bestHQ.position.r));

        for (let index = 1; index < candidateHQs.length; index++) {
            const candidate = candidateHQs[index];
            const distance = hexDistance(axialToCube(unit.position.q, unit.position.r), axialToCube(candidate.position.q, candidate.position.r));
            if (distance < bestDistance) {
                bestHQ = candidate;
                bestDistance = distance;
            }
        }

        return bestHQ;
    }

    private getCommandRangeForHQ(hq: Unit): number {
        return hq.supplyPoints > 0 ? COMMAND_RANGE_WITH_SUPPLY : COMMAND_RANGE_WITHOUT_SUPPLY;
    }

    private getFriendlyCommandCoverage(hq: Unit, range: number): Map<string, AxialCoord> {
        const owner = hq.owner === Player.AXIS ? 'A' : 'S';
        const isFriendlyLand = (coord: AxialCoord): boolean => {
            const hex = this.map.get(hexKey(coord));
            return !!hex && hex.owner === owner && hex.terrain !== TerrainType.WATER;
        };
        const coverage = new Map<string, AxialCoord>();
        if (!isFriendlyLand(hq.position)) return coverage;

        const start = hexKey(hq.position);
        const visited = new Set([start]);
        const queue: Array<{ coord: AxialCoord; distance: number }> = [{ coord: hq.position, distance: 0 }];
        const directions = [
            { q: 1, r: 0 }, { q: -1, r: 0 }, { q: 0, r: 1 },
            { q: 0, r: -1 }, { q: 1, r: -1 }, { q: -1, r: 1 },
        ];
        for (let index = 0; index < queue.length; index++) {
            const current = queue[index];
            coverage.set(hexKey(current.coord), current.coord);
            if (current.distance >= range) continue;
            for (const direction of directions) {
                const next = { q: current.coord.q + direction.q, r: current.coord.r + direction.r };
                const key = hexKey(next);
                if (visited.has(key) || !isFriendlyLand(next)) continue;
                visited.add(key);
                queue.push({ coord: next, distance: current.distance + 1 });
            }
        }
        return coverage;
    }

    private hasFriendlyCommandPath(unit: Unit, hq: Unit, range: number): boolean {
        return unit.owner === hq.owner && this.getFriendlyCommandCoverage(hq, range).has(hexKey(unit.position));
    }

    getSelectedHeadquartersCoverage(): AxialCoord[] {
        const unit = this.selectedUnitId ? this.units.get(this.selectedUnitId) : undefined;
        if (!unit || unit.owner !== this.currentPlayer || unit.type !== UnitType.HEADQUARTERS) return [];
        return (this.phaseHeadquartersCoverage.get(unit.id) ?? []).map(coord => ({ ...coord }));
    }

    getUnitCommandView(unit: Unit): UnitCommandView {
        const hq = this.getCommandHeadquarters(unit);

        if (!hq) {
            return {
                hqSymbol: unit.hqSymbol,
                commandRange: 0,
                inCommandRange: false,
                movementModifier: 0,
                combatModifier: 0,
                commandStateLabel: unit.independent ? 'Independent, no HQ assigned' : 'No HQ assigned',
                independent: !!unit.independent,
            };
        }

        if (unit.type === UnitType.HEADQUARTERS) {
            const commandRange = this.getCommandRangeForHQ(unit);
            return {
                commandHqId: unit.id,
                commandHqName: unit.name ?? 'HQ',
                hqSymbol: unit.hqSymbol,
                commandRange,
                commandDistance: 0,
                inCommandRange: true,
                movementModifier: 0,
                combatModifier: 0,
                commandStateLabel: unit.supplyPoints > 0
                    ? `HQ supplied (${unit.supplyPoints}/${unit.maxSupplyPoints}), command range ${commandRange}`
                    : `HQ out of supply (${unit.supplyPoints}/${unit.maxSupplyPoints}), command range ${commandRange}`,
                hqSupplyText: `${unit.supplyPoints}/${unit.maxSupplyPoints}`,
                independent: false,
            };
        }

        const commandRange = this.getCommandRangeForHQ(hq);
        const commandDistance = hexDistance(axialToCube(unit.position.q, unit.position.r), axialToCube(hq.position.q, hq.position.r));
        const inCommandRange = commandDistance <= commandRange && this.hasFriendlyCommandPath(unit, hq, commandRange);
        return {
            commandHqId: hq.id,
            commandHqName: hq.name ?? hq.id,
            hqSymbol: unit.hqSymbol ?? hq.hqSymbol ?? hq.name?.replace(/[^A-Z0-9]/gi, '').charAt(0).toUpperCase(),
            commandRange,
            commandDistance,
            inCommandRange,
            movementModifier: 0,
            combatModifier: 0,
            commandStateLabel: unit.independent
                ? (inCommandRange ? `Independent, supported by ${hq.name ?? hq.id}` : `Independent, outside HQ support`)
                : (inCommandRange ? `In command range of ${hq.name ?? hq.id}` : `Out of command range of ${hq.name ?? hq.id}`),
            hqSupplyText: `${hq.supplyPoints}/${hq.maxSupplyPoints}`,
            independent: !!unit.independent,
        };
    }

    private getPhaseSupplyHeadquarters(unit: Unit): Unit | undefined {
        const command = this.getUnitCommandView(unit);
        const hqId = this.phaseSupplyHeadquarters.has(unit.id)
            ? this.phaseSupplyHeadquarters.get(unit.id)
            : (command.inCommandRange ? command.commandHqId : undefined);
        return hqId ? this.units.get(hqId) : undefined;
    }

    private hasSupplyShortfall(unit: Unit, cost: number): boolean {
        if (unit.type === UnitType.HEADQUARTERS) return false;
        const hq = this.getPhaseSupplyHeadquarters(unit);
        const available = (hq?.supplyPoints ?? 0) + unit.readiness.resources * SUPPLY_POINTS_PER_FULL_RESERVE / 100;
        return cost - available > 1e-9;
    }

    private consumeUnitSupply(unit: Unit, cost: number): boolean {
        if (unit.type === UnitType.HEADQUARTERS || cost <= 0) return false;

        let remaining = cost;
        const hq = this.getPhaseSupplyHeadquarters(unit);
        if (hq) {
            const fromHq = Math.min(hq.supplyPoints, remaining);
            hq.supplyPoints -= fromHq;
            remaining -= fromHq;
        }

        if (remaining > 0) {
            const fromResources = Math.min(unit.readiness.resources * SUPPLY_POINTS_PER_FULL_RESERVE / 100, remaining);
            unit.readiness.resources = Math.max(0, unit.readiness.resources - fromResources * 100 / SUPPLY_POINTS_PER_FULL_RESERVE);
            remaining -= fromResources;
        }

        if (remaining > 1e-9) {
            unit.readiness.preparedness = Math.max(0, unit.readiness.preparedness - 10);
            unit.readiness.cohesion = Math.max(0, unit.readiness.cohesion - 5);
            return true;
        }
        return false;
    }

    private getMovementSupplyCost(unit: Unit, movementCost: number): number {
        if (unit.maxMovement <= 0) return 0;
        return FULL_MOVEMENT_SUPPLY_COST * movementCost / unit.maxMovement * (1 + unit.motorization);
    }

    private performResupply(owner: Player): void {
        this.units.forEach(unit => {
            if (unit.owner === owner && unit.type === UnitType.HEADQUARTERS) unit.supplyPoints = unit.maxSupplyPoints;
        });
    }

    getUnitReadiness(unit: Unit): number {
        const { preparedness, resources, cohesion } = unit.readiness;
        return Math.round((preparedness + resources + cohesion) / 3);
    }

    private averageHigherC2(localC2: number, higherC2: number): number {
        if (localC2 >= higherC2) return localC2;
        return Math.round((localC2 + higherC2) / 2);
    }

    private getEffectiveHQCommandControl(hq: Unit, visited: Set<string> = new Set<string>()): number {
        const ownC2 = clampPercent(hq.commandControl);
        if (!hq.parentHqName || visited.has(hq.id)) return ownC2;

        visited.add(hq.id);
        const parent = Array.from(this.units.values()).find(candidate =>
            candidate.type === UnitType.HEADQUARTERS
            && candidate.owner === hq.owner
            && candidate.name === hq.parentHqName
        );
        if (!parent) return ownC2;

        const parentC2 = this.getEffectiveHQCommandControl(parent, visited);
        return this.averageHigherC2(ownC2, parentC2);
    }

    getUnitCommandControl(unit: Unit): number {
        if (unit.type === UnitType.HEADQUARTERS) return this.getEffectiveHQCommandControl(unit);

        const command = this.getUnitCommandView(unit);
        const hq = unit.commandHqId ? this.units.get(unit.commandHqId) : undefined;
        const ownC2 = clampPercent(unit.commandControl);
        if (command.inCommandRange && hq?.type === UnitType.HEADQUARTERS) {
            return this.averageHigherC2(ownC2, this.getEffectiveHQCommandControl(hq));
        }
        if (unit.commandHqId) {
            const hqC2 = hq?.type === UnitType.HEADQUARTERS
                ? this.getEffectiveHQCommandControl(hq)
                : ownC2;
            return Math.max(0, this.averageHigherC2(ownC2, hqC2) - 25);
        }
        return Math.max(0, ownC2 - 35);
    }

    private calculateUnitMovementAllowance(unit: Unit): number {
        const readinessFactor = this.getUnitReadiness(unit) / 100;
        const commandControlFactor = (this.phaseCommandControl.get(unit.id) ?? this.getUnitCommandControl(unit)) / 100;
        const multiplier = (0.75 + 0.25 * readinessFactor) * (0.85 + 0.15 * commandControlFactor);
        return Math.max(0, Math.floor(unit.movement * multiplier));
    }

    private getMovementReadinessLossRate(unit: Unit): number {
        const readiness = this.getUnitReadiness(unit);
        if (readiness <= 20 || readiness >= 80) return 0.0625;
        return 0.1875;
    }

    private captureSupplyAccess(owner: Player): void {
        const units = Array.from(this.units.values())
            .filter(unit => unit.owner === owner);
        for (const unit of units) {
            if (unit.type !== UnitType.HEADQUARTERS) continue;
            const coverage = this.getFriendlyCommandCoverage(unit, this.getCommandRangeForHQ(unit));
            this.phaseHeadquartersCoverage.set(unit.id, Array.from(coverage.values(), coord => ({ ...coord })));
        }
        for (const unit of units) {
            this.phaseCommandControl.set(unit.id, this.getUnitCommandControl(unit));
            const command = this.getUnitCommandView(unit);
            this.phaseCommandViews.set(unit.id, command);
            if (unit.type === UnitType.HEADQUARTERS) continue;
            this.phaseSupplyHeadquarters.set(unit.id, command.inCommandRange ? command.commandHqId : undefined);
        }
    }

    private refillUnitResources(owner: Player): void {
        const units = Array.from(this.units.values())
            .filter(unit => unit.owner === owner && unit.type !== UnitType.HEADQUARTERS)
            .sort((left, right) => left.readiness.resources - right.readiness.resources || left.id.localeCompare(right.id));
        for (const unit of units) {
            const hq = this.getPhaseSupplyHeadquarters(unit);
            if (!hq) continue;
            const needed = (100 - unit.readiness.resources) * SUPPLY_POINTS_PER_FULL_RESERVE / 100;
            const supplied = Math.min(hq.supplyPoints, needed);
            hq.supplyPoints -= supplied;
            unit.readiness.resources = Math.min(100, unit.readiness.resources + supplied * 100 / SUPPLY_POINTS_PER_FULL_RESERVE);
        }
    }

    private captureCombatSnapshots(owner: Player): void {
        this.units.forEach(unit => {
            if (unit.owner !== owner) return;
            this.combatSnapshots.set(unit.id, {
                readiness: { ...unit.readiness },
                commandControl: this.phaseCommandControl.get(unit.id) ?? this.getUnitCommandControl(unit),
            });
        });
    }

    private recoverUnit(unit: Unit): void {
        if (!this.getPhaseSupplyHeadquarters(unit)) return;
        const initial = this.initialReadiness.get(unit.id);
        if (!initial) return;
        unit.readiness.preparedness = Math.max(unit.readiness.preparedness, Math.min(initial.preparedness, unit.readiness.preparedness + 10));
        unit.readiness.cohesion = Math.max(unit.readiness.cohesion, Math.min(initial.cohesion, unit.readiness.cohesion + 5));
    }

    private beginMovementPhase(): void {
        this.movementPhaseAllowances.clear();
        this.movementReadinessLossRates.clear();
        this.unitsMovedThisTurn.clear();

        this.captureSupplyAccess(this.currentPlayer);
        const units = Array.from(this.units.values())
            .filter(unit => unit.owner === this.currentPlayer && unit.type !== UnitType.HEADQUARTERS);
        units.sort((left, right) => left.readiness.resources - right.readiness.resources || left.id.localeCompare(right.id));
        for (const unit of units) {
            const eliminated = this.hasSupplyShortfall(unit, STANDING_SUPPLY_COST)
                && (unit.readiness.preparedness < 10 || unit.readiness.cohesion < 5);
            this.consumeUnitSupply(unit, STANDING_SUPPLY_COST);
            if (eliminated) this.units.delete(unit.id);
        }
        this.refillUnitResources(this.currentPlayer);
        this.captureCombatSnapshots(this.currentPlayer);

        this.units.forEach(unit => {
            if (unit.owner !== this.currentPlayer) return;
            this.movementPhaseAllowances.set(unit.id, this.calculateUnitMovementAllowance(unit));
            this.movementReadinessLossRates.set(unit.id, this.getMovementReadinessLossRate(unit));
        });
    }

    private applyMovementReadinessLoss(unit: Unit, movementCost: number): void {
        const lossRate = this.movementReadinessLossRates.get(unit.id) ?? this.getMovementReadinessLossRate(unit);
        const loss = movementCost * lossRate;
        unit.readiness.preparedness = Math.max(0, unit.readiness.preparedness - loss);
        unit.readiness.cohesion = Math.max(0, unit.readiness.cohesion - loss);
    }

    getUnitMovementAllowance(unit: Unit): number {
        return this.movementPhaseAllowances.get(unit.id) ?? this.calculateUnitMovementAllowance(unit);
    }

    getUnitCombatStrength(unit: Unit): number {
        const snapshot = this.combatSnapshots.get(unit.id);
        const readiness = snapshot?.readiness ?? unit.readiness;
        const readinessFactor = Math.round((readiness.preparedness + readiness.resources + readiness.cohesion) / 3) / 100;
        const commandControlFactor = (snapshot?.commandControl ?? this.getUnitCommandControl(unit)) / 100;
        return this.calculateCombatStrength(unit.strength, readinessFactor, commandControlFactor);
    }

    private calculateCombatStrength(strength: number, readinessFactor: number, commandControlFactor: number): number {
        const readinessMultiplier = 0.5 + 0.5 * readinessFactor;
        const commandMultiplier = 1 - 0.25 * (1 - readinessFactor) * (1 - commandControlFactor);
        return Math.max(1, strength * readinessMultiplier * commandMultiplier);
    }

    private chargeCombatSupply(unit: Unit, cost: number): boolean {
        const eliminated = this.hasSupplyShortfall(unit, cost)
            && (unit.readiness.preparedness < 10 || unit.readiness.cohesion < 5);
        if (this.consumeUnitSupply(unit, cost)) {
            const snapshot = this.combatSnapshots.get(unit.id);
            if (snapshot) {
                snapshot.readiness.preparedness = Math.max(0, snapshot.readiness.preparedness - 10);
                snapshot.readiness.cohesion = Math.max(0, snapshot.readiness.cohesion - 5);
            }
        }
        return eliminated;
    }

    selectUnit(unitId: string): boolean {
        const unit = this.units.get(unitId);
        if (!unit || unit.owner !== this.currentPlayer) {
            return false;
        }

        this.selectedUnitId = unitId;
        this.selectedHex = null;
        this.markUnitObserved(unitId);
        this.lastMovePredecessors.clear();
        // Compute reachable tiles using movementCost from map
        const costs = this.computeReachableCosts(unit.position, this.getUnitMovementAllowance(unit), unit.owner, unit);
        this.lastMoveCosts = costs;

        this.validMoves = Array.from(costs.keys())
            .filter(k => k !== hexKey(unit.position))
            .map(k => {
                const [qStr, rStr] = k.split(',');
                return { q: Number(qStr), r: Number(rStr) } as AxialCoord;
            });
        return true;
    }

    selectHex(coord: AxialCoord): void {
        this.selectedHex = coord;
        this.selectedUnitId = null;
        this.validMoves = [];
        this.lastMoveCosts = new Map();
        this.lastMovePredecessors.clear();
    }

    hasUnitAttacked(unitId: string): boolean {
        return this.attacks.has(unitId);
    }

    recordAttack(attackerId: string, targetUnitId: string): boolean {
        const attacker = this.units.get(attackerId);
        const target = this.units.get(targetUnitId);
        if (!attacker || !target) return false;
        if (attacker.owner !== this.currentPlayer) return false;
        if (target.owner === this.currentPlayer) return false;
        if (this.attacks.has(attackerId)) return false; // attacker already used

        this.attacks.set(attackerId, targetUnitId);
        // const msg: GameMessage = { type: 'attack', text: `Attack declared: ${attackerId} → ${targetUnitId}`, data: { attackerId, targetUnitId } };
        // globalBus.emit(msg);
        return true;
    }

    getUniqueAttackTargetsCount(): number {
        return new Set(Array.from(this.attacks.values())).size;
    }

    private getIntelEstimate(unit: Unit, value: number, minimum: number, maximum: number): NumericEstimate {
        const age = Math.max(0, this.turn - unit.lastObservedTurn);
        const commandUncertainty = 1 - (this.phaseCommandControl.get(unit.id) ?? this.getUnitCommandControl(unit)) / 100;
        const span = Math.min(
            maximum - minimum + 1,
            4 + age + Math.ceil(commandUncertainty * 10),
        );
        const center = Math.round(value);
        let min = Math.max(minimum, center - Math.floor(span / 2));
        let max = min + span - 1;
        if (max > maximum) {
            max = maximum;
            min = Math.max(minimum, max - span + 1);
        }
        return { min, max };
    }

    getUnitIntelView(unitId: string, viewer: Player): UnitIntelView | undefined {
        const unit = this.units.get(unitId);
        if (!unit) return undefined;

        const isOwnerUnit = unit.owner === viewer;
        const readiness = this.getUnitReadiness(unit);
        const commandControl = this.phaseCommandControl.get(unit.id) ?? this.getUnitCommandControl(unit);
        const strengthEstimate = isOwnerUnit ? undefined : this.getIntelEstimate(unit, unit.strength, 1, 80);
        const readinessEstimate = isOwnerUnit ? undefined : this.getIntelEstimate(unit, readiness, 0, 100);
        const commandControlEstimate = isOwnerUnit ? undefined : this.getIntelEstimate(unit, commandControl, 0, 100);
        const command = this.getUnitCommandView(unit);
        const phaseCommand = this.phaseCommandViews.get(unit.id);
        const phaseHq = phaseCommand?.commandHqId ? this.units.get(phaseCommand.commandHqId) : undefined;
        const ownerCommand = unit.type !== UnitType.HEADQUARTERS && phaseCommand
            ? {
            ...phaseCommand,
            commandStateLabel: `${phaseCommand.commandStateLabel} (phase start)`,
            hqSupplyText: phaseHq ? `${formatSupplyPoints(phaseHq.supplyPoints)}/${formatSupplyPoints(phaseHq.maxSupplyPoints)}` : undefined,
            }
            : command;

        return {
            id: unit.id,
            name: unit.name,
            type: unit.type,
            owner: unit.owner,
            strengthLabel: strengthEstimate ? `${strengthEstimate.min}-${strengthEstimate.max}` : `${unit.strength}`,
            readinessLabel: readinessEstimate ? `${readinessEstimate.min}-${readinessEstimate.max}%` : `${readiness}%`,
            commandControlLabel: commandControlEstimate ? `${commandControlEstimate.min}-${commandControlEstimate.max}%` : `${commandControl}%`,
            qualityLabel: isOwnerUnit ? getQualityBandLabel(unit.quality) : 'Uncertain',
            intelAgeLabel: getIntelAgeLabel(this.turn, unit.lastObservedTurn),
            movementText: isOwnerUnit
                ? `${this.getUnitMovementAllowance(unit)} effective (${unit.movement}/${unit.maxMovement} raw)`
                : 'Uncertain',
            supplyText: isOwnerUnit
                ? unit.type === UnitType.HEADQUARTERS
                    ? 'Not carried'
                    : `${formatSupplyPoints(unit.readiness.resources)}%`
                : 'Unknown',
            strengthEstimate,
            readinessEstimate,
            commandControlEstimate,
            exactStrength: isOwnerUnit ? unit.strength : undefined,
            exactReadiness: isOwnerUnit ? readiness : undefined,
            exactCommandControl: isOwnerUnit ? commandControl : undefined,
            exactQuality: isOwnerUnit ? unit.quality : undefined,
            isOwnerUnit,
            command: isOwnerUnit ? ownerCommand : {
                ...command,
                commandDistance: undefined,
                movementModifier: 0,
                combatModifier: 0,
                commandStateLabel: `Estimated command-control ${commandControlEstimate?.min}-${commandControlEstimate?.max}%`,
                hqSupplyText: undefined,
            },
        };
    }

    getVisibleUnitsForPlayer(viewer: Player): UnitIntelView[] {
        return Array.from(this.units.values()).map(unit => this.getUnitIntelView(unit.id, viewer)).filter((unit): unit is UnitIntelView => !!unit);
    }

    resetAttacks(): void {
        this.attacks = new Map();
    }

    private getStackingLimitForHex(coord: AxialCoord): number {
        const hex = this.map.get(hexKey(coord));
        if (!hex) return 0;

        switch (hex.terrain) {
            case TerrainType.WATER:
                return 0;
            case TerrainType.FOREST:
            case TerrainType.MOUNTAIN:
            case TerrainType.MARSHLAND:
                return 1;
            case TerrainType.CITY:
                return 2;
            default:
                return 2;
        }
    }

    private canUnitOccupyHex(coord: AxialCoord, incomingUnit: Unit): boolean {
        const hex = this.map.get(hexKey(coord));
        if (!hex) return false;
        if (hex.terrain === TerrainType.WATER) return false;

        const occupants = this.getUnitsAtHex(coord).filter(unit => unit.id !== incomingUnit.id);
        const totalUnits = occupants.length + 1;
        const limit = this.getStackingLimitForHex(coord);
        if (totalUnits > limit) return false;

        if (hex.terrain === TerrainType.CITY) {
            const combatUnits = occupants.filter(unit => unit.type !== UnitType.HEADQUARTERS).length + (incomingUnit.type !== UnitType.HEADQUARTERS ? 1 : 0);
            const hasHq = occupants.some(unit => unit.type === UnitType.HEADQUARTERS) || incomingUnit.type === UnitType.HEADQUARTERS;
            if (combatUnits > 1 && !hasHq) return false;
        }

        return true;
    }

    private canUnitEnterHexForMovement(coord: AxialCoord, movingUnit: Unit): boolean {
        const existingUnit = this.getUnitAt(coord);
        if (existingUnit && existingUnit.id !== movingUnit.id && existingUnit.owner !== movingUnit.owner) {
            return false;
        }

        return this.canUnitOccupyHex(coord, movingUnit);
    }

    private canUnitPassThroughFullFriendlyHex(coord: AxialCoord, movingUnit: Unit): boolean {
        const hex = this.map.get(hexKey(coord));
        if (!hex || hex.terrain === TerrainType.WATER) return false;

        const occupants = this.getUnitsAtHex(coord).filter(unit => unit.id !== movingUnit.id);
        if (occupants.length !== this.getStackingLimitForHex(coord)) return false;
        if (occupants.some(unit => unit.owner !== movingUnit.owner)) return false;

        if (hex.terrain === TerrainType.CITY) {
            const combatUnits = occupants.filter(unit => unit.type !== UnitType.HEADQUARTERS).length
                + (movingUnit.type !== UnitType.HEADQUARTERS ? 1 : 0);
            const hasHq = occupants.some(unit => unit.type === UnitType.HEADQUARTERS)
                || movingUnit.type === UnitType.HEADQUARTERS;
            if (combatUnits > 1 && !hasHq) return false;
        }

        return true;
    }

    getUnitsAtHex(coord: AxialCoord): Unit[] {
        return Array.from(this.units.values()).filter(unit => hexEqual(unit.position, coord));
    }

    moveUnit(targetCoord: AxialCoord): boolean {
        if (!this.selectedUnitId) return false;

        const unit = this.units.get(this.selectedUnitId);
        if (!unit) return false;

        const targetKey = hexKey(targetCoord);
        if (!this.lastMoveCosts.has(targetKey)) return false;

        const occupyingUnit = this.getUnitAt(targetCoord);
        if (occupyingUnit && occupyingUnit.owner !== unit.owner) {
            return false;
        }

        if (!this.canUnitOccupyHex(targetCoord, unit)) {
            return false;
        }

        const path: string[] = [];
        const startKey = hexKey(unit.position);
        let pathKey = targetKey;
        while (pathKey !== startKey) {
            path.push(pathKey);
            const predecessor = this.lastMovePredecessors.get(pathKey);
            if (!predecessor) return false;
            pathKey = predecessor;
        }

        const cost = this.lastMoveCosts.get(targetKey)!;
        const allowance = this.getUnitMovementAllowance(unit);
        const difficultMove = cost > allowance;
        const remainingAllowance = allowance - cost;
        const supplyCost = this.getMovementSupplyCost(unit, cost);
        if (this.hasSupplyShortfall(unit, supplyCost)
            && (unit.readiness.preparedness < 10 || unit.readiness.cohesion < 5)) return false;
        this.consumeUnitSupply(unit, supplyCost);
        for (const key of path.reverse()) {
            const hex = this.map.get(key);
            if (hex) hex.owner = unit.owner === Player.AXIS ? 'A' : 'S';
        }
        unit.position = targetCoord;
        unit.movement = Math.max(0, unit.movement - cost);
        this.movementPhaseAllowances.set(unit.id, Math.max(0, remainingAllowance));
        this.applyMovementReadinessLoss(unit, cost);
        if (difficultMove) {
            unit.readiness.preparedness = Math.max(0, unit.readiness.preparedness - (allowance === 0 ? 10 : 5));
        }
        this.unitsMovedThisTurn.add(unit.id);
        unit.lastObservedTurn = this.turn;
        this.validMoves = [];
        this.lastMoveCosts = new Map();
        this.lastMovePredecessors.clear();
        this.selectedUnitId = null;

        const msg: GameMessage = { type: 'movement', text: `Unit ${unit.id} moved to ${targetCoord.q},${targetCoord.r}`, data: { unitId: unit.id, to: targetCoord } };
        globalBus.emit(msg);

        return true;
    }

    private getMovementCost(from: AxialCoord, to: AxialCoord): number {
        const destination = this.map.get(hexKey(to));
        if (!destination) return 99;

        const sideType = this.riverSideMap.get(hexSideKey(from, to));
        const riverCost = sideType === 'river' ? 2 : 0;
        return (destination.movementCost ?? 1) + riverCost;
    }

    private computeReachableCosts(start: AxialCoord, movement: number, _owner: Player, movingUnit: Unit): Map<string, number> {
        const dirs = [
            { q: 1, r: 0 },
            { q: -1, r: 0 },
            { q: 0, r: 1 },
            { q: 0, r: -1 },
            { q: 1, r: -1 },
            { q: -1, r: 1 },
        ];

        const startKey = hexKey(start);
        const costs = new Map<string, number>();
        const pq: Array<{ key: string; coord: AxialCoord; cost: number; predecessor?: string }> = [{ key: startKey, coord: start, cost: 0 }];

        while (pq.length > 0) {
            pq.sort((a, b) => a.cost - b.cost);
            const node = pq.shift()!;
            if (costs.has(node.key)) continue;
            costs.set(node.key, node.cost);
            if (node.predecessor) this.lastMovePredecessors.set(node.key, node.predecessor);

            for (const d of dirs) {
                const nc: AxialCoord = { q: node.coord.q + d.q, r: node.coord.r + d.r };
                const nkey = hexKey(nc);
                if (!this.map.has(nkey)) continue;

                const hex = this.map.get(nkey)!;
                if (hex.terrain === TerrainType.WATER) continue;

                const virtualUnit = { ...movingUnit, position: nc, id: `${movingUnit.id}-virtual` } as Unit;
                const canEnter = this.canUnitEnterHexForMovement(nc, virtualUnit);
                if (!canEnter && !this.canUnitPassThroughFullFriendlyHex(nc, virtualUnit)) continue;

                const enterCost = this.getMovementCost(node.coord, nc);
                const newCost = node.cost + enterCost;
                const difficultMove = this.phase === TurnPhase.MOVE
                    && node.key === startKey
                    && !this.unitsMovedThisTurn.has(movingUnit.id)
                    && movingUnit.maxMovement > 0
                    && canEnter;
                if (newCost > movement && !difficultMove) continue;
                if (costs.has(nkey) && costs.get(nkey)! <= newCost) continue;
                pq.push({ key: nkey, coord: nc, cost: newCost, predecessor: node.key });
            }
        }

        return new Map(Array.from(costs).filter(([key]) => {
            const [q, r] = key.split(',').map(Number);
            const coord = { q, r };
            const virtualUnit = { ...movingUnit, position: coord, id: `${movingUnit.id}-virtual` } as Unit;
            return this.canUnitEnterHexForMovement(coord, virtualUnit);
        }));
    }

    advancePhase(): string[] {
        // If we're in the movement phase, advance to attack phase.
        if (this.phase === TurnPhase.MOVE) {
            this.units.forEach(unit => {
                if (unit.owner === this.currentPlayer && !this.unitsMovedThisTurn.has(unit.id)) this.recoverUnit(unit);
            });
            this.captureSupplyAccess(this.currentPlayer);
            this.refillUnitResources(this.currentPlayer);
            this.captureCombatSnapshots(this.currentPlayer);
            this.unitsFoughtThisPhase.clear();
            this.phase = TurnPhase.ATTACK;
            this.selectedUnitId = null;
            this.validMoves = [];
            this.lastMoveCosts = new Map();
            // Remaining movement is retained so a successful combat can advance.
            this.resetAttacks();
            return [];
        }

        // If we're in the attack phase, end the turn: reset movement for the outgoing player,
        // switch player, increment turn when Axis becomes current, and enter Movement phase.
        if (this.phase === TurnPhase.ATTACK) {
            // Resolve all recorded attacks before ending the attack phase
            const messages = this.resolveAttacks();
            // expose messages for UI/debug panel
            this.lastCombatMessages = messages;
            this.units.forEach(unit => {
                if (unit.owner === this.currentPlayer && !this.unitsFoughtThisPhase.has(unit.id)) this.recoverUnit(unit);
            });
            this.performResupply(this.currentPlayer);

            this.units.forEach((unit) => {
                if (unit.owner === this.currentPlayer) {
                    unit.movement = unit.maxMovement;
                }
            });

            // Switch player
            this.currentPlayer = this.currentPlayer === Player.AXIS ? Player.SOVIET : Player.AXIS;

            if (this.currentPlayer === Player.AXIS) {
                this.turn++;
            }

            this.selectedUnitId = null;
            this.validMoves = [];
            this.lastMoveCosts = new Map();
            this.resetAttacks();
            this.phase = TurnPhase.MOVE;
            this.beginMovementPhase();
            return messages;
        }
        return [];
    }

    // Resolve combat based on the collected `attacks` map.
    // Rules (simple):
    // - For each defender, sum strengths of all attackers targeting it.
    // - If combined attacker strength > defender strength -> remove defender.
    // - If equal -> no result.
    // - If combined attacker strength < defender strength -> remove all attackers.
    private resolveAttacks(): string[] {
        const byTargetHex = new Map<string, string[]>();
        for (const [attackerId, targetId] of this.attacks.entries()) {
            const target = this.units.get(targetId);
            if (!target) continue;
            const targetKey = hexKey(target.position);
            if (!byTargetHex.has(targetKey)) byTargetHex.set(targetKey, []);
            byTargetHex.get(targetKey)!.push(attackerId);
        }

        const removeUnitIds = new Set<string>();
        const contestedTargets = new Set<string>();
        const advances: Array<{ attacker: Unit; targetCoord: AxialCoord; combatStrength: number }> = [];
        const messages: string[] = [];

        for (const [targetKey, attackerIds] of byTargetHex.entries()) {
            const targetCoord = this.map.get(targetKey)?.coord;
            if (!targetCoord) continue;

            const attackers = attackerIds
                .map(id => this.units.get(id))
                .filter((u): u is NonNullable<typeof u> => !!u);
            if (attackers.length === 0) continue;

            const targetOwner = attackers[0].owner === Player.AXIS ? Player.SOVIET : Player.AXIS;
            const defenders = this.getUnitsAtHex(targetCoord).filter(unit => unit.owner === targetOwner);
            if (defenders.length === 0) continue;
            contestedTargets.add(targetKey);

            defenders.forEach(defender => this.markUnitObserved(defender.id));

            attackers.forEach(attacker => {
                attacker.lastObservedTurn = this.turn;
                this.unitsFoughtThisPhase.add(attacker.id);
                if (this.chargeCombatSupply(attacker, ATTACK_SUPPLY_COST)) removeUnitIds.add(attacker.id);
            });
            defenders.forEach(defender => {
                this.unitsFoughtThisPhase.add(defender.id);
                if (this.chargeCombatSupply(defender, DEFENSE_SUPPLY_COST)) removeUnitIds.add(defender.id);
            });

            const combined = attackers.reduce((strength, attacker) => {
                if (removeUnitIds.has(attacker.id)) return strength;
                const sideType = this.riverSideMap.get(hexSideKey(attacker.position, targetCoord));
                const riverFactor = sideType === 'river' ? 0.5 : 1;
                return strength + this.getUnitCombatStrength(attacker) * riverFactor;
            }, 0);

            let targetStrength = defenders.reduce((strength, defender) =>
                strength + (removeUnitIds.has(defender.id) ? 0 : this.getUnitCombatStrength(defender)), 0);
            const targetHex = this.map.get(targetKey);
            if (targetHex?.terrain === TerrainType.MOUNTAIN) targetStrength *= 2;
            if (targetHex?.terrain === TerrainType.FOREST) targetStrength *= 1.5;

            const defenderNames = defenders.map(defender => defender.id).join(', ');
            const atkNames = attackers.map(attacker => attacker.id).join(', ');

            if (combined > targetStrength) {
                defenders.forEach(defender => removeUnitIds.add(defender.id));
                const text = `Attack success ${defenderNames} removed by ${atkNames} (${combined} > ${targetStrength})`;
                messages.push(text);
                globalBus.emit({ type: 'combat', text, data: { targetId: defenders[0].id, attackerIds, combined, targetStrength } });

                for (const attacker of attackers) {
                    if (removeUnitIds.has(attacker.id)) continue;
                    const sideType = this.riverSideMap.get(hexSideKey(attacker.position, targetCoord));
                    const riverFactor = sideType === 'river' ? 0.5 : 1;
                    advances.push({
                        attacker,
                        targetCoord,
                        combatStrength: this.getUnitCombatStrength(attacker) * riverFactor,
                    });
                }
            } else if (combined < targetStrength) {
                attackers.forEach(attacker => removeUnitIds.add(attacker.id));
                const text = `Attackers ${atkNames} eliminated by ${defenderNames} (${combined} < ${targetStrength})`;
                messages.push(text);
                globalBus.emit({ type: 'combat', text, data: { targetId: defenders[0].id, attackerIds, combined, targetStrength } });
            } else {
                const text = `No result: ${atkNames} vs ${defenderNames} (${combined} = ${targetStrength})`;
                messages.push(text);
                globalBus.emit({ type: 'combat', text, data: { targetId: defenders[0].id, attackerIds, combined, targetStrength } });
            }
        }

        for (const id of removeUnitIds) {
            this.units.delete(id);
        }

        for (const key of contestedTargets) {
            const hex = this.map.get(key);
            if (hex && this.getUnitsAtHex(hex.coord).length === 0) hex.owner = 'N';
        }

        advances.sort((a, b) => b.combatStrength - a.combatStrength || a.attacker.id.localeCompare(b.attacker.id));

        for (const { attacker, targetCoord } of advances) {
            if (!this.units.has(attacker.id)) continue;
            const advanceCost = this.getMovementCost(attacker.position, targetCoord);
            const allowance = this.getUnitMovementAllowance(attacker);
            if (attacker.movement < advanceCost || allowance < advanceCost) continue;
            if (!this.canUnitEnterHexForMovement(targetCoord, attacker)) continue;
            const supplyCost = this.getMovementSupplyCost(attacker, advanceCost);
            if (this.hasSupplyShortfall(attacker, supplyCost)
                && (attacker.readiness.preparedness < 10 || attacker.readiness.cohesion < 5)) continue;
            this.consumeUnitSupply(attacker, supplyCost);
            this.applyMovementReadinessLoss(attacker, advanceCost);
            attacker.position = targetCoord;
            const hex = this.map.get(hexKey(targetCoord));
            if (hex) hex.owner = attacker.owner === Player.AXIS ? 'A' : 'S';
            attacker.movement -= advanceCost;
            this.movementPhaseAllowances.set(attacker.id, allowance - advanceCost);
        }

        return messages;
    }

    getUnitAt(coord: AxialCoord): Unit | undefined {
        for (const unit of this.units.values()) {
            if (hexEqual(unit.position, coord)) {
                return unit;
            }
        }
        return undefined;
    }

    getPlayerUnits(player: Player): Unit[] {
        return Array.from(this.units.values()).filter(u => u.owner === player);
    }
}
