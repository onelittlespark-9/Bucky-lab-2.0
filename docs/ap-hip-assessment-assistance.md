# AP hip: preserve assistance when switching sides

Changing the native hip resets position and opens the same small
initial field, but retains the selected mode and technique. Previously
it also cleared the record of assistance. This meant that a learner
could use the recommended field or explicitly select a preset, move to
the other hip, and see an independent review prompt on the next
manual acquisition without starting over.

Changing sides now retains assistance history. The assisted
radiograph still renders, but it cannot open the independent critique.
A deliberate **Start fresh manual attempt** resets technique and
assistance, and an unaided manual exposure then opens the independent
review. A learner who was already working without assistance can
still change hips and submit their own review.

This concerns the review workflow only. It does not change the
patient, exposure physics, or acquired pixels. The separate physical
marker draft's placement reset on side change does not reset the
assistance history when both changes are combined.

Run `scripts/validate-ap-hip-assistance-browser.mjs` against a built
candidate preview using `HIP_CANDIDATE_URL`. With
`HIP_BASELINE_URL` also set, it reproduces the old behavior and
compares acquisition canvases byte-for-byte. At 390 and 1280 px it
checks guide use followed by hiding it, explicit preset-to-manual
switching, a clean unaided side switch, and a fresh independent
review after the assisted acquisition.
