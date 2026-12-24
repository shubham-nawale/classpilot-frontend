const USERNAME_PATTERN = /^[A-Za-z0-9._-]+$/
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateRegistration({ username, email, displayName, password, confirmPassword }) {
  const errors = {}
  const name = displayName ?? ''
  const user = username ?? ''
  const address = email ?? ''
  const secret = password ?? ''

  if (!name.trim()) {
    errors.displayName = 'Enter your full name.'
  } else if (name.length < 2 || name.length > 150) {
    errors.displayName = 'Your name must be between 2 and 150 characters.'
  }

  if (!user.trim()) {
    errors.username = 'Choose a username.'
  } else if (user.length < 3 || user.length > 80) {
    errors.username = 'Your username must be between 3 and 80 characters.'
  } else if (!USERNAME_PATTERN.test(user)) {
    errors.username = 'Use only letters, numbers, dots, underscores, and hyphens.'
  }

  if (!address.trim()) {
    errors.email = 'Enter your school email address.'
  } else if (address.length > 254 || !EMAIL_PATTERN.test(address)) {
    errors.email = 'Enter a valid email address (maximum 254 characters).'
  }

  if (!secret.trim()) {
    errors.password = 'Choose a password.'
  } else if (secret.length < 8 || secret.length > 72) {
    errors.password = 'Your password must be between 8 and 72 characters.'
  } else if (new TextEncoder().encode(secret).length > 72) {
    errors.password = 'Your password must not exceed 72 UTF-8 bytes.'
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Confirm your password.'
  } else if (secret !== confirmPassword) {
    errors.confirmPassword = 'Your passwords do not match.'
  }

  return errors
}
