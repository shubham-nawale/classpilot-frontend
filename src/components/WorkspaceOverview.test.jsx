import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import WorkspaceOverview from './WorkspaceOverview'
import {
  listClassSections,
  listInstitutionClasses,
  listOrganizationInstitutions,
  listReviewInbox,
  listRoleRequests,
} from '../services/roleRequestService'
import { listInstitutionStudentRoster } from '../services/studentService'
import { getPlatformAnalytics } from '../services/analyticsService'

vi.mock('../services/roleRequestService', () => ({
  listClassSections: vi.fn(),
  listInstitutionClasses: vi.fn(),
  listOrganizationInstitutions: vi.fn(),
  listReviewInbox: vi.fn(),
  listRoleRequests: vi.fn(),
}))

vi.mock('../services/studentService', () => ({
  listInstitutionStudentRoster: vi.fn(),
}))

vi.mock('../services/analyticsService', () => ({
  getPlatformAnalytics: vi.fn(),
}))

const organization = {
  organizationId: 'org-1',
  name: 'North Academy',
  institutions: [{
    institutionId: 'institution-1',
    name: 'North Campus',
    roles: ['ROLE_TEACHER'],
  }],
}

beforeEach(() => {
  vi.clearAllMocks()
  listRoleRequests.mockResolvedValue([{ id: 'request-1', status: 'PENDING' }])
  listReviewInbox.mockResolvedValue([{ id: 'request-2', status: 'NEEDS_INFORMATION' }])
  listOrganizationInstitutions.mockResolvedValue([
    { id: 'institution-1', name: 'North Campus', roles: ['ROLE_TEACHER'] },
  ])
  listInstitutionClasses.mockResolvedValue([
    { id: 'class-1', name: 'Standard 5' },
    { id: 'class-2', name: 'Standard 6' },
  ])
  listClassSections.mockImplementation(async (classId) => (
    classId === 'class-1' ? [{ id: 'division-a' }, { id: 'division-b' }] : [{ id: 'division-c' }]
  ))
  listInstitutionStudentRoster.mockResolvedValue([
    { studentId: 'student-1', classPlacements: [{ className: 'Standard 5' }] },
    { studentId: 'student-2', classPlacements: [{ className: 'Standard 5' }] },
  ])
  getPlatformAnalytics.mockResolvedValue({
    organizations: 3,
    institutions: 4,
    classes: 18,
    divisions: 54,
    students: 120,
  })
})

describe('workspace overview analytics', () => {
  it('keeps teachers on their assigned-class dashboard instead of loading institution-wide records', async () => {
    const onNavigate = vi.fn()
    render(<WorkspaceOverview
      authContext={{
        activeOrganizationId: 'org-1',
        organizations: [organization],
        roles: ['ROLE_TEACHER'],
      }}
      onNavigate={onNavigate}
    />)

    expect(await screen.findByText('Your open requests')).toBeTruthy()
    expect(screen.queryByText('Students')).toBeNull()
    expect(screen.queryByText('Classes')).toBeNull()
    expect(within(screen.getByText('Your open requests').closest('.overview-metric')).getByText('1')).toBeTruthy()
    expect(within(screen.getByText('Awaiting your review').closest('.overview-metric')).getByText('1')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Open my classes' })).toBeTruthy()
    expect(screen.getByText(/Updates automatically every 30 seconds/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Open my classes' }))
    expect(onNavigate).toHaveBeenCalledWith('learning')
    expect(listInstitutionStudentRoster).not.toHaveBeenCalled()
    expect(listInstitutionClasses).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Refresh now' }))
    await waitFor(() => {
      expect(listRoleRequests).toHaveBeenCalledTimes(2)
    })
  })

  it('does not request student roster data for a student account', async () => {
    render(<WorkspaceOverview
      authContext={{
        activeOrganizationId: 'org-1',
        organizations: [{
          ...organization,
          institutions: [{ ...organization.institutions[0], roles: ['ROLE_STUDENT'] }],
        }],
        roles: ['ROLE_STUDENT'],
      }}
      onNavigate={vi.fn()}
    />)

    expect(await screen.findByText('Your open requests')).toBeTruthy()
    expect(screen.queryByText('Students')).toBeNull()
    expect(listInstitutionStudentRoster).not.toHaveBeenCalled()
    expect(listInstitutionClasses).not.toHaveBeenCalled()
    expect(listOrganizationInstitutions).not.toHaveBeenCalled()
    expect(getPlatformAnalytics).not.toHaveBeenCalled()
  })

  it('loads institution-admin analytics only for institutions where they have an active admin role', async () => {
    const institutionAdminOrganization = {
      ...organization,
      institutions: [
        { institutionId: 'institution-1', name: 'Other Campus', roles: ['ROLE_TEACHER'] },
        { institutionId: 'institution-2', name: 'Bhodhegaon Highschool', roles: ['ROLE_INSTITUTION_ADMIN'] },
      ],
    }
    render(<WorkspaceOverview
      authContext={{
        activeOrganizationId: 'org-1',
        organizations: [institutionAdminOrganization],
        roles: ['ROLE_INSTITUTION_ADMIN'],
      }}
      onNavigate={vi.fn()}
    />)

    expect(await screen.findByText('Bhodhegaon Highschool')).toBeTruthy()
    await waitFor(() => {
      expect(listInstitutionClasses).toHaveBeenCalledWith('institution-2')
      expect(listInstitutionStudentRoster).toHaveBeenCalledWith('institution-2')
    })
    expect(listOrganizationInstitutions).not.toHaveBeenCalled()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows database-wide counts for platform administrators without organization memberships', async () => {
    render(<WorkspaceOverview
      authContext={{
        activeOrganizationId: null,
        organizations: [],
        roles: ['ROLE_SUPER_ADMIN'],
      }}
      onNavigate={vi.fn()}
    />)

    const expectedCounts = {
      Organizations: '3',
      Institutions: '4',
      Classes: '18',
      Divisions: '54',
      Students: '120',
    }
    for (const [label, count] of Object.entries(expectedCounts)) {
      const metric = screen.getByText(label).closest('.overview-metric')
      await waitFor(() => expect(within(metric).getByText(count)).toBeTruthy())
    }
    expect(screen.queryByText('Select an institution')).toBeNull()
    expect(screen.queryByText('Students by class')).toBeNull()
    expect(getPlatformAnalytics).toHaveBeenCalled()
  })

  it('does not display zero totals when the platform analytics request fails', async () => {
    getPlatformAnalytics.mockRejectedValueOnce(new Error('Platform analytics unavailable'))
    render(<WorkspaceOverview
      authContext={{
        activeOrganizationId: null,
        organizations: [],
        roles: ['ROLE_SUPER_ADMIN'],
      }}
      onNavigate={vi.fn()}
    />)

    expect((await screen.findByRole('alert')).textContent).toContain('Platform analytics unavailable')
    const organizationsMetric = screen.getByText('Organizations').closest('.overview-metric')
    expect(within(organizationsMetric).getByText('—')).toBeTruthy()
    expect(within(organizationsMetric).queryByText('0')).toBeNull()
  })
})
