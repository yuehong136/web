import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface ViewPreferences {
  /** The width the node form was dragged to, in pixels. */
  formWidth?: number
  miniMap: boolean
}

/** How somebody likes the canvas arranged. Holds nothing about a flow. */
export const useViewPreferences = create<ViewPreferences>()(
  persist((): ViewPreferences => ({ miniMap: true }), {
    name: 'agent-editor-view',
    version: 1,
    merge: (persisted, current) => {
      const { formWidth, miniMap } = (persisted ?? {}) as Record<
        string,
        unknown
      >
      return {
        formWidth:
          typeof formWidth === 'number' && Number.isFinite(formWidth)
            ? formWidth
            : current.formWidth,
        miniMap: typeof miniMap === 'boolean' ? miniMap : current.miniMap,
      }
    },
  }),
)

export const rememberFormWidth = (formWidth?: number) =>
  useViewPreferences.setState({ formWidth })

export const toggleMiniMap = () =>
  useViewPreferences.setState(({ miniMap }) => ({ miniMap: !miniMap }))
