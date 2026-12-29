import { apiRequest } from './api'

export async function getPlatformAnalytics() {
  const response = await apiRequest('/api/v1/analytics/platform')
  return response.data
}
