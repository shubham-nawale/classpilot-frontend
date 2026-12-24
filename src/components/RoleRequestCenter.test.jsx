import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import RoleRequestCenter from './RoleRequestCenter'
import {
  addRoleRequestMessage,
  listInstitutionClasses,
  listOrganizationAdminRequests,
  listOrganizationInstitutions,
  listReviewInbox,
  listRoleRequests,
  reviewRoleRequest,
  submitRoleRequest,
} from '../services/roleRequestService'

vi.mock('../services/roleRequestService', () => ({
  addRoleRequestMessage: vi.fn(),
  assignTeacher: vi.fn(),
  createClass: vi.fn(),
  listInstitutionClasses: vi.fn(),
  listOrganizationAdminRequests: vi.fn(),
  listOrganizationInstitutions: vi.fn(),
  listReviewInbox: vi.fn(),
  listRoleRequests: vi.fn(),
  reviewRoleRequest: vi.fn(),
  submitRoleRequest: vi.fn(),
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
  listReviewInbox.mockResolvedValue([])
  listOrganizationAdminRequests.mockResolvedValue([])
  listOrganizationInstitutions.mockResolvedValue([
    { id: 'institution-1', name: 'North Campus', code: 'NORTH' },
  ])
  listInstitutionClasses.mockResolvedValue([
    { id: 'class-1', name: 'Grade 8A', code: 'G8A', institutionId: 'institution-1' },
  ])
  submitRoleRequest.mockResolvedValue(studentRequest)
  reviewRoleRequest.mockResolvedValue({ ...studentRequest, status: 'APPROVED' })
})

describe('role request UI', () => {
  it('submits student requests with organization, institution, and class scope', async () => {
    const user = userEvent.setup()
    render(<RoleRequestCenter authContext={authContext()} />)

    await user.type(screen.getByLabelText('Organization ID'), 'org-1')
    await user.click(screen.getByRole('button', { name: 'Find institutions' }))
    await user.selectOptions(screen.getByLabelText('Requested role'), 'STUDENT')
    await user.selectOptions(screen.getByLabelText('Institution'), 'institution-1')
    await waitFor(() => expect(listInstitutionClasses).toHaveBeenCalledWith('institution-1'))
    await user.selectOptions(await screen.findByLabelText('Class'), 'class-1')
    await user.type(screen.getByLabelText(/Note for the reviewer/), 'I am enrolled in Grade 8A.')
    await user.click(screen.getByRole('button', { name: 'Submit request' }))

    await waitFor(() => {
      expect(submitRoleRequest).toHaveBeenCalledWith({
        organizationId: 'org-1',
        role: 'STUDENT',
        institutionId: 'institution-1',
        classId: 'class-1',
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

    await user.type(screen.getByLabelText('Organization ID'), 'org-admin')
    await user.selectOptions(screen.getByLabelText('Requested role'), 'ORGANIZATION_ADMIN')
    expect(screen.getByText(/reviewed by the ClassPilot Super Admin/i)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Submit request' }))

    await waitFor(() => expect(submitRoleRequest).toHaveBeenCalledWith({
      organizationId: 'org-admin',
      role: 'ORGANIZATION_ADMIN',
      institutionId: null,
      classId: null,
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

    await user.type(screen.getByLabelText('Organization ID'), 'org-1')
    await user.selectOptions(screen.getByLabelText('Requested role'), 'INSTITUTION_ADMIN')
    expect(await screen.findByRole('option', { name: 'North Campus (NORTH)' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'South Campus (SOUTH)' })).toBeTruthy()
    await user.type(screen.getByLabelText('Search institutions'), 'south')
    expect(screen.queryByRole('option', { name: 'North Campus (NORTH)' })).toBeNull()
    await user.selectOptions(screen.getByLabelText('Institution'), 'institution-2')
    await user.click(screen.getByRole('button', { name: 'Submit request' }))

    await waitFor(() => expect(submitRoleRequest).toHaveBeenCalledWith({
      organizationId: 'org-1',
      role: 'INSTITUTION_ADMIN',
      institutionId: 'institution-2',
      classId: null,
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
