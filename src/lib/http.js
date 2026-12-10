/**
 * Network actions from the old platform. This build has no backend, so any
 * call that would leave the browser fails with a clear message instead of
 * hanging. The Copilot and the AI gateway use the local engine in ./insight.
 */
export const http = {
  async actionJSON(action) {
    const err = new Error('This build has no server behind ' + action + '.')
    err.code = 'NO_BACKEND'
    throw err
  },
}
export default http
