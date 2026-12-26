import { create } from 'zustand'

/**
 * What the app frame shows on its Home entry: an answer is being written, or
 * one ended while nobody was looking and has not been seen yet.
 */
export type HomeActivity = 'running' | 'ready' | 'interrupted'

/**
 * Written by Home's session, read by the navigation. Keep this file free of
 * chat code: the frame loads it on every page.
 */
export const useHomeActivity = create<{ activity: HomeActivity | null }>(
  () => ({ activity: null }),
)
