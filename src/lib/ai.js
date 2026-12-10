/**
 * Facade over the local analyst. Screens that used to ask a hosted model call
 * this instead, so the behaviour is the same in one place.
 */
import { answer } from './insight'

export const ai = {
  async run(prompt, context) {
    const res = answer({ question: prompt, ...context })
    return res.text
  },
  async copilot(question, context) {
    return answer({ question, ...context })
  },
}

export default ai
