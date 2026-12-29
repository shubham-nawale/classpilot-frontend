import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from './api'
import { createOrganization, listOrganizations } from './organizationService'

vi.mock('./api', () => ({
  apiRequest: vi.fn(),
}))

describe('organization service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('creates an organization through the authenticated platform endpoint', async () => {
    const organization = { id: 'org-1', name: 'North Academy', code: 'NORTH' }
    apiRequest.mockResolvedValue({ data: organization })

    await expect(createOrganization({ name: 'North Academy', code: 'NORTH' }))
      .resolves.toEqual(organization)
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/organizations', {
      method: 'POST',
      body: JSON.stringify({ name: 'North Academy', code: 'NORTH' }),
    })
  })

  it('lists organizations through the platform endpoint', async () => {
    const organizations = [{ id: 'org-1', name: 'North Academy' }]
    apiRequest.mockResolvedValue({ data: organizations })

    await expect(listOrganizations()).resolves.toEqual(organizations)
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/organizations')
  })
})
