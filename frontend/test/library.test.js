import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clearWhite } from '../src/library.js'

const image = (...pixels) => ({ data: new Uint8ClampedArray(pixels.flat()), width: pixels.length, height: 1 })

test('weißer Scan-Hintergrund wird durchsichtig, Tinte bleibt', () => {
  const scan = image([250, 250, 250, 255], [20, 30, 120, 255], [252, 250, 249, 255])
  assert.equal(clearWhite(scan), true)
  assert.deepEqual([scan.data[3], scan.data[7], scan.data[11]], [0, 255, 0])
})

test('Bilder mit eigener Transparenz oder farbigem Rand bleiben unverändert', () => {
  assert.equal(clearWhite(image([0, 0, 0, 0], [255, 255, 255, 255])), false)
  assert.equal(clearWhite(image([200, 30, 30, 255], [255, 255, 255, 255], [200, 30, 30, 255])), false)
})
