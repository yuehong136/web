import type { FieldGroup } from '../constants/field-groups'

const sectionIds = {
  connection: 'datasource-connection',
  scope: 'datasource-scope',
  schedule: 'datasource-schedule',
} as const satisfies Record<FieldGroup, string>

export const SETTINGS_HEADING = 'datasource-settings'

export const sectionId = (group: FieldGroup) => sectionIds[group]

/**
 * Leads to a part of the settings and puts the cursor in its first field, or
 * to where the settings will be while they are read.
 */
export function openSection(group: FieldGroup) {
  const section =
    document.getElementById(sectionId(group)) ??
    document.getElementById(SETTINGS_HEADING)
  if (!section) return
  section.scrollIntoView({ block: 'start' })
  const field = section.querySelector<HTMLElement>(
    'input, textarea, [role="combobox"]',
  )
  ;(field ?? section).focus({ preventScroll: true })
}
