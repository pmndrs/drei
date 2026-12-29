import { request } from 'node:http'
import { test, expect, Page } from '@playwright/test'

const host = 'http://localhost:5188/'

async function waitForEvent(page: Page, eventName: string) {
  await page.evaluate(
    (eventName) => new Promise((resolve) => document.addEventListener(eventName, resolve, { once: true })),
    eventName
  )
}

function waitForServer() {
  return new Promise((resolve) => {
    function ping() {
      const req = request(host, { method: 'HEAD' }, resolve)
      req.on('error', () => {
        setTimeout(ping, 500) // not yet up? => re-ping in 500ms
      })
      req.end()
    }

    ping()
  })
}

test('should match previous one', async ({ page }) => {
  await waitForServer()

  // ⏳ "r3f" event
  await page.goto(host)
  await waitForEvent(page, 'playright:r3f')

  // 📸 <canvas>
  const $canvas = page.locator('canvas[data-engine]')

  // 👁️
  await expect($canvas).toHaveScreenshot({ maxDiffPixels: 20 })
})

test('Html restores canvas styles after the last blending overlay unmounts', async ({ page }) => {
  await waitForServer()
  await page.goto(host + '#html')
  const canvas = page.locator('canvas')
  const next = page.getByRole('button', { name: 'Next' })
  await expect(canvas).toHaveCSS('z-index', '3')
  await next.click()
  await expect(page.getByText('Second')).toBeAttached()
  await expect(canvas).toHaveCSS('z-index', '200')
  await next.click()
  await expect(page.getByText('Regular')).toBeAttached()
  await expect(canvas).toHaveCSS('pointer-events', 'none')
  await expect(canvas).toHaveCSS('z-index', '100')
  await next.click()
  await expect(page.getByText('First')).not.toBeAttached()
  await expect(canvas).toHaveCSS('position', 'relative')
  await expect(canvas).toHaveCSS('z-index', '3')
  await expect(canvas).toHaveCSS('pointer-events', 'auto')
})
