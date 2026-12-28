# PLATECAANN: a referral and marker disagree

Reporting → Knowledge check, case 8. The learner sees a fictional AP left
hip referral and a reconstructed hip image carrying an R scenario marker.
Identity and AP projection match, but the exposed side has not been verified.
The discrepancy alone cannot distinguish a wrong marker from a wrong-side
exposure. The questions test what is established and how to handle the
unresolved case before release, not whether to re-expose.

The worked comparison assumes independent confirmation of left and presents
a separate L scenario overlay. Both views have identical detector pixels:
the educational labels are SVG, not simulated lead or edited radiographs.
No actual Radiography marker, acquisition or clinical assessment changed.
The image is reconstructed from the registered hip geometry with the same
AP hip positioning, finite support and detector model; no imported patient
radiograph or clinical personal data.

Reference: [Society of Radiographers, Use of anatomical side markers](https://www.sor.org/learning-advice/professional-body-guidance-and-publications/documents-and-publications/policy-guidance-document-library/use-of-anatomical-side-markers),
whose diagnostic advisory group reaffirmed physical in-beam marker best
practice in 2024. The exercise does not prescribe a repeat or substitute
for local verification procedures.

`node scripts/validate-hip-laterality-browser.mjs` exercises both screen sizes,
requires both responses before feedback, checks matched pixels and verifies
first-attempt scoring on revisit. The full Learning navigation check also
covers the eighth case.
