import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface ViewPreferences {
  /** The width the node form was dragged to, in pixels. */
  formWidth?: number
  miniMap: boolean
  /** The overview beside the canvas was closed, and stays out of the way. */
  overviewHidden: boolean
}

/** How somebody likes the canvas arranged. Holds nothing about a flow. */
export const useViewPreferences = create<ViewPreferences>()(
  persist((): ViewPreferences => ({ miniMap: true, overviewHidden: false }), {
    name: 'agent-editor-view',
    version: 1,
    merge: (persisted, current) => {
      const { formWidth, miniMap, overviewHidden } = (persisted ??
        {}) as Record<string, unknown>
      return {
        formWidth:
          typeof formWidth === 'number' && Number.isFinite(formWidth)
            ? formWidth
            : current.formWidth,
        miniMap: typeof miniMap === 'boolean' ? miniMap : current.miniMap,
        overviewHidden: overviewHidden === true,
      }
    },
  }),
)

export const rememberFormWidth = (formWidth?: number) =>
  useViewPreferences.setState({ formWidth })

export const toggleMiniMap = () =>
  useViewPreferences.setState(({ miniMap }) => ({ miniMap: !miniMap }))

export const rememberOverview = (shown: boolean) =>
  useViewPreferences.setState({ overviewHidden: !shown })
