import React from 'react';
import { Layers, AlertCircle, Info } from 'lucide-react';
import ResponsiveTable from '../ui/ResponsiveTable';

function formatTaxonAbundance(val) {
  if (val !== undefined && val !== null && !isNaN(Number(val))) {
    const num = Number(val);
    return `${(num * 100).toFixed(4)}%`;
  }
  return 'Data unavailable for this sample';
}

export default function MicrobiomeProfile({ sampleData }) {
  // Species examined in the cohort analyses. No functional role is asserted for an individual sample.
  const taxaList = ['Phocaeicola dorei', 'Neglecta timonensis', 'Eubacterium rectale', 'Faecalibacterium prausnitzii']
    .map((name) => ({
      name,
      rawVal: sampleData?.secondary_covariates?.[name] ?? sampleData?.covariates?.[name],
    }));

  return (
    <section className="space-y-3 print:space-y-2">
      <div className="flex items-center justify-between border-b border-surface-700/60 pb-2 print:border-slate-200">
        <div className="flex items-center gap-2">
          <Layers size={16} className="text-teal-500 print:text-teal-700" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-surface-200 print:text-slate-800">
            Microbiome Profile (Species Relative Abundances)
          </h2>
        </div>
        <span className="text-[11px] text-surface-400 print:text-slate-500 font-mono">
          Key Metagenomic Taxa
        </span>
      </div>

      <ResponsiveTable>
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-surface-800/80 border-b border-surface-700/80 text-surface-300 print:bg-slate-100 print:text-slate-800 print:border-slate-300">
              <th className="p-3 print:p-2 font-bold">Taxon</th>
              <th className="p-3 print:p-2 font-bold">Observed Abundance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-700/60 bg-surface-850/40 print:bg-white print:divide-slate-200">
            {taxaList.map((t, idx) => (
              <tr key={idx}>
                <td className="p-3 print:p-2 font-bold text-surface-50 print:text-slate-900 italic font-sans whitespace-nowrap">
                  {t.name}
                </td>
                <td className="p-3 print:p-2 font-mono text-[11px] text-surface-300 print:text-slate-700 font-medium">
                  {formatTaxonAbundance(t.rawVal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ResponsiveTable>

      {/* Prominent Interpretation Note Caveat */}
      <div className="p-3 rounded-lg bg-surface-850/80 border border-surface-700/60 print:bg-slate-50 print:border-slate-300 text-xs text-surface-300 print:text-slate-700 leading-relaxed">
        <p className="font-bold text-[10px] uppercase tracking-wider text-teal-600 dark:text-teal-400 print:text-teal-800 mb-0.5">
          INTERPRETATION NOTE
        </p>
        <p className="text-[11px]">
          Microbial taxa are reported as associations within the multi-omic evidence framework and should not be interpreted as independent mono-causal drivers of Alzheimer's disease.
        </p>
      </div>
    </section>
  );
}
