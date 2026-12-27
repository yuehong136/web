import * as React from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AddDataSourceModal } from '@/pages/settings/datasource/components/add-datasource-modal'
import { DynamicForm, useFormInstance } from '@/components/dynamic-form'
import { getDataSourceFormFields } from '@/pages/settings/datasource/constants/form-fields'
import {
  getDataSourceDefaultValues,
  prepareDataSourceValues,
} from '@/pages/settings/datasource/constants/form-values'
import { DataSourceKey, FormFieldType } from '@/pages/settings/datasource/types'
import { boxAuthorizationLink, boxTokenJSON } from '../constants/box'
import i18n from '@/locales/i18n'
import { createIsolatedLocaleRuntime } from '@/locales/isolated-locale'
import { namespacesForPath } from '@/locales/route-locales'

let root: Root
let container: HTMLDivElement
const submit = vi.fn()
const click = async (element: HTMLElement) => act(async () => element.click())
const button = (text: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(
    (element) => element.textContent === text,
  )!
const input = (name: string) =>
  document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!
const change = async (element: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  submit.mockReset().mockResolvedValue(undefined)
  await i18n.changeLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})
const renderAdd = async (
  source: DataSourceKey,
  loading = false,
  onRender = () => {},
) =>
  act(async () =>
    root.render(
      <React.Profiler id="add" onRender={onRender}>
        <AddDataSourceModal
          visible
          loading={loading}
          hideModal={() => {}}
          onOk={submit}
          sourceData={{
            id: source,
            name: source,
            description: 'Scratch',
            icon: null,
          }}
        />
      </React.Profiler>,
    ),
  )

it('presents the source fields and defaults in the first commit with a dialog title', async () => {
  const commits: unknown[] = []
  await renderAdd(DataSourceKey.REST_API, false, () => {
    const dialog = document.querySelector('dialog')
    if (dialog?.querySelector('h2')) {
      commits.push([
        input('name')?.value,
        input('config.url')?.value,
        dialog.textContent?.includes('GET'),
      ])
    }
  })
  expect(commits[0]).toEqual(['', '', true])
  await change(input('name'), 'Notes')
  await renderAdd(DataSourceKey.REST_API, true)
  expect(input('name').value).toBe('Notes')
})

it('defaults Gmail deletion sync off and preserves credentials when enabling and saving it', async () => {
  await renderAdd(DataSourceKey.GMAIL)
  await change(input('name'), 'Gmail scratch')
  await change(
    input('config.credentials.google_primary_admin'),
    'user@example.test',
  )
  await click(button('Paste JSON'))
  const token = JSON.stringify({
    client_id: 'test',
    client_secret: 'test',
    refresh_token: 'refresh',
    token: 'synthetic',
    expiry: null,
  })
  await change(
    document.querySelector<HTMLInputElement>('input[aria-label="Paste JSON"]')!,
    token,
  )
  expect(document.querySelector('[aria-label="Paste JSON"]')).toBeNull()
  const deletion = Array.from(document.querySelectorAll('label')).find(
    (label) => label.textContent === 'Sync source deletions',
  )!
  expect(deletion.control?.getAttribute('aria-checked')).toBe('false')
  await click(button('Confirm'))
  expect(submit.mock.calls[0][0].config.sync_deleted_files).toBe(false)
  await click(deletion)
  await click(button('Confirm'))
  expect(submit.mock.calls[1][0].config).toMatchObject({
    sync_deleted_files: true,
    credentials: {
      google_primary_admin: 'user@example.test',
      google_tokens: token,
      authentication_method: 'uploaded',
    },
  })
})

it('submits a REST default form without probing and serializes the empty request body as an object', async () => {
  await renderAdd(DataSourceKey.REST_API)
  await change(input('name'), 'REST scratch')
  await change(input('config.url'), 'https://api.example.test/items')
  await change(input('config.content_fields'), 'title,body')
  await click(button('Confirm'))
  expect(submit).toHaveBeenCalledTimes(1)
  expect(submit.mock.calls[0][0]).toMatchObject({
    source: 'rest_api',
    config: {
      request_body: {},
      content_fields: ['title', 'body'],
      credentials: { token: '' },
    },
  })
  expect(submit.mock.calls[0][0]).not.toHaveProperty('restApiSettings')
  expect(document.body.textContent).not.toContain('Test connection')
})

it('validates only active REST auth fields and blocks malformed POST JSON before submission', async () => {
  let form: ReturnType<typeof useFormInstance>
  function Controls() {
    form = useFormInstance()
    return (
      <DynamicForm.SavingButton submitLoading={false} submitFunc={submit} />
    )
  }
  await act(async () =>
    root.render(
      <DynamicForm.Root
        fields={
          getDataSourceFormFields((key) => i18n.t(key))[DataSourceKey.REST_API]
        }
        onSubmit={submit}
        defaultValues={getDataSourceDefaultValues(DataSourceKey.REST_API, {
          config: {
            url: 'https://api.example.test/items',
            content_fields: ['body'],
          },
        })}
      >
        <Controls />
      </DynamicForm.Root>,
    ),
  )
  const set = async (key: string, value: unknown) =>
    act(async () => form.setValue(key, value))
  for (const [mode, required] of [
    ['api_key_header', ['config.credentials.api_key']],
    ['bearer', ['config.credentials.token']],
    ['basic', ['config.credentials.username', 'config.credentials.password']],
  ] as const) {
    await set('config.auth_type', mode)
    await click(button('Confirm'))
    expect(submit).not.toHaveBeenCalled()
    for (const name of required) {
      expect(input(name).getAttribute('aria-invalid')).toBe('true')
      await change(input(name), 'synthetic')
    }
    await click(button('Confirm'))
    expect(submit).toHaveBeenCalledTimes(1)
    submit.mockClear()
  }
  await set('config.auth_type', 'none')
  await set('config.method', 'POST')
  await set('config.request_body', '[]')
  await click(button('Confirm'))
  expect(submit).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain('Enter a valid JSON object.')
  await set('config.request_body', '{"active":true}')
  await set('restApiSettings', 'advanced')
  await set('config.pagination_type', 'offset')
  expect(input('config.pagination_config.limit')).toBeTruthy()
  expect(input('config.pagination_config.page_param')).toBeNull()
  await set('config.pagination_type', 'page')
  expect(input('config.pagination_config.limit')).toBeNull()
  expect(input('config.pagination_config.page_param')).toBeTruthy()
  await set('config.pagination_type', 'cursor')
  expect(input('config.pagination_config.next_cursor_path')).toBeTruthy()
  await click(button('Confirm'))
  expect(submit).toHaveBeenCalledTimes(1)
})

it('blocks empty Jira credentials, validates only the selected mode and submits a boolean deletion setting', async () => {
  await renderAdd(DataSourceKey.JIRA)
  await click(button('Confirm'))
  expect(submit).not.toHaveBeenCalled()
  expect(input('name').getAttribute('aria-invalid')).toBe('true')
  await change(input('name'), 'Scratch')
  await change(input('config.base_url'), 'https://example.invalid')
  await click(button('Username and password'))
  await change(input('config.credentials.jira_username'), 'scratch-user')
  await click(button('Confirm'))
  expect(submit).not.toHaveBeenCalled()
  expect(
    input('config.credentials.jira_password').getAttribute('aria-invalid'),
  ).toBe('true')
  await change(input('config.credentials.jira_password'), 'scratch-password')
  const deletion = Array.from(document.querySelectorAll('label')).find(
    (label) => label.textContent === 'Sync source deletions',
  )!
  expect(deletion.control?.getAttribute('aria-checked')).toBe('false')
  await click(deletion)
  await click(button('Confirm'))
  expect(submit).toHaveBeenCalledTimes(1)
  expect(submit.mock.calls[0][0]).not.toHaveProperty('jiraAuthMode')
  expect(submit.mock.calls[0][0].config).toMatchObject({
    sync_deleted_files: true,
    credentials: {
      jira_username: 'scratch-user',
      jira_password: 'scratch-password',
    },
  })
  expect(submit.mock.calls[0][0].config.credentials).not.toHaveProperty(
    'jira_api_token',
  )
})

it('switches to token authentication without hidden password fields blocking submission and respects pending state', async () => {
  await renderAdd(DataSourceKey.JIRA)
  await change(input('name'), 'Scratch')
  await change(input('config.base_url'), 'https://example.invalid')
  await click(button('Username and password'))
  await click(button('API token'))
  await change(input('config.credentials.jira_api_token'), 'scratch-token')
  await click(button('Confirm'))
  expect(submit).toHaveBeenCalledTimes(1)
  expect(submit.mock.calls[0][0].config.sync_deleted_files).toBe(false)
  expect(submit.mock.calls[0][0].config.credentials).not.toHaveProperty(
    'jira_password',
  )
  await renderAdd(DataSourceKey.JIRA, true)
  expect(button('Processing...').disabled).toBe(true)
  await click(button('Processing...'))
  expect(submit).toHaveBeenCalledTimes(1)
})

it('preserves GitLab config and credentials when switching deletion sync off', async () => {
  const source = DataSourceKey.GITLAB
  const detail = {
    config: {
      project_owner: 'scratch',
      project_name: 'scratch',
      sync_deleted_files: true,
      custom_option: 'preserve',
      credentials: {
        gitlab_access_token: 'saved',
        custom_credential: 'preserve',
      },
    },
  }
  const fields = getDataSourceFormFields((key) => i18n.t(key))[source]
  await act(async () =>
    root.render(
      <DynamicForm.Root
        fields={fields}
        defaultValues={getDataSourceDefaultValues(source, detail)}
        onSubmit={(values) => submit(prepareDataSourceValues(source, values))}
      >
        <DynamicForm.SavingButton
          submitLoading={false}
          buttonText="Save"
          submitFunc={(values) =>
            submit(prepareDataSourceValues(source, values))
          }
        />
      </DynamicForm.Root>,
    ),
  )
  const deletion = Array.from(document.querySelectorAll('label')).find(
    (label) => label.textContent === 'Sync source deletions',
  )!
  expect(deletion.control?.getAttribute('aria-checked')).toBe('true')
  await click(deletion)
  await click(button('Save'))
  expect(submit.mock.calls[0][0].config).toMatchObject({
    ...detail.config,
    sync_deleted_files: false,
  })
})

it('requires Bitbucket account email and submits backend credential keys with deletion sync', async () => {
  await renderAdd(DataSourceKey.BITBUCKET)
  await change(input('name'), 'Scratch')
  await change(input('config.workspace'), 'scratch-workspace')
  await change(input('config.credentials.bitbucket_api_token'), 'scratch-token')
  await click(button('Confirm'))
  expect(submit).not.toHaveBeenCalled()
  expect(
    input('config.credentials.bitbucket_account_email').getAttribute(
      'aria-invalid',
    ),
  ).toBe('true')
  await change(
    input('config.credentials.bitbucket_account_email'),
    'scratch@example.com',
  )
  const deletion = Array.from(document.querySelectorAll('label')).find(
    (label) => label.textContent === 'Sync source deletions',
  )!
  await click(deletion)
  await click(button('Confirm'))
  expect(submit).toHaveBeenCalledTimes(1)
  expect(submit.mock.calls[0][0].config).toMatchObject({
    sync_deleted_files: true,
    credentials: {
      bitbucket_account_email: 'scratch@example.com',
      bitbucket_api_token: 'scratch-token',
    },
  })
})

it('defaults Dropbox deletion sync off and preserves credentials when saving the switch', async () => {
  await renderAdd(DataSourceKey.DROPBOX)
  await change(input('name'), 'Dropbox scratch')
  await change(input('config.credentials.dropbox_access_token'), 'synthetic')
  const deletion = Array.from(document.querySelectorAll('label')).find(
    (label) => label.textContent === 'Sync source deletions',
  )!
  expect(deletion.control?.getAttribute('aria-checked')).toBe('false')
  await click(button('Confirm'))
  expect(submit.mock.calls[0][0].config.sync_deleted_files).toBe(false)
  await click(deletion)
  await click(button('Confirm'))
  expect(submit.mock.calls[1][0].config).toMatchObject({
    sync_deleted_files: true,
    batch_size: 2,
    credentials: { dropbox_access_token: 'synthetic' },
  })
})

it('saves SeaFile account scope and the deletion switch', async () => {
  await renderAdd(DataSourceKey.SEAFILE)
  await change(input('name'), 'SeaFile scratch')
  await change(input('config.seafile_url'), 'https://seafile.test')
  await change(input('config.credentials.seafile_token'), 'synthetic')
  const deletion = Array.from(document.querySelectorAll('label')).find(
    (label) => label.textContent === 'Sync source deletions',
  )!
  expect(deletion.control?.getAttribute('aria-checked')).toBe('false')
  await click(deletion)
  await click(button('Confirm'))
  expect(submit.mock.calls[0][0].config).toMatchObject({
    seafile_url: 'https://seafile.test',
    sync_scope: 'account',
    include_shared: true,
    sync_deleted_files: true,
    credentials: { seafile_token: 'synthetic' },
  })
})

it('submits Asana deletion sync with workspace and credentials intact', async () => {
  await renderAdd(DataSourceKey.ASANA)
  await change(input('name'), 'Asana scratch')
  await change(input('config.asana_workspace_id'), 'workspace')
  await change(input('config.credentials.asana_api_token_secret'), 'synthetic')
  const deletion = Array.from(document.querySelectorAll('label')).find(
    (label) => label.textContent === 'Sync source deletions',
  )!
  expect(deletion.control?.getAttribute('aria-checked')).toBe('false')
  await click(deletion)
  await click(button('Confirm'))
  expect(submit.mock.calls[0][0].config).toMatchObject({
    sync_deleted_files: true,
    asana_workspace_id: 'workspace',
    credentials: { asana_api_token_secret: 'synthetic' },
  })
})

it('only offers Zendesk source deletion sync for articles and clears it for tickets', async () => {
  await renderAdd(DataSourceKey.ZENDESK)
  await change(input('name'), 'Zendesk scratch')
  await change(input('config.credentials.zendesk_subdomain'), 'synthetic')
  await change(input('config.credentials.zendesk_email'), 'owner@test')
  await change(input('config.credentials.zendesk_token'), 'synthetic')
  const deletion = Array.from(document.querySelectorAll('label')).find(
    (label) => label.textContent === 'Sync source deletions',
  )!
  expect(deletion.control?.getAttribute('aria-checked')).toBe('false')
  await click(deletion)
  await click(button('Confirm'))
  expect(submit.mock.calls[0][0].config.sync_deleted_files).toBe(true)
  await click(button('Tickets'))
  expect(
    Array.from(document.querySelectorAll('label')).some(
      (label) => label.textContent === 'Sync source deletions',
    ),
  ).toBe(false)
  await click(button('Confirm'))
  expect(submit.mock.calls[1][0].config).toMatchObject({
    zendesk_content_type: 'tickets',
    sync_deleted_files: false,
    credentials: { zendesk_token: 'synthetic' },
  })
})

it('submits WebDAV deletion sync with path, images and credentials intact', async () => {
  await renderAdd(DataSourceKey.WEBDAV)
  await change(input('name'), 'WebDAV scratch')
  await change(input('config.base_url'), 'https://dav.test')
  await change(input('config.remote_path'), '/docs')
  await change(input('config.credentials.username'), 'synthetic')
  await change(input('config.credentials.password'), 'synthetic')
  const deletion = Array.from(document.querySelectorAll('label')).find(
    (label) => label.textContent === 'Sync source deletions',
  )!
  expect(deletion.control?.getAttribute('aria-checked')).toBe('false')
  await click(deletion)
  await click(button('Confirm'))
  expect(submit.mock.calls[0][0].config).toMatchObject({
    base_url: 'https://dav.test',
    remote_path: '/docs',
    sync_deleted_files: true,
    credentials: { username: 'synthetic', password: 'synthetic' },
  })
})

it('defaults RSS deletion sync off and submits current-feed mirroring with its settings', async () => {
  await renderAdd(DataSourceKey.RSS)
  await change(input('name'), 'RSS scratch')
  await change(input('config.feed_url'), 'https://example.test/feed.xml')
  const deletion = Array.from(document.querySelectorAll('label')).find(
    (label) => label.textContent === 'Sync source deletions',
  )!
  expect(deletion.control?.getAttribute('aria-checked')).toBe('false')
  await click(deletion)
  await click(button('Confirm'))
  expect(submit.mock.calls[0][0]).toMatchObject({
    source: 'rss',
    config: {
      feed_url: 'https://example.test/feed.xml',
      batch_size: 2,
      sync_deleted_files: true,
    },
  })
})

it.each([DataSourceKey.TEAMS, DataSourceKey.ONEDRIVE, DataSourceKey.OUTLOOK])(
  'submits %s application credentials with explicit scope and retains the draft until the parent closes it',
  async (source) => {
    await renderAdd(source)
    await change(input('name'), 'Microsoft scratch')
    for (const key of ['tenant_id', 'client_id', 'client_secret'])
      await change(input(`config.credentials.${key}`), `synthetic-${key}`)
    expect(input('config.credentials.client_secret').type).toBe('password')
    await click(button('Confirm'))
    expect(submit.mock.calls[0][0]).toMatchObject({
      source,
      config: {
        sync_deleted_files: false,
        credentials: {
          tenant_id: 'synthetic-tenant_id',
          client_id: 'synthetic-client_id',
          client_secret: 'synthetic-client_secret',
        },
      },
    })
    if (source === DataSourceKey.OUTLOOK) {
      expect(submit.mock.calls[0][0].config.user_ids).toEqual([])
      expect(submit.mock.calls[0][0].config.folder).toBe('inbox')
      await change(input('config.folder'), '')
      await click(button('Confirm'))
      expect(submit).toHaveBeenCalledTimes(1)
      await change(input('config.folder'), 'sentitems')
    }
    if (source === DataSourceKey.ONEDRIVE)
      expect(submit.mock.calls[0][0].config.drive_ids).toEqual([])
    expect(document.body.textContent).not.toContain('Sync source deletions')
    expect(document.body.textContent).not.toContain('Test connection')
    // Draft lifetime belongs to the modal owner.
    submit.mockRejectedValueOnce(new Error('controlled save failure'))
    await click(button('Confirm'))
    expect(input('config.credentials.client_id').value).toBe(
      'synthetic-client_id',
    )
    await change(input('config.batch_size'), '')
    await click(button('Confirm'))
    expect(submit.mock.lastCall![0].config).not.toHaveProperty('batch_size')
  },
)

it('exposes mailbox removal as a native button and disables scope editing with the form', async () => {
  const render = async (disabled: boolean) =>
    act(async () =>
      root.render(
        <DynamicForm.Root
          fields={getDataSourceFormFields((key) => i18n.t(key))[
            DataSourceKey.OUTLOOK
          ].map((field) => ({ ...field, disabled }))}
          defaultValues={{ config: { user_ids: ['A'], folder: 'inbox' } }}
          onSubmit={submit}
        />,
      ),
    )
  await render(false)
  const scope = document.querySelector('[role="group"]')!
  const removeButton = scope.querySelector<HTMLButtonElement>(
    'button[aria-label="Remove"]',
  )!
  expect(removeButton.tagName).toBe('BUTTON')
  expect(removeButton.type).toBe('button')
  await render(true)
  expect(scope.querySelector('button')).toBeNull()
  await render(false)
  await click(
    scope.querySelector<HTMLButtonElement>('button[aria-label="Remove"]')!,
  )
  expect(scope.querySelector('button[aria-label="Remove"]')).toBeNull()
})

it.each(['en-US', 'zh-CN'])(
  'localizes Outlook invalid scope feedback without submitting (%s)',
  async (locale) => {
    await i18n.changeLanguage(locale)
    await renderAdd(DataSourceKey.OUTLOOK)
    await change(input('name'), 'Outlook validation')
    for (const key of ['tenant_id', 'client_id', 'client_secret'])
      await change(input(`config.credentials.${key}`), `synthetic-${key}`)
    await change(input('config.folder'), ' inbox')
    const scope = document.querySelector('[role="group"]')!
    await click(scope.querySelector<HTMLButtonElement>('button')!)
    const mailbox = scope.querySelector<HTMLInputElement>('input')!
    await change(mailbox, '.')
    await act(async () =>
      mailbox.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
      ),
    )
    await click(button(i18n.t('common.confirm')))
    expect(submit).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain(
      i18n.t('datasource.microsoft.mailFolderInvalid'),
    )
    expect(document.body.textContent).toContain(
      i18n.t('datasource.microsoft.userIdsInvalid'),
    )
    expect(document.body.textContent).not.toContain(
      'datasource.microsoft.mailFolderInvalid',
    )
    expect(document.body.textContent).not.toContain(
      'datasource.microsoft.userIdsInvalid',
    )
  },
)

it('keeps BigQuery table and SQL modes exclusive and never resends a saved service key', async () => {
  const source = DataSourceKey.BIGQUERY
  await renderAdd(source)
  const key = input('config.credentials.service_account_json')
  expect(key.type).toBe('password')
  await change(input('config.dataset_id'), 'ds')
  await click(button('GoogleSQL'))
  expect(input('config.dataset_id')).toBeNull()
  await click(button(i18n.t('datasource.bigQuery.table')))
  expect(input('config.dataset_id').value).toBe('ds')
  const values = getDataSourceDefaultValues(source, {
    config: {
      query: ' SELECT id FROM docs ',
      credentials: { service_account_json: 'private' },
    },
  })
  expect(values.bigQueryMode).toBe('sql')
  expect(JSON.stringify(values)).not.toContain('private')
  const prepared = prepareDataSourceValues(source, values)
  expect(prepared.config).toMatchObject({
    query: 'SELECT id FROM docs',
    maximum_bytes_billed: 1073741824,
  })
  for (const field of ['credentials', 'dataset_id', 'table_id'])
    expect(prepared.config).not.toHaveProperty(field)
})
it('validates the Box authorization origin, application, and flow before navigating', () => {
  const valid = {
    flow_id: 'f',
    expires_in: 900,
    authorization_url:
      'https://account.box.com/api/oauth2/authorize?state=f&client_id=a',
  }
  expect(boxAuthorizationLink(valid, 'a')).toBe(valid.authorization_url)
  for (const bad of [
    'https://evil.invalid/api/oauth2/authorize?state=f&client_id=a',
    valid.authorization_url + '&state=x',
  ])
    expect(() =>
      boxAuthorizationLink({ ...valid, authorization_url: bad }, 'a'),
    ).toThrow()
  expect(() => boxAuthorizationLink(valid, 'other')).toThrow()
  expect(boxTokenJSON({ client_id: 'a' })).toBeUndefined()
})

it('names the credential toggle with the strings its route loads', async () => {
  const runtime = createIsolatedLocaleRuntime('en-US')
  await runtime.ensureNamespaces(
    'en-US',
    namespacesForPath('/settings/datasource-detail'),
  )
  await act(async () =>
    root.render(
      <I18nextProvider i18n={runtime.instance}>
        <DynamicForm.Root
          fields={[
            { name: 'token', label: 'Token', type: FormFieldType.Password },
          ]}
          onSubmit={submit}
        />
      </I18nextProvider>,
    ),
  )
  const toggle =
    document.querySelector<HTMLButtonElement>('button[aria-label]')!
  expect(toggle.getAttribute('aria-label')).toBe('Show password')
  await click(toggle)
  expect(toggle.getAttribute('aria-label')).toBe('Hide password')
})

it.each([
  [DataSourceKey.SLACK, 'config.channels', '^team-.{1,8}$'],
  [DataSourceKey.IMAP, 'config.imap_mailbox', 'Clients, 2025'],
])(
  'keeps a comma that belongs to a pasted name in %s',
  async (source, name, text) => {
    const field = getDataSourceFormFields(i18n.t)[source].find(
      (item) => item.name === name,
    )!
    await act(async () =>
      root.render(
        <DynamicForm.Root
          fields={[{ ...field, showWhen: undefined }]}
          onSubmit={submit}
        >
          <button type="submit">Save</button>
        </DynamicForm.Root>,
      ),
    )
    await click(button('Add'))
    const paste = Object.assign(
      new Event('paste', { bubbles: true, cancelable: true }),
      { clipboardData: { getData: () => `${text}\nother` } },
    )
    await act(async () =>
      document
        .querySelector<HTMLInputElement>('input[type="text"]')!
        .dispatchEvent(paste),
    )
    await click(button('Save'))
    const key = name.split('.')[1]
    expect(submit.mock.lastCall![0].config[key]).toEqual([text, 'other'])
  },
)
