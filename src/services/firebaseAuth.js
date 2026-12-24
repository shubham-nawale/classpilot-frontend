import { getApps, initializeApp } from '@firebase/app'
import {
  getAuth,
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
} from '@firebase/auth'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
}

const requiredConfig = ['apiKey', 'authDomain', 'projectId', 'appId']
let phoneRecaptchaVerifier

export const isFirebaseConfigured = requiredConfig.every((key) => Boolean(firebaseConfig[key]))

function firebaseAuth() {
  if (!isFirebaseConfigured) {
    throw new Error('Google and phone sign-in are not configured. Add the Firebase web app settings to the frontend environment.')
  }

  const app = getApps().find((configuredApp) => configuredApp.name === '[DEFAULT]')
    || initializeApp(firebaseConfig)
  return getAuth(app)
}

export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  const result = await signInWithPopup(firebaseAuth(), provider)
  return result.user
}

export async function requestPhoneVerificationCode(phoneNumber, recaptchaContainerId) {
  if (!/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
    throw new Error('Enter a valid phone number in international format, such as +14155552671.')
  }

  const auth = firebaseAuth()
  phoneRecaptchaVerifier?.clear()
  phoneRecaptchaVerifier = new RecaptchaVerifier(auth, recaptchaContainerId, { size: 'invisible' })
  try {
    return await signInWithPhoneNumber(auth, phoneNumber, phoneRecaptchaVerifier)
  } catch (error) {
    phoneRecaptchaVerifier.clear()
    phoneRecaptchaVerifier = undefined
    throw error
  }
}

export async function confirmPhoneVerificationCode(confirmation, code) {
  const result = await confirmation.confirm(code)
  phoneRecaptchaVerifier?.clear()
  phoneRecaptchaVerifier = undefined
  return result.user
}

export function clearPhoneRecaptcha() {
  phoneRecaptchaVerifier?.clear()
  phoneRecaptchaVerifier = undefined
}

export async function signOutFirebase() {
  if (isFirebaseConfigured) {
    await signOut(firebaseAuth())
  }
}
