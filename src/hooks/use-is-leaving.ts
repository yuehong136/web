import { useContext } from 'react'
import { UNSAFE_DataRouterNavigationContext } from 'react-router'

/**
 * Another page is on its way. A change of the address that nobody asked for at
 * that moment, such as a search that starts once typing pauses, has to wait:
 * it would call the reader back.
 */
export const useIsLeaving = () =>
  useContext(UNSAFE_DataRouterNavigationContext)?.navigation.state === 'loading'
