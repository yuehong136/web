import { useRef, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRightLeft,
  AudioLines,
  FileImage,
  FileVideo2,
  FolderOpen,
  Import,
  Link2,
  MapPin,
  Plus,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { creative } from '@/api/creative'
import type { Asset } from '@/api/creative-document'
import { ASSET_DRAG, useActions, useFiles, useSwapIssue } from './actions'
import { mediaAccept, Problem, Tool, useText } from './common'
import { Poster, useVisible } from './media'
import { useDesk, useSession } from './session'
import { timecode } from './timeline'

function Where({ asset }: { asset: Asset }) {
  const { owner, pid, data, store } = useSession()
  const tx = useText()
  const result = useQuery({
    queryKey: ['creative', owner, pid, 'uses', asset.id, data.revision.id],
    queryFn: ({ signal }) => creative.uses(pid, asset.id, signal),
    retry: false,
  })
  return (
    <div className="cs-links">
      <span>{tx('refsTitle')}</span>
      <Problem reason={result.error} />
      {result.data?.length === 0 && <span>{tx('refsEmpty')}</span>}
      {result.data?.map((u) => (
        <Button
          size="sm"
          variant="ghost"
          key={u.id + u.branch_id}
          disabled={u.branch_id !== data.revision.branch_id}
          onClick={() => {
            const s = store.getState()
            if (s.trial) return
            if (u.track === 'board') {
              s.setView('board')
              store.setState({ layer: u.id, right: null })
            } else {
              s.setView('cut')
              s.move(u.start ?? 0, u.id)
              s.inspect(null)
            }
          }}
        >
          <span className="truncate">{u.title}</span> · {tx(u.track)}{' '}
          {u.start !== null && timecode(u.start)}
        </Button>
      ))}
    </div>
  )
}

function AssetTile({ asset }: { asset: Asset }) {
  const { ref, visible } = useVisible<HTMLDivElement>()
  const space = useSession()
  const actions = useActions()
  const tx = useText()
  const chosen = useDesk((s) => s.source === asset.id)
  const trial = useDesk((s) => !!s.trial)
  const board = useDesk((s) => s.view === 'board')
  const icon = { image: FileImage, audio: AudioLines, video: FileVideo2 }
  const Icon = icon[asset.kind]
  const { frames, width, height } = asset.properties
  return (
    <div className="cs-tile" ref={ref} data-current={chosen}>
      <button
        type="button"
        className="cs-thumb"
        aria-pressed={chosen}
        disabled={trial}
        draggable={!trial}
        title={asset.name}
        aria-label={tx('sourceOpen') + ' · ' + asset.name}
        onClick={() => actions.reveal(asset)}
        onDragStart={(e) => {
          e.dataTransfer.setData(ASSET_DRAG, asset.id)
          e.dataTransfer.effectAllowed = 'copy'
        }}
      >
        {visible && <Poster space={space} asset={asset} />}
        <code>
          <Icon />
          {frames ? timecode(frames).slice(3) : width + '×' + height}
        </code>
      </button>
      <div className="cs-tile-label">
        <span title={asset.name}>{asset.name}</span>
        <Tool
          label={
            tx(board && asset.kind === 'image' ? 'place' : 'append') +
            ' · ' +
            asset.name
          }
          disabled={trial}
          onClick={() => actions.append(asset)}
        >
          <Plus />
        </Tool>
      </div>
    </div>
  )
}

function AssetDetail({ asset }: { asset: Asset }) {
  const { sharedBranch } = useSession()
  const [where, setWhere] = useState(false)
  const tx = useText()
  const actions = useActions()
  const files = useFiles()
  const input = useRef<HTMLInputElement>(null)
  const board = useDesk((s) => s.view === 'board')
  const canSwap = !useSwapIssue(asset)
  const monitoring = useDesk(
    (s) => s.right === 'source' && s.source === asset.id,
  )
  return (
    <div className="cs-shelf-bottom">
      <div className="cs-line">
        <strong className="truncate" title={asset.name}>
          {asset.name}
        </strong>
        {!sharedBranch && (
          <>
            <Tool
              label={tx('useCount')}
              active={where}
              onClick={() => setWhere(!where)}
            >
              <MapPin />
            </Tool>
            <Tool
              label={tx('relink')}
              disabled={files.transfer.isPending}
              onClick={() => input.current?.click()}
            >
              <Link2 />
            </Tool>
            <Input
              ref={input}
              hidden
              type="file"
              className="hidden"
              accept={mediaAccept}
              onChange={(e) => {
                files.add(e.target.files, asset.id)
                e.target.value = ''
              }}
            />
          </>
        )}
      </div>
      <Problem reason={files.transfer.error} />
      {files.transfer.isSuccess && <output>{tx('relinked')}</output>}
      {where && <Where asset={asset} />}
      <div className="cs-row">
        {canSwap && !monitoring && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => actions.audition(asset)}
          >
            <ArrowRightLeft />
            {tx('swap')}
          </Button>
        )}
        <Button size="sm" onClick={() => actions.append(asset)}>
          <Plus />
          {tx(
            board && asset.kind === 'image'
              ? 'place'
              : asset.kind === 'audio'
                ? 'insertSound'
                : 'append',
          )}
        </Button>
      </div>
    </div>
  )
}

export function Shelf({
  browse,
  compact,
  add,
  busy,
}: {
  browse?: ReactNode
  compact?: boolean
  add: () => void
  busy: boolean
}) {
  const { data, store, library } = useSession()
  const tx = useText()
  const [filter, search] = useState('')
  const source = library.get(useDesk((s) => (!s.trial ? s.source : '')))
  const assets = data.assets.filter((a) =>
    a.name.toLocaleLowerCase().includes(filter.toLocaleLowerCase().trim()),
  )
  return (
    <div className="cs-shelf">
      <header className="cs-line">
        <h2>
          {tx('files')} <span className="cs-muted">{data.assets.length}</span>
        </h2>
        {browse}
        <Tool label={tx('import')} disabled={busy} onClick={add}>
          <Import />
        </Tool>
        {compact && (
          <Tool
            label={tx('close')}
            onClick={() => store.setState({ mobile: null })}
          >
            <X />
          </Tool>
        )}
      </header>
      {data.assets.length > 6 && (
        <Input
          inputSize="sm"
          type="search"
          aria-label={tx('findFiles')}
          placeholder={tx('findFiles')}
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
      )}
      <div className="cs-asset-list">
        {!data.assets.length && (
          <div className="cs-no-files">
            <FolderOpen />
            <strong>{tx('noMedia')}</strong>
            <p>{tx('noMediaText')}</p>
            <Button size="sm" variant="outline" disabled={busy} onClick={add}>
              <Plus />
              {tx('import')}
            </Button>
          </div>
        )}
        <div className="cs-grid">
          {assets.map((a) => (
            <AssetTile key={a.id} asset={a} />
          ))}
        </div>
      </div>
      {source && <AssetDetail key={source.id} asset={source} />}
    </div>
  )
}
