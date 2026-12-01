# NOT VERIFIED

A fresh vault seeds exactly six starter parents and four children, an interrupted install leaves no partial starter set, and deleted starters stay deleted.

Level L2 (required L4) at 0a4d7df9c13582c1bf418eec9d29866cc852c15d (clean).

- Step 1 FAILED: 15 tests pass, including the mid-install failure, two-caller race and cold-row settings cases (steps\01-base-01-targeted-unit.txt)

Confound: Base commit 0a4d7df has the pre-fix seeder, so the new atomic-install tests do not exist and the recipe cannot pass.; level lowered from L4 to L3: L4 needs a base run that says NOT VERIFIED; level lowered from L3 to L2: no step reads the side effect back (--readback)
