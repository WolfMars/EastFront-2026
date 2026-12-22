## Project context

EastFront-2026 is an iterative hex wargame project simulating Operation Barbarossa.
All parts — map, units, terrain, rules — are in a preliminary state and will be
refined over time. Do not treat the current implementation as authoritative.

## Working style

### Before starting a lengthy task
1. Propose a brief plan and wait for approval before executing.
2. Flag explicit decision points: "Step N requires choosing X or Y — which do you prefer?"
3. When perfect accuracy is expensive, prefer a good-enough result and note the trade-off.
   Do not let perfect be the enemy of good.
4. Seriously - do not let perfect be the enemy of good. If you find yourself thinking "I could make this better", stop and ask me.

### During a task
- Stop at natural breakpoints rather than driving straight to a polished result.
- If an unexpected design decision arises mid-task, pause and ask rather than deciding unilaterally.

### After completing a task
- Always close with a short list of known inaccuracies or compromises in the implementation.

## SDLC workflow

For non-trivial changes, use the following development cycle. State the current gateway at the start of the task and preserve traceability between requirements, acceptance criteria, tests, and implementation artifacts.

A development cycle may start at a later gateway only when the user explicitly identifies the issue and the artifacts from earlier gateways are still valid. Do not silently skip a gateway.

### Phase 1 - Requirements and goal

Record:
- A one-sentence goal
- Numbered requirements (`R1`, `R2`, ...)
- Scope and non-goals
- Constraints and assumptions
- Known unknowns
- Explicit design decisions requiring user approval

**Gateway 1:** The goal and requirements are clear enough to analyze without inventing significant behavior. For lengthy or design-affecting work, present the requirements and wait for approval before continuing.

### Phase 2 - Acceptance criteria analysis

Derive testable acceptance criteria from the approved requirements and link each criterion to its source requirement (`AC1.1 <- R1`).

Record:
- Acceptance criteria in Given/When/Then form where useful
- Affected modules, data, UI, and rules
- Boundary cases and failure behavior
- The proposed test strategy and implementation approach
- Unresolved decisions or accuracy trade-offs

**Gateway 2:** The acceptance criteria are observable and specific enough that an independent reviewer can determine pass or fail. For lengthy or design-affecting work, present the criteria and wait for approval before creating tests.

### Phase 3 - Tests

Create or identify tests that correspond to every acceptance criterion (`T1.1 <- AC1.1`). Include boundary and negative cases where relevant, plus manual verification steps for visual or gameplay behavior.

**Gateway 3:** The tests cover the accepted criteria and, when practical, fail against the current implementation for the intended reason. Do not implement behavior that has not first been represented by an accepted test or manual verification criterion.

### Phase 4 - Implementation

Implement the smallest focused change that satisfies the accepted criteria and tests. Do not silently change requirements, acceptance criteria, or test expectations during implementation.

If implementation reveals a new requirement, an invalid acceptance criterion, or an incorrect test, stop and restart from the appropriate earlier gateway. Do not work around the discovery locally.

**Gateway 4:** All criterion-related tests and relevant regression checks pass, and no known blocker remains.

### Phase 5 - Finalization

Complete:
- Broader scoped validation
- Relevant rules and project-documentation updates
- Diff and traceability review
- Updates to open/deferred items
- A short summary of verified behavior
- A short list of known inaccuracies or compromises

Finalization must not introduce new behavior. If it discovers a substantive issue, restart from the earliest invalid gateway.

### Restart rules

Restart at the earliest gateway whose artifact is invalid, then review all downstream artifacts again:

- Restart at Gateway 1 when the goal, requirement, scope, or non-goal is wrong or missing.
- Restart at Gateway 2 when behavior is correct at a high level but an acceptance criterion is ambiguous, incomplete, contradictory, or changed.
- Restart at Gateway 3 when a test is missing, incorrectly specified, untraceable, flaky, or tests the wrong behavior.
- Restart at Gateway 4 when a correct test exposes an implementation defect or regression.

A finalization or documentation-only issue remains in Phase 5 and does not require a restart unless it reveals that an earlier artifact is invalid.

## River authoring rules

When creating or editing rivers in the map data:
- Hexsides connect only if they share a hex CORNER (a point where three hexes meet), never merely a hex.
- Generate and validate rivers with `node scripts/river_tool.mjs` (`path`, `validate`); do not reason about
  connectivity by reading coordinate strings.
- Each river is a continuous start-to-end chain of side-key segments, grouped under its own name in the river data file.
- Do not create orphan, branching, or disconnected segments.
- When editing several rivers, keep each river's segments together and do not mix them across river names.

For the corner model, worked example and workflow, see [docs/RIVER_CREATION_GUIDE.md](../docs/RIVER_CREATION_GUIDE.md).

## Handling questions

Questions may be about the code, or about game design, history, or wargame theory in general.
If it is unclear which type of question is being asked, ask before answering.
