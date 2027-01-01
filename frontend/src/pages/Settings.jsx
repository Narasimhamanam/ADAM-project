import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiUrl } from '../api/http'
import { queries } from '../api/queries'
import Loaded from '../components/ui/Loaded'
import ThemePicker from '../components/ui/ThemePicker'

export default function Settings() {
  const system = useQuery(queries.system())
  return <>
    <div className="page-intro"><h1>Settings</h1></div>
    <section className="section"><h2>Theme</h2>
      <p>System follows your device. Printed pages are always light.</p>
      <div className="mt-4 w-fit"><ThemePicker name="theme-settings"/></div></section>
    <section className="section"><h2>About this server</h2>
      <div className="mt-4"><Loaded query={system} what="server details" height="8rem">{info => <dl className="facts">
        {[['Application', info.app_name], ['Version', info.version], ['Environment', info.environment], ['Python', info.python_version?.split(' ')[0]],
          ['System', [info.platform_system, info.platform_release].filter(Boolean).join(' ')], ['Vector search', info.pgvector_enabled ? 'On' : 'Off']].filter(([, value]) => value)
          .map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>}</Loaded></div></section>
    <section className="section"><h2>For developers</h2>
      <p>The same data is available through the API. <a className="link" href={apiUrl('/docs').replace('/api/docs', '/docs')} target="_blank" rel="noreferrer">Open the API reference</a></p></section>
  </>
}
