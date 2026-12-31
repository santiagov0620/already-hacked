// Takes the picture for the readme and the pictures of the page.   node web/cover.cjs [FOLDER]     (needs Playwright)
const { chromium } = require('playwright'), path = require('node:path'), serve = require('./serve.cjs'), out = process.argv[2]
;(async () => {
  const s = serve(8242), b = await chromium.launch(), shot = async (w, h, scale, act, file, full = false) => { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale, reducedMotion: 'reduce' }); await p.goto('http://localhost:8242/'); await p.waitForSelector('#verdict h3'); await act(p); await p.waitForTimeout(300); await p.screenshot({ path: file, fullPage: full }); await p.close() }
  await shot(1200, 800, 2, async p => { await p.click('.moves button >> nth=0'); await p.evaluate(() => scrollTo(0, 0)) }, path.join(__dirname, '../docs/cover.png'))
  if (out) {
    await shot(1280, 850, 1, async p => { await p.click('.goals button >> nth=1'); await p.click('.moves button >> nth=0') }, `${out}/desktop-bank.png`)
    await shot(1280, 850, 1, async p => { await p.locator('.line', { hasText: 'at most 3 per person per day' }).click(); await p.waitForTimeout(2500); await p.locator('#rules').scrollIntoViewIfNeeded(); await p.evaluate(() => document.querySelector('#rules').scrollIntoView()) }, `${out}/desktop-rules.png`)
    await shot(1280, 850, 1, async () => {}, `${out}/desktop-full.png`, true)
    await shot(390, 844, 2, async p => { await p.click('.moves button >> nth=0') }, `${out}/phone.png`)
    await shot(390, 844, 1, async () => {}, `${out}/phone-full.png`, true)
  }
  await b.close(); s.close()
})()
