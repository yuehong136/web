import { useMemo, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  ArrowRight,
  Box,
  CheckCircle2,
  ChevronDown,
  Download,
  FileJson,
  FolderOpen,
  Link2,
  Play,
  Upload,
} from 'lucide-react'
import { exchange } from '@/api/creative-exchange'
import type { Asset, Cut } from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Input } from '@/components/ui/input'
import { Problem, mediaAccept, useText } from './common'
import { useFiles } from './actions'
import { isDirty } from './desk'
import { useSession, useDesk } from './session'
import { ExchangeOut } from './exchange-out'
import { DeltaList } from './screening-delta'
import { timecode, type Library } from './timeline'
import { Poster } from './media'
import { download } from './download'
import styles from './exchange-desk.css?inline'

type Mode = 'out' | 'in' | 'files'
function Instructions() {
  const tx = useText()
  const { team } = useSession()
  const adapter = useMutation({
    mutationFn: async () =>
      download(await exchange.adapter(team.scope), 'cairvo.py'),
    retry: false,
    gcTime: 0,
  })
  return (
    <div className="ex-tools">
      <details>
        <summary>
          <Box />
          {tx('exGuide')}
          <ChevronDown />
        </summary>
        <ol>
          <li>{tx('exScript')}</li>
          <li>{tx('exOp')}</li>
          <li>{tx('exRound')}</li>
        </ol>
      </details>
      <Button
        variant="outline"
        size="sm"
        loading={adapter.isPending}
        onClick={() => adapter.mutate()}
      >
        <Download />
        {tx('exTool')}
      </Button>
      <Problem reason={adapter.error} />
    </div>
  )
}

function Receive({ blocked, close }: { blocked: boolean; close: () => void }) {
  const tx = useText()
  const { team, store } = useSession()
  const base = useDesk((s) => s.base)
  const failure = useDesk((s) => s.failure)
  const [over, show] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const check = useMutation({
    mutationFn: async (files: File[]) => {
      if (files.length !== 1) throw new Error('exchange_file')
      return exchange.preview(team.scope, base.id, files[0])
    },
    retry: false,
    gcTime: 0,
  })
  const read = (list: FileList | null) => {
    show(false)
    if (list?.length && !check.isPending && !blocked) {
      store.setState({ failure: null })
      check.mutate(Array.from(list))
    }
  }
  const plan = check.data
  const tryCut = () => {
    const s = store.getState()
    if (!plan || blocked || s.base.id !== plan.revision_id || isDirty(s)) return
    const first = plan.delta.items.find((r) => r.after !== null)
    if (!first) return
    if (
      s.audition('revision', () => ({
        document: plan.document,
        focus: first.id,
        frame: first.after ?? 0,
      }))
    ) {
      store.setState({ view: 'cut', mobile: null, right: null })
      close()
    }
  }
  return (
    <div className="ex-grid">
      <div className="ex-rail">
        <Input
          ref={file}
          type="file"
          hidden
          className="hidden"
          aria-label={tx('exSelect')}
          accept=".json,application/json"
          onChange={(e) => {
            read(e.target.files)
            e.target.value = ''
          }}
        />
        {plan ? (
          <div className="ex-result">
            <div className="ex-valid">
              <span>
                <CheckCircle2 />
                {tx('exSource', { n: base.number })}
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => file.current?.click()}
                disabled={blocked}
              >
                {tx('exOther')}
              </Button>
            </div>
            {plan.delta.items.length > 0 ? (
              <DeltaList delta={plan.delta} />
            ) : (
              <p>{tx('exNoDiff')}</p>
            )}
          </div>
        ) : (
          <div
            className="ex-drop"
            data-over={over}
            onDragEnter={(e) => {
              e.preventDefault()
              show(true)
            }}
            onDragOver={(e) => {
              e.preventDefault()
              e.dataTransfer.dropEffect = 'copy'
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                show(false)
            }}
            onDrop={(e) => {
              e.preventDefault()
              e.stopPropagation()
              read(e.dataTransfer.files)
            }}
          >
            <FileJson />
            <strong>{tx(check.isPending ? 'exValidating' : 'exDrop')}</strong>
            <small>{tx('exOne')}</small>
            <Button
              variant="outline"
              loading={check.isPending}
              onClick={() => file.current?.click()}
              disabled={blocked}
            >
              <Upload />
              {tx('exSelect')}
            </Button>
          </div>
        )}
        <Problem
          reason={
            check.variables && check.variables.length !== 1
              ? 'exchange_file'
              : (check.error ?? failure)
          }
        />
      </div>
      <div className="ex-summary">
        <strong>
          <FolderOpen />
          {tx('exChanges')}
        </strong>
        {plan && (
          <div className="ex-facts" aria-live="polite">
            {plan.previous_frames === plan.frames ? (
              <p>{tx('rvStableTime', { time: timecode(plan.frames) })}</p>
            ) : (
              <div>
                <code>{timecode(plan.previous_frames)}</code>
                <ArrowRight />
                <code>{timecode(plan.frames)}</code>
              </div>
            )}
            {!!plan.fixed_audio && (
              <p>{tx('exAudio', { n: plan.fixed_audio })}</p>
            )}
            {!!plan.shifted_lines && (
              <p>{tx('exShift', { n: plan.shifted_lines })}</p>
            )}
          </div>
        )}
        <p>{tx('exWarning')}</p>
        <small>
          {tx(
            plan && (plan.fixed_audio || plan.shifted_lines)
              ? 'exNote'
              : 'exKeep',
          )}
        </small>
        <div className="ex-actions">
          <Button
            disabled={blocked || !plan?.delta.items.length}
            onClick={tryCut}
          >
            <Play />
            {tx('exEdit')}
          </Button>
        </div>
      </div>
    </div>
  )
}

export function referencedSources(doc: Cut, library: Library) {
  const uses = new Map<string, number>()
  const add = (id: string) => uses.set(id, (uses.get(id) ?? 0) + 1)
  const takes = new Map(
    doc.shots.flatMap((s) => s.takes.map((t) => [t.id, t.asset_id] as const)),
  )
  for (const c of doc.clips) {
    const key = c.take_id && takes.get(c.take_id)
    if (key) add(key)
    for (const line of c.script?.lines ?? [])
      if (line.voice) add(line.voice.asset_id)
  }
  for (const a of doc.audio) add(a.asset_id)
  return Array.from(uses, ([key, count]) => ({
    asset: library.get(key),
    count,
  })).filter((row): row is { asset: Asset; count: number } => !!row.asset)
}

function Sources() {
  const space = useSession(),
    tx = useText()
  const doc = useDesk((s) => s.base.document)
  const list = useMemo(
    () => referencedSources(doc, space.library),
    [doc, space.library],
  )
  const [filter, change] = useState('')
  const [limit, more] = useState(16)
  const [id, choose] = useState('')
  const file = useRef<HTMLInputElement>(null),
    files = useFiles()
  const rows = list.filter(({ asset: a }) =>
    (a.name + ' ' + a.digest)
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  )
  return (
    <div className="ex-rail">
      <p>{tx('exRelinkHelp')}</p>
      <div className="ex-search">
        <strong>{tx('exSources', { n: rows.length })}</strong>
        <Input
          type="search"
          aria-label={tx('exFilter')}
          placeholder={tx('exFilter')}
          value={filter}
          onChange={(e) => {
            change(e.target.value)
            more(16)
          }}
        />
        <Input
          ref={file}
          type="file"
          className="hidden"
          hidden
          accept={mediaAccept}
          aria-label={tx('relink')}
          onChange={(e) => {
            if (id) files.add(e.target.files, id)
            e.target.value = ''
          }}
        />
      </div>
      {!rows.length && <p>{tx('exEmpty')}</p>}
      {rows.slice(0, limit).map(({ asset, count }) => (
        <div className="ex-source" key={asset.id}>
          <div className="ex-thumb">
            <Poster space={space} asset={asset} />
          </div>
          <div>
            <strong>{asset.name}</strong>
            <small>
              {tx('exUsed', { n: count })} ·{' '}
              {tx('sizeMb', { n: (asset.size / 1024 ** 2).toFixed(2) })}
            </small>
            <code title={asset.digest}>
              {tx('rvDigest', { value: asset.digest.slice(0, 12) })}
            </code>
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={files.transfer.isPending}
            onClick={() => {
              files.transfer.reset()
              choose(asset.id)
              file.current?.click()
            }}
          >
            <Link2 />
            {tx('relink')}
          </Button>
          {asset.id === id && (
            <div className="ex-feedback">
              <Problem reason={files.transfer.error} />
              {files.transfer.isSuccess && <output>{tx('relinked')}</output>}
            </div>
          )}
        </div>
      ))}
      {rows.length > limit && (
        <Button variant="outline" onClick={() => more(limit + 24)}>
          <ChevronDown />
          {tx('tmShowMore')}
        </Button>
      )}
    </div>
  )
}

export function ExchangeDesk({ close }: { close: () => void }) {
  const tx = useText()
  const { team } = useSession()
  const [mode, setMode] = useState<Mode>('out')
  const dirty = useDesk(isDirty)
  const base = useDesk((s) => s.base)
  const newer = (team.status.data?.head ?? base.number) > base.number
  const blocked = newer || dirty
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent modal size="xl" className="ex-desk">
        <style>{styles}</style>
        <DialogHeader>
          <DialogTitle>
            {tx('exTitle')} · {tx('vLabel', { n: base.number })}
          </DialogTitle>
          <SegmentedControl
            aria-label={tx('exMode')}
            value={mode}
            onValueChange={setMode}
            size="sm"
            fullWidth
            options={[
              { value: 'out', label: tx('exOut') },
              { value: 'in', label: tx('exIn') },
              { value: 'files', label: tx('exFiles') },
            ]}
          />
        </DialogHeader>
        <DialogBody className="ex-body">
          {blocked && mode !== 'files' && (
            <output>{tx(newer ? 'exNewer' : 'saveForJob')}</output>
          )}
          <div hidden={mode !== 'out'}>
            <ExchangeOut blocked={blocked} />
          </div>
          {mode === 'in' && <Receive blocked={blocked} close={close} />}
          {mode === 'files' ? <Sources /> : <Instructions />}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
