import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'

const server = process.env.PAGES_URL
  ? null
  : await preview({
      configFile: false,
      base: '/EVOLVIA/',
      build: { outDir: 'dist-pages' },
      preview: { host: '127.0.0.1', port: 4189, strictPort: true },
    })
const url = process.env.PAGES_URL || 'http://127.0.0.1:4189/EVOLVIA/'
let browser
try {
  browser = await chromium.launch()
  const page = await browser.newPage()
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  await page.goto(url)
  await page.locator('main canvas').first().waitFor()
  await page.goto(url + '#/worlds')
  await page.reload()
  await page.getByText('บันทึกจุดใหม่', { exact: true }).click()
  await page.locator('.libraryCards section').first().waitFor()
  assert.equal(await page.locator('.vault').count(), 0)
  await page.goto(url + '#/history')
  await page.locator('.runGroup summary').first().click()
  await page.getByText('ดูรีเพลย์', { exact: true }).click()
  await page.locator('#replay canvas').waitFor()
  await page.getByText(/ตรวจสอบผลปลายทางตรงกัน/).waitFor()
  assert.deepEqual(errors, [])
  console.log('Pages passed: lab, local save, reload, history and replay', url)
} finally {
  await browser?.close()
  await server?.close()
}
