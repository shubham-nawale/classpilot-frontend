import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import OrganizationCreator from './OrganizationCreator'
import { createOrganization, listOrganizations } from '../services/organizationService'

vi.mock('../services/organizationService', () => ({
  createOrganization: vi.fn(),
  listOrganizations: vi.fn(),
}))

describe('organization creator', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    listOrganizations.mockResolvedValue([])
    createOrganization.mockResolvedValue({
      id: 'org-1',
      name: 'North Academy',
      code: 'NORTH',
    })
  })

  it('shows all active organizations from the platform list endpoint in a table', async () => {
    listOrganizations.mockResolvedValue([
      { id: 'org-1', name: 'North Academy', code: 'NORTH', status: 'ACTIVE' },
      { id: 'org-2', name: 'South Academy', code: 'SOUTH' },
      { id: 'org-3', name: 'Closed Academy', code: 'CLOSED', status: 'SUSPENDED' },
    ])

    render(<OrganizationCreator onCreated={vi.fn()} />)

    const table = await screen.findByRole('table', { name: 'Active organizations' })
    expect(within(table).getByText('North Academy')).toBeTruthy()
    expect(within(table).getByText('South Academy')).toBeTruthy()
    expect(within(table).queryByText('Closed Academy')).toBeNull()
    expect(within(table).getByText('NORTH')).toBeTruthy()
    expect(listOrganizations).toHaveBeenCalledTimes(1)
  })

  it('creates an organization and selects it for institution management', async () => {
    const user = userEvent.setup()
    const onCreated = vi.fn()
    render(<OrganizationCreator onCreated={onCreated} />)

    await user.type(screen.getByLabelText('Organization name'), ' North Academy ')
    await user.type(screen.getByLabelText('Organization code'), ' NORTH ')
    await user.click(screen.getByRole('button', { name: 'Create organization' }))

    await waitFor(() => expect(createOrganization).toHaveBeenCalledWith({
      name: 'North Academy',
      code: 'NORTH',
    }))
    expect(onCreated).toHaveBeenCalledWith({
      id: 'org-1',
      name: 'North Academy',
      code: 'NORTH',
    })
    expect((await screen.findByRole('status')).textContent).toContain('Organization ID: org-1')
    expect(await screen.findByRole('table', { name: 'Active organizations' })).toBeTruthy()
    expect(screen.getByRole('table', { name: 'Active organizations' }).textContent).toContain('North Academy')
  })

  it('shows creation errors and does not report success', async () => {
    createOrganization.mockRejectedValue(new Error('Organization code already exists'))
    const user = userEvent.setup()
    render(<OrganizationCreator onCreated={vi.fn()} />)

    await user.type(screen.getByLabelText('Organization name'), 'North Academy')
    await user.type(screen.getByLabelText('Organization code'), 'NORTH')
    await user.click(screen.getByRole('button', { name: 'Create organization' }))

    expect((await screen.findByRole('alert')).textContent).toContain('Organization code already exists')
    expect(screen.queryByRole('status')).toBeNull()
  })
})
