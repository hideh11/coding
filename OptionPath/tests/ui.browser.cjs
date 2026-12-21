/* Optional integration check: start `python serve.py --no-browser`, install
 * Playwright separately, then run OPTIONPATH_URL=http://127.0.0.1:8765 node tests/ui.browser.cjs.
 * Fixtures are synthetic. No credentials or real market data are saved. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_PATH || undefined,
    args:['--no-sandbox']});
  const page = await browser.newPage({viewport:{width:390,height:844}});
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.OPTIONPATH_URL || 'http://127.0.0.1:8765/');
  await page.waitForFunction(()=>window.OptionMath && window.OptionData);
  assert.equal(await page.locator('#spot').inputValue(),'');
  assert.equal(await page.locator('#volatility').inputValue(),'');
  await page.locator('#example').click();
  await page.waitForFunction(()=>!document.querySelector('#result-content').hidden);
  assert.ok(Number((await page.locator('#price').textContent()).replace(/[^0-9.]/g,''))>0);
  assert.ok(await page.locator('#path-chart path').count()>0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
  await page.locator('#target-return').fill('-101');
  await page.locator('#target-return').dispatchEvent('change');
  await page.waitForTimeout(250);
  assert.equal(await page.locator('#path-content').isVisible(),false);
  await page.locator('#target-return').fill('50');
  await page.locator('#target-return').dispatchEvent('change');
  await page.locator('#spot').fill('');
  await page.locator('#spot').dispatchEvent('change');
  await page.waitForTimeout(250);
  assert.equal(await page.locator('#result-content').isVisible(),false);
  await page.locator('#example').click();
  await page.locator('#show-greeks').check();
  assert.ok(await page.locator('#path-table tr').count()>1);
  await page.setViewportSize({width:1280,height:900});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
  assert.deepEqual(errors,[]);
  await browser.close();
  console.log('OptionPath browser: blank start, example, price/path, invalid input, Greeks, mobile and desktop checks passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
