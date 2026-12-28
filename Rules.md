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

Each MP spent reduces all three Readiness components equally. At movement-phase start, aggregate Readiness of 0-20 or 80-100 loses 0.25 points per MP; 21-79 loses 0.75 points per MP. The band and effective MP allowance stay fixed for that phase. Successful combat advances also spend movement MP and apply this Readiness loss.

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
Non-HQ units carry up to 14 Supply points. HQs have a 150-point distribution pool and a supply range of 3 hexes, but carry no personal Supply and pay no activity costs. Supply range is separate from Command range; the current Command range remains 4 while an HQ pool is nonempty and 2 when empty. Motorization is a per-unit value from 0 to 1; formations without a value currently default to 0.

At the start of each owner's turn, each non-HQ unit consumes 3.5 points for standing needs. Without resupply, a 14-point reserve therefore lasts four inactive turns. Movement costs `3.5 * MP spent / raw maxMovement * (1 + motorization)`, so partial movement is charged proportionally. Attacking costs 14 points and defending costs 7. A unit in its assigned HQ's supply range at the start of an activity draws from that HQ first, then its carried stock; otherwise it draws from carried stock. A movement that starts in range and ends outside is paid from the HQ. HQs' own pools are replenished to capacity after combat, before automatic resupply of eligible units. Resupply uses the assigned HQ, requires range, tops up units toward 14 in order of lowest carried stock, and clears OOS when stock is restored. The strategic master pool, production, cutoff, and supply-line network are not implemented; HQs are treated as connected for now.

If an activity cannot be fully supplied, available Supply is spent, the activity still occurs, and the unit becomes out of supply (OOS). Reaching exactly zero after a fully paid activity does not by itself mark OOS; a later shortfall does. OOS units fight at half their final modified combat Strength, rounded down with a minimum of 1. At every post-movement check while OOS, a unit loses Readiness as if it had spent twice its raw maximum movement; use the movement-phase Readiness band and apply the loss equally to all three components. Owned-unit details show exact carried Supply and OOS status; enemy Supply remains unknown.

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