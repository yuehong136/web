import { CircleCheck, ScanLine, Film, TriangleAlert } from 'lucide-react'
import type { Receipt } from '@/api/creative-jobs'
import { getCurrentLanguage } from '@/locales/i18n'
import { useText } from '@/pages/creative/common'

type Check = NonNullable<Receipt['scene_checks']>[number]

export function SceneBinding({ v, index }: { v: Check; index: number }) {
  const tx = useText()
  const number = new Intl.NumberFormat(getCurrentLanguage())
  const whole = v.vertices === v.scanned
  const Mark = whole ? CircleCheck : TriangleAlert
  return (
    <section className="pg-binding" aria-labelledby="pg-binding-title">
      <div className="pg-delivery-row">
        <h3 id="pg-binding-title">
          <ScanLine aria-hidden="true" />
          {tx('pgBindingAt', { shot: String(index + 1).padStart(2, '0') })}
        </h3>
        <span>{tx('pgBindingSource', { n: v.source_frames })}</span>
      </div>
      <dl>
        {(
          [
            ['pgSkinBones', v.bones],
            ['pgParts', v.parts],
            ['pgVertices', v.vertices],
          ] as const
        ).map(([label, n]) => (
          <div key={label}>
            <dt>{tx(label)}</dt>
            <dd>{number.format(n)}</dd>
          </div>
        ))}
      </dl>
      <p data-sampled={!whole}>
        <Mark aria-hidden="true" />
        {whole
          ? tx('pgBindingFull')
          : tx('pgBindingPartial', {
              counted: number.format(v.scanned),
              total: number.format(v.vertices),
            })}
      </p>
      {v.picture && (
        <p>
          <Film aria-hidden="true" />
          {tx(
            v.picture === 'copy'
              ? 'pgPictureCopy'
              : v.picture === 'title'
                ? 'pgPictureTitle'
                : 'pgPictureConform',
          )}
        </p>
      )}
      <details
        onToggle={({ currentTarget }) => {
          if (currentTarget.open)
            currentTarget.scrollIntoView({ block: 'nearest' })
        }}
      >
        <summary>{tx('pgBindingWeights')}</summary>
        <p>{tx('pgBindingMax', { n: v.max_influences })}</p>
        <p>
          {tx('pgBindingDelta', {
            value: v.weight_error === 0 ? '0' : v.weight_error.toExponential(2),
          })}
        </p>
      </details>
    </section>
  )
}
