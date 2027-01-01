import React from 'react'
import Button from './Button'

/** Catches a page that fails to draw. Opening another page clears it. */
export default class ErrorBoundary extends React.Component {
  state = { error: null }

  static getDerivedStateFromError(error) { return { error } }

  componentDidCatch(error, info) { console.error('A page failed to draw:', error, info) }

  componentDidUpdate(previous) {
    if (this.state.error && previous.path !== this.props.path) this.setState({ error: null })
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return <div className="page-intro" role="alert">
      <h1>This page could not be shown</h1>
      <p>Reloading usually fixes this, because the site may have been updated while it was open.</p>
      <p className="text-sm">{error.message || String(error)}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button variant="primary" onClick={() => location.reload()}>Reload the page</Button>
        <Button to="/overview">Go to Overview</Button>
      </div>
    </div>
  }
}
