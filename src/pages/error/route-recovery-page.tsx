import { useRouteError } from 'react-router-dom'
import { RouteErrorKind, RouteRecoveryPage } from '@/components/routing'
import { getRouteErrorKind } from './route-error-kind'

export function ErrorFallback() {
  const error = useRouteError()
  return <RouteRecoveryPage kind={getRouteErrorKind(error)} />
}

/**
 * A page inside the workbench failed: recover in the main area and keep the
 * rail and panels. The router clears the error on the next navigation.
 * `titled`: the layout around the page still shows its h1.
 */
export function PageErrorFallback({ titled }: { titled?: boolean }) {
  const error = useRouteError()
  return (
    <RouteRecoveryPage
      kind={getRouteErrorKind(error)}
      placement="surface"
      titleAs={titled ? 'h2' : 'h1'}
    />
  )
}

export function NotFoundPage({
  placement,
}: {
  placement?: 'screen' | 'surface'
}) {
  return (
    <RouteRecoveryPage kind={RouteErrorKind.NOT_FOUND} placement={placement} />
  )
}
