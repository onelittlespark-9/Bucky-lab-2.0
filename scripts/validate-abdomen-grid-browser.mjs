import assert from 'node:assert/strict';
import {chromium, webkit} from 'playwright';

const useWebKit = process.env.BROWSER === 'webkit';
const browser = useWebKit ? await webkit.launch() : await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'],
});
try {
  for (const width of [390, 1280]) {
    const mobile = width === 390;
    const page = await browser.newPage({viewport: {width, height: 844}, hasTouch: mobile, isMobile: mobile});
    const errors = [], requests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => requests.push(new URL(request.url()).pathname));
    await page.goto(process.env.BASE_URL ?? 'http://127.0.0.1:4173');
    const activate = locator => mobile ? locator.tap() : locator.click();
    await activate(page.getByRole('button', {name: 'Learning', exact: true}));
    await activate(page.locator('[data-learning-area="physics-course"]'));
    await activate(page.getByText('4 · From the patient to the image', {exact: true}));
    const region = page.getByRole('region', {name: 'Worked case: What does the grid change?'});
    const reveal = region.getByRole('button', {name: 'Check prediction and compare'});
    assert.ok(await reveal.isDisabled());
    assert.equal(await region.getByRole('img').count(), 0);
    assert.ok(!requests.some(path => path.startsWith('/anatomy/registered-abdomen/')));
    await activate(region.getByText('The grid reduces scatter without losing any primary signal.', {exact: true}));
    if (mobile) {
      // Fail one explicit request, then retry using actual data.
      await page.route('**/anatomy/registered-abdomen/source.json', route => route.abort(), {times: 1});
      await activate(reveal);
      await region.getByText(/comparison could not load/).waitFor();
      assert.equal(await region.getByRole('img').count(), 0);
      await activate(region.getByRole('button', {name: 'Retry comparison'}));
    } else {
      await activate(reveal);
    }
    const result = region.getByTestId('abdomen-grid-result');
    await result.waitFor({timeout: 60000});
    assert.match(await result.innerText(), /Not quite/);
    await page.waitForFunction(() => [...document.querySelectorAll('.abdomen-grid-images canvas')]
      .some(c => c.getContext('2d').getImageData(0, 0, 1, 1).data[3] === 255));
    const images = await result.getByRole('img').evaluateAll(canvases => canvases.map(canvas => {
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      const levels = new Set();
      for (let i = 0; i < data.length; i += 4) levels.add(data[i]);
      return {width: canvas.width, height: canvas.height, levels: levels.size, url: canvas.toDataURL()};
    }));
    assert.equal(images.length, 2);
    for (const image of images) {
      assert.equal(image.width, 350);
      assert.equal(image.height, 430);
      assert.ok(image.levels > 25);
    }
    assert.notEqual(images[0].url, images[1].url);
    const fractions = (await result.locator('figcaption').allTextContents()).map(cap => {
      assert.match(cap, /Primary: [\d,]+.*Scatter: [\d,]+/s);
      return Number(cap.match(/Scatter fraction: ([\d.]+)%/)[1]);
    });
    assert.ok(fractions[0] > fractions[1] && fractions[1] > 0);
    assert.ok(requests.includes('/anatomy/registered-abdomen/density.bin'));
    assert.ok(!requests.some(path => path.startsWith('/cases/')));
    assert.ok(await region.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    if (process.env.GRID_SCREENSHOT) await result.screenshot({path: process.env.GRID_SCREENSHOT + '-' + width + '.png'});
    await activate(result.getByRole('button', {name: 'Try again'}));
    assert.ok(await reveal.isDisabled());
    assert.equal(await result.count(), 0);
    await activate(region.getByText('The grid reduces scatter but also loses some primary signal.', {exact: true}));
    await activate(reveal);
    await result.getByText('Correct.', {exact: true}).waitFor({timeout: 60000});
    assert.deepEqual(errors, []);
    console.log(width + 'px answer-first grid example passed: ' + fractions.join('% vs ') + '% scatter');
    await page.close();
  }
} finally {
  await browser.close();
}
