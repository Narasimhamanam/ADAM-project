import React from 'react';
import { BookOpen, ExternalLink } from 'lucide-react';
import { formatReference } from './reportValues';

export default function ScientificReferences({ articles = [] }) {
  return (
    <section className="space-y-3 print:space-y-2">
      <div className="flex items-center justify-between border-b border-surface-700/60 pb-2 print:border-slate-200">
        <div className="flex items-center gap-2">
          <BookOpen size={16} className="text-teal-500 print:text-teal-700" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-surface-200 print:text-slate-800">
            Scientific Literature References
          </h2>
        </div>
        <span className="text-[11px] text-surface-400 print:text-slate-500 font-mono">
          Peer-Reviewed Citations
        </span>
      </div>

      <div className="p-4 rounded-xl border border-surface-700/70 bg-surface-850/80 print:bg-white print:border-slate-300 space-y-2.5 text-xs text-surface-300 print:text-slate-700">
        {articles.length === 0 && <p>The literature index could not be loaded.</p>}
        {articles.map((article, index) => (
          <div key={article.pmid} className="flex items-start gap-2.5 leading-relaxed">
            <span className="font-mono text-surface-400 print:text-slate-500 font-bold shrink-0">[{index + 1}]</span>
            <a
              href={`https://pubmed.ncbi.nlm.nih.gov/${article.pmid}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 hover:text-teal-400"
            >
              {formatReference(article)}
              <ExternalLink size={10} className="no-print opacity-70 inline ml-1" />
            </a>
          </div>
        ))}
      </div>
    </section>
  );
}
