import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import InstitutionManager from './InstitutionManager'
import {
  createInstitution,
  listInstitutions,
  updateInstitutionName,
} from '../services/institutionService'

vi.mock('../services/institutionService', () => ({
  createInstitution: vi.fn(),
  listInstitutions: vi.fn(),
  updateInstitutionName: vi.fn(),
}))

const existingInstitution = {
  id: 'institution-1',
  organizationId: 'org-1',
  name: 'North Campus',
  code: 'NORTH',
  institutionType: 'SCHOOL',
  status: 'ACTIVE',
}

function makeAuthContext({
  roles = ['ROLE_USER', 'ROLE_ADMIN'],
  activeOrganizationId = 'org-1',
} = {}) {
  return {
    username: 'admin.user',
    roles,
    activeOrganizationId,
    organizations: [{
      organizationId: 'org-1',
      name: 'North Academy',
      roles: ['ROLE_ADMIN'],
      institutions: [],
    }],
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  listInstitutions.mockResolvedValue([existingInstitution])
  createInstitution.mockResolvedValue({
    ...existingInstitution,
    id: 'institution-2',
    name: 'South Campus',
    code: 'SOUTH',
  })
  updateInstitutionName.mockResolvedValue({
    ...existingInstitution,
    name: 'North Campus School',
  })
})

describe('institution manager', () => {
  it('lists and creates an institution under the active organization', async () => {
    const user = userEvent.setup()
    render(<InstitutionManager authContext={makeAuthContext()} />)

    expect(await screen.findByText('North Campus')).toBeTruthy()
    expect(screen.getByRole('table', { name: 'Organization institutions' }).textContent).toContain('NORTH')
    expect(screen.getByRole('table', { name: 'Organizations in your access scope' }).textContent)
      .toContain('North Academy')
    expect(listInstitutions).toHaveBeenCalledWith('org-1')
    expect(screen.getByLabelText('Organization').value).toBe('North Academy')

    await user.type(screen.getByLabelText('Institution name'), 'South Campus')
    await user.type(screen.getByLabelText('Institution code'), 'SOUTH')
    await user.selectOptions(screen.getByLabelText('Type'), 'COACHING')
    await user.click(screen.getByRole('button', { name: 'Add institution' }))

    await waitFor(() => expect(createInstitution).toHaveBeenCalledWith('org-1', {
      name: 'South Campus',
      code: 'SOUTH',
      institutionType: 'COACHING',
    }))
    expect(await screen.findByText('South Campus')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('was added to this organization')
  })

  it('lets a Super Admin provide the organization ID for institution management', async () => {
    const authContext = makeAuthContext({
      roles: ['ROLE_USER', 'ROLE_ADMIN', 'ROLE_SUPER_ADMIN'],
      activeOrganizationId: null,
    })
    authContext.organizations = []
    listInstitutions.mockResolvedValue([])
    render(<InstitutionManager authContext={authContext} />)

    fireEvent.change(screen.getByLabelText('Organization ID'), {
      target: { value: 'org-platform-target' },
    })
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Load institutions' }))
    await waitFor(() => expect(listInstitutions).toHaveBeenCalledWith('org-platform-target'))
    await user.type(screen.getByLabelText('Institution name'), 'Platform School')
    await user.type(screen.getByLabelText('Institution code'), 'PLATFORM')
    await user.click(screen.getByRole('button', { name: 'Add institution' }))

    await waitFor(() => expect(createInstitution).toHaveBeenCalledWith('org-platform-target', {
      name: 'Platform School',
      code: 'PLATFORM',
      institutionType: 'SCHOOL',
    }))
  })

  it('renames an institution in its organization list', async () => {
    const user = userEvent.setup()
    render(<InstitutionManager authContext={makeAuthContext()} />)

    const item = (await screen.findByText('North Campus')).closest('tr')
    await user.click(within(item).getByRole('button', { name: 'Rename' }))
    const nameInput = within(item).getByLabelText('Institution name')
    await user.clear(nameInput)
    await user.type(nameInput, 'North Campus School')
    await user.click(within(item).getByRole('button', { name: 'Save name' }))

    await waitFor(() => expect(updateInstitutionName).toHaveBeenCalledWith(
      'institution-1',
      'North Campus School',
    ))
    expect(await screen.findByText('North Campus School')).toBeTruthy()
  })

  it('reports server errors instead of showing a successful create state', async () => {
    createInstitution.mockRejectedValue(new Error('Institution code already exists'))
    const user = userEvent.setup()
    render(<InstitutionManager authContext={makeAuthContext()} />)

    await user.type(screen.getByLabelText('Institution name'), 'Duplicate Campus')
    await user.type(screen.getByLabelText('Institution code'), 'NORTH')
    await user.click(screen.getByRole('button', { name: 'Add institution' }))

    expect((await screen.findByRole('alert')).textContent).toContain('Institution code already exists')
    expect(screen.queryByRole('status')).toBeNull()
  })
})
