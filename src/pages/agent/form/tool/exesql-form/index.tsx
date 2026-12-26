import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { FieldValues } from 'react-hook-form'
import type { INextOperatorForm } from '../../../types'
import { dbTypeOptions } from '../../exesql/constants'
import { exeSqlSchema, type ExeSqlFormValues } from '../../exesql/connection'
import { useSubmitForm } from '../../exesql/use-submit-form'
import { ToolConfigForm } from '../tool-config-form'
import {
  ToolNumberField,
  ToolSelectField,
  ToolTextField,
  useFlowLabel,
} from '../tool-fields'

export default function ExeSQLToolForm({ node }: INextOperatorForm) {
  const t = useFlowLabel()
  const { t: translate } = useTranslation()
  const { testConnection, isLoading } = useSubmitForm()

  return (
    <ToolConfigForm
      node={node}
      schema={exeSqlSchema}
      onSubmit={(values: FieldValues) =>
        void testConnection(values as ExeSqlFormValues)
      }
    >
      <ToolSelectField
        name="db_type"
        label={t('dbType', 'Database Type')}
        options={dbTypeOptions}
        searchable
      />
      <p className="text-sm text-fg-muted">{translate('agent.sqlHostLimit')}</p>
      <div className="grid gap-space-md md:grid-cols-2">
        <ToolTextField name="host" label={t('host', 'Host')} />
        <ToolNumberField
          name="port"
          label={t('port', 'Port')}
          fallback={3306}
          min={1}
          max={65535}
        />
        <ToolTextField name="database" label={t('database', 'Database')} />
        <ToolTextField name="username" label={t('username', 'Username')} />
        <ToolTextField
          name="password"
          label={t('password', 'Password')}
          type="password"
        />
        <ToolNumberField
          name="max_records"
          label={t('maxRecords', 'Max Records')}
          fallback={1024}
          min={1}
          max={10000}
        />
      </div>
      <div className="flex justify-end">
        <Button type="submit" variant="outline" loading={isLoading}>
          {t('test', 'Test')}
        </Button>
      </div>
    </ToolConfigForm>
  )
}
