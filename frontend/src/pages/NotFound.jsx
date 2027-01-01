import React from 'react'
import { useLocation, useNavigate } from 'react-router'
import Button from '../components/ui/Button'
import { ParticipantSearch } from '../components/SampleSearch'

export default function NotFound() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  return <>
    <div className="page-intro">
      <h1>There is no page at this address</h1>
      <p><strong className="break-all">{pathname}</strong> does not exist. It may have been typed wrongly, or the page was removed.</p>
    </div>
    <div className="grid max-w-md gap-6">
      <Button variant="primary" to="/overview" className="w-fit">Go to Overview</Button>
      <ParticipantSearch label="Or find a participant" onChoose={id => navigate(`/patients?participant=${id}`)}/>
    </div>
  </>
}
