import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, LayoutGrid, Plug, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { MCPServer } from '@/types/mcp'
import type { DialogApp } from '@/types/api'
import { SkillList } from './SkillList'
import { AppList } from './AppList'
import { AppHistoryPanel } from './AppHistoryPanel'

interface SkillPanelProps {
  onClose: () => void
  onSelectSkill: (server: MCPServer) => void
  onSelectApp: (app: DialogApp, conversationId?: string | null) => void
  onStartNewConversation: () => void
  selectedSkillIds: string[]
  selectedAppIds: string[]
  selectedConversationId: string | null
}

type Section = 'skills' | 'apps'
const sections = [
  { key: 'skills', icon: Plug },
  { key: 'apps', icon: LayoutGrid },
] as const

export function SkillPanel({
  onClose,
  onSelectSkill,
  onSelectApp,
  onStartNewConversation,
  selectedSkillIds,
  selectedAppIds,
  selectedConversationId,
}: SkillPanelProps) {
  const { t } = useTranslation()
  const [section, setSection] = useState<Section>(
    selectedAppIds.length ? 'apps' : 'skills',
  )
  const [history, setHistory] = useState<DialogApp | null>(null)
  const [terms, setTerms] = useState({ skills: '', apps: '', history: '' })
  const returnTo = useRef<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const id = useId()
  const scope = history ? 'history' : section
  const term = terms[scope]
  const searchLabel = t(
    history
      ? 'home.skillPanel.searchHistory'
      : section === 'skills'
        ? 'home.skillPanel.searchPlaceholder'
        : 'home.skillPanel.searchApps',
  )

  useLayoutEffect(() => {
    // Keep touch screens usable without forcing the software keyboard open.
    const target = returnTo.current
    const historyButton =
      target &&
      Array.from(
        list.current?.querySelectorAll<HTMLButtonElement>(
          '[data-picker-history]',
        ) ?? [],
      ).find((item) => item.dataset.pickerHistory === target)
    returnTo.current = null
    if (historyButton) {
      historyButton.focus()
      return
    }
    if (list.current) list.current.scrollTop = 0
    if (window.matchMedia?.('(pointer: coarse)').matches) {
      // Drilling into history replaces the focused button. Keep focus inside.
      list.current?.closest<HTMLElement>('[role="dialog"]')?.focus({
        preventScroll: true,
      })
    } else {
      input.current?.focus({ preventScroll: true })
    }
  }, [scope])

  const back = () => {
    returnTo.current = history?.id ?? null
    setHistory(null)
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      event.stopPropagation()
      return
    }
    const target = event.target as HTMLElement
    const inSearch = target === input.current
    if (
      history &&
      (event.key === 'Escape' || (event.key === 'ArrowLeft' && !inSearch))
    ) {
      event.stopPropagation()
      event.preventDefault()
      back()
      return
    }
    if (event.key === 'ArrowRight' && target.hasAttribute('data-picker-item')) {
      const owner = target.parentElement?.querySelector<HTMLButtonElement>(
        '[data-picker-history]',
      )
      if (owner) {
        event.preventDefault()
        owner.click()
      }
      return
    }
    if (
      !inSearch &&
      !target.hasAttribute('data-picker-item') &&
      !target.hasAttribute('data-picker-history')
    )
      return
    const choices = Array.from(
      list.current?.querySelectorAll<HTMLButtonElement>('[data-picker-item]') ??
        [],
    )
    if (inSearch && event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) choices[0]?.click()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const current =
      target.parentElement?.querySelector<HTMLButtonElement>(
        '[data-picker-item]',
      )
    const index = current ? choices.indexOf(current) : -1
    const next =
      event.key === 'ArrowDown'
        ? index + 1
        : index < 0
          ? choices.length - 1
          : index - 1
    const destination = choices[next] ?? input.current
    destination?.focus()
  }

  return (
    <div
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-space-sm"
      onKeyDownCapture={navigate}
    >
      <div className="flex min-w-0 shrink-0 items-center gap-space-sm">
        {history ? (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t('common.back')}
              onClick={back}
            >
              <ArrowLeft aria-hidden className="size-icon-sm" />
            </Button>
            <h2 className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold wrap-anywhere text-fg">
              {t('home.skillPanel.historyTitle', { name: history.name })}
            </h2>
          </>
        ) : (
          <fieldset
            aria-label={t('home.input.selectSkills')}
            className="grid min-w-0 flex-1 grid-cols-2 gap-space-xs rounded-radius-lg bg-sunken p-space-2xs"
          >
            {sections.map(({ key, icon: Icon }) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant="ghost"
                aria-pressed={section === key}
                onClick={() => setSection(key)}
                className={cn(
                  'min-w-0 gap-space-xs px-space-xs text-xs',
                  section === key &&
                    'bg-surface text-fg shadow-elevation-low hover:bg-surface',
                )}
              >
                <Icon aria-hidden className="size-icon-sm" />
                <span className="truncate">{t(`home.skillPanel.${key}`)}</span>
              </Button>
            ))}
          </fieldset>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t('common.close')}
          onClick={onClose}
        >
          <X aria-hidden className="size-icon-sm" />
        </Button>
      </div>
      <Input
        ref={input}
        type="search"
        autoComplete="off"
        aria-label={searchLabel}
        aria-controls={id}
        placeholder={searchLabel}
        value={term}
        onChange={(event) => {
          setTerms({ ...terms, [scope]: event.currentTarget.value })
          if (list.current) list.current.scrollTop = 0
        }}
        leftIcon={<Search aria-hidden className="size-icon-sm" />}
        className="max-sm:text-base"
      />
      <div
        ref={list}
        id={id}
        className="scroll-area min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        {history ? (
          <AppHistoryPanel
            key={history.id}
            app={history}
            searchTerm={term}
            currentId={
              selectedAppIds.includes(history.id)
                ? selectedConversationId
                : null
            }
            onSelectNew={() => {
              if (selectedAppIds.includes(history.id)) onStartNewConversation()
              else onSelectApp(history, null)
            }}
            onSelectConversation={(threadId) => onSelectApp(history, threadId)}
          />
        ) : section === 'skills' ? (
          <SkillList
            selectedSkillIds={selectedSkillIds}
            onSelectSkill={onSelectSkill}
            searchTerm={term}
          />
        ) : (
          <AppList
            selectedAppIds={selectedAppIds}
            onSelectApp={onSelectApp}
            onHistory={(app) => {
              setTerms({ ...terms, history: '' })
              setHistory(app)
            }}
            searchTerm={term}
          />
        )}
      </div>
      {scope === 'skills' && selectedSkillIds.length > 0 && (
        <div className="flex shrink-0 items-center justify-between gap-space-sm border-t border-line-subtle pt-space-sm">
          <output className="pl-space-xs text-xs text-fg-muted">
            {t('home.skillPanel.selectedCount', {
              count: selectedSkillIds.length,
            })}
          </output>
          <Button type="button" size="sm" onClick={onClose}>
            {t('home.skillPanel.done')}
          </Button>
        </div>
      )}
    </div>
  )
}
