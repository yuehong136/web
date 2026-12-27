'use client'

import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormContext, useWatch } from 'react-hook-form'
import { DocumentParserType } from '@/types/document-parser'
import {
  EnhancementOptions,
  PdfConfiguration,
} from './configuration/enhancement'
import { KnowledgeGraphConfiguration } from './configuration/knowledge-graph'
import {
  NaiveConfiguration,
  type NaiveConfigurationProps,
} from './configuration/naive'
import { TableConfiguration } from './configuration/table'

const CONFIGURATIONS: Record<string, ComponentType<NaiveConfigurationProps>> = {
  [DocumentParserType.Naive]: NaiveConfiguration,
  [DocumentParserType.Table]: TableConfiguration,
  [DocumentParserType.KnowledgeGraph]: KnowledgeGraphConfiguration,
  [DocumentParserType.Paper]: PdfConfiguration,
  [DocumentParserType.Book]: PdfConfiguration,
  [DocumentParserType.Laws]: PdfConfiguration,
  [DocumentParserType.Presentation]: PdfConfiguration,
  [DocumentParserType.Manual]: EnhancementOptions,
  [DocumentParserType.Audio]: EnhancementOptions,
  [DocumentParserType.Email]: EnhancementOptions,
}

/** Methods without settings of their own, and the text that says so. */
const WITHOUT_SETTINGS: Record<string, string> = {
  [DocumentParserType.Qa]: 'qaEmpty',
  [DocumentParserType.Picture]: 'pictureEmpty',
  [DocumentParserType.Resume]: 'resumeEmpty',
  [DocumentParserType.One]: 'oneEmpty',
  [DocumentParserType.Tag]: 'tagEmpty',
}

/** The settings of the chosen chunk method. */
export function ChunkMethodForm(props: NaiveConfigurationProps) {
  const { t } = useTranslation()
  const { control } = useFormContext()
  const parser = useWatch({ control, name: 'parser_id' })
  // The method can be any text the service has stored.
  const Configuration = Object.hasOwn(CONFIGURATIONS, parser)
    ? CONFIGURATIONS[parser]
    : undefined
  if (Configuration) return <Configuration {...props} />
  return (
    <p className="text-sm text-fg-muted">
      {t(
        `knowledge.settings.configuration.${WITHOUT_SETTINGS[parser] ?? 'selectParser'}`,
      )}
    </p>
  )
}
