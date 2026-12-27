import { expect, test } from '@playwright/test'

test('production routes and simulation canvas', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect(page.locator('main canvas').first()).toBeVisible()
  for (const route of ['guide', 'analytics', 'organisms', 'settings']) {
    const response = await page.goto('/' + route)
    expect(response?.status()).toBe(200)
    await expect(page.locator('main h1').first()).toBeVisible()
  }
  expect(errors).toEqual([])
})

test('repeat a trial, seek, save and reload', async ({ page }) => {
  const click = (label: string) => page.getByText(label, { exact: true }).first().click()
  const name = 'ทดสอบ' + 'a'.repeat(70)
  await page.goto('/experiments')
  const form = page.locator('form').filter({ has: page.locator('input[name=name]') })
  await form.locator('[name=name]').fill(name)
  await form.locator('[name=duration]').fill('60')
  await click('บันทึกฉบับร่าง')
  await expect(page.getByText(/บันทึกฉบับร่างแล้ว ดูได้/)).toBeVisible()
  await page.goto('/history')
  await page.locator('summary').filter({ hasText: name }).first().click()
  await click('รันชุดทดลอง')
  await expect(page.getByText('บันทึกผลครบ 1 ครั้งแล้ว')).toBeVisible()
  await page.reload()
  await page.getByLabel('ค้นหาตามชื่อ').fill(name)
  await page.locator('.runGroup summary').click()
  await click('ดูรีเพลย์')
  await click('เล่นรีเพลย์')
  await expect(page.getByText(/ตรวจสอบผลปลายทางตรงกัน/)).toBeVisible()
  await click('−1 รอบ')
  await click('บันทึกรอบนี้')
  await expect(page.getByText(/เก็บจุดบันทึกแล้ว/)).toBeVisible()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
  ).toBeTruthy()
  await page.goto('/worlds')
  await click('เล่นต่อล่าสุด')
  await expect(page.getByText(/เปิดโลกแล้ว/)).toBeVisible()
  await expect(page.locator('.library h3').first()).toContainText('59')
})

test('isolated vault backup and restore', async ({ page }) => {
  const click = (label: string) => page.getByText(label, { exact: true }).first().click()
  await page.goto('/worlds')
  await click('บันทึกจุดใหม่')
  await expect(page.locator('.libraryCards section')).toHaveCount(1)
  await click('คลังสำรองบนเซิร์ฟเวอร์')
  await click('สร้างกุญแจ')
  await click('เปิดคลัง')
  await click('สำรองโลก')
  await click('กู้คืนเป็นสำเนา')
  await expect(page.locator('.libraryCards section')).toHaveCount(2)
  page.once('dialog', (dialog) => dialog.accept())
  await click('ลบสำเนา')
  await expect(page.locator('.backupRow')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.libraryCards section')).toHaveCount(2)
})
