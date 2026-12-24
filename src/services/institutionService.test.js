import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from './api'
import {
  createInstitution,
  listInstitutions,
  updateInstitutionName,
} from './institutionService'

vi.mock('./api', () => ({
  apiRequest: vi.fn(),
}))

beforeEach(() => {
  vi.clearAllMocks()
})

describe('institution API service', () => {
  it('reads the institution page nested inside the API response', async () => {
    const institutions = [{ id: 'institution-1', name: 'North Campus' }]
    apiRequest.mockResolvedValue({
      data: { data: institutions, pagination: { page: 0, size: 100, totalElements: 1, totalPages: 1 } },
    })

    await expect(listInstitutions('org / one')).resolves.toEqual(institutions)
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/organizations/org%20%2F%20one/institutions?page=0&size=100&sortBy=name&direction=ASC',
    )
  })

  it('reports an invalid institution list response', async () => {
    apiRequest.mockResolvedValue({ data: [] })

    await expect(listInstitutions('org-1')).rejects.toThrow(
      'The server returned an invalid institution list.',
    )
  })

  it('creates an institution within the selected organization', async () => {
    const institution = { name: 'North Campus', code: 'NORTH', institutionType: 'SCHOOL' }
    apiRequest.mockResolvedValue({ data: { id: 'institution-1', ...institution } })

    await expect(createInstitution('org-1', institution)).resolves.toEqual({
      id: 'institution-1',
      ...institution,
    })
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/organizations/org-1/institutions',
      { method: 'POST', body: JSON.stringify(institution) },
    )
  })

  it('updates an institution name', async () => {
    apiRequest.mockResolvedValue({ data: { id: 'institution-1', name: 'North Campus School' } })

    await expect(updateInstitutionName('institution-1', 'North Campus School')).resolves.toEqual({
      id: 'institution-1',
      name: 'North Campus School',
    })
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/institutions/institution-1',
      { method: 'PATCH', body: JSON.stringify({ name: 'North Campus School' }) },
    )
  })
})
