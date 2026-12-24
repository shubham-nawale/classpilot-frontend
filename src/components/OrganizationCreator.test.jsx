import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import OrganizationCreator from './OrganizationCreator'
import { createOrganization } from '../services/organizationService'

vi.mock('../services/organizationService', () => ({
  createOrganization: vi.fn(),
}))

describe('organization creator', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    createOrganization.mockResolvedValue({
      id: 'org-1',
      name: 'North Academy',
      code: 'NORTH',
    })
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
