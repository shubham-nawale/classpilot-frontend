import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ClassHierarchyBrowser from './ClassHierarchyBrowser'
import {
  listActiveOrganizations,
  listClassSections,
  listInstitutionClasses,
  listOrganizationInstitutions,
} from '../services/roleRequestService'

vi.mock('../services/roleRequestService', () => ({
  listActiveOrganizations: vi.fn(),
  listClassSections: vi.fn(),
  listInstitutionClasses: vi.fn(),
  listOrganizationInstitutions: vi.fn(),
}))

beforeEach(() => {
  vi.clearAllMocks()
  listActiveOrganizations.mockResolvedValue([
    { id: 'org-1', name: 'North Academy' },
    { id: 'org-2', name: 'Coaching Group' },
  ])
  listOrganizationInstitutions.mockResolvedValue([
    { id: 'institution-1', name: 'North Campus', institutionType: 'SCHOOL' },
  ])
  listInstitutionClasses.mockResolvedValue([
    { id: 'class-1', name: 'Standard 8', code: 'STD-8' },
  ])
  listClassSections.mockResolvedValue([
    { id: 'section-a', name: 'Division A', code: 'A' },
    { id: 'section-b', name: 'Division B', code: 'B' },
  ])
})

describe('class hierarchy browser', () => {
  it('lets platform admins browse organizations, coaching centers, classes, and divisions', async () => {
    const user = userEvent.setup()
    listOrganizationInstitutions.mockResolvedValue([
      { id: 'coaching-1', name: 'North Coaching', institutionType: 'COACHING' },
    ])
    render(<ClassHierarchyBrowser authContext={{
      roles: ['ROLE_SUPER_ADMIN'],
      organizations: [],
      activeOrganizationId: null,
    }} />)

    const organizationSelect = await screen.findByLabelText('Organization')
    expect(within(organizationSelect).getByRole('option', { name: 'Coaching Group' })).toBeTruthy()
    await user.selectOptions(organizationSelect, 'org-2')
    const institutionSelect = await screen.findByLabelText('Institution / coaching')
    await waitFor(() => expect(within(institutionSelect).getByRole('option', {
      name: 'North Coaching (Coaching)',
    })).toBeTruthy())
    await user.selectOptions(institutionSelect, 'coaching-1')

    await waitFor(() => expect(listInstitutionClasses).toHaveBeenCalledWith('coaching-1'))
    expect(await screen.findByRole('table', { name: /Classes and divisions/ })).toBeTruthy()
    await user.click(screen.getByText('View divisions'))
    expect(await screen.findByText('Division A (A)')).toBeTruthy()
    expect(listActiveOrganizations).toHaveBeenCalledOnce()
    expect(listOrganizationInstitutions).toHaveBeenCalledWith('org-2')
    expect(listInstitutionClasses).toHaveBeenCalledWith('coaching-1')
    expect(listClassSections).toHaveBeenCalledWith('class-1')
  })

  it('limits organization admins to their associated organizations', async () => {
    const user = userEvent.setup()
    render(<ClassHierarchyBrowser authContext={{
      roles: ['ROLE_ADMIN'],
      activeOrganizationId: 'org-1',
      organizations: [
        { organizationId: 'org-1', name: 'North Academy', roles: ['ROLE_ADMIN'] },
        { organizationId: 'org-2', name: 'Other Academy', roles: ['ROLE_TEACHER'] },
      ],
    }} />)

    const organizationSelect = await screen.findByLabelText('Organization')
    expect(Array.from(organizationSelect.options).map((option) => option.value))
      .toEqual(['', 'org-1'])
    await user.selectOptions(organizationSelect, 'org-1')
    expect(await screen.findByLabelText('Institution / coaching')).toBeTruthy()
    expect(listActiveOrganizations).not.toHaveBeenCalled()
    expect(listOrganizationInstitutions).toHaveBeenCalledWith('org-1')
  })

  it('limits institution admins to their assigned institutions', async () => {
    const user = userEvent.setup()
    render(<ClassHierarchyBrowser authContext={{
      roles: ['ROLE_INSTITUTION_ADMIN'],
      activeOrganizationId: 'org-1',
      organizations: [{
        organizationId: 'org-1',
        institutions: [
          {
            institutionId: 'institution-1',
            name: 'North Campus',
            institutionType: 'SCHOOL',
            roles: ['ROLE_INSTITUTION_ADMIN'],
          },
          {
            institutionId: 'institution-2',
            name: 'Other Campus',
            roles: ['ROLE_TEACHER'],
          },
        ],
      }],
    }} />)

    const institutionSelect = await screen.findByLabelText('Your institution / coaching')
    expect(Array.from(institutionSelect.options).map((option) => option.value))
      .toEqual(['', 'institution-1'])
    expect(screen.queryByLabelText('Organization')).toBeNull()
    await user.selectOptions(institutionSelect, 'institution-1')
    await waitFor(() => expect(listInstitutionClasses).toHaveBeenCalledWith('institution-1'))
    expect(await screen.findByRole('table', { name: /Classes and divisions/ })).toBeTruthy()
    expect(listInstitutionClasses).toHaveBeenCalledWith('institution-1')
    expect(listOrganizationInstitutions).not.toHaveBeenCalled()
  })
})
