import { apiRequest } from './api'

export async function listInstitutions(organizationId) {
  const query = new URLSearchParams({
    page: '0',
    size: '100',
    sortBy: 'name',
    direction: 'ASC',
  })
  const response = await apiRequest(
    `/api/v1/organizations/${encodeURIComponent(organizationId)}/institutions?${query}`,
  )
  const institutions = response.data?.data
  if (!Array.isArray(institutions)) {
    throw new Error('The server returned an invalid institution list.')
  }
  return institutions
}

export async function createInstitution(organizationId, institution) {
  const response = await apiRequest(
    `/api/v1/organizations/${encodeURIComponent(organizationId)}/institutions`,
    {
      method: 'POST',
      body: JSON.stringify(institution),
    },
  )
  return response.data
}

export async function updateInstitutionName(institutionId, name) {
  const response = await apiRequest(
    `/api/v1/institutions/${encodeURIComponent(institutionId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    },
  )
  return response.data
}
