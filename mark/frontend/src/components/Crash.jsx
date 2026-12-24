import { Component } from 'react'
import { Button } from './ui'

/** If the page breaks, say so instead of going blank. */
export default class Crash extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <main className="grid min-h-dvh place-content-center gap-4 p-6 text-center">
        <h1 className="text-2xl font-semibold">Something broke on this page</h1>
        <p className="text-muted">Reload to continue. Anything Mark finished is in Task history.</p>
        <Button onClick={() => location.reload()}>Reload</Button>
      </main>
    )
  }
}
