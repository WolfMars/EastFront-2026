# Rules
## Movement
A unit spends its remaining movement points to enter adjacent hexes.

Movement uses a two-week turn and an approximately 80 km hex. Entering clear or city terrain costs 4 MP, forest 6, mountain 8, and marsh 10. Crossing a river adds 2 MP; a bridge does not add the river cost. Water is impassable.

Readiness and Command-Control reduce the movement available for the current order:

```text
allowance = floor(raw movement * (0.75 + 0.25 * readiness)
                                * (0.85 + 0.15 * command-control))
```

Readiness and Command-Control are normalized to 0-1 for this calculation. Full values preserve raw movement. Command proximity can further lower effective Command-Control when a unit is outside the range of its assigned HQ or has no HQ.

Command-Control order failures are currently deterministic and limited to reduced movement. Accidental movement, movement after a Hold order, and opposite-order execution remain deferred possibilities rather than implemented behavior.

Each MP spent reduces Preparedness and Cohesion equally. At movement-phase start, aggregate Readiness of 0-20 or 80-100 loses 0.0625 points per MP; 21-79 loses 0.1875 points per MP. Resources change through Supply expenditure, not this Readiness loss. The band and effective MP allowance stay fixed for that phase. Successful combat advances also spend movement MP and apply this Readiness loss.

**One difficult hex:** As its first ordinary move of its turn, a unit with positive raw maximum movement may enter one adjacent, otherwise legal land hex even if the terrain and river cost exceeds its effective MP allowance. This consumes all its remaining movement. In addition to normal movement Readiness loss, it loses 5 Preparedness, or 10 Preparedness if its effective allowance was zero, to a minimum of zero. Calculate normal Readiness loss and Supply cost using the full terrain-plus-river cost, even when it exceeds the allowance. The exception cannot bypass stacking or enemy occupancy, cannot be used after another move, and does not apply to a post-combat advance. Units whose raw maximum movement is zero cannot use it.

## Hex ownership
A unit immediately takes ownership of every enemy or unowned hex it enters, including hexes it passes through and its destination. A multi-hex move follows one deterministic lowest-cost route; selecting one hex at a time lets the player choose the route. At scenario start, each occupied hex becomes friendly-owned before Supply and C2 are checked. A setup with opposing units in the same starting hex is rejected.

If combat leaves the target hex vacant and no attacker advances into it, its ownership becomes none. An attacker that advances takes ownership; a later unit from either side can also take an unowned hex by entering it. A failed or tied attack that leaves defenders in place does not change ownership.

## Stacking
A major unit is any corps-sized or army-sized formation on the map, such as infantry corps, armored corps, or headquarters. A support element may count as a non-combat unit for stacking purposes.

- A hex may contain up to 2 major units in clear terrain.
- In forest, mountain, or marsh terrain, a hex may contain only 1 major unit.
- In cities, a hex may contain 2 total units, but only 1 combat unit unless one is an HQ or support element.
- Units may not stack in water hexes.
- A unit may pass through a full friendly hex, but may not end movement there. Enemy-occupied hexes remain impassable.

This rule is designed to keep terrain relevant and combat formations concentrated without creating constant bookkeeping for the player.

## Combat
Nominal Strength is an integer from 10-80. It represents the unit's personnel, equipment, and armament rather than its current operating condition.

Effective combat Strength uses Readiness and Command-Control:

```text
effective strength = max(1, nominal strength
                            * (0.5 + 0.5 * readiness)
                            * (1 - 0.25 * (1 - readiness) * (1 - command-control)))
```

The current prototype retains the existing adjacent-attacker combat flow:

- Attackers may combine against one defending unit.
- Greater combined attacker effective Strength removes the defender.
- Lower combined attacker effective Strength removes the attackers.
- Equal effective Strength produces no elimination.
- Attacks are recorded during the attack phase and resolved after the current player's movement has finished.

Damage below elimination, retreats, and deliberate assault/skirmish distinctions remain deferred. Forest and mountain defenders receive terrain modifiers; river-crossing attackers are halved. Eligible winning attackers advance if they have enough remaining effective movement and can pay any Supply shortfall penalty.

## Units
All combat units have a nominal Strength, movement allowance, three Readiness components, Command-Control, and a name.

Readiness is the rounded average of:

- `preparedness`: current deployment state, fatigue, and immediate organization
- `resources`: carried Supply, including ammunition, water, food, and fuel
- `cohesion`: training, experience, and internal unit cohesion

Each component ranges from 0-100. Readiness and Command-Control affect movement and effective combat Strength but do not replace nominal Strength.

The current unit types are Infantry, Armor/Mechanized, and Headquarters. Motorized and further type distinctions may be added later.

## Air force
Air force is a force-multiplier that is not visible on the map.
Its effect on combat will be calculated back-end.
Air force can be strengthened with reinforcement points.
A player will allocate air force on the map, choosing one or several hexes acting as center-of-mass for the air force. 

## Supply
**Resources and HQ supply:** A non-HQ unit's Resources component is its carried supply, expressed from 0 to 100%; there is no separate carried-supply value. The 100% reserve corresponds to 14 HQ Supply points. It covers one two-week turn of standing needs, full non-motorized raw movement and one defense; an attack has a separate cost. HQs have a 150-point distribution pool by default, do not carry personal Supply, and pay no activity costs.

At the start of each owner's movement and combat phases, units check their assigned HQ's C2 range: 4 hexes while the HQ pool is nonempty, 2 when empty. C2 and HQ Supply require a continuous path of friendly-owned land hexes between the unit and HQ, including both endpoints. Water, neutral and enemy-owned hexes cannot be part of the path. The path may detour, but its length in hex steps must not exceed the HQ's range. HQ-to-parent C2 inheritance is unchanged by this path rule.

Selecting an HQ during movement or combat shades its phase-start C2 and Supply coverage. The shaded hexes remain based on the HQ's position, range, and friendly land at the beginning of that phase, even if those change before the next check.

Units with a valid path draw from their HQ first, then from their own Resources if necessary; otherwise they use their own Resources and receive the existing out-of-command effects. Access is fixed for the phase, including when a unit moves or ownership changes. At each check, eligible units are refilled toward 100% from their HQ's remaining pool. Standing costs are paid before movement-phase refills. For both standing costs and refills, lower Resources have priority; unit ID breaks ties.

**Activity costs:** Standing needs cost 25% of a full reserve once per owner's turn; attacking costs 100% and defending costs 50% per battle. Movement costs `25% * MP spent / raw maxMovement * (1 + motorization)`. Motorization ranges from 0 to 1 and increases movement cost above 25% for full raw movement; partial movement is proportional.

**Shortfalls:** Spend available HQ Supply and/or Resources for an activity. If its cost exceeds the available amount, reduce Preparedness by 10 and Cohesion by 5. Spending exactly the available amount has no shortfall penalty. The penalty affects the attack or defense that causes it. A standing, attack, or defense shortfall that would reduce either component below zero eliminates the unit. A movement order with such a shortfall is not allowed and spends no Supply. There is no separate combat-strength halving or post-movement penalty for being out of supply.

**Phase snapshots:** Supply access, C2, and movement/combat values are calculated at the beginning of the owner's movement and combat phases. The relevant phase-start values persist through that phase and the opponent's subsequent phases; a defender uses its last calculated combat values. A combatant's own shortfall penalty is an exception and affects the attack or defense that causes it. The opponent's initial values are captured from scenario setup before its first turn.

**Recovery:** At the end of its movement phase, a unit with HQ access that did not move recovers 10 Preparedness and 5 Cohesion. It recovers the same at the end of its combat phase if it did not engage in combat. Recovery cannot raise either component above its scenario-start value and never lowers a component already above that value. A later enemy attack does not reverse recovery already received.

HQ pools currently refill to capacity after their owner's combat phase. The strategic master pool, production, cutoff, and supply-line network remain unimplemented; HQs are treated as connected for now. Owned-unit details show Resources as a percentage; enemy Supply remains unknown.

## Intelligence
A player sees exact nominal Strength, aggregate Readiness, and Command-Control for owned units.

Enemy Strength, Readiness, and Command-Control are shown only as ranges. Every enemy Strength range currently contains at least four integer values. The range widens as intelligence becomes older and as the observed unit's effective Command-Control falls.

Combat always uses the current authoritative hidden values, even when the displayed intelligence estimate is stale.

Intelligence may later be improved through allocation of reinforcement or intelligence points.

## The map

## Fog of war
A player will see enemy units that are adjacent or near own units, with future visibility rules dependent on intelligence investment.

Counter, stack, and sidebar rendering use the same player-specific intelligence view so exact enemy hidden values are not displayed on one surface and concealed on another.

## A turn
Receive reinforcements
HQ-phase (upload, deploy, organise)
Deploy air-forces (choose one or more hexes)
Movement
Repeat:
    Skirmish phase
    Movement
Until no more skirmish
Assault
Result of assaults
Calculate supply
Buy reinforcements (every second turn)