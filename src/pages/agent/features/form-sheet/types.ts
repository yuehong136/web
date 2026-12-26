import type { ComponentType } from 'react'
import type { FormOpening } from '../../hooks/use-show-drawer'
import type { AgentOperatorDefinition } from '@/types/agent'
import type { MCPServer } from '@/types/mcp'
import type { Operator } from '../../constant'
import type { INextOperatorForm, RAGFlowNodeType } from '../../types'

export interface FormSheetProps {
  open: boolean
  node: RAGFlowNodeType | undefined
  onClose: () => void
  canvasId?: string
  /** The column the form is docked in, how wide it is and can be made.
   * Without one it opens as a sheet. */
  dock?: { element: HTMLElement | null; width: number; max: number }
  /** The width of the sheet, when it opens over the run panel. */
  width?: number
  /** Decides whether a docked form takes the focus. */
  opening?: FormOpening
}

export interface SelectedToolContext {
  id: string
  operator?: Operator
  name?: string
  description?: string
  mcpServer?: MCPServer
  tool?: Record<string, unknown>
  agentNodeId?: string
  toolIndex?: number
  mcpIndex?: number
  mcp?: Record<string, unknown>
}

export interface ResolvedFormSheetContext {
  node?: RAGFlowNodeType
  operatorType?: Operator
  operatorDefinition?: AgentOperatorDefinition
  toolContext?: SelectedToolContext
  iconKey: string
  description: string
  titleEditable: boolean
  debugEnabled: boolean
  rendererKey?: string
}

export type FormRendererComponent = ComponentType<INextOperatorForm>

export interface OperatorHeaderProps {
  node?: RAGFlowNodeType
  titleEditable: boolean
  iconKey: string
  debugEnabled: boolean
  canvasId?: string
  onClose: () => void
}
