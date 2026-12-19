# Phase 3 simulation rules

These are configurable model assumptions. Units are abstract world distance, energy, degrees Celsius and simulated seconds. Internal ages and cooldowns count ticks.

## Habitat

Default size is 2,400 × 1,600. The world starts with 100 founders, a population cap of 1,000 and 300 food items (75% of the 400-item cap). Configure dimensions, limits, spatial cell size and life-history constants in src/engine/config.ts. The lab exposes initial population, abundance, seed, regeneration and temperature.

| Terrain   | Food placement weight | Speed multiplier | Energy multiplier |
| --------- | --------------------: | ---------------: | ----------------: |
| Grassland |                     1 |                1 |                 1 |
| Forest    |                  0.78 |             0.84 |              1.18 |
| Desert    |                  0.14 |              0.9 |              1.65 |
| Water     |                     0 |                0 |      Inaccessible |

Seeded sinusoidal bands and one circular lake define terrain. Entities are points for boundary and water tests. Whole movement segments are checked against the lake. On collision the agent tries the reverse direction and other headings at 45° intervals. Invalid positions are reassigned to valid land.

Regeneration adds eight items per second by default. Fractional credits carry between ticks. Attempts at capacity are discarded. Candidate positions are uniform with terrain-weighted acceptance and a safe land fallback after 64 attempts. Each item has one serving with a base yield of 32 scaled by (0.55 + 0.5 × metabolism). Each agent first chooses an action against the same supply. A deterministic priority keyed by seed, tick and agent serial orders execution. The first valid claimant consumes the item and removes it from the grid and map. Other claimants rest until the next tick. The same ranking decides conflicts over the final population slot.

## Perception and actions

The steps below describe the default rule controller. Random and Neural use the same energy, food, terrain and reproduction constraints with [different movement and action selection](neural-action-space.md).

[Gene registry and initialization](genetics-engine.md). Initial energy is 52% to below 78% of capacity.

1. Advance age, check starvation and lifespan, repair invalid positions and decrement cooldown.
2. Below 96% energy, find the nearest food within vision with a clear segment across land. Eat within body size plus five units. Clamp energy to capacity.
3. If eligible, try to divide. Otherwise steer directly toward perceived food.
4. Without a target, rest below 28% energy when (tick + birthTick) modulo 120 is below 30. Otherwise wander with a heading change of up to 0.18 radians per tick in either direction.
5. Apply terrain speed, displacement and energy cost. Remove newly dead agents before publishing.

## Budget and survival

For each tick, s is actual speed in world units per second. Movement uses velocity divided by 30. Energy spent is

```text
((metabolism + 0.022 × size + 0.001 × (vision + capacity) + 0.25 × tolerance + activityCost × s²) × terrainCost
 + 0.045 × (1 − 0.85 × tolerance) × abs(temperature − 24)) / 30
```

Default activityCost is 0.00023. Stationary agents still pay body, environmental and metabolic costs. Energy is bounded by zero and capacity. Zero energy causes STARVATION. Reaching 120 seconds of age causes OLD_AGE. An empty population ends the run.

## Clonal reproduction

At age 12 seconds or older, above 80% capacity, with expired cooldown and room below the population cap, a parent can create one clone. Twelve candidate directions are tested at twice body size. A valid segment and an empty neighborhood of one body size are required. Failure causes rest. A successful parent transfers the lesser of 38% of its capacity and the newborn capacity to the offspring and waits 18 seconds. Each inherited value can independently mutate. Founders are generation zero. Each child has a distinct ID, a parent link, a birth tick and generation one higher. Newborns first act on the following tick.

A scheduled bottleneck removes the rounded configured percentage of the post-resolution living pool by seeded priority at shockTick. Zero disables scheduling. See [evolution model](evolution-model.md).
