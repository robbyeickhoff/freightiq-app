import { useState } from 'react'

type Comparison = {
  baseline: string[]
  proposal: string[]
  extraSeconds: number
  applied: { id: string; explanation: string }[]
}

export default function SharedRoadFlowPreview({ accessToken }: { accessToken: string }) {
  const [comparison, setComparison] = useState<Comparison>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function compare() {
    setLoading(true)
    setError('')
    setComparison(undefined)
    try {
      const response = await fetch('/__routing_lab/road-flow', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!response.ok) throw new Error('Comparison unavailable')
      setComparison(await response.json() as Comparison)
    } catch {
      setError('Could not compare the practice route. Try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="auth-card" aria-labelledby="shared-road-flow-title">
      <h2 id="shared-road-flow-title">Telluride road-flow comparison</h2>
      <button className="primary-button" type="button" disabled={loading} onClick={() => void compare()}>
        {loading ? 'Comparing…' : 'Compare practice route'}
      </button>
      {error && <p role="alert">{error}</p>}
      {comparison && (
        <div aria-live="polite">
          <p>{comparison.proposal.length} stops · {comparison.extraSeconds} extra estimated seconds</p>
          {comparison.applied.map(rule => <p key={rule.id}>{rule.explanation}</p>)}
          <h3>Map-only order</h3>
          <ol>{comparison.baseline.map((name, index) => <li key={index}>{name}</li>)}</ol>
          <h3>Order with shared guidance</h3>
          <ol>{comparison.proposal.map((name, index) => <li key={index}>{name}</li>)}</ol>
        </div>
      )}
    </section>
  )
}
