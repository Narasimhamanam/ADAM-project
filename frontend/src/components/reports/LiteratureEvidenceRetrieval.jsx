import React from 'react';
import { BookOpen, ExternalLink } from 'lucide-react';

export default function LiteratureEvidenceRetrieval({ airaAnalysis, literatureArticles }) {
  // Only records from the verified literature index are shown.
  const citations = airaAnalysis?.citations?.length > 0
    ? airaAnalysis.citations
    : (literatureArticles || []).slice(0, 3);

  return (
    <section className="space-y-3 print:space-y-2">
      <div className="flex items-center justify-between border-b border-surface-700/60 pb-2 print:border-slate-200">
        <div className="flex items-center gap-2">
          <BookOpen size={16} className="text-teal-500 print:text-teal-700" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-surface-200 print:text-slate-800">
            Literature Evidence Retrieval (Verified PubMed Records)
          </h2>
        </div>
        <span className="text-[11px] text-surface-400 print:text-slate-500 font-mono">
          Text Similarity Matching
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        {citations.length === 0 && <p className="text-surface-400">No verified literature record was retrieved.</p>}
        {citations.map((c, idx) => {
          const id = c.pmid || c.doi || `Ref-${idx + 1}`;
          const isPmc = String(id).toUpperCase().startsWith('PMC');
          const pubmedUrl = isPmc
            ? `https://www.ncbi.nlm.nih.gov/pmc/articles/${id}/`
            : (c.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${c.pmid}/` : null);

          return (
            <div
              key={idx}
              className="p-4 rounded-xl border border-surface-700/70 bg-surface-850/80 print:bg-white print:border-slate-300 space-y-2 flex flex-col justify-between"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-teal-500/10 text-teal-400 print:bg-slate-100 print:text-slate-800 border border-teal-500/30 print:border-slate-200">
                    {id}
                  </span>
                  {c.similarity !== undefined && c.similarity !== null && (
                    <span className="font-mono text-[10px] text-surface-400 print:text-slate-600">
                      Cosine Sim: <strong className="text-surface-200 print:text-slate-900">{Number(c.similarity).toFixed(3)}</strong>
                    </span>
                  )}
                </div>

                <p className="font-bold text-surface-50 print:text-slate-900 text-xs leading-snug">
                  {c.title}
                </p>

                <p className="pt-1 text-[11px] text-surface-400 print:text-slate-600">
                  Background from another publication. It was not used to score this sample.
                </p>
              </div>

              {pubmedUrl && (
                <div className="pt-2 border-t border-surface-700/40 print:border-slate-200 flex justify-end no-print">
                  <a
                    href={pubmedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-teal-500 hover:text-teal-400 flex items-center gap-1 font-semibold"
                  >
                    <span>View in PubMed / PMC</span>
                    <ExternalLink size={11} />
                  </a>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
