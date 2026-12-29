import { apiRequest } from './api'

export async function listAssignedClasses() {
  const response = await apiRequest('/api/v1/teachers/me/classes')
  return response.data
}

export async function listOrganizationClasses(organizationId) {
  const response = await apiRequest(
    `/api/v1/organizations/${encodeURIComponent(organizationId)}/learning/classes`,
  )
  return response.data
}

export async function listInstitutionLearningClasses(institutionId) {
  const response = await apiRequest(
    `/api/v1/institutions/${encodeURIComponent(institutionId)}/learning/classes`,
  )
  return response.data
}

export async function getClassDashboard(classId) {
  const response = await apiRequest(`/api/v1/classes/${encodeURIComponent(classId)}/dashboard`)
  return response.data
}

export async function getClassRoster(classId) {
  const response = await apiRequest(`/api/v1/classes/${encodeURIComponent(classId)}/students`)
  return response.data
}

export async function listClassAssessments(classId) {
  const response = await apiRequest(`/api/v1/classes/${encodeURIComponent(classId)}/assessments`)
  return response.data
}

export async function createClassAssessment(classId, assessment) {
  const response = await apiRequest(`/api/v1/classes/${encodeURIComponent(classId)}/assessments`, {
    method: 'POST',
    body: JSON.stringify(assessment),
  })
  return response.data
}

export async function saveAssessmentResults(classId, assessmentId, results) {
  const response = await apiRequest(
    `/api/v1/classes/${encodeURIComponent(classId)}/assessments/${encodeURIComponent(assessmentId)}/results`,
    { method: 'PUT', body: JSON.stringify({ results }) },
  )
  return response.data
}

export async function createStudentAchievement(classId, achievement) {
  const response = await apiRequest(`/api/v1/classes/${encodeURIComponent(classId)}/achievements`, {
    method: 'POST',
    body: JSON.stringify(achievement),
  })
  return response.data
}

export async function listClassAchievements(classId) {
  const response = await apiRequest(`/api/v1/classes/${encodeURIComponent(classId)}/achievements`)
  return response.data
}

export async function getClassAttendance(classId, date) {
  const response = await apiRequest(
    `/api/v1/classes/${encodeURIComponent(classId)}/attendance?date=${encodeURIComponent(date)}`,
  )
  return response.data
}

export async function saveClassAttendance(classId, date, entries) {
  const response = await apiRequest(`/api/v1/classes/${encodeURIComponent(classId)}/attendance`, {
    method: 'PUT',
    body: JSON.stringify({ date, entries }),
  })
  return response.data
}

export async function getStudentClassDetails(classId, studentId) {
  const response = await apiRequest(
    `/api/v1/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(studentId)}`,
  )
  return response.data
}

export async function getMyLearning() {
  const response = await apiRequest('/api/v1/students/me/learning')
  return response.data
}
