/**
 * The sign-in conversation's steps: the email first, then, where Feishu is
 * on, a choice between Feishu and the password, then the password. Pure so
 * the transitions are unit tested apart from the page.
 */

export type LoginStep =
  /** `email` refills the field after "change". */
  | { kind: 'email'; email: string }
  | { kind: 'choose'; email: string }
  | { kind: 'password'; email: string }

export type LoginEvent =
  | { type: 'submit-email'; email: string; feishuEnabled: boolean }
  | { type: 'use-password' }
  | { type: 'change-email' }

export const initialLoginStep: LoginStep = { kind: 'email', email: '' }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const isEmailAddress = (value: string) => EMAIL.test(value.trim())

export function nextLoginStep(step: LoginStep, event: LoginEvent): LoginStep {
  switch (event.type) {
    case 'submit-email': {
      const email = event.email.trim()
      if (!isEmailAddress(email)) return step
      return event.feishuEnabled
        ? { kind: 'choose', email }
        : { kind: 'password', email }
    }
    case 'use-password':
      return step.kind === 'choose' ? { kind: 'password', email: step.email } : step
    case 'change-email':
      return { kind: 'email', email: step.email }
  }
}
