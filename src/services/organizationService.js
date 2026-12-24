import { apiRequest } from './api'

export async function createOrganization(organization) {
  const response = await apiRequest('/api/v1/organizations', {
    method: 'POST',
    body: JSON.stringify(organization),
  })
  return response.data
}
