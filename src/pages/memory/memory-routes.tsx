import type { RouteObject } from 'react-router-dom'
import { routeMeta } from '@/components/layout/route-meta'
import { ROUTES } from '@/constants'
import { lazyPage } from '@/lib/route-loading'

const memoryPage = (
  name:
    | 'MemoryListPage'
    | 'MemoryDetailLayout'
    | 'MemoryMessagesPage'
    | 'MemorySettingsPage'
    | 'MemoryStartupPage'
    | 'MemoryCompactionPage'
    | 'MemoryVerificationPage'
    | 'MemoryMaintenancePage'
    | 'MemoryIncrementalPage'
    | 'MemoryOperationsPage',
) => lazyPage(() => import('@/pages/memory'), name)

export const memoryRoutes: RouteObject[] = [
  {
    path: ROUTES.MEMORY,
    handle: routeMeta('knowledge', 'memory'),
    ...memoryPage('MemoryListPage'),
  },
  {
    path: '/memory/:id/operations',
    handle: routeMeta('knowledge', 'memoryOperations'),
    ...memoryPage('MemoryOperationsPage'),
  },
  {
    path: '/memory/:id',
    handle: routeMeta('knowledge', 'memory'),
    ...memoryPage('MemoryDetailLayout'),
    children: [
      {
        index: true,
        handle: routeMeta(undefined, 'memoryMessages'),
        ...memoryPage('MemoryMessagesPage'),
      },
      {
        path: 'settings',
        handle: routeMeta(undefined, 'memorySettings'),
        ...memoryPage('MemorySettingsPage'),
      },
      {
        path: 'maintenance/batches',
        handle: routeMeta(undefined, 'memoryBatches'),
        ...memoryPage('MemoryIncrementalPage'),
      },
      {
        path: 'startup',
        handle: routeMeta(undefined, 'memoryStartup'),
        ...memoryPage('MemoryStartupPage'),
      },
      {
        path: 'compaction',
        handle: routeMeta(undefined, 'memoryCompaction'),
        ...memoryPage('MemoryCompactionPage'),
      },
      {
        path: 'verification',
        handle: routeMeta(undefined, 'memoryVerification'),
        ...memoryPage('MemoryVerificationPage'),
      },
      {
        path: 'maintenance',
        handle: routeMeta(undefined, 'memoryMaintenance'),
        ...memoryPage('MemoryMaintenancePage'),
      },
    ],
  },
]
