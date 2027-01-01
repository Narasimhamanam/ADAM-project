import React from 'react';
import { describeRisk, topContributions, orMissing } from './reportValues';
import { FileCheck, CheckCircle2, AlertTriangle } from 'lucide-react';

export default function ClinicalAnalyticalSummary({ sampleData, predictionData }) {
  const risk = describeRisk(predictionData);
  const isHighRisk = risk.isHigh;

  const riskDecreasing = topContributions(predictionData, 'decreasing');
  const riskIncreasing = topContributions(predictionData, 'increasing');

  const cfs = sampleData?.clinical_frailty_scale ?? sampleData?.covariates?.clinical_frailty_scale;

  return (
    <section className="space-y-3 print:space-y-2">
      <div className="flex items-center justify-between border-b border-surface-700/60 pb-2 print:border-slate-200">
        <div className="flex items-center gap-2">
          <FileCheck size={16} className="text-teal-500 print:text-teal-700" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-surface-200 print:text-slate-800">
            Clinical-Style Analytical Summary
          </h2>
        </div>
        <span className="text-[11px] text-surface-400 print:text-slate-500 font-mono">
          Dynamic Evidence-Based Synthesis
        </span>
      </div>

      <div className="p-4 rounded-xl border border-surface-700/70 bg-surface-850/80 print:bg-white print:border-slate-300 space-y-2.5 text-xs text-surface-200 print:text-slate-800">
        <ul className="space-y-2 list-none">
          <li className="flex items-start gap-2.5">
            <span className="w-1.5 h-1.5 rounded-full bg-teal-500 print:bg-teal-700 mt-1.5 shrink-0"></span>
            <span>
              <strong>Model Assessment:</strong>{' '}
              {risk.available ? (
                <>
                  Model-predicted risk is{' '}
                  <strong className={isHighRisk ? 'text-amber-500 dark:text-amber-400 print:text-amber-700' : 'text-emerald-500 dark:text-emerald-400 print:text-emerald-700'}>
                    {isHighRisk ? 'elevated' : 'low'} ({risk.percent})
                  </strong>{' '}
                  based on the uncalibrated XGBoost score.
                </>
              ) : 'No model prediction is available for this sample.'}
            </span>
          </li>

          {riskDecreasing.length > 0 && (
            <li className="flex items-start gap-2.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 print:bg-emerald-700 mt-1.5 shrink-0"></span>
              <span>
                <strong>Risk-Decreasing Contributions:</strong> Largest negative contributions to the model score:{' '}
                <span className="font-mono text-[11px] text-surface-300 print:text-slate-700 font-semibold">
                  {riskDecreasing.join(', ')}
                </span>.
              </span>
            </li>
          )}

          {riskIncreasing.length > 0 && (
            <li className="flex items-start gap-2.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 print:bg-amber-700 mt-1.5 shrink-0"></span>
              <span>
                <strong>Risk-Increasing Contributions:</strong> Largest positive contributions to the model score:{' '}
                <span className="font-mono text-[11px] text-surface-300 print:text-slate-700 font-semibold">
                  {riskIncreasing.join(', ')}
                </span>.
              </span>
            </li>
          )}

          <li className="flex items-start gap-2.5">
            <span className="w-1.5 h-1.5 rounded-full bg-teal-500 print:bg-teal-700 mt-1.5 shrink-0"></span>
            <span>
              <strong>Recorded Frailty:</strong> Clinical frailty is recorded at{' '}
              <strong>CFS {orMissing(cfs, ' / 9')}</strong> and is a model input, not a diagnosis.
            </span>
          </li>

          <li className="flex items-start gap-2.5">
            <span className="w-1.5 h-1.5 rounded-full bg-teal-500 print:bg-teal-700 mt-1.5 shrink-0"></span>
            <span>
              <strong>Literature:</strong> Retrieved summaries are background only. They do not validate this sample’s score.
            </span>
          </li>
        </ul>
      </div>
    </section>
  );
}
