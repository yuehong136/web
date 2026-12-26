import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useAuthStore } from '@/stores/auth'

interface Recents {
  /** 'user:tenant' of the person whose list this is. */
  owner: string | null
  /** Newest first. */
  ids: readonly string[]
}

const NONE: readonly string[] = []

const signedIn = ({ user } = useAuthStore.getState()) =>
  user ? `${user.id}:${user.tenant_id ?? ''}` : null

/**
 * What someone used last, kept in this browser for the next visit. A list
 * belongs to the signed-in person: another account on the same browser starts
 * with an empty one, and its first entry replaces what was there. Store only
 * names of product features, never what someone wrote or what they own.
 */
export function createRecents<Id extends string>({
  name,
  limit,
  accepts = () => true,
}: {
  /** The key in localStorage. */
  name: string
  limit: number
  /** Drops stored entries the product no longer has. */
  accepts?: (id: string) => boolean
}) {
  const store = create<Recents>()(
    persist((): Recents => ({ owner: null, ids: NONE }), {
      name,
      version: 1,
      merge: (persisted, current) => {
        const { owner, ids } = (persisted ?? {}) as Record<string, unknown>
        return typeof owner === 'string' && Array.isArray(ids)
          ? {
              owner,
              ids: ids
                .filter((id) => typeof id === 'string' && accepts(id))
                .slice(0, limit),
            }
          : current
      },
    }),
  )
  const of = (owner: string | null, recents: Recents) =>
    (owner !== null && recents.owner === owner
      ? recents.ids
      : NONE) as readonly Id[]

  return {
    get: () => of(signedIn(), store.getState()),
    use: () => {
      const owner = useAuthStore(signedIn)
      return store((recents) => of(owner, recents))
    },
    remember: (id: Id) => {
      const owner = signedIn()
      const known = of(owner, store.getState())
      if (owner === null || known[0] === id) return
      store.setState({
        owner,
        ids: [id, ...known.filter((other) => other !== id)].slice(0, limit),
      })
    },
    clear: () => store.setState({ owner: null, ids: NONE }),
  }
}
