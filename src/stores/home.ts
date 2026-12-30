/**
 * Home Page Store
 *
 * 管理首页的客户端状态：下一个新对话用什么来回答（应用、技能、模型）。
 * 打开的是哪个对话只看地址，见 `@/lib/conversation-address`。
 */

import { create } from 'zustand'
import { useAuthStore } from '@/stores/auth'
import type { RetrievalDepth, ThinkingMode } from '@/api/conversation'
import type { DialogApp } from '@/types/api'
import type { MCPServer } from '@/types/mcp'

export interface HomeState {
  // 应用选择
  selectedAppIds: string[]
  selectedApps: DialogApp[]
  thinkingMode?: ThinkingMode
  retrievalDepth?: RetrievalDepth | null

  // 技能选择（MCP）
  selectedMCPIds: string[]
  selectedMCPServers: MCPServer[]

  // 之前的模型 ID（用于取消选择应用后恢复）
  previousModelId: string

  // 当前选中的模型 ID
  selectedModelId: string

  // Asked in the command palette and not yet taken by Home. Only in memory:
  // a question belongs in no URL and in no storage.
  question: HomeQuestion | null
}

export interface HomeQuestion {
  /** The visit to Home that brings it carries this as `state.question`. */
  id: number
  text: string
  /** 'user:tenant' of whoever asked; nobody else may see or send it. */
  identity: string
}

export interface HomeActions {
  setThinkingMode: (mode?: ThinkingMode) => void
  setRetrievalDepth: (depth?: RetrievalDepth | null) => void
  // 选择应用（应用单选，选择时清空技能）
  selectApp: (app: DialogApp) => void

  // 移除应用
  removeApp: () => void

  // Hands Home a question for a new conversation; it is taken exactly once
  askQuestion: (question: HomeQuestion) => void
  takeQuestion: () => HomeQuestion | null

  // 选择技能（技能多选，选择时清空应用）
  selectSkill: (server: MCPServer) => void

  // 移除技能
  removeSkill: (serverId: string) => void

  // 设置模型
  setSelectedModelId: (modelId: string) => void

  // 设置之前的模型
  setPreviousModelId: (modelId: string) => void

  // 重置所有状态
  reset: () => void
}

const initialState: HomeState = {
  selectedAppIds: [],
  selectedApps: [],
  selectedMCPIds: [],
  selectedMCPServers: [],
  thinkingMode: undefined,
  retrievalDepth: undefined,
  previousModelId: '',
  selectedModelId: '',
  question: null,
}

export const useHomeStore = create<HomeState & HomeActions>((set, get) => ({
  ...initialState,
  setThinkingMode: (thinkingMode) => set({ thinkingMode }),
  setRetrievalDepth: (retrievalDepth) => set({ retrievalDepth }),

  selectApp: (app) => {
    const state = get()

    // 选择新应用时，保存当前模型（如果之前没有选应用）
    const previousModelId =
      state.selectedAppIds.length === 0
        ? state.selectedModelId
        : state.previousModelId

    set({
      // 清空技能选择
      selectedMCPIds: [],
      selectedMCPServers: [],
      // 设置应用（单选）
      selectedAppIds: [app.id],
      selectedApps: [app],
      thinkingMode: undefined,
      retrievalDepth: undefined,
      // 保存之前的模型
      previousModelId,
      // 切换到应用绑定的模型
      selectedModelId: app.llm_id || state.selectedModelId,
    })
  },

  removeApp: () => {
    const state = get()
    set({
      selectedAppIds: [],
      selectedApps: [],
      thinkingMode: undefined,
      retrievalDepth: undefined,
      // 恢复之前的模型
      selectedModelId: state.previousModelId || state.selectedModelId,
      previousModelId: '',
    })
  },

  askQuestion: (question) => set({ question }),

  takeQuestion: () => {
    const { question } = get()
    if (question) set({ question: null })
    return question
  },

  selectSkill: (server) => {
    const state = get()

    // 选择技能时，清空应用选择
    if (state.selectedAppIds.length > 0) {
      set({
        selectedAppIds: [],
        selectedApps: [],
        thinkingMode: undefined,
        retrievalDepth: undefined,
        // 恢复之前的模型
        selectedModelId: state.previousModelId || state.selectedModelId,
        previousModelId: '',
      })
    }

    // 如果已选中该技能，取消选择
    if (state.selectedMCPIds.includes(server.id)) {
      set({
        selectedMCPIds: state.selectedMCPIds.filter((id) => id !== server.id),
        selectedMCPServers: state.selectedMCPServers.filter(
          (s) => s.id !== server.id,
        ),
      })
    } else {
      // 添加技能（多选）
      set({
        selectedMCPIds: [...state.selectedMCPIds, server.id],
        selectedMCPServers: [...state.selectedMCPServers, server],
      })
    }
  },

  removeSkill: (serverId) => {
    const state = get()
    set({
      selectedMCPIds: state.selectedMCPIds.filter((id) => id !== serverId),
      selectedMCPServers: state.selectedMCPServers.filter(
        (s) => s.id !== serverId,
      ),
    })
  },

  setSelectedModelId: (modelId) => {
    set({ selectedModelId: modelId })
  },

  setPreviousModelId: (modelId) => {
    set({ previousModelId: modelId })
  },

  reset: () => {
    set(initialState)
  },
}))

// The app, connectors and model chosen here, and a question on its way, belong
// to one person and end with them: the next starts from scratch.
useAuthStore.subscribe(({ user: next }, { user: previous }) => {
  if (
    !previous ||
    (next && next.id === previous.id && next.tenant_id === previous.tenant_id)
  )
    return
  useHomeStore.getState().reset()
})

// 选择器函数
export const useSelectedApps = () => useHomeStore((state) => state.selectedApps)
export const useSelectedAppIds = () =>
  useHomeStore((state) => state.selectedAppIds)
export const useSelectedMCPServers = () =>
  useHomeStore((state) => state.selectedMCPServers)
export const useSelectedMCPIds = () =>
  useHomeStore((state) => state.selectedMCPIds)
export const useSelectedModelId = () =>
  useHomeStore((state) => state.selectedModelId)
