/**
 * Browser download helper: turns a URL, blob or data URL into a file the
 * person actually receives.
 */
export const download = {
  async saveFile(url, filename) {
    try {
      const a = document.createElement('a')
      a.href = url
      a.download = filename || 'download'
      a.rel = 'noopener'
      document.body.appendChild(a)
      a.click()
      a.remove()
      return true
    } catch (e) {
      const err = new Error('The browser blocked the download. Try opening the app in its published form.')
      err.code = 'DOWNLOAD_BLOCKED'
      throw err
    }
  },
}

export const saveFile = download.saveFile
export default download
