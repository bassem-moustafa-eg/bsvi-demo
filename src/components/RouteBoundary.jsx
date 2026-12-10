import React from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'

/**
 * A screen that throws must not take the whole workspace down. Each route
 * renders inside this boundary: the shell, the navigation and the session stay
 * alive, and the failure is stated plainly instead of showing a blank page.
 */
export default class RouteBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    // Kept for the console so a developer can act on it; never shown as data.
    console.error('Screen failed:', error, info?.componentStack)
  }

  componentDidUpdate(prevProps) {
    if (this.state.error && prevProps.routeKey !== this.props.routeKey) {
      this.setState({ error: null })
    }
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="mx-auto max-w-[38rem] py-14">
        <div className="card p-6 text-center">
          <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-[var(--warn-soft)] text-[var(--warn)]">
            <AlertTriangle size={20} />
          </div>
          <h1 className="text-[16px] font-semibold text-[var(--navy)]">
            {this.props.title || 'This screen could not be displayed'}
          </h1>
          <p className="mx-auto mt-2 max-w-[30rem] text-[12.5px] leading-relaxed text-[var(--muted)]">
            The rest of the workspace is unaffected. Reload this screen, or move to another one from the navigation.
          </p>
          {import.meta.env.DEV ? (
            <pre className="mt-3 max-h-40 overflow-auto rounded-lg bg-[var(--neutral-soft)] p-3 text-start text-[10.5px] leading-relaxed text-[var(--ink-soft)]">
              {String(error && (error.stack || error.message))}
            </pre>
          ) : null}
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="btn btn-primary mt-4"
          >
            <RotateCcw size={14} /> Try again
          </button>
        </div>
      </div>
    )
  }
}
