import * as THREE from 'three'

/**
 * Generates a procedural micro-woven fabric bump/roughness CanvasTexture
 * for ergonomic bus seat upholstery (zero external asset requests).
 */
export function createFabricRoughnessTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#9e9e9e'
    ctx.fillRect(0, 0, size, size)
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const shade = ((x + y) % 8 === 0) ? 185 : 130
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`
        ctx.fillRect(x, y, 3, 3)
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(4, 4)
  tex.needsUpdate = true
  return tex
}

/**
 * Generates a procedural asphalt road grain texture for PBR bump/roughness.
 */
export function createAsphaltBumpTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, size, size)
    for (let i = 0; i < 1400; i++) {
      const x = (i * 37) % size
      const y = (i * 73) % size
      const v = 90 + ((i * 19) % 110)
      ctx.fillStyle = `rgb(${v},${v},${v})`
      ctx.fillRect(x, y, 2, 2)
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(8, 16)
  tex.needsUpdate = true
  return tex
}
