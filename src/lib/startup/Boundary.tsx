import { Component, type ReactNode } from 'react'

export class Boundary extends Component<{children: ReactNode}> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }

  render() {
    if (!this.state.failed) return this.props.children
    return <main role="alert">
      <h1>Filmerra couldn’t display this page</h1>
      <p className="my-4">A rendering error interrupted Filmerra. Reloading leaves stored data intact.</p>
      <button className="primary" onClick={() => location.reload()}>Reload Filmerra</button>
    </main>
  }
}
