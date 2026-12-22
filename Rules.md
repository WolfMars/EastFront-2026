# Rules
## Movement
A unit spends its remaining movement points to enter adjacent hexes.

Readiness and Command-Control reduce the movement available for the current order:

```text
allowance = floor(raw movement * (0.75 + 0.25 * readiness)
                                * (0.85 + 0.15 * command-control))
```

Readiness and Command-Control are normalized to 0-1 for this calculation. Full values preserve raw movement. Command proximity can further lower effective Command-Control when a unit is outside the range of its assigned HQ or has no HQ.

Command-Control order failures are currently deterministic and limited to reduced movement. Accidental movement, movement after a Hold order, and opposite-order execution remain deferred possibilities rather than implemented behavior.

## Stacking
A major unit is any corps-sized or army-sized formation on the map, such as infantry corps, armored corps, or headquarters. A support element may count as a non-combat unit for stacking purposes.

- A hex may contain up to 2 major units in clear terrain.
- In forest, mountain, or marsh terrain, a hex may contain only 1 major unit.
- In cities, a hex may contain 2 total units, but only 1 combat unit unless one is an HQ or support element.
- Units may not stack in water hexes.
- If a unit cannot enter a hex because of stacking, it must halt in the nearest legal hex.

This rule is designed to keep terrain relevant and combat formations concentrated without creating constant bookkeeping for the player.

## Combat
Nominal Strength is an integer from 10-80. It represents the unit's personnel, equipment, and armament rather than its current operating condition.

Effective combat Strength uses Readiness and Command-Control:

```text
effective strength = round(nominal strength
                           * (0.5 + 0.5 * readiness)
                           * (1 - 0.25 * (1 - readiness) * (1 - command-control)))
```

The current prototype retains the existing adjacent-attacker combat flow:

- Attackers may combine against one defending unit.
- Greater combined attacker effective Strength removes the defender.
- Lower combined attacker effective Strength removes the attackers.
- Equal effective Strength produces no elimination.
- Attacks are recorded during the attack phase and resolved after the current player's movement has finished.

Damage below elimination, retreats, terrain combat modifiers, advance-after-combat, and deliberate assault/skirmish distinctions remain deferred.

## Units
All combat units have a nominal Strength, movement allowance, three Readiness components, Command-Control, and a name.

Readiness is the rounded average of:

- `preparedness`: current deployment state, fatigue, and immediate organization
- `resources`: ammunition, water, food, and fuel represented as one aggregate until separate tracking is introduced
- `cohesion`: training, experience, and internal unit cohesion

Each component ranges from 0-100. Readiness and Command-Control affect movement and effective combat Strength but do not replace nominal Strength.

The current unit types are Infantry, Armor/Mechanized, and Headquarters. Motorized and further type distinctions may be added later.

## Air force
Air force is a force-multiplier that is not visible on the map.
Its effect on combat will be calculated back-end.
Air force can be strengthened with reinforcement points.
A player will allocate air force on the map, choosing one or several hexes acting as center-of-mass for the air force. 

## Supply
The hex with an HQ in it is the center of the supply.
A unit within range of the HQ is in supply.
A unit within double range of the HQ is in "half-supply".
A unit that can trace back to an HQ at any range is in "nominal supply".
A unit not able to trace back to an HQ is out of supply.
Effects of supply is calculated back-end, with indicator on the unit.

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