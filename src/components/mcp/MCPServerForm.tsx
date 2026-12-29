import {
  mcpServerFormDefaults,
  mcpConnectionPayload,
  mcpOrigin,
  removeMcpEntry,
  type MCPConnectionDraft,
} from './mcp-server-form-state'
import * as React from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { MCPFormKeyValues } from '@/components/mcp/mcp-form-key-values'
import { MCPProtocolSelect } from '@/components/mcp/mcp-protocol-select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import {
  Server,
  Settings,
  TestTube,
  CheckCircle,
  XCircle,
  Loader2,
  Info,
  Zap,
  Link2,
  FileCode,
  X,
  Braces,
} from 'lucide-react'
import type {
  MCPServer,
  CreateMCPServerRequest,
  UpdateMCPServerRequest,
  MCPTool,
} from '@/types/mcp'
import { ToolItem } from './tool-item'
import { mcpAPI } from '@/api/mcp'
import { mcpConnectionErrorKey } from '@/components/mcp/mcp-connection-error'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

interface MCPServerFormProps {
  server?: MCPServer | null
  onSavingChange?: (saving: boolean) => void
  onSuccess: () => void
  onCancel: () => void
}

type TabType = 'basic' | 'headers' | 'variables' | 'test'

const tabs: { id: TabType; labelKey: string; icon: React.ElementType }[] = [
  { id: 'basic', labelKey: 'mcp.form.basic', icon: Server },
  { id: 'headers', labelKey: 'mcp.form.headers', icon: FileCode },
  { id: 'variables', labelKey: 'mcp.form.variables', icon: Settings },
  { id: 'test', labelKey: 'mcp.form.test', icon: TestTube },
]

export const MCPServerForm: React.FC<MCPServerFormProps> = ({
  server,
  onSavingChange,
  onSuccess,
  onCancel,
}) => {
  const { t } = useTranslation()
  const formId = React.useId()
  const isEditing = Boolean(server)
  const [activeTab, setActiveTab] = useState<TabType>('basic')

  const [{ fields, drafts }, setDraft] = useState(() =>
    mcpServerFormDefaults(server),
  )
  const origin = mcpOrigin(fields.url)
  const differentOrigin = server && mcpOrigin(server.url) !== origin
  const connection = drafts.get(origin) ?? { headers: [], variables: [] }
  const { variables: variableEntries, headers: headerEntries } = connection
  const formData = { ...fields, ...mcpConnectionPayload(connection, server) }

  const [loading, setLoading] = useState(false)
  // Lock before React commits the disabled buttons. Ignore results for a
  // record that has since been replaced or unmounted.
  const submission = React.useRef<symbol | null>(null)
  React.useLayoutEffect(
    () => () => {
      submission.current = null
    },
    [server?.id],
  )
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{
    success: boolean
    tools?: MCPTool[]
    error?: string
  } | null>(null)

  const [previousServer, setPreviousServer] = useState(server)
  if (previousServer !== server) {
    if (previousServer?.id !== server?.id) setLoading(false)
    setPreviousServer(server)
    setDraft(mcpServerFormDefaults(server))
    setTestResult(null)
    setActiveTab('basic')
  }

  const handleInputChange = (field: keyof typeof fields, value: string) => {
    setDraft((prev) => ({
      ...prev,
      fields: { ...prev.fields, [field]: value },
    }))
    setTestResult(null)
  }

  const editEntries = (section: keyof MCPConnectionDraft) => {
    const entries = connection[section]
    const update = (next: MCPConnectionDraft) => {
      setDraft((prev) => ({
        ...prev,
        drafts: new Map(prev.drafts).set(origin, next),
      }))
      setTestResult(null)
    }
    return {
      entries,
      onChange: (index: number, field: 'key' | 'value', value: string) => {
        const rows = entries.map((entry, i) => {
          if (i !== index) return entry
          if (field === 'key') return { ...entry, key: value }
          return { key: entry.key, value, savedToken: entry.savedToken }
        })
        update({ ...connection, [section]: rows })
      },
      onAdd: () =>
        update({
          ...connection,
          [section]: [...entries, { key: '', value: '' }],
        }),
      onRemove: (index: number) =>
        update(removeMcpEntry(connection, section, index)),
    }
  }

  const handleTestConnection = async () => {
    if (!formData.url || !formData.server_type) {
      toast.error(t('mcp.form.testRequired'))
      return
    }

    if (!origin) {
      toast.error(t('mcp.errors.invalidUrl'))
      return
    }
    try {
      setTesting(true)
      setTestResult(null)

      const tools = await mcpAPI.testConnection({
        url: formData.url,
        server_type: formData.server_type,
        headers: formData.headers,
        variables: formData.variables,
        timeout: 10,
      })

      setTestResult({
        success: true,
        tools,
      })
      toast.success(t('mcp.servers.testSuccess', { count: tools.length }))
    } catch (error) {
      const key = mcpConnectionErrorKey(error) ?? 'mcp.form.testFailed'
      setTestResult({ success: false, error: key })
      toast.error(t(key))
    } finally {
      setTesting(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submission.current) return

    if (!formData.name.trim() || !formData.url.trim()) {
      toast.error(t('mcp.form.required'))
      return
    }

    if (!origin) {
      toast.error(t('mcp.errors.invalidUrl'))
      return
    }
    const operation = Symbol()
    submission.current = operation
    onSavingChange?.(true)
    try {
      setLoading(true)

      if (isEditing && server) {
        const request: UpdateMCPServerRequest = {
          mcp_id: server.id,
          ...formData,
        }
        await mcpAPI.updateServer(request)
      } else {
        const request: CreateMCPServerRequest = formData
        await mcpAPI.createServer(request)
      }

      if (submission.current !== operation) return
      toast.success(t(isEditing ? 'mcp.form.updated' : 'mcp.form.created'))
      onSuccess()
    } catch (error) {
      if (submission.current !== operation) return
      const fallback = isEditing
        ? 'mcp.form.updateFailed'
        : 'mcp.form.createFailed'
      toast.error(t(mcpConnectionErrorKey(error) ?? fallback))
    } finally {
      if (submission.current === operation) {
        submission.current = null
        setLoading(false)
        onSavingChange?.(false)
      }
    }
  }

  return (
    <div className="@container flex h-full max-h-[85dvh] flex-col">
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-line-subtle px-6 py-4">
        <div className="flex min-w-0 flex-wrap items-center gap-space-sm">
          <div className="flex h-9 w-9 items-center justify-center rounded-radius-md bg-sunken">
            <Server className="size-icon-md text-fg-muted" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-fg">
              {isEditing ? t('mcp.form.editTitle') : t('mcp.form.createTitle')}
            </h2>
            <p className="text-sm text-fg-subtle">
              {isEditing
                ? t('mcp.form.editDescription', { name: server?.name })
                : t('mcp.form.createDescription')}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onCancel}
          disabled={loading}
          aria-label={t('common.close')}
          className="h-8 w-8 text-fg-subtle hover:text-fg"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <form
        onSubmit={handleSubmit}
        aria-busy={loading}
        className="flex min-h-0 flex-1 flex-col"
      >
        <Tabs
          inert={loading}
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as TabType)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <TabsList
            aria-label={t('mcp.form.sections')}
            className="w-full shrink-0 justify-between gap-space-xs overflow-x-auto px-space-sm"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon
              return (
                <TabsTrigger key={tab.id} value={tab.id}>
                  <Icon className="hidden size-icon-sm sm:block" />
                  {t(tab.labelKey)}
                  {tab.id === 'headers' && headerEntries.length > 0 && (
                    <Badge>{headerEntries.length}</Badge>
                  )}
                  {tab.id === 'variables' && variableEntries.length > 0 && (
                    <Badge>{variableEntries.length}</Badge>
                  )}
                </TabsTrigger>
              )
            })}
          </TabsList>
          {/* 右侧内容 */}
          <div className="min-h-0 flex-1 overflow-y-auto p-space-lg">
            {/* 基本配置 */}
            <TabsContent value="basic" className="mt-0">
              <div className="max-w-2xl space-y-6">
                {/* 服务器名称 */}
                <div className="space-y-2">
                  <label
                    htmlFor={`${formId}-name`}
                    className="text-sm font-medium text-fg"
                  >
                    {t('mcp.form.name')}{' '}
                    <span className="text-danger-fg">*</span>
                  </label>
                  <Input
                    id={`${formId}-name`}
                    value={formData.name}
                    onChange={(e) => handleInputChange('name', e.target.value)}
                    placeholder={t('mcp.form.namePlaceholder')}
                  />
                </div>

                <MCPProtocolSelect
                  value={formData.server_type}
                  onChange={(value) => handleInputChange('server_type', value)}
                />

                {/* 服务器地址 */}
                <div className="space-y-2">
                  <label
                    htmlFor={`${formId}-url`}
                    className="text-sm font-medium text-fg"
                  >
                    {t('mcp.form.url')}{' '}
                    <span className="text-danger-fg">*</span>
                  </label>
                  <Input
                    id={`${formId}-url`}
                    value={formData.url}
                    onChange={(e) => handleInputChange('url', e.target.value)}
                    placeholder="http://localhost:3000/mcp"
                    leftIcon={<Link2 className="h-4 w-4" />}
                    helpText={
                      differentOrigin && origin
                        ? t('mcp.form.changedOrigin')
                        : undefined
                    }
                    className="font-mono text-sm"
                  />
                </div>

                {/* 描述 */}
                <div className="space-y-2">
                  <label
                    htmlFor={`${formId}-description`}
                    className="text-sm font-medium text-fg"
                  >
                    {t('mcp.form.description')}{' '}
                    <span className="font-normal text-fg-subtle">
                      {t('mcp.form.optional')}
                    </span>
                  </label>
                  <Textarea
                    id={`${formId}-description`}
                    value={formData.description}
                    onChange={(e) =>
                      handleInputChange('description', e.target.value)
                    }
                    placeholder={t('mcp.form.descriptionPlaceholder')}
                    className="min-h-[100px] resize-none"
                    rows={4}
                  />
                </div>
              </div>
            </TabsContent>

            {/* 请求头 */}
            <TabsContent value="headers" className="mt-0">
              <div className="max-w-2xl">
                <div className="mb-6">
                  <h3 className="mb-1 text-base font-medium text-fg">
                    {t('mcp.form.httpHeaders')}
                  </h3>
                  <p className="text-sm text-fg-subtle">
                    {t('mcp.form.headersDescription')}
                  </p>
                </div>
                <MCPFormKeyValues
                  {...editEntries('headers')}
                  keyPlaceholder={t('mcp.form.headerKey')}
                  valuePlaceholder={t('mcp.form.headerValue')}
                  emptyText={t('mcp.form.headersEmpty')}
                  emptyDescription={t('mcp.form.headersEmptyDescription')}
                />
              </div>
            </TabsContent>

            {/* 环境变量 */}
            <TabsContent value="variables" className="mt-0">
              <div className="max-w-2xl">
                <div className="mb-6">
                  <h3 className="mb-1 text-base font-medium text-fg">
                    {t('mcp.form.variables')}
                  </h3>
                  <p className="text-sm text-fg-subtle">
                    {t('mcp.form.variablesDescription')}
                  </p>
                </div>
                <MCPFormKeyValues
                  {...editEntries('variables')}
                  variables
                  keyPlaceholder={t('mcp.form.variableKey')}
                  valuePlaceholder={t('mcp.form.variableValue')}
                  emptyText={t('mcp.form.variablesEmpty')}
                  emptyDescription={t('mcp.form.variablesEmptyDescription')}
                />
              </div>
            </TabsContent>

            {/* 连接测试 */}
            <TabsContent value="test" className="mt-0">
              <div className="max-w-2xl space-y-6">
                <div className="mb-6">
                  <h3 className="mb-1 text-base font-medium text-fg">
                    {t('mcp.form.test')}
                  </h3>
                  <p className="text-sm text-fg-subtle">
                    {t('mcp.form.testDescription')}
                  </p>
                </div>

                {/* 测试按钮 + 状态 */}
                <div className="flex min-w-0 flex-wrap items-center gap-space-sm">
                  <Button
                    type="button"
                    onClick={handleTestConnection}
                    disabled={testing || !formData.url}
                  >
                    {testing ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Zap className="mr-2 h-4 w-4" />
                    )}
                    {testing ? t('mcp.form.testing') : t('mcp.form.startTest')}
                  </Button>

                  {testResult && (
                    <div
                      className={cn(
                        'flex items-center gap-1.5 text-sm font-medium',
                        testResult.success
                          ? 'text-success-fg'
                          : 'text-danger-fg',
                      )}
                    >
                      {testResult.success ? (
                        <CheckCircle className="h-4 w-4" />
                      ) : (
                        <XCircle className="h-4 w-4" />
                      )}
                      {testResult.success
                        ? t('mcp.form.connected')
                        : t('mcp.form.failed')}
                    </div>
                  )}
                </div>

                {/* 测试结果 - 失败 */}
                {testResult && !testResult.success && (
                  <div className="rounded-lg border border-danger-line bg-danger-soft p-4">
                    <div className="flex items-start gap-3">
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger-fg" />
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-medium text-danger-fg">
                          {t('mcp.form.failed')}
                        </p>
                        <p className="text-sm break-all text-fg-muted">
                          {t(testResult.error ?? 'mcp.form.testFailed')}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* 测试结果 - 成功：工具列表 */}
                {testResult?.success && (
                  <div className="overflow-hidden rounded-lg border border-line">
                    {/* 工具列表标题栏 */}
                    <div className="flex items-center justify-between border-b border-line-subtle bg-sunken px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Braces className="h-4 w-4 text-fg-subtle" />
                        <span className="text-sm font-medium text-fg">
                          {t('mcp.form.availableTools')}
                        </span>
                        <Badge className="h-5 min-w-5 justify-center text-xs">
                          {testResult.tools?.length || 0}
                        </Badge>
                      </div>
                    </div>

                    {testResult.tools && testResult.tools.length > 0 ? (
                      <div className="max-h-[320px] divide-y divide-line-subtle overflow-y-auto">
                        {testResult.tools.map((tool, index) => (
                          <ToolItem key={index} tool={tool} />
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center py-10 text-center">
                        <Info className="mb-2 h-5 w-5 text-fg-subtle" />
                        <p className="text-sm text-fg-muted">
                          {t('mcp.form.noTools')}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* 提示信息 */}
                {!testResult && (
                  <div className="flex items-start gap-3 rounded-lg border border-line-subtle bg-sunken p-4">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-fg-subtle" />
                    <div className="space-y-1 text-sm text-fg-subtle">
                      <p>{t('mcp.form.testHint')}</p>
                      <p>{t('mcp.form.saveHint')}</p>
                    </div>
                  </div>
                )}
              </div>
            </TabsContent>
          </div>
        </Tabs>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end gap-3 border-t border-line-subtle bg-sunken px-6 py-4">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={loading}
          >
            {t('mcp.form.cancel')}
          </Button>
          <Button
            type="submit"
            disabled={loading || !formData.name.trim() || !formData.url.trim()}
          >
            {loading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle className="mr-2 h-4 w-4" />
            )}
            {loading
              ? t('mcp.form.saving')
              : isEditing
                ? t('mcp.form.saveChanges')
                : t('mcp.form.create')}
          </Button>
        </div>
      </form>
    </div>
  )
}
