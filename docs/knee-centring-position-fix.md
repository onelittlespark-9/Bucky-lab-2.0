# Position Fix: lateral knee longitudinal centring

In **Learning → Position Fix → Lateral knee: joint too low in the field**,
move the whole limb towards the top of the detector without changing
rotation or tube angle. Submit a correction to check the joint location,
then reveal the worked comparison and its markers. The practice/learner
path does not accept an exposure or change the radiography console.

The blue dot uses the model's registered knee hinge midpoint. A proximal
femur vertex carries exactly the same rigid rotation, translation and
support shift into the posed model. Project the resulting point with the
same divergent rays as the exposure; the white cross is the centre of the
unchanged exposed field. This estimates where the joint lies in this model;
it is not a segmented or measured clinical joint gap.

The check uses measured detector displacement on the actual current frame,
not the value of the slider, and waits for the re-render. The example
starts about 72 mm below the centre, the worked shift brings it within
1 mm and a deliberate overshoot puts it about 46 mm above centre. Only the
limb translation changes between the initial and worked image: technique,
beam angle, field and anatomy stay the same. The 9 mm practice tolerance
is not a clinical repeat threshold.

The link in the exercise goes to the existing knee positioning study.
The [MOST Knee Radiography manual](https://agingresearchbiobank.nia.nih.gov/studies/most/documents/download/Manual_of_Procedures/Cycle%201%20%28BL-15m-30m%29%20MOST%20Operations%20Manuals/4I_Radiography_v1.0pMay2009.pdf/#page=17)
also illustrates the distal femur, proximal tibia and patella on a lateral
projection. Neither study is treated as the setup prescription for this
particular simulator. The two existing condyle exercises are unchanged.

```sh
node --import tsx scripts/validate-position-fix.ts
node scripts/validate-position-fix-browser.mjs
```
