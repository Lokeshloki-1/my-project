const MAX_SIDE = 1600

function toJpeg(canvas) {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no picture'))), 'image/jpeg', 0.92))
}

/** Take the part of the camera picture that is visible in the mirror, un-mirrored. */
export function snap(video) {
  const { videoWidth: w, videoHeight: h, clientWidth, clientHeight } = video
  const scale = Math.max(clientWidth / w, clientHeight / h) // same maths as object-fit: cover
  const sw = clientWidth / scale
  const sh = clientHeight / scale
  const out = Math.min(1, MAX_SIDE / Math.max(sw, sh))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(sw * out)
  canvas.height = Math.round(sh * out)
  canvas.getContext('2d').drawImage(video, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height)
  return toJpeg(canvas)
}

/** Shrink a chosen file in the browser. This also converts iPhone HEIC photos where the browser can read them. */
export async function shrink(file) {
  const bitmap = await createImageBitmap(file)
  const out = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * out)
  canvas.height = Math.round(bitmap.height * out)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return toJpeg(canvas)
}
