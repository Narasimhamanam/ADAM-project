import { describe, it, expect } from 'vitest'
import { AxiosError } from 'axios'
import { apiClient } from './client'

const refuse = (status, data) => ({
  adapter: async (config) => {
    throw new AxiosError(`Request failed with status code ${status}`, 'ERR', config, null, { status, data, headers: {}, config })
  },
})

describe('apiClient errors', () => {
  it('keeps the status so pages can tell "not found" from "unavailable"', async () => {
    const error = await apiClient.get('/samples/NOPE', refuse(404, { detail: 'Sample not found' })).catch((e) => e)
    expect(error.response.status).toBe(404)
    expect(error.message).toBe('Sample not found')
  })

  it('shows readable text when the server returns a list of validation errors', async () => {
    const error = await apiClient.post('/ml/predict', {}, refuse(422, { detail: [{ msg: 'Field required' }] })).catch((e) => e)
    expect(error.message).toBe('Field required')
  })
})
