import { create } from 'zustand'
import { ROUTES } from '@/constants'
import type { DialogApp } from '@/types/api'

/**
 * What the app frame shows on its Home entry: an answer is being written, or
 * one ended while nobody was looking and has not been seen yet.
 */
export type HomeActivity = 'running' | 'ready' | 'interrupted'

interface HomeActivityState {
  activity: HomeActivity | null
  /**
   * The address Home was last at. Its entries in the frame lead back there, so
   * a visit to another page ends at the conversation it began at, and the mark
   * above at the answer it is about.
   */
  place: string
  /** The app at that address, for its name and icon beside the list. */
  app?: DialogApp
}

/**
 * Written by Home, read by the navigation. Keep this file free of chat code:
 * the frame loads it on every page.
 */
export const useHomeActivity = create<HomeActivityState>(() => ({
  activity: null,
  place: ROUTES.HOME,
}))

/** Where the Home entries of the frame lead. */
export const useHomePlace = () => useHomeActivity((state) => state.place)

export const rememberHomePlace = (place: string) =>
  useHomeActivity.setState({ place })
export const rememberHomeApp = (app?: DialogApp) =>
  useHomeActivity.setState({ app })
