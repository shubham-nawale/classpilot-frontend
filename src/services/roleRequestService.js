import { apiRequest } from './api'

export async function listRoleRequests() {
  const response = await apiRequest('/api/v1/role-requests/mine')
  return response.data
}

export async function listReviewInbox() {
  const response = await apiRequest('/api/v1/role-requests/inbox')
  return response.data
}

export async function listOrganizationAdminRequests() {
  const response = await apiRequest('/api/v1/role-requests/organization-admin')
  return response.data
}

export async function listOrganizationInstitutions(organizationId) {
  const response = await apiRequest(
    `/api/v1/role-requests/organizations/${encodeURIComponent(organizationId)}/institutions`,
  )
  return response.data
}

export async function listInstitutionClasses(institutionId) {
  const response = await apiRequest(
    `/api/v1/role-requests/institutions/${encodeURIComponent(institutionId)}/classes`,
  )
  return response.data
}

export async function submitRoleRequest(request) {
  const response = await apiRequest('/api/v1/role-requests', {
    method: 'POST',
    body: JSON.stringify(request),
  })
  return response.data
}

export async function addRoleRequestMessage(requestId, message) {
  const response = await apiRequest(`/api/v1/role-requests/${encodeURIComponent(requestId)}/messages`, {
    method: 'POST',
    body: JSON.stringify({ message }),
  })
  return response.data
}

export async function reviewRoleRequest(requestId, decision, message, expectedVersion) {
  const response = await apiRequest(`/api/v1/role-requests/${encodeURIComponent(requestId)}/review`, {
    method: 'POST',
    body: JSON.stringify({ decision, message, expectedVersion }),
  })
  return response.data
}

export async function createClass(institutionId, name, code) {
  const response = await apiRequest(
    `/api/v1/institutions/${encodeURIComponent(institutionId)}/classes`,
    { method: 'POST', body: JSON.stringify({ name, code }) },
  )
  return response.data
}

export async function assignTeacher(classId, teacherUserId) {
  return apiRequest(`/api/v1/classes/${encodeURIComponent(classId)}/teachers`, {
    method: 'POST',
    body: JSON.stringify({ teacherUserId }),
  })
}
