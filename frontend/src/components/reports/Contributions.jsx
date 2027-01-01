import React from 'react'
import { featureName, isSpecies } from '../../content/features'
import Term from '../ui/Term'
import { MISSING, signed } from '../../content/format'

/** What moved one score up or down, largest first. features: { feature, feature_value, shap_value }. */
export default function Contributions({ features, model = 'xgboost', limit = 8 }) {
  const rows = (features ?? []).slice(0, limit)
  if (!rows.length) return <p>No breakdown is available for this score.</p>
  const largest = Math.max(...rows.map(row => Math.abs(row.shap_value)))
  return <figure className="contributions">
    <figcaption><span data-push="down">Pushes the score down</span><span data-push="up">Pushes the score up</span></figcaption>
    <ol>
      {rows.map(({ feature, feature_value: value, shap_value: push }) => <li key={feature} data-push={push < 0 ? 'down' : 'up'}>
        <div className="min-w-0"><span className={`font-semibold ${isSpecies(feature) ? 'italic' : ''}`}>{featureName(feature)}</span>
          <span className="block text-sm text-muted">{value == null ? MISSING : `Recorded value ${Number(value.toFixed(2))}`}</span></div>
        <div className="contribution-axis" aria-hidden="true"><span style={{ '--size': `${Math.abs(push) / largest * 50}%` }}/></div>
        <span className="figure text-sm text-right">{signed(push, 2)}</span>
      </li>)}
    </ol>
    <p className="text-sm text-muted">Values are {model === 'logisticregression' ? 'coefficient' : <Term term="shap"/>} contributions in {model === 'randomforest' ? 'probability' : <Term term="logodds">log odds</Term>}. They show how the model added up this score, not what causes Alzheimer&apos;s.</p>
  </figure>
}
