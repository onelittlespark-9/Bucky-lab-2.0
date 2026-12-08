# Registered 3D room: anterior/posterior registration

The full contextual skin was reflected in detector depth. The old pack
encoded source Y as negative room Z, then added the region's Y centre.
The actual acquisition and the local (tube's-eye) surface use positive
source Y towards the focal spot and subtract the centre. In the real
neutral lumbar AP pose the contextual mesh reached 244 mm behind the
detector plane, while the local skin remained above it.

The contextual exterior and the regional skin now share one source to
room coordinate function: `(-X, +Z, +Y)`, scaled in mm and relative to
the regional source centre. The generator and loader use the same
convention; the pack declares its coordinate frame and connects to the
same five authenticated density packs. The same contour field and
113,088 triangles are retained with outward winding in the new basis.
The v2 data path and frame check prevent silently interpreting cached
v1 data as v2. No replacement patient, density grid, camera pose,
contact heuristic or exposure geometry was introduced.

Using both exterior surfaces on the same orthographic detector grid,
median absolute room-depth discrepancies on common central pixels are:

| Registered source window | Prior | Corrected | Corrected p95 |
| --- | ---: | ---: | ---: |
| Abdomen | 60.54 mm | 1.10 mm | 4.25 mm |
| Pelvis | 85.55 mm | 1.68 mm | 5.89 mm |
| Lumbar spine | 146.31 mm | 1.08 mm | 4.30 mm |
| Thoracic spine | 156.05 mm | 0.92 mm | 2.72 mm |
| Cervical spine | 37.35 mm | 1.07 mm | 6.07 mm |

The residual is a comparison of independently sampled optical surfaces,
not anatomy location uncertainty or clinical accuracy. Neutral lumbar AP
now has its full contextual mesh in front of the detector plane (nearest
vertex +4.70 mm), but rigid lateral positioning still has a real table
or receptor clearance issue even with the corrected basis. Arm/neck
and leg articulation, physical contact, and clinical comparison remain
open. Do not qualify AP pelvis from this optical fix.

Run `node --import tsx scripts/validate-density-context-frame.ts` after
generating anatomy. A matched browser gate loads the exact v1 and v2
production builds at 390 and 1280 px. It checks the contextual exterior,
translates and rotates the patient, and verifies unchanged internal and
tube-eye canvases and exposures. Pelvis remains a positioning-only
exercise: its review exposure does not allow image acceptance or
practice credit. Frontal chest is an unchanged control.
`DENSITY_CONTEXT_BASELINE=/path/to/parent/dist node scripts/compare-density-context-browser.mjs`.
