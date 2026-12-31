import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import RoleRequestCenter from './RoleRequestCenter'
import {
  addRoleRequestMessage,
  assignTeacher,
  createClass,
  createClassSection,
  listActiveOrganizations,
  listClassSections,
  listInstitutionClasses,
  listOrganizationAdminRequests,
  listOrganizationInstitutions,
  listReviewInbox,
  listRoleRequests,
  reviewRoleRequest,
  submitRoleRequest,
  updateRoleRequest,
} from '../services/roleRequestService'

vi.mock('../services/roleRequestService', () => ({
  addRoleRequestMessage: vi.fn(),
  assignTeacher: vi.fn(),
  createClass: vi.fn(),
  createClassSection: vi.fn(),
  listActiveOrganizations: vi.fn(),
  listClassSections: vi.fn(),
  listInstitutionClasses: vi.fn(),
  listOrganizationAdminRequests: vi.fn(),
  listOrganizationInstitutions: vi.fn(),
  listReviewInbox: vi.fn(),
  listRoleRequests: vi.fn(),
  reviewRoleRequest: vi.fn(),
  submitRoleRequest: vi.fn(),
  updateRoleRequest: vi.fn(),
}))

const studentRequest = {
  id: 'request-student-1',
  requesterUserId: 'student-user-id',
  requesterUsername: 'sam.student',
  requesterName: 'Sam Student',
  organizationId: 'org-1',
  organizationName: 'North Academy',
  institutionId: 'institution-1',
  institutionName: 'North Campus',
  classId: 'class-1',
  className: 'Grade 8A',
  sectionId: 'section-a',
  sectionName: 'Division A',
  requestedRole: 'STUDENT',
  status: 'PENDING',
  createdAt: '2026-12-20T10:00:00Z',
  updatedAt: '2026-12-20T10:00:00Z',
  resolvedAt: null,
  version: 3,
  messages: [],
}

function authContext(roles = ['ROLE_USER']) {
  return {
    username: 'sam.student',
    roles,
    activeOrganizationId: null,
    organizations: [],
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  listRoleRequests.mockResolvedValue([])
  listActiveOrganizations.mockResolvedValue([
    { id: 'org-1', name: 'North Academy', code: 'NORTH' },
    { id: 'org-admin', name: 'Admin Academy', code: 'ADMIN' },
  ])
  listReviewInbox.mockResolvedValue([])
  listOrganizationAdminRequests.mockResolvedValue([])
  listOrganizationInstitutions.mockResolvedValue([
    { id: 'institution-1', name: 'North Campus', code: 'NORTH' },
  ])
  listInstitutionClasses.mockResolvedValue([
    { id: 'class-1', name: 'Grade 8A', code: 'G8A', institutionId: 'institution-1' },
  ])
  listClassSections.mockResolvedValue([
    { id: 'section-a', name: 'Division A', code: 'A' },
  ])
  submitRoleRequest.mockResolvedValue(studentRequest)
  createClassSection.mockResolvedValue({ id: 'section-a' })
  reviewRoleRequest.mockResolvedValue({ ...studentRequest, status: 'APPROVED' })
  updateRoleRequest.mockResolvedValue({
    ...studentRequest,
    requestedRole: 'TEACHER',
    classId: null,
    className: null,
    version: 4,
  })
})

describe('role request UI', () => {
  it('limits institution admins to creating classes in their assigned institution', async () => {
    const user = userEvent.setup()
    const context = authContext(['ROLE_USER', 'ROLE_INSTITUTION_ADMIN'])
    context.activeOrganizationId = 'org-1'
    context.organizations = [{
      organizationId: 'org-1',
      institutions: [
        {
          institutionId: 'institution-1',
          name: 'North Campus',
          roles: ['ROLE_INSTITUTION_ADMIN'],
        },
        {
          institutionId: 'institution-2',
          name: 'South Campus',
          roles: ['ROLE_TEACHER'],
        },
      ],
    }]
    render(<RoleRequestCenter authContext={context} />)

    await user.click(screen.getByRole('tab', { name: /Classes/ }))

    const institutionSelects = screen.getAllByLabelText('Your institution')
    expect(Array.from(institutionSelects[0].options).map((option) => option.textContent))
      .toEqual(['Choose an institution', 'North Campus'])
    expect(screen.queryByLabelText('Organization ID')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Find institutions' })).toBeNull()
    expect(listOrganizationInstitutions).not.toHaveBeenCalled()
    await user.selectOptions(institutionSelects[0], 'institution-1')
    await user.type(screen.getByLabelText('Class name'), 'Grade 9')
    await user.type(screen.getByLabelText('Class code'), 'G9')
    await user.click(screen.getByRole('button', { name: 'Create class' }))

    await waitFor(() => expect(createClass).toHaveBeenCalledWith(
      'institution-1',
      'Grade 9',
      'G9',
    ))
    await user.selectOptions(screen.getByLabelText('Class / grade'), 'class-1')
    await user.type(screen.getByLabelText('Division name'), 'Division A')
    await user.type(screen.getByLabelText('Division code'), 'A')
    await user.click(screen.getByRole('button', { name: 'Create division' }))
    await waitFor(() => expect(createClassSection).toHaveBeenCalledWith(
      'class-1',
      'Division A',
      'A',
    ))
  }, 15000)

  it('lets an institution admin designate a teacher for one division and subject', async () => {
    const user = userEvent.setup()
    const context = authContext(['ROLE_USER', 'ROLE_INSTITUTION_ADMIN'])
    context.activeOrganizationId = 'org-1'
    context.organizations = [{
      organizationId: 'org-1',
      institutions: [{
        institutionId: 'institution-1',
        name: 'North Campus',
        roles: ['ROLE_INSTITUTION_ADMIN'],
      }],
    }]
    render(<RoleRequestCenter authContext={context} />)

    await user.click(screen.getByRole('tab', { name: /Classes/ }))
    await user.selectOptions(screen.getAllByLabelText('Your institution')[2], 'institution-1')
    await waitFor(() => expect(screen.getByLabelText('Class').options).toHaveLength(2))
    await user.selectOptions(await screen.findByLabelText('Class'), 'class-1')
    await user.click(screen.getByLabelText('Assign as class teacher'))
    await user.selectOptions(await screen.findByLabelText('Division'), 'section-a')
    await user.type(screen.getByLabelText('Teaching subject'), 'Mathematics')
    await user.type(screen.getByLabelText('Teacher user ID'), 'teacher-user-1')
    await user.click(screen.getByRole('button', { name: 'Assign teacher' }))

    await waitFor(() => expect(assignTeacher).toHaveBeenCalledWith(
      'class-1',
      'teacher-user-1',
      {
        classTeacher: true,
        sectionId: 'section-a',
        teachingSubject: 'Mathematics',
      },
    ))
    expect(await screen.findByRole('status')).toBeTruthy()
  })

  it('creates missing Standards 5 to 10 and divisions A, B, and C', async () => {
    const user = userEvent.setup()
    const context = authContext(['ROLE_USER', 'ROLE_INSTITUTION_ADMIN'])
    context.activeOrganizationId = 'org-1'
    context.organizations = [{
      organizationId: 'org-1',
      institutions: [{
        institutionId: 'institution-1',
        name: 'North Campus',
        roles: ['ROLE_INSTITUTION_ADMIN'],
      }],
    }]
    listInstitutionClasses.mockResolvedValue([])
    listClassSections.mockResolvedValue([])
    createClass.mockImplementation(async (institutionId, name, code) => ({
      id: `class-${code}`,
      institutionId,
      name,
      code,
    }))
    render(<RoleRequestCenter authContext={context} />)

    await user.click(screen.getByRole('tab', { name: /Classes/ }))
    await user.selectOptions(screen.getAllByLabelText('Your institution')[0], 'institution-1')
    await user.click(screen.getByRole('button', { name: 'Set up standards 5–10' }))

    expect(await screen.findByText('Standards 5–10 are ready, each with divisions A, B, and C.')).toBeTruthy()
    expect(createClass).toHaveBeenCalledTimes(6)
    expect(createClass).toHaveBeenNthCalledWith(1, 'institution-1', 'Standard 5', 'STD-5')
    expect(createClass).toHaveBeenNthCalledWith(6, 'institution-1', 'Standard 10', 'STD-10')
    expect(createClassSection).toHaveBeenCalledTimes(18)
    expect(createClassSection).toHaveBeenNthCalledWith(1, 'class-STD-5', 'Division A', 'A')
    expect(createClassSection).toHaveBeenNthCalledWith(18, 'class-STD-10', 'Division C', 'C')
  })

  it('lets requesters edit the role and scope of an open request', async () => {
    listRoleRequests.mockResolvedValue([studentRequest])
    const user = userEvent.setup()
    render(<RoleRequestCenter authContext={authContext()} />)

    await user.click(screen.getByRole('tab', { name: /My requests/ }))
    await user.click(await screen.findByRole('button', { name: 'Edit request' }))
    await user.selectOptions(screen.getByLabelText('Requested role'), 'TEACHER')
    await user.click(screen.getByRole('button', { name: 'Save request' }))

    await waitFor(() => expect(updateRoleRequest).toHaveBeenCalledWith(
      studentRequest.id,
      {
        organizationId: 'org-1',
        role: 'TEACHER',
        institutionId: 'institution-1',
        classId: null,
        sectionId: null,
        expectedVersion: 3,
        studentDateOfBirth: null,
        studentGender: null,
        guardianName: null,
        guardianRelationship: null,
        guardianPhone: null,
        guardianEmail: null,
      },
    ))
    expect(await screen.findByText('Role request updated.')).toBeTruthy()
    expect(screen.getByText('Teacher')).toBeTruthy()
  })

  it('submits student requests with a section and core guardian details', async () => {
    const user = userEvent.setup()
    render(<RoleRequestCenter authContext={authContext()} />)

    await user.type(screen.getByLabelText('Search organizations'), 'North')
    expect(await screen.findByRole('button', { name: 'North Academy (NORTH)' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'North Academy (NORTH)' }))
    await screen.findByRole('option', { name: 'North Academy (NORTH)' })
    await user.selectOptions(screen.getByLabelText('Organization'), 'org-1')
    await user.selectOptions(screen.getByLabelText('Requested role'), 'STUDENT')
    await screen.findByRole('option', { name: 'North Campus (NORTH)' })
    await user.selectOptions(screen.getByLabelText('Institution'), 'institution-1')
    await waitFor(() => expect(listInstitutionClasses).toHaveBeenCalledWith('institution-1'))
    await user.selectOptions(await screen.findByLabelText('Class / grade'), 'class-1')
    await waitFor(() => expect(listClassSections).toHaveBeenCalledWith('class-1'))
    await user.selectOptions(await screen.findByLabelText('Division / section'), 'section-a')
    await user.type(screen.getByLabelText('Date of birth'), '2012-04-12')
    await user.type(screen.getByLabelText('Guardian name'), 'Alex Student')
    await user.type(screen.getByLabelText('Guardian relationship'), 'Parent')
    await user.type(screen.getByLabelText('Guardian phone'), '5551234567')
    await user.type(screen.getByLabelText(/Note for the reviewer/), 'I am enrolled in Grade 8A.')
    await user.click(screen.getByRole('button', { name: 'Submit request' }))

    await waitFor(() => {
      expect(submitRoleRequest).toHaveBeenCalledWith({
        organizationId: 'org-1',
        role: 'STUDENT',
        institutionId: 'institution-1',
        classId: 'class-1',
        sectionId: 'section-a',
        studentDateOfBirth: '2012-04-12',
        studentGender: null,
        guardianName: 'Alex Student',
        guardianRelationship: 'Parent',
        guardianPhone: '5551234567',
        guardianEmail: null,
        message: 'I am enrolled in Grade 8A.',
      })
    })
    expect((await screen.findByRole('status')).textContent).toContain(
      'Your role request was submitted to the appropriate reviewers.',
    )
  })

  it('submits organization admin requests without institution scope', async () => {
    const user = userEvent.setup()
    render(<RoleRequestCenter authContext={authContext()} />)

    await screen.findByRole('option', { name: 'Admin Academy (ADMIN)' })
    await user.selectOptions(screen.getByLabelText('Organization'), 'org-admin')
    await user.selectOptions(screen.getByLabelText('Requested role'), 'ORGANIZATION_ADMIN')
    expect(screen.getByText(/reviewed by the ClassPilot Super Admin/i)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Submit request' }))

    await waitFor(() => expect(submitRoleRequest).toHaveBeenCalledWith({
      organizationId: 'org-admin',
      role: 'ORGANIZATION_ADMIN',
      institutionId: null,
      classId: null,
      sectionId: null,
      studentDateOfBirth: null,
      studentGender: null,
      guardianName: null,
      guardianRelationship: null,
      guardianPhone: null,
      guardianEmail: null,
      message: null,
    }))
  })

  it('submits institution admin requests with institution scope', async () => {
    const user = userEvent.setup()
    listOrganizationInstitutions.mockResolvedValue([
      { id: 'institution-1', name: 'North Campus', code: 'NORTH' },
      { id: 'institution-2', name: 'South Campus', code: 'SOUTH' },
    ])
    render(<RoleRequestCenter authContext={authContext()} />)

    await screen.findByRole('option', { name: 'North Academy (NORTH)' })
    await user.selectOptions(screen.getByLabelText('Organization'), 'org-1')
    await user.selectOptions(screen.getByLabelText('Requested role'), 'INSTITUTION_ADMIN')
    expect(await screen.findByRole('option', { name: 'North Campus (NORTH)' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'South Campus (SOUTH)' })).toBeTruthy()
    await user.type(screen.getByLabelText('Search institutions'), 'south')
    expect(await screen.findByRole('button', { name: 'South Campus (SOUTH)' })).toBeTruthy()
    expect(screen.queryByRole('option', { name: 'North Campus (NORTH)' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'South Campus (SOUTH)' }))
    expect(screen.getByLabelText('Institution').value).toBe('institution-2')
    await user.click(screen.getByRole('button', { name: 'Submit request' }))

    await waitFor(() => expect(submitRoleRequest).toHaveBeenCalledWith({
      organizationId: 'org-1',
      role: 'INSTITUTION_ADMIN',
      institutionId: 'institution-2',
      classId: null,
      sectionId: null,
      studentDateOfBirth: null,
      studentGender: null,
      guardianName: null,
      guardianRelationship: null,
      guardianPhone: null,
      guardianEmail: null,
      message: null,
    }))
  })

  it('shows the username and role of the organization admins reviewing an institution admin request', async () => {
    listRoleRequests.mockResolvedValue([{
      ...studentRequest,
      requestedRole: 'INSTITUTION_ADMIN',
      classId: null,
      className: null,
      reviewRecipients: [
        { username: 'north.owner', role: 'ORGANIZATION_OWNER' },
        { username: 'north.admin', role: 'ORGANIZATION_ADMIN' },
      ],
    }])
    const user = userEvent.setup()
    render(<RoleRequestCenter authContext={authContext()} />)

    await user.click(screen.getByRole('tab', { name: /My requests/ }))

    const card = await screen.findByRole('article')
    expect(within(card).getByText('@north.owner (Organization owner), @north.admin (Organization admin)')).toBeTruthy()
  })

  it('offers students a dashboard action after their enrollment request is approved', async () => {
    const user = userEvent.setup()
    const onOpenStudentDashboard = vi.fn()
    listRoleRequests.mockResolvedValue([{ ...studentRequest, status: 'APPROVED' }])
    render(
      <RoleRequestCenter
        authContext={authContext()}
        onOpenStudentDashboard={onOpenStudentDashboard}
      />,
    )

    await user.click(screen.getByRole('tab', { name: /My requests/ }))
    await user.click(await screen.findByRole('button', { name: 'Open student dashboard' }))

    expect(onOpenStudentDashboard).toHaveBeenCalledWith('org-1')
  })

  it('lets platform admins review Institution Admin requests with full organization and institution details', async () => {
    const request = {
      ...studentRequest,
      id: 'request-institution-admin',
      requesterUsername: 'new.institution.admin',
      requesterName: 'New Institution Admin',
      requestedRole: 'INSTITUTION_ADMIN',
      classId: null,
      className: null,
      version: 5,
    }
    listReviewInbox.mockResolvedValue([request])
    const user = userEvent.setup()
    render(<RoleRequestCenter authContext={authContext(['ROLE_USER', 'ROLE_ADMIN', 'ROLE_SUPER_ADMIN'])} />)

    const notification = await screen.findByText('1 Institution Admin request is awaiting your review.')
    await user.click(within(notification.closest('[role="status"]'))
      .getByRole('button', { name: 'Review requests' }))

    const card = screen.getByRole('article')
    expect(within(card).getByText('New Institution Admin')).toBeTruthy()
    expect(within(card).getByText('@new.institution.admin · User ID: student-user-id')).toBeTruthy()
    expect(within(card).getByText('Organization ID: org-1')).toBeTruthy()
    expect(within(card).getByText('Institution ID: institution-1')).toBeTruthy()
    await user.type(within(card).getByLabelText('Reviewer note'), 'Verified appointment.')
    await user.click(within(card).getByRole('button', { name: 'Approve role' }))

    await waitFor(() => expect(reviewRoleRequest).toHaveBeenCalledWith(
      'request-institution-admin',
      'APPROVE',
      'Verified appointment.',
      5,
    ))
  })

  it('notifies Organization Admins when Institution Admin requests are in their inbox', async () => {
    listReviewInbox.mockResolvedValue([{
      ...studentRequest,
      requestedRole: 'INSTITUTION_ADMIN',
      classId: null,
      className: null,
    }])
    render(<RoleRequestCenter authContext={{
      ...authContext(['ROLE_USER', 'ROLE_ADMIN']),
      activeOrganizationId: 'org-1',
    }} />)

    expect(await screen.findByText('1 Institution Admin request is awaiting your review.')).toBeTruthy()
    expect(listReviewInbox).toHaveBeenCalled()
  })

  it('notifies Super Admins about organization admin requests and opens the review inbox', async () => {
    listReviewInbox.mockResolvedValue([{
      ...studentRequest,
      id: 'request-admin-1',
      requesterUsername: 'alex.admin',
      requesterName: 'Alex Admin',
      requestedRole: 'ORGANIZATION_ADMIN',
      institutionId: null,
      institutionName: null,
      classId: null,
      className: null,
    }])
    const user = userEvent.setup()
    render(<RoleRequestCenter authContext={authContext(['ROLE_USER', 'ROLE_ADMIN', 'ROLE_SUPER_ADMIN'])} />)

    const notification = await screen.findByText(
      '1 organization administrator request is awaiting your review.',
    )
    const notificationContainer = notification.closest('[role="status"]')
    expect(notification.textContent).toContain(
      '1 organization administrator request is awaiting your review.',
    )
    expect(listReviewInbox).toHaveBeenCalled()

    await user.click(within(notificationContainer).getByRole('button', { name: 'Review requests' }))

    expect(screen.getByRole('tab', { name: /Review inbox/ }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('Alex Admin')).toBeTruthy()
    expect(screen.getByText('Organization admin')).toBeTruthy()
  })

  it('shows green request status when every organization admin request is approved', async () => {
    listOrganizationAdminRequests.mockResolvedValue([
      { ...studentRequest, requestedRole: 'ORGANIZATION_ADMIN', status: 'APPROVED' },
      { ...studentRequest, id: 'request-admin-2', requestedRole: 'ORGANIZATION_ADMIN', status: 'APPROVED' },
    ])
    render(<RoleRequestCenter authContext={authContext(['ROLE_USER', 'ROLE_SUPER_ADMIN'])} />)

    const status = await screen.findByRole('status', { name: 'Organization admin requests: All approved' })
    expect(status.className).toContain('admin-request-status-approved')
  })

  it('shows orange request status when some organization admin requests are pending', async () => {
    listOrganizationAdminRequests.mockResolvedValue([
      { ...studentRequest, requestedRole: 'ORGANIZATION_ADMIN', status: 'APPROVED' },
      { ...studentRequest, id: 'request-admin-2', requestedRole: 'ORGANIZATION_ADMIN', status: 'PENDING' },
    ])
    render(<RoleRequestCenter authContext={authContext(['ROLE_USER', 'ROLE_SUPER_ADMIN'])} />)

    const status = await screen.findByRole('status', { name: 'Organization admin requests: 1 pending' })
    expect(status.className).toContain('admin-request-status-pending')
  })

  it('shows red request status when no organization admin request has been approved', async () => {
    listOrganizationAdminRequests.mockResolvedValue([
      { ...studentRequest, requestedRole: 'ORGANIZATION_ADMIN', status: 'DECLINED' },
    ])
    render(<RoleRequestCenter authContext={authContext(['ROLE_USER', 'ROLE_SUPER_ADMIN'])} />)

    const status = await screen.findByRole('status', { name: 'Organization admin requests: No approvals yet' })
    expect(status.className).toContain('admin-request-status-not-approved')
  })

  it('allows institution admins to approve teacher requests and sends the current version', async () => {
    listReviewInbox.mockResolvedValue([{
      ...studentRequest,
      requestedRole: 'TEACHER',
      status: 'PENDING',
      classId: null,
      className: null,
      version: 7,
    }])
    const user = userEvent.setup()
    render(<RoleRequestCenter authContext={authContext(['ROLE_USER', 'ROLE_INSTITUTION_ADMIN'])} />)

    await user.click(screen.getByRole('tab', { name: /Review inbox/ }))
    const card = screen.getByRole('article')
    await user.type(within(card).getByLabelText('Reviewer note'), 'Employment verified by the school.')
    await user.click(within(card).getByRole('button', { name: 'Approve role' }))

    await waitFor(() => expect(reviewRoleRequest).toHaveBeenCalledWith(
      'request-student-1',
      'APPROVE',
      'Employment verified by the school.',
      7,
    ))
    expect(await screen.findByText('Request approved.')).toBeTruthy()
    expect(screen.queryByRole('article')).toBeNull()
  })

  it('shows student requests in the review inbox for teachers', async () => {
    listReviewInbox.mockResolvedValue([studentRequest])
    const user = userEvent.setup()
    render(<RoleRequestCenter authContext={authContext(['ROLE_USER', 'ROLE_TEACHER'])} />)

    await user.click(screen.getByRole('tab', { name: /Review inbox/ }))

    expect(await screen.findByText('Sam Student')).toBeTruthy()
    expect(screen.getByText('Grade 8A')).toBeTruthy()
    expect(screen.getByText('North Campus')).toBeTruthy()
  })

  it('keeps a successful approval successful without a follow-up inbox request', async () => {
    listReviewInbox.mockResolvedValue([{
      ...studentRequest,
      requestedRole: 'TEACHER',
      classId: null,
      className: null,
    }])
    const user = userEvent.setup()
    render(<RoleRequestCenter authContext={authContext(['ROLE_USER', 'ROLE_INSTITUTION_ADMIN'])} />)

    await user.click(screen.getByRole('tab', { name: /Review inbox/ }))
    const card = await screen.findByRole('article')
    await user.type(within(card).getByLabelText('Reviewer note'), 'Verified.')
    await user.click(within(card).getByRole('button', { name: 'Approve role' }))

    expect(await screen.findByText('Request approved.')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(listReviewInbox).toHaveBeenCalledTimes(1)
  })

  it('lets institution admins request more information on a student request', async () => {
    listReviewInbox.mockResolvedValue([studentRequest])
    reviewRoleRequest.mockResolvedValue({
      ...studentRequest,
      status: 'NEEDS_INFORMATION',
      version: 4,
    })
    const user = userEvent.setup()
    render(<RoleRequestCenter authContext={authContext(['ROLE_USER', 'ROLE_INSTITUTION_ADMIN'])} />)

    await user.click(screen.getByRole('tab', { name: /Review inbox/ }))
    const card = screen.getByRole('article')
    await user.type(within(card).getByLabelText('Reviewer note'), 'Please confirm your student number.')
    await user.click(within(card).getByRole('button', { name: 'Ask for details' }))

    await waitFor(() => expect(reviewRoleRequest).toHaveBeenCalledWith(
      'request-student-1',
      'REQUEST_INFORMATION',
      'Please confirm your student number.',
      3,
    ))
  })

  it('shows a requester conversation and allows replying to an information query', async () => {
    listRoleRequests.mockResolvedValue([{
      ...studentRequest,
      status: 'NEEDS_INFORMATION',
      messages: [{
        id: 'message-1',
        authorName: 'Class Teacher',
        message: 'Please confirm your student number.',
        createdAt: '2026-12-20T10:00:00Z',
      }],
    }])
    const user = userEvent.setup()
    render(<RoleRequestCenter authContext={authContext()} />)

    await user.click(screen.getByRole('tab', { name: /My requests/ }))
    const card = await screen.findByRole('article')
    expect(within(card).getByText('Please confirm your student number.')).toBeTruthy()
    await user.type(within(card).getByLabelText('Add a message'), 'My student number is 12345.')
    await user.click(within(card).getByRole('button', { name: 'Send reply' }))

    await waitFor(() => expect(addRoleRequestMessage)
      .toHaveBeenCalledWith('request-student-1', 'My student number is 12345.'))
  })
})
