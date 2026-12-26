import { apiRequest } from './api'

export async function listInstitutionStudents(institutionId) {
  const response = await apiRequest(`/api/v1/institutions/${encodeURIComponent(institutionId)}/students`)
  return response.data
}

export async function listInstitutionStudentRoster(institutionId) {
  const response = await apiRequest(`/api/v1/institutions/${encodeURIComponent(institutionId)}/students/roster`)
  return response.data
}

export async function updateStudent(institutionId, profileId, student) {
  const response = await apiRequest(
    `/api/v1/institutions/${encodeURIComponent(institutionId)}/students/${encodeURIComponent(profileId)}`,
    { method: 'PUT', body: JSON.stringify(student) },
  )
  return response.data
}

async function uploadWorkbook(institutionId, path, file) {
  const form = new FormData()
  form.append('file', file)
  const response = await apiRequest(
    `/api/v1/institutions/${encodeURIComponent(institutionId)}/students/import${path}`,
    { method: 'POST', body: form },
  )
  return response.data
}

export async function previewStudentImport(institutionId, file) {
  return uploadWorkbook(institutionId, '/preview', file)
}

export async function importStudents(institutionId, file) {
  return uploadWorkbook(institutionId, '', file)
}

export async function downloadStudentImportTemplate(institutionId) {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
  const token = window.sessionStorage.getItem('classpilot.auth.token')
  const response = await fetch(
    `${baseUrl}/api/v1/institutions/${encodeURIComponent(institutionId)}/students/import/template`,
    { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' } },
  )
  if (!response.ok) {
    let message = `Template download failed (${response.status}).`
    try {
      const payload = await response.json()
      message = payload.message || message
    } catch {
      // Preserve the HTTP status message for non-JSON errors.
    }
    throw new Error(message)
  }
  return response.blob()
}
