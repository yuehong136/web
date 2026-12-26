import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  UploadedFile,
  UserInputMode,
} from './data-input-user-input-section'

export interface LlmConfig {
  /** Empty while the workspace default is used. */
  llm_name: string
  temperature: number
  max_tokens: number
}

export interface McpConfig {
  mcp_ids: string[]
  mcp_timeout: number
  verbose_tool_use: boolean
}

export interface PromptConfig {
  systemPrompt: string
  userInput: string
}

/** Model, prompt, extra material and tools for AI fill. */
export function useFillSettings() {
  const { t } = useTranslation()
  const [llmConfig, setLlmConfig] = useState<LlmConfig>({
    llm_name: '',
    temperature: 0.3,
    max_tokens: 2048,
  })
  const [mcpConfig, setMcpConfig] = useState<McpConfig>({
    mcp_ids: [],
    mcp_timeout: 10,
    verbose_tool_use: false,
  })
  const [promptConfig, setPromptConfig] = useState<PromptConfig>(() => ({
    systemPrompt: t('aiTools.autoFill.prompt.system'),
    userInput: '',
  }))
  const [userInputMode, setUserInputMode] = useState<UserInputMode>('manual')
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([])
  return {
    llmConfig,
    setLlmConfig,
    mcpConfig,
    setMcpConfig,
    promptConfig,
    setPromptConfig,
    userInputMode,
    setUserInputMode,
    uploadedFiles,
    setUploadedFiles,
  }
}

export type FillSettings = ReturnType<typeof useFillSettings>
