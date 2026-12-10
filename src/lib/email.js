/**
 * Invitation mail.
 *
 * No mail provider is connected to this deployment, so sending fails loudly
 * instead of pretending: the invitation is recorded, and the screen shows it
 * as not delivered with the reason. That is the honest state of a build with no
 * mail service behind it.
 */
export const email = {
  async send() {
    const err = new Error('No mail service is connected to this deployment, so the invitation was recorded but not sent.')
    err.code = 'NOT_CONNECTED'
    throw err
  },
}

export default email
