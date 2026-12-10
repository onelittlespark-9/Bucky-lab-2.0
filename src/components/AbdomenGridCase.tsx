import {useEffect, useRef, useState} from 'react';
import type {loadAbdomenGridExample} from '../core/abdomen-grid-example';
import './AbdomenGridCase.css';

type Images = Awaited<ReturnType<typeof loadAbdomenGridExample>>;
const choices = [
  'The grid reduces scatter but also loses some primary signal.',
  'The grid reduces scatter without losing any primary signal.',
  'The grid increases primary signal by concentrating the beam.',
];

function GridImage({image}: {image: Images[number]}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const data = ctx.createImageData(350, 430);
    data.data.set(image.pixels);
    ctx.putImageData(data, 0, 0);
  }, [image]);

  const label = image.grid ? 'Grid in' : 'No grid';
  return <figure>
    <div className="abdomen-grid-image"><canvas width={350} height={430} ref={canvas} role="img"
      aria-label={label + ': simulated AP supine abdomen with a marked central measurement area'}/></div>
    <figcaption><strong>{label}</strong><br/>
      Primary: {Math.round(image.primary).toLocaleString('en-GB')} · Scatter: {Math.round(image.scatter).toLocaleString('en-GB')}<br/>
      Scatter fraction: {(100 * image.scatterFraction).toFixed(1)}%
    </figcaption>
  </figure>;
}

export function AbdomenGridCase() {
  const [choice, select] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [images, setImages] = useState<Images | null>(null);
  const cached = useRef<Images | null>(null);
  const firstChoice = useRef<HTMLInputElement>(null);
  async function compare() {
    if (cached.current) {
      setImages(cached.current);
      return;
    }
    setError(false);
    setLoading(true);
    try {
      const {loadAbdomenGridExample} = await import('../core/abdomen-grid-example');
      cached.current = await loadAbdomenGridExample();
      setImages(cached.current);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  return <section className="abdomen-grid-case" aria-labelledby="abdomen-grid-title">
    <h3 id="abdomen-grid-title">Worked case: What does the grid change?</h3>
    <p>Compare the same simulated AP supine abdomen twice. The pose, field (28 × 43 cm at the detector), distance (110 cm) and tube settings (73 kVp, 25 mAs) stay fixed. Only the grid changes. These are simulator settings, not a clinical exposure recommendation.</p>
    <fieldset disabled={loading || !!images}>
      <legend>Predict what happens to primary and scatter at the detector.</legend>
      {choices.map((option, i) => <label key={option}>
        <input ref={i === 0 ? firstChoice : undefined} type="radio" name="abdomen-grid-prediction" checked={choice === i} onChange={() => select(i)}/>
        {option}
      </label>)}
    </fieldset>
    {!images && <button type="button" disabled={choice === null || loading} onClick={compare}>
      {error ? 'Retry comparison' : 'Check prediction and compare'}
    </button>}
    <p role="status">{loading ? 'Calculating both exposures from the same anatomy…' :
      error ? 'The comparison could not load. Retry to check the registered anatomy source.' : ''}</p>
    {images && <div data-testid="abdomen-grid-result">
      <p role="status"><strong>{choice === 0 ? 'Correct. ' : 'Not quite. '}</strong>Scatter drops more than primary signal. Fewer scattered photons reach the detector to mask differences in primary transmission, but some useful primary photons are lost too.</p>
      <div className="abdomen-grid-images">
        {images.map(image => <GridImage key={String(image.grid)} image={image}/>)}
      </div>
      <p>Counts are simulated means in the outlined patch. Scatter fraction = scatter ÷ (primary + scatter).</p>
      <p>The grid sits after the patient. At fixed tube output it lowers detector signal without changing the incident exposure to the patient.</p>
      <details>
        <summary>How this comparison was made</summary>
        <p>Both images use the same log-signal window, after normalising to the open beam for that grid setting. No adaptive contrast, sharpening or random noise is applied, so you can isolate the grid effect. Image brightness is not a measure of detector counts.</p>
        <p>Trying to match detector signal by raising output would be a different comparison. This exercise does not model grid misalignment or predict a clinical dose.</p>
        <p><a href="https://www-pub.iaea.org/mtcd/publications/pdf/pub1564webnew-74666420.pdf#page=165">IAEA: grid transmission and contrast</a> · Anatomy: <a href="https://doi.org/10.5281/zenodo.10047292">TotalSegmentator s1397 (CC BY 4.0)</a></p>
      </details>
      <button type="button" onClick={() => {setImages(null); select(null); requestAnimationFrame(() => firstChoice.current?.focus());}}>Try again</button>
    </div>}
  </section>;
}
