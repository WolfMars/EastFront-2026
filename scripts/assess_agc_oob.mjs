import { readFileSync, writeFileSync } from 'node:fs';

const setupPath = new URL('../src/data/agc-barbarossa-setup.json', import.meta.url);
const reportPath = new URL('../docs/OOB_UNIT_ASSESSMENTS_1941.md', import.meta.url);
const setup = JSON.parse(readFileSync(setupPath, 'utf8'));

const sovietMechanizedProfiles = {
    'XII Mechanised Corps': { tanks: 749, readiness: [70, 55, 65], strength: 42 },
    'III Mechanised Corps': { tanks: 651, readiness: [70, 55, 60], strength: 44 },
    'XI Mechanised Corps': { tanks: 414, readiness: [65, 50, 60], strength: 40 },
    'VI Mechanised Corps': { tanks: 1131, readiness: [75, 65, 70], strength: 45 },
    'XIII Mechanised Corps': { tanks: 282, readiness: [60, 45, 55], strength: 37 },
    'XIV Mechanised Corps': { tanks: 520, readiness: [65, 50, 60], strength: 41 },
    'XVII Mechanised Corps': { tanks: 36, readiness: [45, 35, 40], strength: 28 },
    'XX Mechanised Corps': { tanks: 94, readiness: [50, 40, 45], strength: 30 },
    'IX Mechanised Corps': { tanks: 316, readiness: [60, 45, 55], strength: 37 },
    'XXII Mechanised Corps': { tanks: 712, readiness: [70, 55, 60], strength: 43 },
    'IV Mechanised Corps': { tanks: 892, readiness: [75, 65, 70], strength: 45 },
    'XV Mechanised Corps': { tanks: 749, readiness: [70, 55, 60], strength: 42 },
    'XVI Mechanised Corps (12th Army)': { readiness: [60, 45, 55], strength: 36 },
    'VIII Mechanised Corps': { tanks: 858, readiness: [75, 60, 65], strength: 44 },
    'XIX Mechanised Corps': { tanks: 280, readiness: [60, 45, 55], strength: 36 },
    'XXIV Mechanised Corps': { tanks: 222, readiness: [55, 40, 50], strength: 34 },
    'II Mechanised Corps': { readiness: [60, 45, 55], strength: 38 },
    'XVIII Mechanised Corps': { readiness: [55, 40, 50], strength: 34 },
};

const fullyFormedSovietMechanizedCorps = new Set(['IV Mechanised Corps', 'VI Mechanised Corps']);
const incompleteSovietMechanizedCorps = new Set(['XVII Mechanised Corps', 'XX Mechanised Corps']);

const sovietMechanizedCompositions = {
    'XII Mechanised Corps': 'the 23rd and 28th Tank Divisions and 202nd Mechanized Division',
    'III Mechanised Corps': 'the 2nd and 5th Tank Divisions and 84th Mechanized Division',
    'XI Mechanised Corps': 'the 29th and 33rd Tank Divisions and 204th Mechanized Division',
    'VI Mechanised Corps': 'the 4th and 7th Tank Divisions and 29th Mechanized Division',
    'XIII Mechanised Corps': 'the 25th and 31st Tank Divisions and 208th Mechanized Division',
    'XIV Mechanised Corps': 'the 22nd and 30th Tank Divisions and 205th Mechanized Division',
    'XVII Mechanised Corps': 'the 27th and 36th Tank Divisions and 209th Mechanized Division',
    'XX Mechanised Corps': 'the 26th and 38th Tank Divisions and 210th Mechanized Division',
    'IX Mechanised Corps': 'the 20th and 35th Tank Divisions and 131st Mechanized Division',
    'XXII Mechanised Corps': 'the 19th and 41st Tank Divisions and 215th Mechanized Division',
    'IV Mechanised Corps': 'the 8th and 32nd Tank Divisions and 81st Mechanized Division',
    'XV Mechanised Corps': 'the 10th and 37th Tank Divisions and 212th Mechanized Division',
    'XVI Mechanised Corps (12th Army)': 'the 15th and 39th Tank Divisions and 240th Mechanized Division',
    'VIII Mechanised Corps': 'the 12th and 34th Tank Divisions and 7th Mechanized Division',
    'XIX Mechanised Corps': 'the 40th and 43rd Tank Divisions and 213th Mechanized Division',
    'XXIV Mechanised Corps': 'the 45th and 49th Tank Divisions and 216th Mechanized Division',
    'II Mechanised Corps': 'the 11th and 16th Tank Divisions and 15th Mechanized Division',
    'XVIII Mechanised Corps': 'the 44th and 47th Tank Divisions and 218th Mechanized Division',
};

const sovietRifleCorpsCompositions = {
    'X Rifle Corps': 'the 10th, 48th, and 90th Rifle Divisions',
    'XI Rifle Corps': 'the 11th and 125th Rifle Divisions',
    'XVI Rifle Corps': 'the 5th, 33rd, and 188th Rifle Divisions',
    'XXIX Rifle Corps': 'the 179th and 184th Rifle Divisions',
    'IV Rifle Corps': 'the 27th, 56th, and 85th Rifle Divisions',
    'XXVIII Rifle Corps': 'the 6th, 42nd, 49th, and 75th Rifle Divisions',
    'I Rifle Corps': 'the 2nd and 8th Rifle Divisions',
    'V Rifle Corps': 'the 13th, 86th, and 113th Rifle Divisions',
    'XV Rifle Corps': 'the 45th and 62nd Rifle Divisions',
    'XXVII Rifle Corps': 'the 87th, 124th, and 135th Rifle Divisions',
    'VI Rifle Corps': 'the 41st, 97th, and 159th Rifle Divisions',
    'XXXVII Rifle Corps': 'the 80th, 139th, and 141st Rifle Divisions',
    'XIII Rifle Corps (12th Army)': 'the 44th, 58th, and 192nd Mountain Rifle Divisions',
    'XVII Rifle Corps (12th Army)': 'the 60th and 96th Mountain Rifle Divisions and 164th Rifle Division',
    'VIII Rifle Corps': 'the 99th and 173rd Rifle Divisions and 72nd Mountain Rifle Division',
    'XIV Rifle Corps (9th Army)': 'the 25th and 51st Rifle Divisions',
    'XXXV Rifle Corps': 'the 95th and 176th Rifle Divisions',
};

const axisMotorizedProfiles = {
    'XXXIX Mot Corps': { motorization: 0.9, movement: 6, readiness: [90, 80, 90], composition: 'the 7th and 20th Panzer Divisions and the 14th and 20th Motorized Infantry Divisions' },
    'LVII Mot Corps': { motorization: 0.9, movement: 6, readiness: [90, 80, 90], composition: 'the 12th and 19th Panzer Divisions and the 18th Motorized Infantry Division' },
    'XXIV Mot Corps': { motorization: 0.9, movement: 6, readiness: [90, 80, 90], composition: 'the 3rd and 4th Panzer Divisions, 10th Motorized Infantry Division, and 1st Cavalry Division' },
    'XLVI Mot Corps': { motorization: 0.8, movement: 5, readiness: [88, 78, 88], composition: 'the 10th Panzer Division, SS Das Reich Division, and motorized Infantry Regiment Grossdeutschland' },
    'XLVII Mot Corps': { motorization: 0.9, movement: 6, readiness: [90, 80, 90], composition: 'the 17th and 18th Panzer Divisions and the 29th Motorized Infantry Division' },
    'XLI Mot Corps': { motorization: 0.8, movement: 5, readiness: [88, 78, 88], composition: 'the 1st and 6th Panzer Divisions, 36th Motorized Infantry Division, and 269th Infantry Division' },
    'LVI Mot Corps': { motorization: 0.8, movement: 5, readiness: [88, 78, 88], composition: 'the 8th Panzer Division, 3rd Motorized Infantry Division, and 290th Infantry Division' },
    'III Mot Corps': { motorization: 0.8, movement: 5, readiness: [88, 78, 88], composition: 'the 13th and 14th Panzer Divisions, 44th Infantry Division, and motorized Leibstandarte SS Adolf Hitler' },
    'XIV Mot Corps': { motorization: 0.9, movement: 6, readiness: [90, 80, 90], composition: 'the 9th and 16th Panzer Divisions and the 16th and 25th Motorized Infantry Divisions' },
    'XLVIII Mot Corps': { motorization: 0.7, movement: 4, readiness: [86, 75, 85], composition: 'the 11th Panzer Division and the 57th and 75th Infantry Divisions' },
};

const axisFootCorpsCompositions = {
    'V Corps': 'the 5th and 35th Infantry Divisions',
    'VI Corps': 'the 6th and 26th Infantry Divisions',
    'VIII Corps': 'the 8th and 28th Infantry Divisions',
    'XX Corps': 'the 162nd and 256th Infantry Divisions',
    'VII Corps': 'the 7th, 23rd, 258th, and 268th Infantry Divisions',
    'IX Corps': 'the 137th, 263rd, and 292nd Infantry Divisions',
    'XIII Corps': 'the 17th and 78th Infantry Divisions',
    'XLIII Corps': 'the 131st, 134th, and 252nd Infantry Divisions',
    'XII Corps': 'the 31st, 34th, and 45th Infantry Divisions',
    'I Corps': 'the 1st, 11th, and 21st Infantry Divisions',
    'XXVI Corps': 'the 61st, 217th, and 291st Infantry Divisions',
    'XXXVIII Corps': 'the 58th and 254th Infantry Divisions',
    'II Corps': 'the 12th, 32nd, and 121st Infantry Divisions',
    'X Corps': 'the 30th and 126th Infantry Divisions',
    'XXVIII Corps': 'the 122nd and 123rd Infantry Divisions',
    'XVII Corps': 'the 56th and 62nd Infantry Divisions',
    'XXIX Corps': 'the 111th and 299th Infantry Divisions',
    'LV Corps': 'the 168th Infantry Division and 213th Security Division',
    'IV Corps': 'the 24th, 71st, 262nd, 295th, and 296th Infantry Divisions',
    'LII Corps': 'the 101st Light Division, 257th Infantry Division, and 444th Security Division',
    'XLIX Mtn Corps': 'the 1st Mountain, 68th Infantry, and 257th Infantry Divisions',
    'XI Corps': 'the 76th and 239th Infantry Divisions',
    'XXX Corps': 'the 198th Infantry Division',
};

const sovietFrontHQs = new Set([
    'Northwestern Front HQ',
    'Western Front HQ',
    'Southwestern Front HQ',
]);

const organizationParents = {
    'axis:AGC HQ': 'Army Group Centre',
    'axis:AGN HQ': 'Army Group North',
    'axis:AGS HQ': 'Army Group South',
    'axis:3rd Ro Army HQ': 'Romanian Army Group Antonescu',
    'axis:4th Ro Army HQ': 'Romanian Army Group Antonescu',
    'axis:9th Army HQ': 'Army Group Centre',
    'axis:4th Army HQ': 'Army Group Centre',
    'axis:3rd PzGrp HQ': 'Army Group Centre',
    'axis:2nd PzGrp HQ': 'Army Group Centre',
    'axis:18th Army HQ': 'Army Group North',
    'axis:16th Army HQ': 'Army Group North',
    'axis:4th PzGrp HQ': 'Army Group North',
    'axis:6th Army HQ': 'Army Group South',
    'axis:17th Army HQ': 'Army Group South',
    'axis:1st PzGrp HQ': 'Army Group South',
    'axis:11th Army HQ': 'Army Group South / Romanian sector',
    'soviet:Leningrad MD HQ': 'Leningrad Military District',
    'soviet:7th Army HQ': 'Leningrad Military District',
    'soviet:14th Army HQ': 'Leningrad Military District',
    'soviet:23rd Army HQ': 'Leningrad Military District',
    'soviet:Northwestern Front HQ': 'Northwestern Front',
    'soviet:8th Army HQ': 'Northwestern Front',
    'soviet:11th Army HQ': 'Northwestern Front',
    'soviet:27th Army HQ': 'Northwestern Front',
    'soviet:Western Front HQ': 'Western Front',
    'soviet:3rd Army HQ': 'Western Front',
    'soviet:4th Army HQ': 'Western Front',
    'soviet:10th Army HQ': 'Western Front',
    'soviet:Southwestern Front HQ': 'Southwestern Front',
    'soviet:5th Army HQ': 'Southwestern Front',
    'soviet:6th Army HQ': 'Southwestern Front',
    'soviet:12th Army HQ': 'Southwestern Front',
    'soviet:26th Army HQ': 'Southwestern Front',
    'soviet:Odessa MD HQ': 'Odessa Military District',
    'soviet:9th Separate Army HQ': 'Odessa Military District',
};

const axisGroupHQs = {
    centre: new Set(['AGC HQ', '9th Army HQ', '4th Army HQ', '3rd PzGrp HQ', '2nd PzGrp HQ']),
    north: new Set(['AGN HQ', '18th Army HQ', '16th Army HQ', '4th PzGrp HQ']),
    south: new Set(['AGS HQ', '6th Army HQ', '17th Army HQ', '1st PzGrp HQ', '11th Army HQ', '3rd Ro Army HQ', '4th Ro Army HQ']),
};

function isRomanian(unit) {
    return /Romanian|\bRo\b/.test(unit.name ?? '');
}

function isMounted(unit) {
    return /cavalry/i.test(unit.name ?? '');
}

function getAxisGroup(unit) {
    if (isRomanian(unit)) return 'south';
    const hqName = unit.type === 'headquarters' ? unit.name : unit.commandHqName;
    return Object.entries(axisGroupHQs).find(([, names]) => names.has(hqName))?.[0] ?? 'south';
}

function getOrganization(unit) {
    if (unit.commandHqName) return unit.commandHqName;
    return organizationParents[`${unit.owner}:${unit.name}`] ?? 'Independent command';
}

function getProfile(unit) {
    const name = unit.name ?? '';
    const organization = getOrganization(unit);
    let motorization;
    let readiness;
    let strength = unit.strength;
    let confidence = 'Low to medium';
    let role;
    let tankCount;
    let composition;
    let movementOverride;

    if (unit.type === 'headquarters') {
        if (isRomanian(unit)) {
            motorization = 0.4;
            readiness = [65, 55, 65];
        } else if (unit.owner === 'axis') {
            motorization = /PzGrp/.test(name) ? 0.9 : 0.8;
            readiness = [85, 80, 85];
        } else {
            motorization = sovietFrontHQs.has(name) ? 0.6 : 0.5;
            readiness = [70, 60, 65];
        }
        role = 'command headquarters';
        confidence = 'Low';
    } else if (unit.owner === 'axis' && isRomanian(unit)) {
        if (isMounted(unit)) {
            motorization = 0.4;
            readiness = [65, 50, 60];
            role = 'mounted cavalry corps';
        } else if (/Mountain/i.test(name)) {
            motorization = 0.2;
            readiness = [60, 45, 55];
            role = 'mountain corps';
        } else {
            motorization = 0.2;
            readiness = [60, 45, 55];
            role = 'Romanian infantry corps';
        }
        confidence = 'Low';
    } else if (unit.owner === 'axis' && axisMotorizedProfiles[name]) {
        const profile = axisMotorizedProfiles[name];
        motorization = profile.motorization;
        readiness = profile.readiness;
        composition = profile.composition;
        movementOverride = profile.movement;
        role = 'German motorized corps';
        confidence = 'Medium';
    } else if (unit.owner === 'axis' && /Mot Corps/.test(name)) {
        throw new Error(`Missing composition assessment for ${name}`);
    } else if (unit.owner === 'axis') {
        motorization = 0.2;
        readiness = [85, 75, 85];
        composition = axisFootCorpsCompositions[name];
        role = 'German foot infantry corps';
        confidence = 'Medium';
    } else if (sovietMechanizedProfiles[name]) {
        const profile = sovietMechanizedProfiles[name];
        motorization = fullyFormedSovietMechanizedCorps.has(name) ? 0.7 : 0.6;
        readiness = profile.readiness;
        strength = profile.strength;
        tankCount = profile.tanks;
        composition = sovietMechanizedCompositions[name];
        if (!composition) throw new Error(`Missing Soviet mechanized composition for ${name}`);
        role = 'Soviet mechanized corps';
        confidence = profile.tanks === undefined ? 'Low' : 'Medium';
    } else if (isMounted(unit)) {
        motorization = 0.3;
        readiness = [65, 45, 60];
        role = 'Soviet mounted cavalry corps';
        confidence = 'Low to medium';
    } else if (/Anti-Tank/i.test(name)) {
        motorization = 0.3;
        readiness = [65, 55, 60];
        role = 'anti-tank brigade';
        confidence = 'Low to medium';
    } else {
        motorization = 0.2;
        readiness = [65, 50, 60];
        composition = sovietRifleCorpsCompositions[name];
        if (!composition) throw new Error(`Missing Soviet rifle corps composition for ${name}`);
        role = 'Soviet rifle corps';
        confidence = 'Low to medium';
    }

    const oldMovement = movementOverride ?? (unit.type === 'headquarters'
        ? 2
        : isMounted(unit)
            ? 5
            : unit.type === 'infantry'
                ? (motorization <= 0.2 ? 2 : 3)
                : /mechanis|motorized rifle/i.test(name)
                    ? (motorization <= 0.6 ? 4 : 5)
                    : (motorization <= 0.8 ? 5 : 6));
    const movement = oldMovement * 4 + 2;
    const aggregateReadiness = Math.round(readiness.reduce((sum, component) => sum + component, 0) / 3);

    return { organization, motorization, readiness, aggregateReadiness, strength, movement, confidence, role, tankCount, composition };
}

function getSources(unit, profile) {
    if (unit.owner === 'soviet') {
        const refs = ['S4', 'S5', 'S7', 'S8'];
        if (profile.role.includes('mechanized')) refs.push('S6', 'S12', 'S13');
        return refs;
    }
    if (isRomanian(unit)) return ['S3', 'S7', 'S8'];
    const group = getAxisGroup(unit);
    const sources = [group === 'centre' ? 'S1' : group === 'north' ? 'S2' : 'S3', 'S7', 'S8', 'S9'];
    if (profile.role === 'German motorized corps') sources.push('S10');
    if (profile.role === 'German foot infantry corps') sources.push('S11');
    return sources;
}

function describeAssessment(unit, profile) {
    const [preparedness, resources, cohesion] = profile.readiness;
    const valueSummary = `Motorization ${profile.motorization.toFixed(1)}, Readiness ${profile.aggregateReadiness} (${preparedness}/${resources}/${cohesion}), Combat Value ${profile.strength}, and Movement ${profile.movement} MP`;

    if (unit.type === 'headquarters') {
        return `${unit.name} is the ${profile.role} for ${profile.organization}, assessed at ${valueSummary} from its command role and national transport base.`;
    }
    if (isRomanian(unit)) {
        return `${unit.name} is a ${profile.role} under ${profile.organization}, assessed at ${valueSummary} to reflect a less motorized and less well-equipped partner force.`;
    }
    if (profile.role === 'German motorized corps') {
        return `${unit.name} under ${profile.organization} contains ${profile.composition}; this mixed division structure supports ${valueSummary}.`;
    }
    if (profile.role === 'German foot infantry corps') {
        return `${unit.name} under ${profile.organization} contains ${profile.composition ?? 'standard infantry divisions'}; motorized reconnaissance and communications elements coexist with horse-dependent divisional logistics, supporting ${valueSummary}.`;
    }
    if (profile.role === 'Soviet mechanized corps') {
        const tankEvidence = profile.tankCount === undefined
            ? `no reliable unit-specific tank total is available, leaving Combat Value ${profile.strength} and Readiness ${profile.aggregateReadiness} as low-confidence estimates`
            : `the June 1941 order of battle reports approximately ${profile.tankCount} tanks, supporting Combat Value ${profile.strength} and Readiness ${profile.aggregateReadiness}`;
        const formationStatus = fullyFormedSovietMechanizedCorps.has(unit.name ?? '')
            ? 'documented fully formed status supports a Motorization estimate of 0.7'
            : 'its standard motorized division and support structure, tempered by Soviet-wide vehicle shortages, supports a Motorization estimate of 0.6';
        const readinessStatus = incompleteSovietMechanizedCorps.has(unit.name ?? '')
            ? ' The dated corps listing and formation-state sources indicate an incomplete formation, justifying lower preparedness and cohesion as a source-linked game estimate.'
            : '';
        return `${unit.name} is a ${profile.role} under ${profile.organization}, comprising ${profile.composition}; ${tankEvidence}, while ${formationStatus} and Movement ${profile.movement} MP.${readinessStatus}`;
    }
    if (profile.role === 'Soviet rifle corps') {
        return `${unit.name} is a ${profile.role} under ${profile.organization}, comprising ${profile.composition}; its foot-infantry organization and the documented 1941 equipment and coordination constraints support ${valueSummary}.`;
    }
    if (profile.role === 'Soviet mounted cavalry corps') {
        return `${unit.name} is a ${profile.role} under ${profile.organization}, assessed at ${valueSummary}; its 5 MP reflects horse mobility rather than truck motorization.`;
    }
    if (profile.role === 'anti-tank brigade') {
        return `${unit.name} is a specialized ${profile.role} under ${profile.organization}, assessed at ${valueSummary} for a defensive support role rather than corps-scale maneuver.`;
    }
    return `${unit.name} is a ${profile.role} under ${profile.organization}, assessed at ${valueSummary} using its rifle-corps organization and the documented 1941 equipment and coordination constraints.`;
}

const sourceDescriptions = [
    '[S1] [Niehorster, German Army Group Centre, 22 June 1941](http://niehorster.org/011_germany/41-oob/ag-mitte/_ag_mitte.html), including linked army, Panzer group, and corps order-of-battle pages.',
    '[S2] [Niehorster, German Army Group North, 22 June 1941](http://niehorster.org/011_germany/41-oob/ag-nord/_ag_nord.html), including linked army, Panzer group, and corps order-of-battle pages.',
    '[S3] [Operation Barbarossa order of battle](https://en.wikipedia.org/wiki/Operation_Barbarossa_order_of_battle), which cites dated German Army Group South OOB records and Robert Kirchubel’s Army Group South campaign volume.',
    '[S4] [Combat Composition of the Soviet Army, 22 June 1941](https://web.archive.org/web/20091128020019/www.tashv.nm.ru/BoevojSostavSA/1941/19410622.html), archival-era composition tables by front, army, corps, and division.',
    '[S5] Niehorster, Soviet 22 June 1941 [rifle division](http://niehorster.org/012_ussr/41_organ/div_rifle/rd_00.html), [tank division](http://niehorster.org/012_ussr/41_organ/div_tank/td.html), [mechanized division](http://niehorster.org/012_ussr/41_organ/div_mech/mech-div.html), and [cavalry division](http://niehorster.org/012_ussr/41_organ/div_cav/cav-div.html) organization tables.',
    '[S6] David M. Glantz, *Barbarossa Derailed: The Battle for Smolensk*, Vol. 1 (Helion, 2010), cited for Soviet communications, readiness, and early mechanized-force limitations; tank totals are also cross-checked against the project OOB compilation.',
    '[S7] [22 June 1941 OOB and Placement Review](1941-06-22-OOB-PLACEMENT.md), the project’s dated counter-to-organization mapping.',
    '[S8] [Project Order of Battle](ORDER_OF_BATTLE.md), used as a consolidated composition cross-check; its estimates are not treated as exact unit-level Readiness measurements.',
    '[S9] [Niehorster, German Army organizations on 22 June 1941](http://niehorster.org/011_germany/41_organ_army/_41_org_army.htm), distinguishing standard infantry divisions, motorized infantry, and motorized corps.',
    '[S10] [Panzer division (Wehrmacht)](https://en.wikipedia.org/wiki/Panzer_division_(Wehrmacht)), citing Jentz and other organizational sources for the 1941 Panzer division structure.',
    '[S11] [Motorized infantry](https://en.wikipedia.org/wiki/Motorized_infantry), summarizing the distinction between truck-motorized formations and the predominantly foot/horse-drawn German infantry force.',
    '[S12] [Niehorster, Soviet Mechanized Corps on 22 June 1941](http://niehorster.org/012_ussr/41_organ/corps_mech/mc.html), listing corps, subordinate tank/mechanized divisions, and motorized engineer, signal, and support units.',
    '[S13] David M. Glantz, *Stumbling Colossus: The Red Army on the Eve of World War* (University Press of Kansas, 1998), pp. 116-117 and 231, Table 8.5, cited for mechanized-corps formation and readiness variation.',
];

const sourceTable = `| Source | Reference |\n| --- | --- |\n${sourceDescriptions.map(source => {
    const sourceId = source.match(/^\[(S\d+)\]/)[1];
    return `| <a id="${sourceId.toLowerCase()}"></a>[${sourceId}] | ${source.slice(sourceId.length + 3)} |`;
}).join('\n')}`;

const hqParentNames = {
    'axis:9th Army HQ': 'AGC HQ',
    'axis:4th Army HQ': 'AGC HQ',
    'axis:3rd PzGrp HQ': 'AGC HQ',
    'axis:2nd PzGrp HQ': 'AGC HQ',
    'axis:18th Army HQ': 'AGN HQ',
    'axis:16th Army HQ': 'AGN HQ',
    'axis:4th PzGrp HQ': 'AGN HQ',
    'axis:6th Army HQ': 'AGS HQ',
    'axis:17th Army HQ': 'AGS HQ',
    'axis:1st PzGrp HQ': 'AGS HQ',
    'axis:11th Army HQ': 'AGS HQ',
    'soviet:7th Army HQ': 'Leningrad MD HQ',
    'soviet:14th Army HQ': 'Leningrad MD HQ',
    'soviet:23rd Army HQ': 'Leningrad MD HQ',
    'soviet:8th Army HQ': 'Northwestern Front HQ',
    'soviet:11th Army HQ': 'Northwestern Front HQ',
    'soviet:27th Army HQ': 'Northwestern Front HQ',
    'soviet:3rd Army HQ': 'Western Front HQ',
    'soviet:4th Army HQ': 'Western Front HQ',
    'soviet:10th Army HQ': 'Western Front HQ',
    'soviet:5th Army HQ': 'Southwestern Front HQ',
    'soviet:6th Army HQ': 'Southwestern Front HQ',
    'soviet:12th Army HQ': 'Southwestern Front HQ',
    'soviet:26th Army HQ': 'Southwestern Front HQ',
    'soviet:9th Separate Army HQ': 'Odessa MD HQ',
};

const hqC2Profiles = {
    'axis:AGC HQ': 92,
    'axis:AGN HQ': 90,
    'axis:AGS HQ': 88,
    'axis:9th Army HQ': 86,
    'axis:4th Army HQ': 88,
    'axis:3rd PzGrp HQ': 92,
    'axis:2nd PzGrp HQ': 92,
    'axis:4th PzGrp HQ': 90,
    'axis:18th Army HQ': 82,
    'axis:16th Army HQ': 82,
    'axis:6th Army HQ': 84,
    'axis:17th Army HQ': 82,
    'axis:1st PzGrp HQ': 90,
    'axis:11th Army HQ': 78,
    'axis:3rd Ro Army HQ': 68,
    'axis:4th Ro Army HQ': 68,
    'soviet:Leningrad MD HQ': 60,
    'soviet:7th Army HQ': 58,
    'soviet:14th Army HQ': 58,
    'soviet:23rd Army HQ': 58,
    'soviet:Northwestern Front HQ': 65,
    'soviet:8th Army HQ': 62,
    'soviet:11th Army HQ': 58,
    'soviet:27th Army HQ': 55,
    'soviet:Western Front HQ': 65,
    'soviet:3rd Army HQ': 58,
    'soviet:4th Army HQ': 60,
    'soviet:10th Army HQ': 62,
    'soviet:Southwestern Front HQ': 65,
    'soviet:5th Army HQ': 62,
    'soviet:6th Army HQ': 60,
    'soviet:12th Army HQ': 55,
    'soviet:26th Army HQ': 58,
    'soviet:Odessa MD HQ': 60,
    'soviet:9th Separate Army HQ': 62,
};

const rows = setup.units.map(unit => {
    const profile = getProfile(unit);
    if (unit.type === 'headquarters') {
        const hqKey = `${unit.owner}:${unit.name}`;
        unit.commandControl = hqC2Profiles[hqKey] ?? (unit.owner === 'axis' ? 80 : 60);
        const parentHqName = hqParentNames[hqKey];
        if (parentHqName) unit.parentHqName = parentHqName;
        else delete unit.parentHqName;
    }
    Object.assign(unit, {
        motorization: profile.motorization,
        readiness: {
            preparedness: profile.readiness[0],
            resources: profile.readiness[1],
            cohesion: profile.readiness[2],
        },
        strength: profile.strength,
        movement: profile.movement,
        maxMovement: profile.movement,
    });
    const sources = getSources(unit, profile).map(source => `[${source}](#${source.toLowerCase()})`).join(', ');
    return `| ${unit.name} | ${unit.owner} | ${profile.organization} | ${profile.motorization.toFixed(1)} | ${profile.readiness.join('/')} (${profile.aggregateReadiness}) | ${profile.strength} | ${profile.movement} | ${profile.confidence} | ${sources} | ${describeAssessment(unit, profile)} |`;
});

const movementMapping = 'HQs 10 MP; foot/rifle formations 10 MP at motorization 0.0-0.2 and 14 MP above that; mixed motorized corps 18-22 MP according to their Panzer/motorized/foot division mix; Panzer-heavy corps 26 MP; Soviet mechanized formations 18-22 MP by motorization; cavalry retains 22 MP for mounted mobility independently of truck motorization';
const sovietMotorizationMethod = 'Soviet mechanized Motorization is estimated from organizational transport structure and documented formation state: 0.6 for the standard mechanized-corps structure, 0.7 for the fully formed 4th and 6th Corps. Tank totals inform Combat Value and Readiness, not Motorization.';
const motorizationScaleSection = `## Motorization Scale

| Motorization | Example assessment |
| ---: | --- |
| 0 | No motorization to speak of. |
| 0.2 | The most vital logistical functions are motorized. |
| 0.4 | Logistical functions are reasonably motorized, some additional elements of motorization. |
| 0.6 | Logistical functions are mostly motorized, some front units are motorized (recon, indirect fire units, QRF). |
| 0.8 | Logistical functions are completely motorized, most front units are motorized, and some are armored. |
| 1.0 | All relevant functions are sufficiently motorized. |

Unit-type guidance: motorized-rifle units: assume 0.4-0.6; armored units: assume 0.7-1.0; foot infantry: assume 0.0-0.6. Well-equipped units tend toward the high end of their recommended range, while documented shortages (such as transport-truck shortages) can justify lower ratings.`;
const infantryComparisonSection = `## German Infantry Corps vs Soviet Rifle Corps

A standard 1941 German infantry corps was generally stronger in effective operational capacity than a similarly sized Soviet rifle corps, but the difference was mainly command quality rather than simply more riflemen. Both formations could contain comparable numbers of infantry divisions and men. The principal German advantage was a mature corps system with standardized staffs, tested subordinate formations, reliable replacement institutions, communications, artillery coordination, and flexible attachment of General Headquarters troops. [S1](#s1) [S9](#s9)

Soviet rifle and mechanized formations in June 1941 were more variable. Many Soviet corps and divisions were rapidly formed, incompletely staffed, or poorly integrated after the 1940–41 reorganization. Their headquarters often lacked the experience and communications needed to coordinate encircling movements, shifting reserves, and dispersed artillery. Glantz describes this as a broad readiness and command problem rather than a lack of personnel or courage. [S4](#s4) [S6](#s6) [S13](#s13)

The practical effect was that Soviet units could hold, counterattack, and inflict severe losses, especially from prepared positions. However, once German formations penetrated or isolated a sector, Soviet headquarters were slower to recognize the breach, concentrate artillery, disengage divisions, or restore a coherent front. The German advantage came from the corps functioning as a flexible combined-arms system, not from infantry battalions being individually superior.

### Suggested game representation

**Preparedness/cohesion** should carry most of this distinction. Resources should remain reserved for equipment, ammunition, and transport evidence. Preliminary values:

| Formation type | Suggested preparedness/cohesion | Rationale |
| --- | --- | --- |
| Established German infantry corps | 85/85 | Tested mobilization and replacement system; retain a small cohesion margin for newer or poorer subordinates. [S1](#s1) [S9](#s9) |
| Established Soviet rifle corps | 65/60 | Comparable manpower, but weaker staff continuity, communications, and integration. [S4](#s4) [S5](#s5) [S6](#s6) |
| Rapidly formed or incomplete Soviet corps | 45-55/40-50 | Lower preparedness/cohesion because formation was recent or staffing was incomplete; XVII and XX Mechanized Corps are already modeled with source-linked lower values. [S12](#s12) [S13](#s13) |
| Elite or veteran armored formation | Preserve the present higher Readiness values | Elite units, such as fully formed IV/VI Mechanized Corps or veteran German motorized formations, should earn it from formation evidence, not from arm/type alone. [S10](#s10) [S13](#s13) |

These are authored game bands. They should not be presented as archival P/C measurements.

### Army and Army-Group C2

The existing C2 model already provides the right basic mechanism: units receive effective C2 penalties when outside the assigned HQ range, and out-of-range units lose 25 points; units with no HQ lose 35 points. The full 4-hex command range and 2-hex degraded range can represent Army-level chains, while army-group HQ quality can affect the Army HQ rather than each subordinate directly. [S1](#s1) [S2](#s2) [S3](#s3)

**HQ quality** is best represented as a separate numeric C2 rating on each HQ, not by changing every corps independently:

| HQ level | Preliminary C2 | Suggested game effect |
| --- | ---: | --- |
| High-performing German Army/Army Group | 85-95 | Strong command range and normal HQ initiative; army-group quality can lift subordinate Army HQ C2 regardless of the stylized map distance. |
| Ordinary established Army HQ | 70-85 | Baseline reduction of C2 when units leave the Army range; no special failure behavior. |
| Rapidly formed or overstrained Soviet Army/Front HQ | 55-70 | Faster C2 degradation outside range, lower mobility of reserves, or later reorganization. The current -25/-35 outside-range penalties are too small or too generic for some of these cases. |
| Disrupted or encircled HQ | 40-55 | Severe C2 loss and no reliable long-distance reform; supply and command range should degrade together. |

The current implementation adds \`commandControl\` and \`parentHqName\` to HQ counters. A higher parent C2 can lift a subordinate, but never pull it below its own C2. An Army HQ is lifted toward its parent Army-Group C2 if the parent is higher: \`C2-Army = round((C2-Army + C2-Army-Group) / 2)\`. Army-Group inheritance has no fixed map-distance check. The combat unit then follows the same rule: if its own C2 is already higher than its Army HQ C2, it keeps that value; otherwise it becomes \`round((C2-unit + C2-Army) / 2)\`. Existing 25-point and 35-point range penalties remain at the Army-to-unit level.

The effective chain is therefore:

- the unit keeps its own C2 if it is already highest;
- otherwise a higher Army C2 lifts the unit by averaging;
- a higher Army-Group C2 lifts the Army by averaging regardless of map distance;
- unit distance from the assigned Army HQ can still impose the existing 25-point penalty;
- no superior level can reduce C2 below the subordinate's own baseline.

This models the historical difference without pretending every Soviet or German corps had identical command quality.`;

const report = `# 22 June 1941 Unit Assessments\n\n## Scope and Method\n\nThis assessment covers all ${setup.units.length} counters in \`src/data/agc-barbarossa-setup.json\`, including German and Romanian Axis formations and the represented Soviet military districts/fronts. Motorization is an authored 0.0-1.0 estimate in 0.1 increments. Readiness is given as preparedness/resources/cohesion and its rounded average. Combat Value is the scenario's nominal Strength, separate from Readiness. Movement values use the project's two-week turn scale and the approved role-aware mapping.\n\nReadiness and motorization are game estimates, not archival measurements. The cited sources establish unit organization, actual/nominal equipment, role, and documented shortages; they do not publish a 0-100 Readiness score for every counter. Confidence indicates the strength of the evidence for the assessment, not certainty in the historical value.\n\nMovement mapping: ${movementMapping}.\n\n${sourceTable}\n\n## Unit Assessments\n\n| Unit | Owner | Organizational parent | Motorization | Readiness P/R/C (aggregate) | Combat Value | Movement | Confidence | Sources | Assessment |\n| --- | --- | --- | ---: | --- | ---: | ---: | --- | --- | --- |\n${rows.join('\n')}\n`;
const reportWithMotorizationScale = report.replace('\n\nMovement mapping:', `\n\n${motorizationScaleSection}\n\n${sovietMotorizationMethod}\n\n${infantryComparisonSection}\n\n## Source-Linked Unit Table\n\nMovement mapping:`);
if (reportWithMotorizationScale === report) throw new Error('Could not insert Motorization scale section into report');

writeFileSync(setupPath, `${JSON.stringify(setup, null, 2)}\n`);
writeFileSync(reportPath, reportWithMotorizationScale);
console.log(`Updated ${setup.units.length} units and wrote ${reportPath.pathname}`);