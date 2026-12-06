#!/usr/bin/env bash
# Capture desktop and mobile screenshots of the deployed preview.
set -euo pipefail
cd "$(dirname "$0")"

run() {
  printf '\n[capture] %s\n' "$*"
  /usr/bin/time -p "$@"
}

if [[ -z "${CAPTURE_URL:-}" || -z "${CAPTURE_DIR:-}" ]]; then
  echo 'CAPTURE_URL and CAPTURE_DIR are required.' >&2
  exit 1
fi

run mkdir -p "$CAPTURE_DIR"

set +e
run node --input-type=module - <<'NODE'
import { createRequire } from 'node:module'
import { readFileSync, mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const url = process.env.CAPTURE_URL
const output = process.env.CAPTURE_DIR
const runtime = join(process.env.HOME, '.local/share/omgithub-playwright')
const require = createRequire(join(runtime, 'package.json'))
const { chromium } = require('playwright')
const config = JSON.parse(readFileSync(join(runtime, 'linux.json'), 'utf8'))

if (process.platform === 'linux') {
  process.env.DISPLAY ||= ':' + readFileSync(join(runtime, 'display'), 'utf8').trim()
}

class CaptureFailure extends Error {
  constructor(message, exitCode = 1) {
    super(message)
    this.exitCode = exitCode
  }
}
const transient = message => new CaptureFailure(message, 75)
const defect = message => new CaptureFailure(message, 1)

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
const views = [
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'mobile', width: 390, height: 844, mobile: true }
]
let browser
let captures = 0

async function waitForFrames(page, count = 3) {
  await page.evaluate(async count => {
    await new Promise(resolve => {
      let seen = 0
      const tick = () => {
        seen += 1
        if (seen >= count) resolve()
        else requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
  }, count)
}

async function navigate(page) {
  let lastError
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await page.goto(url, { waitUntil: 'load', timeout: 45000 })
      if (!response) throw transient('Navigation returned no response')
      const status = response.status()
      if (status >= 500 || status === 408 || status === 429) {
        throw transient(`Temporary HTTP ${status} loading preview`)
      }
      if (!response.ok()) throw defect(`HTTP ${status} loading preview`)
      return response
    } catch (error) {
      lastError = error
      if (error instanceof CaptureFailure && error.exitCode !== 75) throw error
      if (attempt < 3) {
        console.error(`Navigation attempt ${attempt} failed: ${error.message}`)
        await page.waitForTimeout(2000)
      }
    }
  }
  throw transient(`Navigation failed: ${lastError?.message || lastError}`)
}

try {
  browser = await chromium.launch({ ...config.browser.launchOptions, timeout: 45000 })
    .catch(error => { throw transient(`Browser launch failed: ${error.message}`) })

  for (const view of views) {
    const context = await browser.newContext({
      viewport: { width: view.width, height: view.height },
      deviceScaleFactor: 1,
      isMobile: view.mobile,
      hasTouch: view.mobile
    }).catch(error => { throw transient(`Browser context failed: ${error.message}`) })

    const page = await context.newPage()
      .catch(error => { throw transient(`Browser page failed: ${error.message}`) })
    page.setDefaultTimeout(30000)
    const pageErrors = []
    const badResponses = []
    const expectedOrigin = new URL(url).origin

    page.on('pageerror', error => pageErrors.push(error.message))
    page.on('response', response => {
      try {
        if (response.status() < 400) return
        const parsed = new URL(response.url())
        if (parsed.origin !== expectedOrigin) return
        if (parsed.pathname === '/favicon.ico') return
        badResponses.push(`HTTP ${response.status()}: ${response.url()}`)
      } catch {}
    })

    try {
      await navigate(page)
      await page.locator('body').waitFor({ state: 'visible', timeout: 15000 })
        .catch(() => { throw defect('Page body did not render') })
      await page.evaluate(() => document.fonts?.ready).catch(() => {})
      await waitForFrames(page, 3)

      const title = await page.title()
      if (!title.trim()) throw defect('Page has no title')
      const canvas = page.locator('canvas#c')
      if (await canvas.count() === 0) throw defect('Game canvas is missing')
      const box = await canvas.boundingBox()
      if (!box || box.width < 200 || box.height < 200) throw defect('Game canvas has no usable size')

      const started = await page.evaluate(() => {
        const controls = [...document.querySelectorAll('button, [role="button"], input[type="button"], input[type="submit"]')]
        const control = controls.find(element => {
          const label = element.getAttribute('aria-label') || element.value || element.textContent || ''
          return /^(?:start|play)(?:\s+(?:game|now))?$/i.test(label.trim())
        })
        if (!control) return false
        control.click()
        return true
      }).catch(() => false)
      console.log(`Capture ${view.name}: auto-start ${started ? 'clicked' : 'not found'}`)
      if (started) {
        try {
          await page.waitForFunction(
            () => !document.body.classList.contains('menu'),
            null,
            { timeout: 8000 }
          )
        } catch {
          console.log(`Capture ${view.name}: app stayed on its menu; capturing current view`)
        }
        await waitForFrames(page, 3)
      }

      // Freeze the canvas loop so the software-rendered screenshot cannot race
      // the next frame. The last painted frame remains visible.
      await page.evaluate(() => { window.requestAnimationFrame = () => 0 })
      await page.waitForTimeout(400)

      const target = join(output, `final-${view.name}.png`)
      await page.screenshot({ path: target, timeout: 30000, animations: 'disabled' })
        .catch(error => {
          if (error.name === 'TimeoutError' || !browser.isConnected()) {
            throw transient(`Screenshot failed: ${error.message}`)
          }
          throw defect(`Screenshot failed: ${error.message}`)
        })

      const stat = statSync(target)
      const bytes = readFileSync(target)
      if (stat.size < 5000) throw defect(`Screenshot is too small: ${stat.size} bytes`)
      if (!bytes.subarray(0, 8).equals(pngSignature)) throw defect('Screenshot is not a PNG')

      if (pageErrors.length) throw defect(`Page errors: ${pageErrors.join('; ')}`)
      if (badResponses.length) throw defect(`Bad responses: ${badResponses.join('; ')}`)
      console.log(`Capture ${view.name}: ${target} (${stat.size} bytes)`)
      captures += 1
    } finally {
      await context.close().catch(() => {})
    }
  }

  if (captures !== views.length) throw defect(`Captured ${captures}/${views.length} views`)
} catch (error) {
  console.error(error.stack || error)
  process.exitCode = error.exitCode || 1
} finally {
  try {
    await browser?.close()
  } catch (error) {
    console.error(`Browser close failed: ${error.message}`)
    process.exitCode ||= 75
  }
}
NODE
status=$?
set -e

if (( status == 0 )); then
  printf '\n[capture] Wrote %s/final-desktop.png and %s/final-mobile.png\n' "$CAPTURE_DIR" "$CAPTURE_DIR"
else
  printf '\n[capture] Capture failed with exit %s\n' "$status" >&2
fi
exit "$status"
