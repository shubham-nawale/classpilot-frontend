import { describe, expect, it } from 'vitest'
import { validateRegistration } from './registrationValidation'

const validRegistration = {
  displayName: 'Alex Morgan',
  username: 'alex.morgan',
  email: 'alex@school.edu',
  password: 'secure-password-123',
  confirmPassword: 'secure-password-123',
}

describe('registration validation', () => {
  it('accepts a registration matching the backend contract', () => {
    expect(validateRegistration(validRegistration)).toEqual({})
  })

  it('requires a non-blank display name between 2 and 150 characters', () => {
    expect(validateRegistration({ ...validRegistration, displayName: '   ' }).displayName)
      .toBe('Enter your full name.')
    expect(validateRegistration({ ...validRegistration, displayName: 'A' }).displayName)
      .toContain('between 2 and 150')
    expect(validateRegistration({ ...validRegistration, displayName: 'A'.repeat(151) }).displayName)
      .toContain('between 2 and 150')
  })

  it('requires a 3-to-80 character username with only supported characters', () => {
    expect(validateRegistration({ ...validRegistration, username: 'ab' }).username)
      .toContain('between 3 and 80')
    expect(validateRegistration({ ...validRegistration, username: 'a'.repeat(81) }).username)
      .toContain('between 3 and 80')
    expect(validateRegistration({ ...validRegistration, username: 'bad name' }).username)
      .toContain('letters, numbers')
    expect(validateRegistration({ ...validRegistration, username: 'class_01-ok.name' })).toEqual({})
  })

  it('requires a valid email of at most 254 characters', () => {
    expect(validateRegistration({ ...validRegistration, email: 'not-an-email' }).email)
      .toContain('valid email')
    const longEmail = `${'a'.repeat(250)}@b.co`
    expect(longEmail.length).toBeGreaterThan(254)
    expect(validateRegistration({ ...validRegistration, email: longEmail }).email)
      .toContain('maximum 254')
  })

  it('enforces the backend password character and UTF-8 byte limits', () => {
    expect(validateRegistration({ ...validRegistration, password: 'short' }).password)
      .toContain('between 8 and 72')
    expect(validateRegistration({ ...validRegistration, password: 'a'.repeat(73) }).password)
      .toContain('between 8 and 72')
    expect(validateRegistration({ ...validRegistration, password: 'é'.repeat(37) }).password)
      .toContain('72 UTF-8 bytes')
  })

  it('requires matching password confirmation', () => {
    expect(validateRegistration({ ...validRegistration, confirmPassword: '' }).confirmPassword)
      .toBe('Confirm your password.')
    expect(validateRegistration({ ...validRegistration, confirmPassword: 'another-password' }).confirmPassword)
      .toBe('Your passwords do not match.')
  })
})
