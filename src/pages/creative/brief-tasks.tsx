import { useState, useId } from 'react'
import {
  Check,
  ChevronDown,
  FileJson,
  FileText,
  LocateFixed,
  Save,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { Textarea } from '@/components/ui/textarea'
import type { Feedback, Room } from '@/api/creative-reviews'
import {
  departments,
  type BriefReceipt,
  type HandoffTask,
} from '@/api/creative-brief'
import { Tool, useText } from './common'
import { download, downloadJson } from './download'
import { stamp, screeningLabel } from './screening-model'
import { FPS } from './timeline'
import { money } from './direction'
export const craft = {
  picture: 'bfPicture',
  sound: 'bfSound',
  direction: 'bfDirection',
  text: 'bfText',
  edit: 'bfEditDept',
} as const

export function exportTasks(
  room: Room,
  tasks: HandoffTask[],
  dirty: boolean,
  item?: BriefReceipt,
) {
  const notes = new Map(
    room.notes.filter((n) => !n.thread_id).map((n) => [n.id, n]),
  )
  return {
    schema: 'cairvo/review-tasks/1',
    review_id: room.id,
    revision_id: room.revision_id,
    version: room.number,
    kind: room.kind,
    title: room.title,
    fps: FPS,
    source_list_id: item?.id ?? null,
    edited: dirty,
    tasks: tasks.map((t) => {
      const n = notes.get(t.note_id)
      if (!n) throw new Error('review_changed')
      return {
        ...t,
        start_frame: n.start,
        end_exclusive: n.end,
        blocking: n.blocking,
        resolved: n.resolved,
        marks: n.marks,
      }
    }),
  }
}

export function Meter({ item }: { item: BriefReceipt }) {
  const tx = useText()
  if (!item.model) return null
  const amount =
    item.cost_usd === null ? null : money('USD', item.cost_usd * 1e6)
  return (
    <small className="bf-meter">
      {[
        item.model,
        item.tokens === null ? null : tx('usage', { n: item.tokens }),
        amount
          ? tx('bfCost', { amount })
          : ['running', 'queued'].includes(item.state)
            ? null
            : tx('costNotSet'),
      ]
        .filter(Boolean)
        .join(' · ')}
    </small>
  )
}
function Entry({
  item,
  n,
  open,
  toggle,
  edit,
  jump,
  board,
  busy,
}: {
  item: HandoffTask
  n: Feedback
  open: boolean
  toggle: () => void
  edit: (t: HandoffTask) => void
  jump: () => void
  board: boolean
  busy: boolean
}) {
  const tx = useText()
  const id = useId()
  const time = board ? tx('board') : stamp(n)
  return (
    <article className="bf-item" data-open={open}>
      <div className="bf-row">
        <button
          type="button"
          onClick={jump}
          title={tx('bfLocate')}
          className="bf-seek"
        >
          <LocateFixed />
          <code>{time}</code>
        </button>
        {n.resolved ? (
          <Check />
        ) : n.blocking ? (
          <small>{tx('rvMust')}</small>
        ) : null}
      </div>
      <button
        type="button"
        className="bf-toggle"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={id}
      >
        <strong>{tx(craft[item.department])}</strong>
        <span>{item.action || tx('bfEdit')}</span>
        <ChevronDown />
      </button>
      <div className="bf-fields" id={id} hidden={!open}>
        <blockquote>{n.body}</blockquote>
        <Label htmlFor={id + '-dept'}>{tx('bfDepartment')}</Label>
        <SelectWithSearch
          id={id + '-dept'}
          ariaLabel={tx('bfDepartment')}
          disabled={busy}
          options={departments.map((value) => ({
            value,
            label: tx(craft[value]),
          }))}
          value={item.department}
          onChange={(v) => {
            const department = departments.find((key) => key === v)
            if (department) edit({ ...item, department })
          }}
        />
        <Label htmlFor={id + '-action'}>{tx('bfEdit')}</Label>
        <Textarea
          id={id + '-action'}
          maxLength={2000}
          value={item.action}
          placeholder={tx('bfLocal')}
          disabled={busy}
          onChange={(e) => edit({ ...item, action: e.target.value })}
        />
        <Label htmlFor={id + '-check'}>{tx('bfVerify')}</Label>
        <Textarea
          id={id + '-check'}
          maxLength={500}
          value={item.check}
          placeholder={tx('bfExample')}
          disabled={busy}
          onChange={(e) => edit({ ...item, check: e.target.value })}
        />
      </div>
    </article>
  )
}

export function TaskList({
  room,
  tasks,
  edit,
  source,
  dirty,
  busy,
  jump,
  save,
}: {
  room: Room
  tasks: HandoffTask[]
  edit: (items: HandoffTask[]) => void
  source?: BriefReceipt
  dirty: boolean
  busy: boolean
  jump: (n: Feedback) => void
  save: () => void
}) {
  const tx = useText()
  const [at, select] = useState(0)
  const notes = new Map(
    room.notes.filter((n) => !n.thread_id).map((n) => [n.id, n]),
  )
  const valid =
    tasks.length > 0 &&
    tasks.every((t) => t.action.trim() && notes.has(t.note_id))
  const write = (json: boolean) => {
    const pack = exportTasks(room, tasks, dirty, source)
    const name = 'Cairvo-v' + room.number + '-' + room.id.slice(0, 8)
    if (json) {
      downloadJson(pack, name + '.json')
      return
    }
    const text = [
      screeningLabel(tx('vLabel', { n: room.number }), room.title),
      ...tasks.map((t, i) =>
        [
          i +
            1 +
            '. ' +
            tx(craft[t.department]) +
            ' · ' +
            (room.kind === 'board'
              ? tx('board')
              : stamp(notes.get(t.note_id)!)),
          t.action,
          t.check && tx('bfVerify') + ' · ' + t.check,
        ]
          .filter(Boolean)
          .join('\n'),
      ),
    ].join('\n\n')
    download(
      new Blob([text + '\n'], { type: 'text/plain;charset=utf-8' }),
      name + '.txt',
    )
  }
  return (
    <>
      <div className="bf-scroll">
        {source && <Meter item={source} />}
        {source && room.serial !== source.serial && (
          <p className="rv-tip">{tx('bfOutdated')}</p>
        )}
        {tasks.map((item, i) => {
          const n = notes.get(item.note_id)
          if (!n)
            return (
              <p role="alert" key={item.note_id}>
                {tx('review_changed')}
              </p>
            )
          return (
            <Entry
              key={n.id}
              n={n}
              item={item}
              board={room.kind === 'board'}
              jump={() => jump(n)}
              open={i === at}
              toggle={() => select(i === at ? -1 : i)}
              busy={busy}
              edit={(t) => edit(tasks.map((v, j) => (i === j ? t : v)))}
            />
          )
        })}
        <p className="rv-tip">
          {tx('bfPrivacy')} {tx('bfFileHint')}
        </p>
      </div>
      <footer className="bf-actions">
        <Tool
          label={tx('bfPlain')}
          disabled={!valid}
          onClick={() => write(false)}
        >
          <FileText />
        </Tool>
        <Tool
          label={tx('bfStructured')}
          disabled={!valid}
          onClick={() => write(true)}
        >
          <FileJson />
        </Tool>
        <Button
          size="sm"
          loading={busy}
          disabled={!valid || !dirty || busy}
          onClick={save}
        >
          {dirty ? <Save /> : <Check />}
          {tx(dirty ? 'bfKeep' : 'saved')}
        </Button>
      </footer>
    </>
  )
}
