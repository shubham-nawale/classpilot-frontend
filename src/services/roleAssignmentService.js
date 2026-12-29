import { apiRequest } from './api'

export async function listOrganizationRoleAssignments(organizationId) {
  const response = await apiRequest(
    `/api/v1/organizations/${encodeURIComponent(organizationId)}/role-assignments`,
  )
  return response.data
}

export async function listInstitutionRoleAssignments(institutionId) {
  const response = await apiRequest(
    `/api/v1/institutions/${encodeURIComponent(institutionId)}/role-assignments`,
  )
  return response.data
}

export async function updateRoleAssignment(assignment, role) {
  const path = assignment.scopeType === 'ORGANIZATION'
    ? `/api/v1/organizations/${encodeURIComponent(assignment.scopeId)}/role-assignments/${encodeURIComponent(assignment.userId)}`
    : `/api/v1/institutions/${encodeURIComponent(assignment.scopeId)}/role-assignments/${encodeURIComponent(assignment.userId)}`
  const response = await apiRequest(path, {
    method: 'PUT',
    body: JSON.stringify({ role, expectedVersion: assignment.version }),
  })
  return response.data
}

export async function revokeRoleAssignment(assignment) {
  const path = assignment.scopeType === 'ORGANIZATION'
    ? `/api/v1/organizations/${encodeURIComponent(assignment.scopeId)}/role-assignments/${encodeURIComponent(assignment.userId)}`
    : `/api/v1/institutions/${encodeURIComponent(assignment.scopeId)}/role-assignments/${encodeURIComponent(assignment.userId)}`
  const query = new URLSearchParams({ expectedVersion: String(assignment.version) })
  const response = await apiRequest(`${path}?${query}`, { method: 'DELETE' })
  return response.data
}
