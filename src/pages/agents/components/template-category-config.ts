import type { AgentTemplate } from '@/types/agent'
import {
  Bot,
  Box,
  Database,
  LayoutGrid,
  Megaphone,
  MessageCircle,
  MoreHorizontal,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'

export interface TemplateCategory {
  /** Normalised `canvas_type`; also the `agents.templatesPage.categories` key. */
  key: string
  icon: LucideIcon
  /** Category colour: an avatar tint pair, so both themes stay AA. */
  tone: string
  isRecommended?: boolean
  isAll?: boolean
}

export const ALL_CATEGORY_KEY = 'all'
export const RECOMMENDED_KEY = 'recommended'
export const OTHER_KEY = 'other'

// Static class strings so Tailwind sees every tint.
export const CATEGORY_ORDER: TemplateCategory[] = [
  {
    key: ALL_CATEGORY_KEY,
    icon: LayoutGrid,
    tone: 'bg-sunken text-fg-muted',
    isAll: true,
  },
  {
    key: RECOMMENDED_KEY,
    icon: Sparkles,
    tone: 'bg-avatar-2-bg text-avatar-2-fg',
    isRecommended: true,
  },
  {
    key: 'agent',
    icon: Bot,
    tone: 'bg-avatar-7-bg text-avatar-7-fg',
  },
  {
    key: 'customersupport',
    icon: MessageCircle,
    tone: 'bg-avatar-6-bg text-avatar-6-fg',
  },
  {
    key: 'marketing',
    icon: Megaphone,
    tone: 'bg-avatar-8-bg text-avatar-8-fg',
  },
  {
    key: 'consumerapp',
    icon: Box,
    tone: 'bg-avatar-5-bg text-avatar-5-fg',
  },
  {
    key: 'pipeline',
    icon: Database,
    tone: 'bg-avatar-4-bg text-avatar-4-fg',
  },
  {
    key: OTHER_KEY,
    icon: MoreHorizontal,
    tone: 'bg-avatar-3-bg text-avatar-3-fg',
  },
]

const CATEGORY_LOOKUP: Record<string, TemplateCategory> = Object.fromEntries(
  CATEGORY_ORDER.map((item) => [item.key, item]),
)

/** Names the served templates use for a category that has another key here. */
const ALIASES: Record<string, string> = { ingestionpipeline: 'pipeline' }

const categoryKeyOf = (canvasType: unknown) => {
  const raw = String(canvasType ?? '')
    .toLowerCase()
    .replace(/[_\s-]/g, '')
  return ALIASES[raw] ?? raw
}

/** A label that has a category of its own, not one filed under "other". */
export const isKnownCategory = (canvasType: unknown) =>
  Object.hasOwn(CATEGORY_LOOKUP, categoryKeyOf(canvasType))

export function normalizeCategoryKey(canvasType: unknown): string {
  return isKnownCategory(canvasType) ? categoryKeyOf(canvasType) : OTHER_KEY
}

export function getCategory(key: string): TemplateCategory {
  return CATEGORY_LOOKUP[key] || CATEGORY_LOOKUP[OTHER_KEY]
}

/** i18n key of a category label. */
export const categoryLabelKey = (key: string) =>
  `agents.templatesPage.categories.${getCategory(key).key}`

/** A recommended template can also belong to a subject category. */
export function templateCategoryKeys(
  template: Pick<AgentTemplate, 'canvas_type' | 'canvas_types'>,
) {
  const categories = Array.isArray(template.canvas_types)
    ? template.canvas_types
    : []
  const keys = [template.canvas_type, ...categories]
    .filter((key) => typeof key === 'string' && key.trim())
    .map(normalizeCategoryKey)
    .filter((key) => key !== ALL_CATEGORY_KEY)
  return new Set(keys.length ? keys : [OTHER_KEY])
}
