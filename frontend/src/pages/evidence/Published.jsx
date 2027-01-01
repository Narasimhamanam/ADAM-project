import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { recorded } from '../../api/queries'
import Table from '../../components/ui/Table'
import Tag from '../../components/ui/Tag'
import { number } from '../../content/format'

const figure = label => ({ label, number: true })
const way = direction => direction > 0 ? "Higher in Alzheimer's" : direction < 0 ? "Lower in Alzheimer's" : 'Split'

export default function Published() {
  const { data } = useQuery(recorded.literature)
  if (!data) return null
  const { summary, corpus } = data
  const papers = [...new Set(data.evidence.map(({ pmid }) => pmid))]
  return <>
    <div className="page-intro"><h1>Does published research agree?</h1>
      <p>No clear pattern. This cohort points the same way as most papers for {summary.agree} of {summary.genera_with_direction} groups of bacteria, and the papers contradict each other for {summary.genera_with_conflicting_papers} of {summary.genera_compared}.</p></div>
    <section className="section"><h2>Nine groups of bacteria, paper by paper</h2>
      <p>{corpus.records.toLocaleString('en-US')} PubMed abstracts up to {corpus.cutoff} were screened. {data.papers_with_direction} studies in people said whether a group seen here was higher or lower in the disease. Groups reported by {data.min_papers} or more papers are listed.</p>
      <div className="mt-5"><Table hideCaption caption="Direction in published papers and in this cohort" columns={['Group (genus)', figure('Papers: higher'), figure('Papers: lower'), 'Most papers', 'This cohort', figure('p in this cohort'), 'Agreement']}
        rows={data.genera.map(row => [<i key="name">{row.genus}</i>, row.higher, row.lower, way(row.literature_direction), way(row.cohort_direction), number(row.p_value),
          <Tag key="tag" tone={row.agreement === null ? 'unsure' : undefined}>{row.agreement === null ? 'Papers split' : row.agreement ? 'Same' : 'Opposite'}</Tag>])}/></div>
      <p className="mt-3 prose text-sm text-muted">{data.notice} The p-values are not corrected for testing several groups.</p>
      <details className="more mt-6"><summary>The {papers.length} papers counted</summary>
        <ul className="papers">{papers.map(id => <li key={id}><a className="link" href={`https://pubmed.ncbi.nlm.nih.gov/${id}/`} target="_blank" rel="noreferrer">PubMed {id}</a></li>)}</ul></details>
    </section>
  </>
}
