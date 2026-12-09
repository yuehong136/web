export const authResource = {
  auth: {
    login: {
      email: 'Email address',
      emailPlaceholder: 'name@example.com',
      password: 'Password',
      passwordPlaceholder: 'Enter your password',
      noAccount: "Don't have an account?",
      register: 'Create one',
      showPassword: 'Show password',
      hidePassword: 'Hide password',
      validation: {
        email: 'Enter a valid email address',
        password: 'Password must contain at least 4 characters',
      },
    },
    frame: {
      toggleTheme: 'Switch between light and dark',
    },
    conversation: {
      greeting: {
        morning: 'Good morning. First, let’s confirm who you are.',
        afternoon: 'Good afternoon. First, let’s confirm who you are.',
        evening: 'Good evening. First, let’s confirm who you are.',
      },
      description:
        '{{brand}} connects your organization’s knowledge, agents and models. Sign in and start asking.',
      expiredTitle: 'You were away for a while and your session expired.',
      expiredDescription:
        'Confirm who you are and you’ll be back where you left off.',
      emailLabel: 'Work email',
      emailPlaceholder: 'Enter your work email',
      emailPlaceholderFeishu:
        'Enter your work email, or continue with {{provider}} below',
      continue: 'Continue',
      changeEmail: 'Change',
      passwordRequired: 'Enter your password',
      wrongPassword: 'That email and password don’t match. Try again.',
      wrongPasswordFeishu:
        'That email and password don’t match. If you’ve linked {{provider}}, sign in with it and skip the password.',
      feishuOn:
        '{{provider}} sign-in is on here. Continue with {{provider}} and skip the password, or enter your password.',
      continueWith: 'Continue with {{provider}}',
      enterPassword: 'Enter password',
      continueAs: 'Continue as {{name}}',
      rememberedHint: 'The account last signed in with {{provider}} on this device',
      openingFeishu: 'Opening the {{provider}} authorization page…',
      openingFeishuHint:
        'Signed in to {{provider}} on the web? You’ll be back in one step. Otherwise, scan the code on that page.',
      feishuFailed: 'Couldn’t reach the server. Try again in a moment.',
      noMethods:
        'No sign-in method is turned on here yet. Contact your administrator.',
      enterToContinue: 'to continue',
      selfHosted: 'Self-hosted · your data stays in your environment',
      noAccountFeishu: 'No account? Continue with {{provider}} to request one.',
      noAccountAskAdmin: 'No account? Ask your administrator.',
    },
    feishu: {
      provider: {
        feishu: 'Feishu',
        lark: 'Lark',
      },
      fallbackName: 'there',
      checking: 'Confirming who you are…',
      checkingHint:
        'Checking this sign-in and reading your {{provider}} account ID.',
      moments: {
        'signed-in': {
          title: 'Welcome back, {{name}}.',
          description: 'Opening {{brand}}…',
        },
        'welcome-new': {
          title: 'Welcome, {{name}}. Your account is ready. What first?',
          description:
            'Next time, sign in with {{provider}} and you’re straight in.',
        },
        linked: {
          title:
            'Linked. {{provider}} and your password now open the same account.',
          description:
            'Manage or remove sign-in methods under Account › Sign-in methods.',
        },
        'first-visit': {
          title: 'Hi, {{name}}. This {{provider}} account is new to {{brand}}.',
          description:
            'If you signed up with an email before, link the two so {{provider}} and your password open the same account.',
        },
        pending: {
          title: 'Your access request is in, waiting for an administrator.',
          description:
            'Once it’s approved, sign in with {{provider}} again and you’re in. No need to request again.',
        },
        closed: {
          title:
            'This {{provider}} account has no {{brand}} account, and sign-up is closed here.',
          description:
            'Link an account you already have, or send the request details to your administrator.',
        },
        rejected: {
          title: 'An administrator declined access for this {{provider}} account.',
          description:
            'Link an account you already have, or send the request details to your administrator if this looks wrong.',
        },
        'not-in-scope': {
          title: '{{provider}} says you’re not in this app’s availability scope yet.',
          description:
            'Once an administrator adds you in the {{provider}} admin console, try again.',
        },
        'tenant-not-allowed': {
          title:
            'Your {{provider}} identity is fine, but your organization isn’t allowed to sign in here.',
          description:
            'Send the details below to your administrator to have it added.',
        },
        denied: {
          title:
            'No problem. You cancelled on {{provider}}, so nothing was shared. Continue another way?',
          description:
            '{{brand}} reads only your name, avatar and {{provider}} account ID, to confirm who you are.',
        },
        expired: {
          title:
            'This sign-in request expired. It may have waited too long, or you signed in from another tab.',
          description: 'Start again and it will go through.',
        },
        'account-disabled': {
          title: 'This account has been disabled.',
          description:
            'Ask your administrator to restore it, then sign in again.',
        },
        'provider-account-unavailable': {
          title: '{{provider}} says this account isn’t available right now.',
          description:
            'It may be deactivated or have left the organization. Check, then try again.',
        },
        'identity-in-use': {
          title:
            'This {{provider}} account is already linked to another {{brand}} account.',
          description:
            'Unlink it there first, or use a different {{provider}} account.',
        },
        'already-linked': {
          title: 'Your account is already linked to a {{provider}} account.',
          description:
            'To switch accounts, unlink the current one under Sign-in methods first.',
        },
        'invalid-credentials': {
          title: 'That email and password don’t match.',
          description: 'Try again with that account’s email and password.',
        },
        unavailable: {
          title: 'Can’t reach {{provider}} or the sign-in service right now.',
          description: 'Try again in a moment.',
        },
        disabled: {
          title: '{{provider}} sign-in is turned off.',
          description: 'Sign in another way, or contact your administrator.',
        },
        misconfigured: {
          title: 'Something is wrong with the {{provider}} sign-in setup.',
          description:
            'Ask your administrator to check the {{provider}} sign-in settings.',
        },
        'link-required': {
          title: 'Your organization lets only existing accounts into {{brand}}.',
          description:
            'Link that account once with its email and password, and {{provider}} takes you straight in afterwards. No account yet? Send the request details to your administrator.',
        },
        'not-provisioned': {
          title: 'Your organization hasn’t set up {{brand}} for you yet.',
          description:
            'Send the details below to your administrator, then sign in with {{provider}} once you’re set up.',
        },
        'not-a-member': {
          title: 'Your {{brand}} account isn’t a member of this organization yet.',
          description:
            'Send the details below to your administrator, then sign in with {{provider}} once you’ve been added.',
        },
        'directory-inactive': {
          title:
            'Your organization’s {{provider}} directory shows you as departed or frozen.',
          description:
            'You can sign in once your organization restores you. Ask your administrator if this looks wrong.',
        },
        'identity-conflict': {
          title:
            'In your organization, this {{provider}} account belongs to a different {{brand}} account.',
          description:
            'To keep the two accounts apart, you weren’t signed in. Ask your administrator to check the link.',
        },
        'enterprise-unavailable': {
          title: 'Your organization’s {{provider}} connection isn’t working right now.',
          description:
            'An administrator needs to check the enterprise connection. Until then, sign in another way.',
        },
      },
      actions: {
        'create-account': 'Create a new account',
        'request-access': 'Request access',
        'link-account': 'I have an account, link it',
        'retry-feishu': 'Continue with {{provider}} again',
        'use-email': 'Use email instead',
        'back-to-sign-in': 'Back to sign-in',
        'copy-request': 'Copy request details',
        copied: 'Copied',
        continue: 'Continue',
        'ask-question': 'Ask a question',
        'upload-document': 'Upload a first document',
        'back-to-settings': 'Back to sign-in methods',
      },
      info: {
        applicant: 'Requested by',
        organization: '{{provider}} organization',
        awaiting: 'Waiting for an administrator',
      },
      copy: {
        request:
          'Request for a {{brand}} account\n{{provider}} account: {{name}}\n{{provider}} organization: {{org}}',
        scope:
          'Please add me to the availability scope of the {{provider}} app used to sign in to {{brand}}.',
      },
      link: {
        title: 'Link an existing account',
        description:
          'Enter that account’s email and password. Confirm once, and both ways sign you in.',
        email: 'Account email',
        password: 'Account password',
        submit: 'Verify and link',
        cancel: 'Back',
        note: '{{brand}} never links accounts by email on its own; you confirm it this once.',
        wrong: 'That email and password don’t match.',
        attemptsLeft_one: '{{count}} try left.',
        attemptsLeft_other: '{{count}} tries left.',
      },
      inClient: {
        signingIn: 'Signing you in with {{provider}}…',
        signingInHint:
          'Inside {{provider}} there’s no password to type. The first time, {{provider}} asks you to allow it.',
        declinedTitle: 'Couldn’t sign you in automatically.',
        declinedDescription:
          'You may have declined in the {{provider}} prompt, or your {{provider}} app may be out of date. Continue another way?',
        noAnswerTitle: '{{provider}} didn’t answer.',
        noAnswerDescription:
          'We waited a minute for {{provider}} to finish signing you in. If its prompt is still open, close it, then continue another way.',
        authorize: 'Authorize in {{provider}}',
        useEmail: 'Sign in with email',
        details: 'Technical details',
        errno: 'Error code: {{errno}}',
        noErrno: 'No error code',
        reason: 'Reason: {{reason}}',
      },
    },
    register: {
      title: 'Create your account',
      description: 'Set up your workspace account in three short steps.',
      stepOf: 'Step {{current}} of {{total}}',
      percentComplete: '{{percent}}% complete',
      steps: {
        personal: {
          title: 'About you',
          description: 'Your name and the email you sign in with',
        },
        account: {
          title: 'Account security',
          description: 'Choose a password for this account',
        },
        work: {
          title: 'Work details',
          description: 'Optional, helps tailor your workspace',
        },
      },
      nickname: 'Display name',
      nicknamePlaceholder: 'Your display name',
      passwordPlaceholder: 'Create a password',
      passwordHint: 'At least 4 characters',
      confirmPassword: 'Confirm password',
      confirmPasswordPlaceholder: 'Enter the password again',
      company: 'Company (optional)',
      companyPlaceholder: 'Your company name',
      role: 'Role (optional)',
      rolePlaceholder: 'Your job title',
      previous: 'Back',
      next: 'Next',
      submit: 'Create account',
      submitting: 'Creating account...',
      haveAccount: 'Already have an account?',
      signIn: 'Sign in',
      failed: 'Could not create the account. Check your details and try again.',
    },
  },
} as const
