import {
  ArrowRight,
  GitCompareArrows,
  LockKeyhole,
  Users,
  Archive,
  Focus,
} from 'lucide-react'
import type { SkillCard, SkillRecipe, SkillStats } from '@/api/creative-recipes'
import { dateTime, useText } from './common'
import { letter } from './direction'
import { Poster } from './media'
import { useSession } from './session'
import { useSetup, useTake } from './shoot-store'
import { disclosure, outputLabel, toolLabels } from './skill-model'
import { displayCurve, positionAt } from './skill-timing'
import { SkillEstimate } from './skill-estimate'
import { tc, seconds } from './take-strip'

type Release = Pick<SkillCard, 'package' | 'number' | 'visibility' | 'binding'>
type Settings = {
  version: Release
  current?: SkillCard
  proposal?: Camera
  evidence?: SkillStats
  editing?: boolean
  point: number
  select: (i: number) => void
  variant: number
  choose: (i: number) => void
}

function Identity({ row, live }: { row: Release; live?: boolean }) {
  const tx = useText()
  const {
    visibility,
    binding,
    package: { recipe },
  } = row
  const Icon =
    visibility === 'team'
      ? Users
      : visibility === 'retired'
        ? Archive
        : LockKeyhole
  return (
    <div className="sk-release">
      <div className="cs-line">
        <span>
          <code>{tx('lookRevShort', { n: row.number })}</code>
          {live && tx('skNow')}
        </span>
        <small className="cs-row">
          <Icon />
          {tx(
            visibility === 'team'
              ? 'skTeam'
              : visibility === 'retired'
                ? 'skRetired'
                : 'skOnlyMe',
          )}
        </small>
      </div>
      <strong>{tx(toolLabels[recipe.tool])}</strong>
      {'guide' in recipe ? (
        <>
          <small>
            {binding
              ? binding.name + ' · ' + binding.instance
              : tx('skNeedsModel')}
          </small>
          <small>
            {tx(disclosure(recipe))} · {tx('skCalls')}
          </small>
          {binding && <SkillEstimate recipe={recipe} model={binding} />}
        </>
      ) : (
        <small>
          {tx(outputLabel(recipe))} · {tx('skNoCharge')}
        </small>
      )}
    </div>
  )
}

type Camera = Extract<SkillRecipe, { tool: 'camera/1' }>
function Positions({
  recipe,
  prior,
  point,
  select,
}: {
  recipe: Camera
  prior?: Camera
  point: number
  select: Settings['select']
}) {
  const tx = useText()
  const space = useSession()
  const draft = useTake()
  const source = useSetup((s) => s.source)
  const start = useSetup((s) => s.range.start)
  const end = useSetup((s) => s.range.end)
  const valid = source.clip && end - start > 1
  const active = displayCurve(recipe, { start, end })
  const before = prior && displayCurve(prior, { start, end })
  const rows = active.map((p) => ({
    ...p,
    at: positionAt(p.at, { start, end }),
  }))
  const last = rows.at(-1)!
  const still =
    rows.findLastIndex(
      (p) => p.zoom !== last.zoom || p.x !== last.x || p.y !== last.y,
    ) + 1
  const tail = valid && still < rows.length - 1 ? end - rows[still].at : 0
  return (
    <>
      <div className="cs-line">
        <strong>{tx('skFrames', { amount: rows.length })}</strong>
        {valid && (
          <code>{tx('skSeconds', { seconds: seconds(end - start) })}</code>
        )}
      </div>
      <div className="sk-positions">
        {rows.map((row, i) => {
          const p = active[i]
          const old =
            before && before.length === rows.length ? before[i] : undefined
          const changed =
            old &&
            (old.x !== p.x ||
              old.y !== p.y ||
              old.zoom !== p.zoom ||
              old.at !== p.at)
          const prev = old && positionAt(old.at, { start, end })
          return (
            <button
              key={i}
              type="button"
              aria-pressed={point === i}
              onClick={() => {
                select(i)
                if (valid) draft.getState().seek(row.at)
              }}
            >
              <span className="sk-crop" aria-hidden>
                {source.asset && valid ? (
                  <Poster
                    space={space}
                    asset={source.asset}
                    style={{
                      objectPosition:
                        (source.crop ?? 500) / 10 +
                        '% ' +
                        (source.crop ?? 500) / 10 +
                        '%',
                      transform: 'scale(' + row.zoom / 100 + ')',
                      transformOrigin: row.x / 10 + '% ' + row.y / 10 + '%',
                    }}
                  />
                ) : (
                  <Focus />
                )}
                <i style={{ left: row.x / 10 + '%', top: row.y / 10 + '%' }} />
              </span>
              <span>
                <span className="cs-line">
                  <code>{valid ? tc(row.at) : p.at / 100 + '%'}</code>
                  <strong>{row.zoom}%</strong>
                </span>
                <small>
                  {tx('skCoords')} {row.x / 10}% · {row.y / 10}%
                </small>
                {changed && (
                  <span className="sk-delta">
                    {old.at !== p.at && (
                      <span>
                        {valid && prev !== undefined && prev !== row.at
                          ? tx('skRetime', { from: prev, to: row.at })
                          : old.at / 100 + '% → ' + p.at / 100 + '%'}
                      </span>
                    )}
                    {old.zoom !== p.zoom && (
                      <span>
                        {old.zoom}% → {p.zoom}%
                      </span>
                    )}
                    {(old.x !== p.x || old.y !== p.y) && (
                      <span>
                        {tx('skWasFocus', { x: old.x / 10, y: old.y / 10 })}
                      </span>
                    )}
                  </span>
                )}
              </span>
            </button>
          )
        })}
      </div>
      {prior && prior.points.length !== rows.length && (
        <small>
          {tx('skCountChanged', {
            before: prior.points.length,
            after: rows.length,
          })}
        </small>
      )}
      {recipe.hold && (
        <div className="sk-hold sk-protected">
          <span>
            {tx(recipe.hold.edge === 'start' ? 'skLockedIn' : 'skLockedOut')}
          </span>
          <code>
            {tx('skDuration', {
              frames: recipe.hold.frames,
              secs: seconds(recipe.hold.frames),
            })}
          </code>
        </div>
      )}
      {!!prior?.hold &&
        (!recipe.hold ||
          prior.hold.edge !== recipe.hold.edge ||
          prior.hold.frames !== recipe.hold.frames) && (
          <small>
            {tx('skPriorHold', {
              side: tx(
                prior.hold.edge === 'start' ? 'skLockedIn' : 'skLockedOut',
              ),
              duration: seconds(prior.hold.frames),
            })}
          </small>
        )}
      {tail > 0 && recipe.hold?.edge !== 'end' && (
        <div className="sk-hold">
          <span>{tx('skHold')}</span>
          <code>{tx('skDuration', { frames: tail, secs: seconds(tail) })}</code>
        </div>
      )}
    </>
  )
}

export function SkillReview({
  version,
  current,
  proposal,
  evidence,
  editing,
  point,
  select,
  variant,
  choose,
}: Settings) {
  const tx = useText()
  const recipe = version.package.recipe
  const prior = current?.package.recipe ?? proposal
  const changedGuide =
    'guide' in recipe &&
    prior &&
    'guide' in prior &&
    prior.guide !== recipe.guide
  const heading = tx(
    editing ? 'skChanges' : current ? 'skCompare' : 'skVersion',
    { version: version.number },
  )
  return (
    <section className="sk-context" aria-label={heading}>
      <header>
        <GitCompareArrows />
        <strong>{heading}</strong>
      </header>
      <div className="sk-summary">
        {current && (
          <>
            <Identity row={current} live />
            <ArrowRight className="sk-down" aria-hidden />
          </>
        )}
        <Identity row={version} />
      </div>
      {recipe.tool === 'camera/1' ? (
        <Positions
          recipe={recipe}
          prior={prior?.tool === 'camera/1' ? prior : undefined}
          point={point}
          select={select}
        />
      ) : recipe.tool === 'title/1' ? (
        <>
          <strong>{tx('skApplyInput', { n: recipe.patterns.length })}</strong>
          <div className="sk-variants">
            {recipe.patterns.map((pattern, i) => {
              const old =
                prior?.tool === 'title/1' ? prior.patterns[i] : undefined
              return (
                <button
                  type="button"
                  key={i}
                  onClick={() => choose(i)}
                  aria-pressed={i === variant}
                >
                  <code>{letter(i)}</code>
                  <span>
                    {old && old !== pattern && <del>{old}</del>}
                    {pattern}
                  </span>
                </button>
              )
            })}
          </div>
        </>
      ) : (
        <>
          {changedGuide && current && (
            <div className="sk-brief">
              <strong>
                {tx('skRun', { name: tx('skBase'), version: current.number })}
              </strong>
              <p>{prior.guide || tx('skFixedEmpty')}</p>
            </div>
          )}
          <div className="sk-brief">
            <strong>
              {tx('skRun', { name: tx('skFixed'), version: version.number })}
            </strong>
            <p>{recipe.guide || tx('skFixedEmpty')}</p>
          </div>
          <small>{tx('skSafeInspect')}</small>
        </>
      )}
      {evidence && (
        <footer>
          <span>
            {tx('skUsage', {
              runs: evidence.completed,
              projects: evidence.projects,
            })}
          </span>
          <small>{tx('skLatest', { date: dateTime(evidence.last) })}</small>
        </footer>
      )}
    </section>
  )
}
