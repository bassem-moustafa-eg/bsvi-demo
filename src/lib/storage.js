/**
 * File helpers for this build.
 *
 * There is no object store behind a static deployment, so evidence files are
 * kept in the browser as data URLs on the record that references them, and
 * exports are handed straight to the browser's download. Both are capped so a
 * large file cannot quietly fill the browser's storage.
 */

const MAX_UPLOAD_BYTES = 600 * 1024

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('The file could not be read.'))
    reader.readAsDataURL(file)
  })
}

export const storage = {
  async upload(file, name) {
    const blob = file instanceof Blob ? file : new Blob([file])
    if (blob.size > MAX_UPLOAD_BYTES) {
      const err = new Error('This build keeps evidence in the browser; files must be under 600 KB.')
      err.code = 'TOO_LARGE'
      throw err
    }
    return { url: await readAsDataUrl(blob), name: name || file?.name || 'file', size: blob.size }
  },
  async remove() {
    return true
  },
}

export default storage
