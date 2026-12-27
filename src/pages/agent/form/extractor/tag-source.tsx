import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { FileText, Folder } from 'lucide-react'
import { knowledgeFiles, type LibraryFile } from '@/api/knowledge-files'
import { Button } from '@/components/ui/button'
import { libraryKeys } from '@/hooks/use-knowledge-files'
import { useDocumentParserActor } from '@/hooks/use-document-parser-actor'

const supported = (name: string) => /^.+\.(txt|csv|xlsx)$/i.test(name)

function SavedSource({ id, actorKey }: { id: string; actorKey: number }) {
  const source = useQuery({
    queryKey: [...libraryKeys.all, 'tag-source-name', actorKey, id],
    queryFn: ({ signal }) => knowledgeFiles.sourceName(id, signal),
    retry: false,
    gcTime: 0,
  })
  return !source.isError && source.data && supported(source.data)
    ? source.data
    : id
}

type Props = {
  value: string
  onChange: (id: string) => void
  disabled?: boolean
}

export function TagSource(props: Props) {
  const actor = useDocumentParserActor()
  return <TagSelection key={actor.key} {...props} actorKey={actor.key} />
}

function TagSelection({
  value,
  onChange,
  disabled,
  actorKey,
}: Props & { actorKey: number }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [selection, setSelection] = useState<LibraryFile>()
  const choose = (file?: LibraryFile) => {
    setOpen(false)
    setSelection(file)
    onChange(file?.id ?? '')
  }

  return (
    <fieldset
      className="min-w-0 space-y-space-xs text-sm"
      aria-label={t('flow.extractorTagFile')}
    >
      <div className="flex flex-wrap items-center justify-between gap-space-xs">
        <span className="font-medium">{t('flow.extractorTagFile')}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          aria-expanded={open && !disabled}
          onClick={() => setOpen(!open)}
        >
          {open && !disabled ? t('common.cancel') : t('flow.extractorTagPick')}
        </Button>
      </div>
      {value && (
        <div className="flex items-center justify-between gap-space-xs">
          <span className="min-w-0 break-all" title={value}>
            {selection?.id === value ? (
              selection.name
            ) : (
              <SavedSource id={value} actorKey={actorKey} />
            )}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => choose()}
          >
            {t('common.clear')}
          </Button>
        </div>
      )}
      <p className="text-xs text-fg-muted">{t('flow.extractorTagHint')}</p>
      {open && !disabled && <Files actorKey={actorKey} choose={choose} />}
    </fieldset>
  )
}

type Location = { parent?: LibraryFile; page: number }

function Files({
  actorKey,
  choose,
}: {
  actorKey: number
  choose: (file: LibraryFile) => void
}) {
  const { t } = useTranslation()
  const [path, setPath] = useState<Location[]>([{ page: 1 }])
  const { parent, page } = path.at(-1)!
  const listing = useQuery({
    queryKey: [...libraryKeys.page(parent?.id, page), 'tag-source', actorKey],
    queryFn: ({ signal }) => knowledgeFiles.list(parent?.id, page, signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const entries = listing.data?.entries.filter(
    (file) =>
      !file.source_type &&
      (file.type === 'folder'
        ? file.name.toLowerCase() !== '.knowledgebase'
        : supported(file.name)),
  )
  const turn = (next: number) =>
    setPath([...path.slice(0, -1), { parent, page: next }])

  return (
    <div className="rounded-md border border-line-subtle p-space-sm">
      {parent && (
        <div className="flex items-center gap-space-xs">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setPath(path.slice(0, -1))}
          >
            {t('common.back')}
          </Button>
          <span className="min-w-0 break-all">{parent.name}</span>
        </div>
      )}
      {listing.isError ? (
        <div role="alert">
          {t('flow.extractorTagFilesFailed')}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void listing.refetch()}
          >
            {t('common.retry')}
          </Button>
        </div>
      ) : listing.isPending ? (
        <output>{t('common.loading')}</output>
      ) : (
        <>
          <div className="max-h-56 overflow-y-auto">
            {entries?.length ? (
              entries.map((file) => {
                const folder = file.type === 'folder'
                const Icon = folder ? Folder : FileText
                return (
                  <Button
                    key={file.id}
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start"
                    onClick={() =>
                      folder
                        ? setPath([...path, { parent: file, page: 1 }])
                        : choose(file)
                    }
                  >
                    <Icon aria-hidden="true" className="shrink-0" />
                    <span className="min-w-0 truncate" title={file.name}>
                      {file.name}
                    </span>
                  </Button>
                )
              })
            ) : (
              <p className="text-fg-muted">
                {t('flow.extractorTagFilesEmpty')}
              </p>
            )}
          </div>
          {(page > 1 || listing.data.total > 20) && (
            <div className="flex items-center justify-between gap-space-xs">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={page <= 1}
                onClick={() => turn(page - 1)}
              >
                {t('common.previousPage')}
              </Button>
              {page}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={page * 20 >= listing.data.total}
                onClick={() => turn(page + 1)}
              >
                {t('common.nextPage')}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
