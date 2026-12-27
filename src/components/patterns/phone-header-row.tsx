import type { ComponentProps } from 'react'
import {
  HeaderActions,
  backAction,
  type HeaderActionsValue,
} from './header-actions'
import { PhoneTitleRow } from './phone-title-row'

/** What `PageHeader` is on a phone. Loaded there only. */
export function PhoneHeaderRow({
  actions,
  back = backAction(actions),
  ...row
}: Omit<ComponentProps<typeof PhoneTitleRow>, 'actions' | 'after'> & {
  actions?: HeaderActionsValue
}) {
  return (
    <PhoneTitleRow
      {...row}
      back={back}
      actions={<HeaderActions actions={actions} />}
    />
  )
}
