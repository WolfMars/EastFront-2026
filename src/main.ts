import { AxialCoord, hexToPixel, pixelToHex, hexSideKey } from './hex';
import { generateMap, getTerrainColor, getOwnerColor, getFrontlineColor, applyBorderData, applyRiverData, Hex, TerrainType, getTerrainMovementCost, getTerrainDisplayName, type BorderData, type HexSideMap } from './map';
import defaultRiverData from '../data/rivers-sidekeys.json';
import { GameState, Player, UnitType, type Unit, type GameSetupData, TurnPhase } from './game';
import { globalBus, type GameMessage } from './messaging';
import defaultBorderData from './data/1941-06-barbarossa.json';
import agcSetupData from './data/agc-barbarossa-setup.json';
import defaultSetupData from './data/default-setup.json';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

const MIN_HEX_SIZE = 16;
const MAX_HEX_SIZE = 64;
// const DEFAULT_HEX_SIZE = 28;
const PAN_STEP = 32;

let HEX_SIZE = 11; // TEMP-DEBUG: whole-map view; restore to DEFAULT_HEX_SIZE

let offsetX = 611; // TEMP-DEBUG: restore to canvas.width / 2
let offsetY = 270; // TEMP-DEBUG: restore to canvas.height / 2

function setZoom(nextHexSize: number, anchorX = canvas.width / 2, anchorY = canvas.height / 2): void {
    const clampedSize = Math.min(Math.max(nextHexSize, MIN_HEX_SIZE), MAX_HEX_SIZE);
    if (clampedSize === HEX_SIZE) return;

    const previousSize = HEX_SIZE;
    const worldX = (anchorX - offsetX) / previousSize;
    const worldY = (anchorY - offsetY) / previousSize;

    HEX_SIZE = clampedSize;
    offsetX = anchorX - worldX * clampedSize;
    offsetY = anchorY - worldY * clampedSize;
    render();
}

function zoomBy(factor: number, anchorX = canvas.width / 2, anchorY = canvas.height / 2): void {
    setZoom(HEX_SIZE * factor, anchorX, anchorY);
}

let hexMap = generateMap(canvas.width, canvas.height);
let currentBorderData: BorderData = defaultBorderData as BorderData;
applyBorderData(hexMap, currentBorderData);
let currentRiverData: any = defaultRiverData as any;
let riverSideMap: HexSideMap = applyRiverData(hexMap, currentRiverData);
let gameState = new GameState(hexMap, agcSetupData as GameSetupData, riverSideMap);

// UI-only state: which unit is drawn on top in each stacked hex ("q,r" -> unit id).
const stackTop = new Map<string, string>();

function coordKey(coord: AxialCoord): string {
    return `${coord.q},${coord.r}`;
}

function getTopUnit(coord: AxialCoord): Unit | undefined {
    const stack = gameState.getUnitsAtHex(coord);
    if (stack.length === 0) return undefined;
    const preferredId = stackTop.get(coordKey(coord));
    return stack.find(unit => unit.id === preferredId)
        ?? stack.find(unit => unit.type !== UnitType.HEADQUARTERS)
        ?? stack[0];
}

function getNextInStack(coord: AxialCoord, currentId: string | undefined): Unit | undefined {
    const stack = gameState.getUnitsAtHex(coord);
    if (stack.length === 0) return undefined;
    const index = stack.findIndex(unit => unit.id === currentId);
    return stack[(index + 1) % stack.length];
}
// Simple on-page logger: writes a short message to #log-message and appends history to #log-history.
export function pageLog(message: string, appendHistory: boolean = true): void {
    const logSpan = document.getElementById('log-message');
    if (logSpan) logSpan.textContent = message;
    if (appendHistory) {
        const history = document.getElementById('log-history');
        if (history) {
            const p = document.createElement('div');
            p.className = 'log-entry';
            p.textContent = `${new Date().toLocaleTimeString()} — ${message}`;
            history.prepend(p);
            // Trim history to most recent 20 entries
            while (history.children.length > 20) history.removeChild(history.lastChild!);
        }
    }
}

// Toast helpers
function ensureToastContainer(): HTMLElement {
    let c = document.getElementById('toast-container');
    if (!c) {
        c = document.createElement('div');
        c.id = 'toast-container';
        c.className = 'toast-container';
        document.body.appendChild(c);
    }
    return c;
}

function showToast(text: string, type: GameMessage['type'] = 'info', timeout = 4000): void {
    const container = ensureToastContainer();
    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    toast.setAttribute('role', 'status');
    toast.innerHTML = `<div class="toast-text">${text}</div>`;

    const close = document.createElement('button');
    close.className = 'close';
    close.innerText = '×';
    close.setAttribute('aria-label', 'Dismiss');
    close.onclick = () => {
        if (toast.parentElement) toast.parentElement.removeChild(toast);
    };
    toast.appendChild(close);

    container.appendChild(toast);
    if (type === 'movement') {
        // For movement messages, make the toast stay shorter
        timeout = 1000;
    }
    setTimeout(() => {
        if (toast.parentElement) toast.parentElement.removeChild(toast);
    }, timeout);
}

// Subscribe to game messages and render them in the UI
globalBus.on((m: GameMessage) => {
    // default UI behavior: put message in page log and keep history unless message requests otherwise
    const append = m.data && typeof m.data.appendHistory === 'boolean' ? m.data.appendHistory : true;
    pageLog(m.text, append);
    // show a toast for important message types
    if (m.type === 'combat' || m.type === 'attack' || m.type === 'movement') {
        showToast(m.text, m.type);
    }
    // also update debug panel content (updateDebugPanel reads gameState.lastCombatMessages)
    updateDebugPanel();
});

// Persistent debug panel state
let lastClick: { q: number; r: number } | null = null;

function updateDebugPanel(): void {
    const panel = document.getElementById('debug-panel');
    if (!panel) return;
    const phase = gameState.phase;
    const selected = gameState.selectedUnitId ?? 'none';
    const currentPlayer = gameState.currentPlayer;
    const selectedPos = gameState.selectedUnitId ? (() => {
        const u = gameState.units.get(gameState.selectedUnitId!);
        return u ? `${u.position.q},${u.position.r}` : 'unknown';
    })() : 'none';
    const last = lastClick ? `${lastClick.q},${lastClick.r}` : 'none';
    const attacksArray = Array.from(gameState.attacks.entries());
    const attacksHtml = attacksArray.length === 0
        ? '<em>none</em>'
        : `<ul>${attacksArray.map(([a,t]) => `<li>${a} → ${t}</li>`).join('')}</ul>`;
    const combatMsgs = Array.isArray((gameState as any).lastCombatMessages) ? (gameState as any).lastCombatMessages as string[] : [];
    const combatHtml = combatMsgs.length === 0 ? '<em>none</em>' : `<ul>${combatMsgs.map(m => `<li>${m}</li>`).join('')}</ul>`;
    const uniqueCount = typeof gameState.getUniqueAttackTargetsCount === 'function' ? gameState.getUniqueAttackTargetsCount() : 0;

    panel.innerHTML = `
        <div><strong>DEBUG</strong></div>
        <div>Phase: ${phase}</div>
        <div>Current player: ${currentPlayer}</div>
        <div>Selected unit: ${selected} (${selectedPos})</div>
        <div>Last click: ${last}</div>
        <div>Unique targets: ${uniqueCount}</div>
        <div>Attacks: ${attacksHtml}</div>
        <div>Combat results: ${combatHtml}</div>
    `;
}

async function clearLogHistory(): Promise<void> {
    const history = document.getElementById('log-history');
    if (history) {
        history.innerHTML = '';
    }
}

function loadSetupData(setupData: GameSetupData): void {
    hexMap = generateMap(canvas.width, canvas.height);
    applyBorderData(hexMap, currentBorderData);
    riverSideMap = applyRiverData(hexMap, currentRiverData);
    gameState = new GameState(hexMap, setupData, riverSideMap);
    render();
    updateUI();
}

async function loadBorderFromFile(file: File): Promise<void> {
    const text = await file.text();
    currentBorderData = JSON.parse(text) as BorderData;
    hexMap = generateMap(canvas.width, canvas.height);
    applyBorderData(hexMap, currentBorderData);
    riverSideMap = applyRiverData(hexMap, currentRiverData);
    gameState = new GameState(hexMap, undefined, riverSideMap);
    render();
    updateUI();
}

let isDragging = false;
let dragStartX = 0;
let dragStartY = 0;
let suppressNextClick = false;
let dragTotalDistance = 0; // accumulate movement while dragging

canvas.style.cursor = 'grab';
canvas.style.touchAction = 'none';

/**
 * Convert game coordinates to canvas coordinates
 */
function gameToCanvas(coord: AxialCoord): { x: number; y: number } {
    const pixel = hexToPixel(coord, HEX_SIZE);
    return {
        x: pixel.x + offsetX,
        y: pixel.y + offsetY,
    };
}

/**
 * Convert canvas coordinates to game coordinates
 */
function canvasToGame(x: number, y: number): AxialCoord {
    return pixelToHex(x - offsetX, y - offsetY, HEX_SIZE);
}

function panMap(dx: number, dy: number): void {
    offsetX += dx;
    offsetY += dy;
}

/**
 * Draw a single hex
 */
function drawHex(
    coord: AxialCoord,
    fillColor: string,
    strokeColor: string = '#333333',
    strokeWidth: number = 1
): void {
    const pixel = gameToCanvas(coord);
    const x = pixel.x;
    const y = pixel.y;

    ctx.fillStyle = fillColor;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeWidth;

    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * (i + 0.5); //Där satt pointy top!!!
        const hx = x + HEX_SIZE * Math.cos(angle);
        const hy = y + HEX_SIZE * Math.sin(angle);
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
}

/**
 * Draw the entire map
 */
function drawMap(): void {
    hexMap.forEach((hex: Hex) => {
        const color = getTerrainColor(hex.terrain);
        drawHex(hex.coord, color);

        if (hex.terrain === 'city') {
            const pixel = gameToCanvas(hex.coord);
            const citySize = HEX_SIZE * 0.52;
            const x = pixel.x;
            const y = pixel.y;

            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
                const angle = (Math.PI / 3) * (i + 0.5);
                const hx = x + citySize * Math.cos(angle);
                const hy = y + citySize * Math.sin(angle);
                if (i === 0) ctx.moveTo(hx, hy);
                else ctx.lineTo(hx, hy);
            }
            ctx.closePath();
            ctx.fillStyle = '#8B5A2B';
            ctx.fill();
            ctx.strokeStyle = '#5C3A1F';
            ctx.lineWidth = 1;
            ctx.stroke();
        }

        // Draw city names
        if (hex.name) {
            const pixel = gameToCanvas(hex.coord);
            ctx.fillStyle = '#000000';
            ctx.font = `bold ${Math.max(10, Math.round(10 * HEX_SIZE / 28))}px Arial`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(hex.name, pixel.x, pixel.y);
        }
    });
}

// Pointy-top hex directions with the two vertex indices that form the shared edge.
// Vertices are at angle (π/3)*(i+0.5); edge between v1 and v2 faces neighbor (dq, dr).
const HEX_DIRS = [
    { dq: +1, dr:  0, v1: 5, v2: 0 }, // E
    { dq:  0, dr: +1, v1: 0, v2: 1 }, // SE
    { dq: -1, dr: +1, v1: 1, v2: 2 }, // SW
    { dq: -1, dr:  0, v1: 2, v2: 3 }, // W
    { dq:  0, dr: -1, v1: 3, v2: 4 }, // NW
    { dq: +1, dr: -1, v1: 4, v2: 5 }, // NE
] as const;

function drawOwnershipDots(): void {
    hexMap.forEach((hex: Hex) => {
        const color = getOwnerColor(hex.owner);
        if (!color) return;
        const { x, y } = gameToCanvas(hex.coord);
        ctx.beginPath();
        ctx.arc(x, y + HEX_SIZE * 0.7, 4, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
    });
}

function drawFrontlines(): void {
    const drawn = new Set<string>();
    hexMap.forEach((hex: Hex) => {
        for (const dir of HEX_DIRS) {
            const neighbor = hexMap.get(`${hex.coord.q + dir.dq},${hex.coord.r + dir.dr}`);
            if (!neighbor) continue;
            const color = getFrontlineColor(hex.owner, neighbor.owner);
            if (!color) continue;
            const key = hexSideKey(hex.coord, neighbor.coord);
            if (drawn.has(key)) continue;
            drawn.add(key);
            const { x, y } = gameToCanvas(hex.coord);
            const a1 = (Math.PI / 3) * (dir.v1 + 0.5);
            const a2 = (Math.PI / 3) * (dir.v2 + 0.5);
            ctx.beginPath();
            ctx.moveTo(x + HEX_SIZE * Math.cos(a1), y + HEX_SIZE * Math.sin(a1));
            ctx.lineTo(x + HEX_SIZE * Math.cos(a2), y + HEX_SIZE * Math.sin(a2));
            ctx.strokeStyle = color;
            ctx.lineWidth = 3;
            ctx.stroke();
        }
    });
}

function drawRivers(): void {
    if (!riverSideMap) return;
    const drawn = new Set<string>();
    hexMap.forEach((hex: Hex) => {
        for (const dir of HEX_DIRS) {
            const neighbor = hexMap.get(`${hex.coord.q + dir.dq},${hex.coord.r + dir.dr}`);
            if (!neighbor) continue;
            const key = hexSideKey(hex.coord, neighbor.coord);
            if (drawn.has(key)) continue;
            drawn.add(key);
            const sideType = riverSideMap.get(key);
            if (!sideType) continue;
            const { x, y } = gameToCanvas(hex.coord);
            const a1 = (Math.PI / 3) * (dir.v1 + 0.5);
            const a2 = (Math.PI / 3) * (dir.v2 + 0.5);
            const x1 = x + HEX_SIZE * Math.cos(a1);
            const y1 = y + HEX_SIZE * Math.sin(a1);
            const x2 = x + HEX_SIZE * Math.cos(a2);
            const y2 = y + HEX_SIZE * Math.sin(a2);

            if (sideType === 'river') {
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
                ctx.strokeStyle = '#2f9eff';
                ctx.lineWidth = 6;
                ctx.stroke();
            } else if (sideType === 'bridge') {
                // draw solid river
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
                ctx.strokeStyle = '#2f9eff';
                ctx.lineWidth = 5;
                ctx.stroke();
                // draw bridge rectangle at midpoint
                const mx = (x1 + x2) / 2;
                const my = (y1 + y2) / 2;
                const angle = Math.atan2(y2 - y1, x2 - x1);
                ctx.save();
                ctx.translate(mx, my);
                ctx.rotate(angle);
                ctx.fillStyle = '#8B5A2B';
                ctx.fillRect(-10, -4, 20, 8);
                ctx.restore();
            }
        }
    });
}

/**
 * Draw a unit
 */
function getUnitSizeMarker(unit: { name?: string; type: UnitType }): string {
    const name = unit.name ?? '';
    if (unit.type === UnitType.HEADQUARTERS) {
        return 'XXXX';
    }
    if (/army\s+group|group/i.test(name)) {
        return 'XXXXX';
    }
    if (/\barmy\b/i.test(name)) {
        return 'XXXX';
    }
    if (/\bcorps\b/i.test(name)) {
        return 'XXX';
    }
    return 'XXX';
}

function drawUnit(unitId: string, offsetPxX = 0, offsetPxY = 0): void {
    const unit = gameState.units.get(unitId);
    if (!unit) return;

    const pixel = gameToCanvas(unit.position);
    const x = pixel.x + offsetPxX;
    const y = pixel.y + offsetPxY;

    // Unit color based on player
    const color = unit.owner === Player.SOVIET ? '#FF4444' : '#6A8CFF';

    const rectWidth = HEX_SIZE * 1.2;
    const rectHeight = HEX_SIZE * 1.04;
    const rectX = x - rectWidth / 2;
    const rectY = y - rectHeight / 2 - HEX_SIZE * 0.12;

    const sizeMarker = getUnitSizeMarker(unit);
    const smallZoom = HEX_SIZE < 24;
    const shouldRenderUnitText = HEX_SIZE >= 28;
    const textScale = Math.max(1, HEX_SIZE / 28);
    const unitFontSize = Math.round(7 * textScale);
    const symbolBoxWidth = smallZoom ? Math.min(rectWidth * 0.62, rectWidth - 10) : Math.min(rectWidth * 0.72, rectWidth - 8);
    const symbolBoxHeight = shouldRenderUnitText
        ? Math.min(rectHeight * 0.31, rectHeight - 20.5)
        : smallZoom ? Math.min(rectHeight * 0.30, rectHeight - 16) : Math.min(rectHeight * 0.38, rectHeight - 12);
    const symbolBoxX = x - symbolBoxWidth / 2;
    const symbolBoxY = rectY + (shouldRenderUnitText
        ? Math.max(12.5, rectHeight * 0.40)
        : smallZoom ? 7 : Math.max(6, rectHeight * 0.32));
    const bottomTextY = rectY + rectHeight - Math.max(4, rectHeight * 0.1, unitFontSize / 2 + 1);

    ctx.fillStyle = color;
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.rect(rectX, rectY, rectWidth, rectHeight);
    ctx.fill();
    ctx.stroke();

    if (unit.id === gameState.selectedUnitId) {
        ctx.strokeStyle = '#FFFF00';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(rectX - 1.5, rectY - 1.5, rectWidth + 3, rectHeight + 3);
    }
    if (shouldRenderUnitText && unit.name) {
        ctx.fillStyle = '#000000';
        ctx.font = `${unitFontSize}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const displayName = unit.name
            .replace(/\bRifle\b/g, 'Rfl')
            .replace(/\bSeparate\b/g, 'Sep')
            .replace(/\bMountain\b/g, 'Mtn')
            .replace(/\bMechanised\b/g, 'Mech')
            .replace(/\bCavalry\b/g, 'Cav')
            .replace(/\bSouthwestern\b/g, 'SW');
        ctx.fillText(displayName, x, rectY + Math.max(9, unitFontSize / 2 + 5), rectWidth - 4);
    }

    if (shouldRenderUnitText) {
        // Size marker sits on the top edge, on a small chip so the border does not cut through it.
        ctx.font = 'bold 8px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const markerWidth = ctx.measureText(sizeMarker).width;
        ctx.fillStyle = color;
        ctx.fillRect(x - markerWidth / 2 - 1.5, rectY - 3.5, markerWidth + 3, 7);
        ctx.fillStyle = '#000000';
        ctx.fillText(sizeMarker, x, rectY);
    }

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(symbolBoxX, symbolBoxY, symbolBoxWidth, symbolBoxHeight);

    ctx.beginPath();
    if (unit.type === UnitType.ARMOR) {
        const ovalWidth = Math.max(6, symbolBoxWidth * (smallZoom ? 0.34 : 0.24));
        const ovalHeight = Math.max(4, symbolBoxHeight * (smallZoom ? 0.36 : 0.28));
        ctx.ellipse(x, symbolBoxY + symbolBoxHeight / 2, ovalWidth, ovalHeight, 0, 0, Math.PI * 2);
        ctx.stroke();
    } else if (unit.type === UnitType.INFANTRY) {
        const insetY = symbolBoxHeight * 0.225; // X is 55% of the symbol box height
        const insetX = symbolBoxWidth / 4;
        ctx.moveTo(symbolBoxX + insetX, symbolBoxY + insetY);
        ctx.lineTo(symbolBoxX + symbolBoxWidth - insetX, symbolBoxY + symbolBoxHeight - insetY);
        ctx.moveTo(symbolBoxX + symbolBoxWidth - insetX, symbolBoxY + insetY);
        ctx.lineTo(symbolBoxX + insetX, symbolBoxY + symbolBoxHeight - insetY);
        ctx.stroke();
    } else if (unit.type === UnitType.HEADQUARTERS) {
        const poleX = x;
        const poleTop = symbolBoxY + 4;
        const poleBottom = symbolBoxY + symbolBoxHeight - 4;
        const poleLength = poleBottom - poleTop;
        const flagHalfWidth = Math.min(symbolBoxWidth * 0.24, 8);
        const flagHeight = Math.min(poleLength * 0.42, 10);
        const flagTopY = symbolBoxY + 5;
        const flagBottomY = flagTopY + flagHeight;
        const flagRightX = poleX + flagHalfWidth;

        ctx.beginPath();
        ctx.moveTo(poleX, poleTop);
        ctx.lineTo(poleX, poleBottom);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(poleX, flagTopY);
        ctx.lineTo(flagRightX, flagTopY + flagHeight / 2);
        ctx.lineTo(poleX, flagBottomY);
        ctx.closePath();
        ctx.stroke();
    }

    if (shouldRenderUnitText) {
        const intel = gameState.getUnitIntelView(unit.id, gameState.currentPlayer);
        const movementText = intel?.isOwnerUnit ? `M${unit.maxMovement}` : 'M?';
        const strengthText = `S${intel?.strengthLabel ?? '?'}`;
        ctx.fillStyle = '#000000';
        ctx.font = `bold ${unitFontSize}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${movementText} ${strengthText}`, x, bottomTextY, rectWidth - 3);
    }
}

/**
 * Draw all units. Units sharing a hex are fanned out towards their own rear
 * (Axis to the west, Soviet to the east) with the top counter drawn last,
 * plus a count badge on the opposite side.
 */
function drawUnits(): void {
    const stacks = new Map<string, Unit[]>();
    gameState.units.forEach((unit) => {
        const key = coordKey(unit.position);
        const stack = stacks.get(key);
        if (stack) stack.push(unit);
        else stacks.set(key, [unit]);
    });

    stacks.forEach((stack) => {
        if (stack.length === 1) {
            drawUnit(stack[0].id);
            return;
        }

        const top = getTopUnit(stack[0].position)!;
        const below = stack.filter(unit => unit.id !== top.id);
        const direction = top.owner === Player.AXIS ? -1 : 1;
        const step = Math.max(3, HEX_SIZE * 0.3);

        below.forEach((unit, index) => {
            const depth = below.length - index;
            drawUnit(unit.id, direction * depth * step, -depth * step * 0.5);
        });
        drawUnit(top.id);

        const pixel = gameToCanvas(top.position);
        const radius = Math.max(5, HEX_SIZE * 0.3);
        const badgeX = pixel.x - direction * HEX_SIZE * 0.6;
        const badgeY = pixel.y - HEX_SIZE * 0.6;
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(badgeX, badgeY, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#111111';
        ctx.font = `bold ${Math.round(radius * 1.4)}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(stack.length), badgeX, badgeY + 0.5);
    });
}

/**
 * Draw only the outline of a hex (no fill)
 */
function drawHexOutline(coord: AxialCoord, strokeColor: string = '#FFFF00', strokeWidth: number = 3): void {
    const pixel = gameToCanvas(coord);
    const x = pixel.x;
    const y = pixel.y;

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeWidth;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i;
        const hx = x + HEX_SIZE * Math.cos(angle);
        const hy = y + HEX_SIZE * Math.sin(angle);
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.stroke();
}

function drawSelectedHex(): void {
    if (!gameState.selectedHex) return;
    const coord = gameState.selectedHex;
    const key = `${coord.q},${coord.r}`;
    const hex = hexMap.get(key);
    if (!hex) {
        drawHexOutline(coord, '#FFCC00', 2);
        return;
    }

    // Draw a translucent fill overlay, then a bright outline
    drawHex(coord, 'rgba(255, 255, 0, 0.08)', '#FFCC00', 2);
    drawHexOutline(coord, '#FFCC00', 3);
}

function drawNorthArrow(): void {
    const x = 36;
    const y = 36;

    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - 20, y - 20, 40, 40, 8);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#0d3b66';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y - 10);
    ctx.lineTo(x, y + 10);
    ctx.moveTo(x, y - 10);
    ctx.lineTo(x - 4, y - 4);
    ctx.moveTo(x, y - 10);
    ctx.lineTo(x + 4, y - 4);
    ctx.stroke();

    ctx.fillStyle = '#0d3b66';
    ctx.font = 'bold 10px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', x, y + 18);
    ctx.restore();
}

function drawHeadquartersCoverage(): void {
    gameState.getSelectedHeadquartersCoverage().forEach(coord => {
        drawHex(coord, 'rgba(32, 174, 190, 0.28)', 'rgba(22, 126, 145, 0.7)', 1);
    });
}

/**
 * Highlight valid moves
 */
function drawValidMoves(): void {
    gameState.validMoves.forEach((coord) => {
        drawHex(coord, 'rgba(255, 255, 0, 0.3)', '#FFFF00', 2);
    });
}

/**
 * Main render loop
 */
function render(): void {
    ctx.fillStyle = '#0d0d0d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    drawMap();
    drawHeadquartersCoverage();
    drawOwnershipDots();
    drawRivers();
    drawFrontlines();
    drawValidMoves();
    drawUnits();
    drawSelectedHex();
    drawNorthArrow();
}

/**
 * Sidebar list of every counter in a hex (only shown for stacks); items are clickable.
 */
function stackListHtml(coord: AxialCoord, highlightId: string | undefined): string {
    const stack = gameState.getUnitsAtHex(coord);
    if (stack.length < 2) return '';
    const items = stack.map((unit) => {
        const intel = gameState.getUnitIntelView(unit.id, gameState.currentPlayer);
        const detail = `S${intel?.strengthLabel ?? '?'}`;
        const selectedClass = unit.id === highlightId ? ' selected' : '';
        return `<div class="stack-item${selectedClass}" data-unit-id="${unit.id}"><span>${intel?.name ?? unit.name ?? unit.type}</span><small>${unit.type} · ${detail}</small></div>`;
    }).join('');
    return `<div class="stack-list"><div class="stack-title">Units in hex (${stack.length})</div>${items}</div>`;
}

/**
 * Update UI panels
 */
function updateUI(): void {
    const currentPlayerSpan = document.getElementById('current-player')!;
    const turnCounterSpan = document.getElementById('turn-counter')!;
    const statusText = document.getElementById('status-text')!;
    const phaseIndicator = document.getElementById('phase-indicator')!;
    const phaseBadge = document.getElementById('phase-badge') as HTMLDivElement | null;
    const unitInfo = document.getElementById('unit-info')!;

    currentPlayerSpan.textContent = `Current Player: ${gameState.currentPlayer.toUpperCase()}`;
    turnCounterSpan.textContent = `Turn: ${gameState.turn}`;
    phaseIndicator.textContent = `Phase: ${gameState.phase.toUpperCase()}`;

    const endBtn = document.getElementById('end-turn-btn') as HTMLButtonElement | null;
    if (endBtn) {
        endBtn.textContent = gameState.phase === TurnPhase.MOVE ? 'End Phase' : 'End Turn';
    }

    if (phaseBadge) {
        phaseBadge.textContent = gameState.phase.toUpperCase();
        // Simple styling: green for MOVE, crimson for ATTACK
        if (gameState.phase === TurnPhase.MOVE) {
            phaseBadge.style.backgroundColor = '#2ecc71';
            phaseBadge.style.color = '#042a14';
        } else {
            phaseBadge.style.backgroundColor = '#ff6b6b';
            phaseBadge.style.color = '#330000';
        }
        phaseBadge.style.padding = '6px 10px';
        phaseBadge.style.display = 'inline-block';
        phaseBadge.style.borderRadius = '6px';
        phaseBadge.style.fontWeight = 'bold';
    }

    if (gameState.selectedUnitId) {
        const unit = gameState.units.get(gameState.selectedUnitId);
        if (unit) {
            const intel = gameState.getUnitIntelView(unit.id, gameState.currentPlayer);
            statusText.textContent = `${unit.name ?? unit.type} selected. Click a highlighted hex to move.`;
            unitInfo.innerHTML = `
                <div class="unit-stat">
                    <span>Unit:</span>
                    <strong>${intel?.name ?? unit.name ?? unit.type}</strong>
                </div>
                <div class="unit-stat">
                    <span>Type:</span>
                    <strong>${intel?.type ?? unit.type}</strong>
                </div>
                <div class="unit-stat">
                    <span>Strength:</span>
                    <strong>${intel?.strengthLabel ?? 'Unknown'}</strong>
                </div>
                <div class="unit-stat">
                    <span>Readiness:</span>
                    <strong>${intel?.readinessLabel ?? 'Unknown'}</strong>
                </div>
                <div class="unit-stat">
                    <span>Command-Control:</span>
                    <strong>${intel?.commandControlLabel ?? 'Unknown'}</strong>
                </div>
                <div class="unit-stat">
                    <span>Quality:</span>
                    <strong>${intel?.qualityLabel ?? 'Unknown'}</strong>
                </div>
                <div class="unit-stat">
                    <span>Intel:</span>
                    <strong>${intel?.intelAgeLabel ?? 'unknown'}</strong>
                </div>
                <div class="unit-stat">
                    <span>HQ:</span>
                    <strong>${intel?.command.commandHqName ?? 'None'}</strong>
                </div>
                <div class="unit-stat">
                    <span>Symbol:</span>
                    <strong>${intel?.command.hqSymbol ?? 'n/a'}</strong>
                </div>
                <div class="unit-stat">
                    <span>Command:</span>
                    <strong>${intel?.command.commandStateLabel ?? 'Unknown'}</strong>
                </div>
                <div class="unit-stat">
                    <span>HQ Supply:</span>
                    <strong>${intel?.command.hqSupplyText ?? 'n/a'}</strong>
                </div>
                <div class="unit-stat">
                    <span>Unit Supply:</span>
                    <strong>${intel?.supplyText ?? 'Unknown'}</strong>
                </div>
                <div class="unit-stat">
                    <span>Movement:</span>
                    <strong>${intel?.movementText ?? `${unit.movement}/${unit.maxMovement}`}</strong>
                </div>
                ${stackListHtml(unit.position, unit.id)}
            `;
        }
    } else if (gameState.selectedHex) {
        const selectedUnit = getTopUnit(gameState.selectedHex);
        if (selectedUnit && selectedUnit.owner !== gameState.currentPlayer) {
            const intel = gameState.getUnitIntelView(selectedUnit.id, gameState.currentPlayer);
            statusText.textContent = `Enemy ${selectedUnit.name ?? selectedUnit.type} selected.`;
            unitInfo.innerHTML = `
                <div class="unit-stat">
                    <span>Unit:</span>
                    <strong>${intel?.name ?? selectedUnit.name ?? selectedUnit.type}</strong>
                </div>
                <div class="unit-stat">
                    <span>Type:</span>
                    <strong>${intel?.type ?? selectedUnit.type}</strong>
                </div>
                <div class="unit-stat">
                    <span>Owner:</span>
                    <strong>${intel?.owner ?? selectedUnit.owner}</strong>
                </div>
                <div class="unit-stat">
                    <span>Strength:</span>
                    <strong>${intel?.strengthLabel ?? 'Unknown'}</strong>
                </div>
                <div class="unit-stat">
                    <span>Readiness:</span>
                    <strong>${intel?.readinessLabel ?? 'Unknown'}</strong>
                </div>
                <div class="unit-stat">
                    <span>Command-Control:</span>
                    <strong>${intel?.commandControlLabel ?? 'Unknown'}</strong>
                </div>
                <div class="unit-stat">
                    <span>Quality:</span>
                    <strong>${intel?.qualityLabel ?? 'Unknown'}</strong>
                </div>
                <div class="unit-stat">
                    <span>Intel:</span>
                        <strong>${intel?.intelAgeLabel ?? 'unknown'}</strong>
                </div>
                <div class="unit-stat">
                    <span>HQ:</span>
                    <strong>${intel?.command.commandHqName ?? 'None'}</strong>
                </div>
                <div class="unit-stat">
                    <span>Symbol:</span>
                    <strong>${intel?.command.hqSymbol ?? 'n/a'}</strong>
                </div>
                <div class="unit-stat">
                    <span>Command:</span>
                    <strong>${intel?.command.commandStateLabel ?? 'Unknown'}</strong>
                </div>
                <div class="unit-stat">
                    <span>HQ Supply:</span>
                    <strong>${intel?.command.hqSupplyText ?? 'n/a'}</strong>
                </div>
                <div class="unit-stat">
                    <span>Unit Supply:</span>
                    <strong>${intel?.supplyText ?? 'Unknown'}</strong>
                </div>
                <div class="unit-stat">
                    <span>Movement:</span>
                    <strong>${intel?.movementText ?? 'Unknown'}</strong>
                </div>
                ${stackListHtml(selectedUnit.position, selectedUnit.id)}
            `;
            return;
        }
        const coord = gameState.selectedHex;
        const key = `${coord.q},${coord.r}`;
        const hex = hexMap.get(key);
        if (hex) {
            statusText.textContent = `Hex selected: ${hex.terrainName}`;
            unitInfo.innerHTML = `
                <div class="unit-stat">
                    <span>Coords:</span>
                    <strong>${coord.q}, ${coord.r}</strong>
                </div>
                <div class="unit-stat">
                    <span>Terrain:</span>
                    <strong>${hex.terrainName}</strong>
                </div>
                <div class="unit-stat">
                    <span>Movement Cost:</span>
                    <strong>${hex.movementCost}</strong>
                </div>
                ${hex.name ? `<div class="unit-stat"><span>Name:</span><strong>${hex.name}</strong></div>` : ''}
            `;
        } else {
            statusText.textContent = 'Hex selected (off-map)';
            unitInfo.innerHTML = `
                <div class="unit-stat">
                    <span>Coords:</span>
                    <strong>${coord.q}, ${coord.r}</strong>
                </div>
            `;
        }
    } else {
        statusText.textContent = 'Stick a unit to begin.';
        unitInfo.innerHTML = '<p>None selected</p>';
    }
    if (gameState.phase === TurnPhase.ATTACK && typeof gameState.getUniqueAttackTargetsCount === 'function') {
        globalBus.emit({ type: 'info', text: `Enemies targeted: ${gameState.getUniqueAttackTargetsCount()}`, data: { appendHistory: false } });
    }
    updateDebugPanel();
}

/**
 * Canvas click handler
 */
canvas.addEventListener('pointerdown', (event) => {
    isDragging = true;
    dragStartX = event.clientX;
    dragStartY = event.clientY;
    suppressNextClick = false;
    dragTotalDistance = 0;
    canvas.style.cursor = 'grabbing';
    canvas.setPointerCapture(event.pointerId);
});

canvas.addEventListener('pointermove', (event) => {
    if (!isDragging) return;

    const dx = event.clientX - dragStartX;
    const dy = event.clientY - dragStartY;
    // update accumulated drag distance and only suppress the next click
    // if movement exceeded a small threshold (prevents tiny jitters from cancelling clicks)
    dragTotalDistance += Math.hypot(dx, dy);
    dragStartX = event.clientX;
    dragStartY = event.clientY;

    panMap(dx, dy);
    const CLICK_SUPPRESS_THRESHOLD = 6; // pixels
    suppressNextClick = dragTotalDistance > CLICK_SUPPRESS_THRESHOLD;
    render();
});

canvas.addEventListener('pointerup', (event) => {
    isDragging = false;
    canvas.style.cursor = 'grab';
    canvas.releasePointerCapture(event.pointerId);
});

canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const zoomFactor = event.deltaY < 0 ? 1.12 : 0.88;
    zoomBy(zoomFactor, x, y);
}, { passive: false });

canvas.addEventListener('pointerleave', () => {
    isDragging = false;
    canvas.style.cursor = 'grab';
});

canvas.addEventListener('click', (event) => {
    if (suppressNextClick) {
        suppressNextClick = false;
        return;
    }

    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    const coord = canvasToGame(x, y);
    // Debug: show click coordinates and current phase so we can trace why logging/attacks
    globalBus.emit({ type: 'info', text: `Click ${coord.q},${coord.r} phase=${gameState.phase}`, data: { appendHistory: false } });
    lastClick = { q: coord.q, r: coord.r };
    updateDebugPanel();

    // Moving onto a hex that already holds friendly units must win over re-selecting them.
    if (gameState.selectedUnitId && gameState.phase === TurnPhase.MOVE) {
        const mover = gameState.units.get(gameState.selectedUnitId);
        const isOwnHex = mover && mover.position.q === coord.q && mover.position.r === coord.r;
        const isValidMove = gameState.validMoves.some(m => m.q === coord.q && m.r === coord.r);
        if (mover && !isOwnHex && isValidMove) {
            if (gameState.moveUnit(coord)) stackTop.set(coordKey(coord), mover.id);
            render();
            updateUI();
            return;
        }
    }

    // Check if clicking on a unit (the top counter of a stack)
    const unit = getTopUnit(coord);
    if (unit) {
        gameState.markUnitObserved(unit.id);
        // If we're in ATTACK phase and an own unit is selected, and the clicked unit is an enemy,
        // treat this as an attack attempt (if adjacent). Otherwise, default to selection behavior.
        if (gameState.phase === TurnPhase.ATTACK && gameState.selectedUnitId && unit.owner !== gameState.currentPlayer) {
            const attacker = gameState.units.get(gameState.selectedUnitId);
            if (attacker) {
                const adjacent = [
                    { q: attacker.position.q + 1, r: attacker.position.r },
                    { q: attacker.position.q - 1, r: attacker.position.r },
                    { q: attacker.position.q, r: attacker.position.r + 1 },
                    { q: attacker.position.q, r: attacker.position.r - 1 },
                    { q: attacker.position.q + 1, r: attacker.position.r - 1 },
                    { q: attacker.position.q - 1, r: attacker.position.r + 1 },
                ];
                const isAdjacent = adjacent.some(c => c.q === coord.q && c.r === coord.r);
                globalBus.emit({ type: 'info', text: `Enemy at click: ${unit.id} owner=${unit.owner} adjacent=${isAdjacent}`, data: { unitId: unit.id, owner: unit.owner, adjacent: isAdjacent } });
                if (isAdjacent) {
                    const ok = gameState.recordAttack(attacker.id, unit.id);
                    if (ok) {
                        globalBus.emit({ type: 'attack', text: `Attacker ${attacker.id} -> target ${unit.id}`, data: { attackerId: attacker.id, targetId: unit.id } });
                        gameState.selectedUnitId = null;
                    } else {
                        const alreadyUsed = gameState.attacks.has(attacker.id);
                        globalBus.emit({ type: 'error', text: `1 - Attack failed: attacker=${attacker.id} owner=${attacker.owner}, target=${unit.id} owner=${unit.owner}, currentPlayer=${gameState.currentPlayer}, alreadyUsed=${alreadyUsed}`, data: { attackerId: attacker.id, targetId: unit.id, alreadyUsed } });
                    }
                    render();
                    updateUI();
                    updateDebugPanel();
                    // we've handled the click as an attack
                    // return early to avoid also selecting the hex below
                    return;
                }
            }
        }
        // Clicking the hex that is already selected cycles through its stack.
        const selectedUnitHere = gameState.selectedUnitId ? gameState.units.get(gameState.selectedUnitId) : undefined;
        const alreadySelectedHere = (selectedUnitHere && selectedUnitHere.position.q === coord.q && selectedUnitHere.position.r === coord.r)
            || (gameState.selectedHex && gameState.selectedHex.q === coord.q && gameState.selectedHex.r === coord.r);
        const picked = alreadySelectedHere
            ? getNextInStack(coord, selectedUnitHere?.id ?? unit.id) ?? unit
            : unit;
        stackTop.set(coordKey(coord), picked.id);
        if (picked.owner === gameState.currentPlayer) {
            gameState.selectUnit(picked.id);
        } else {
            gameState.selectHex(coord);
        }
    } else if (gameState.selectedUnitId) {
        // ATTACK phase: if an attacker is selected and user clicks an adjacent enemy unit,
        // register the attack (one attack per attacker). Otherwise behave like movement.
        if (gameState.phase === TurnPhase.ATTACK) {
            const attacker = gameState.units.get(gameState.selectedUnitId);
            if (attacker) {
                // Check for adjacent enemy unit at clicked coord
                const enemy = gameState.getUnitAt(coord);
                if (enemy && enemy.owner !== gameState.currentPlayer) {
                    gameState.markUnitObserved(enemy.id);
                    const adjacentCoords = [
                        { q: attacker.position.q + 1, r: attacker.position.r },
                        { q: attacker.position.q - 1, r: attacker.position.r },
                        { q: attacker.position.q, r: attacker.position.r + 1 },
                        { q: attacker.position.q, r: attacker.position.r - 1 },
                        { q: attacker.position.q + 1, r: attacker.position.r - 1 },
                        { q: attacker.position.q - 1, r: attacker.position.r + 1 },
                    ];
                    const isAdjacent = adjacentCoords.some(c => c.q === coord.q && c.r === coord.r);
                    // Debug: report whether enemy exists and adjacency before recording attack
                    globalBus.emit({ type: 'info', text: `Enemy at click: ${enemy ? enemy.id : 'none'} owner=${enemy ? enemy.owner : 'n/a'} adjacent=${isAdjacent}`, data: { adjacent: isAdjacent } });
                    if (isAdjacent) {
                        // recordAttack enforces one attack per attacker
                        const ok = gameState.recordAttack(attacker.id, enemy.id);
                        if (ok) {
                            //globalBus.emit({ type: 'attack', text: `Attacker ${attacker.id} -> target ${enemy.id}`, data: { attackerId: attacker.id, targetId: enemy.id } });
                            // deselect attacker to encourage selecting next attacker
                            gameState.selectedUnitId = null;
                        } else {
                            // Provide detailed failure info to debug why recordAttack returned false
                            const attackerOwner = attacker.owner;
                            const targetOwner = enemy.owner;
                            const alreadyUsed = gameState.attacks.has(attacker.id);
                            globalBus.emit({ type: 'error', text: `2 - Attack failed: attacker=${attacker.id} owner=${attackerOwner}, target=${enemy.id} owner=${targetOwner}, currentPlayer=${gameState.currentPlayer}, alreadyUsed=${alreadyUsed}`, data: { attackerId: attacker.id, targetId: enemy.id, alreadyUsed } });
                        }
                        render();
                        updateUI();
                        updateDebugPanel();
                    } else {
                        gameState.selectHex(coord);
                    }
                } else {
                    gameState.selectHex(coord);
                }
            }
        } else {
            // Movement-phase behavior: move if valid, otherwise select hex
            const isValidMove = gameState.validMoves.some(m => m.q === coord.q && m.r === coord.r);
            if (isValidMove) {
                gameState.moveUnit(coord);
            } else {
                gameState.selectHex(coord);
            }
        }
    } else if (!unit) {
        // Empty hex clicked: select hex for info
        gameState.selectHex(coord);
    }

    render();
    updateUI();
});

/**
 * End turn button
 */
document.getElementById('end-turn-btn')!.addEventListener('click', () => {
    gameState.advancePhase();
    render();
    updateUI();
});

/**
 * Sidebar: pick a counter from the stack list of the selected hex.
 */
document.getElementById('unit-info')!.addEventListener('click', (event) => {
    const item = (event.target as HTMLElement).closest('[data-unit-id]') as HTMLElement | null;
    if (!item) return;
    const unit = gameState.units.get(item.dataset.unitId ?? '');
    if (!unit) return;

    stackTop.set(coordKey(unit.position), unit.id);
    if (unit.owner === gameState.currentPlayer) {
        gameState.selectUnit(unit.id);
    } else {
        gameState.selectHex(unit.position);
    }
    render();
    updateUI();
});

document.getElementById('zoom-in-btn')!.addEventListener('click', () => {
    zoomBy(1.15, canvas.width / 2, canvas.height / 2);
});

document.getElementById('zoom-out-btn')!.addEventListener('click', () => {
    zoomBy(0.85, canvas.width / 2, canvas.height / 2);
});

/**
 * Reset game button
 */
document.getElementById('reset-btn')!.addEventListener('click', () => {
    hexMap = generateMap(canvas.width, canvas.height);
    applyBorderData(hexMap, currentBorderData);
    riverSideMap = applyRiverData(hexMap, currentRiverData);
    gameState = new GameState(hexMap, agcSetupData as GameSetupData, riverSideMap);
    render();
    updateUI();
});

const setupChoiceDialog = document.getElementById('setup-choice-dialog') as HTMLDialogElement;

document.getElementById('load-setup-btn')!.addEventListener('click', () => {
    setupChoiceDialog.showModal();
});

document.getElementById('load-agc-setup-btn')!.addEventListener('click', () => {
    setupChoiceDialog.close();
    loadSetupData(agcSetupData as GameSetupData);
});

document.getElementById('load-default-setup-btn')!.addEventListener('click', () => {
    setupChoiceDialog.close();
    loadSetupData(defaultSetupData as GameSetupData);
});

document.getElementById('close-setup-choice-btn')!.addEventListener('click', () => {
    setupChoiceDialog.close();
});

document.getElementById('load-border-btn')!.addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        await loadBorderFromFile(file);
    };
    input.click();
});

window.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') {
        event.preventDefault();
        panMap(-PAN_STEP, 0);
        render();
    } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        panMap(PAN_STEP, 0);
        render();
    } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        panMap(0, -PAN_STEP);
        render();
    } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        panMap(0, PAN_STEP);
        render();
    }
});

// Initial render
render();
updateUI();

/**
 * Populate the map key in the sidebar showing color, name and movement cost
 */
function renderMapKey(): void {
    const keyDiv = document.getElementById('map-key')!;
    keyDiv.innerHTML = '';

    // Iterate over TerrainType enum members
    const terrains = Object.values(TerrainType) as TerrainType[];
    terrains.forEach((t) => {
        const color = getTerrainColor(t);
        const name = getTerrainDisplayName(t);
        const cost = getTerrainMovementCost(t);

        const row = document.createElement('div');
        row.className = 'map-key-row';
        row.innerHTML = `
            <span class="map-key-swatch" style="background:${color}"></span>
            <span class="map-key-name">${name}</span>
            <span class="map-key-cost">Cost: ${cost}</span>
        `;
        keyDiv.appendChild(row);
    });
}

document.getElementById('clear-log-btn')!.addEventListener('click', async () => {
    await clearLogHistory();
    pageLog('Log cleared', false);
});

const debugToggleBtn = document.getElementById('debug-toggle-btn')!;
const debugSection = debugToggleBtn.closest('.debug-section')!;
debugToggleBtn.addEventListener('click', () => {
    const expanded = debugSection.classList.toggle('expanded');
    debugToggleBtn.textContent = expanded ? '▲ Hide' : '▼ Show';
});

renderMapKey();
