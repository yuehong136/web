import { useEffect, useId } from 'react'
import { useTranslation } from 'react-i18next'
/**
 * MCP 服务器相关的 TanStack Query Hooks
 * 遵循项目架构：服务器状态使用 TanStack Query
 */

import {
  queryOptions,
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { mcpAPI } from '@/api/mcp'
import { mcpConnectionErrorKey } from '@/components/mcp/mcp-connection-error'
import type {
  MCPServer,
  MCPTool,
  CreateMCPServerRequest,
  UpdateMCPServerRequest,
} from '@/types/mcp'
import { toast } from '@/lib/toast'

// Query Keys
export const mcpQueryKeys = {
  all: ['mcp'] as const,
  servers: () => [...mcpQueryKeys.all, 'servers'] as const,
  serverList: (params?: {
    keywords?: string
    page?: number
    page_size?: number
  }) => [...mcpQueryKeys.servers(), 'list', params] as const,
  serverDetail: (id: string) =>
    [...mcpQueryKeys.servers(), 'detail', id] as const,
  tools: () => [...mcpQueryKeys.all, 'tools'] as const,
  toolsByServers: (mcpIds: string[]) =>
    [...mcpQueryKeys.tools(), mcpIds] as const,
}

/**
 * 从服务器的 variables.tools 中提取工具列表
 */
export const getServerTools = (server: MCPServer): MCPTool[] => {
  const toolsMap = server.variables?.tools as
    Record<string, MCPTool> | undefined
  if (!toolsMap) return []

  return Object.entries(toolsMap).map(([name, tool]) => ({
    name,
    description: tool.description || '',
    inputSchema: tool.inputSchema,
    enabled: tool.enabled,
  }))
}

/**
 * 判断服务器是否有缓存的工具（视为在线）
 */
export const hasServerTools = (server: MCPServer): boolean => {
  const toolsMap = server.variables?.tools as
    Record<string, MCPTool> | undefined
  return toolsMap ? Object.keys(toolsMap).length > 0 : false
}

/**
 * One page of the MCP server list, shared by the hook and the route loaders
 * that start the request ahead of the page. Fresh for thirty seconds.
 */
export const mcpServerListQueryOptions = ({
  keywords,
  page = 1,
  page_size = 50,
}: {
  keywords?: string
  page?: number
  page_size?: number
} = {}) =>
  queryOptions({
    queryKey: mcpQueryKeys.serverList({ keywords, page, page_size }),
    queryFn: () =>
      mcpAPI.listServers(
        {},
        { keywords: keywords || undefined, page, page_size },
      ),
    staleTime: 30 * 1000,
  })

/**
 * 获取 MCP 服务器列表
 */
export const useFetchMCPServers = (params?: {
  keywords?: string
  page?: number
  page_size?: number
  enabled?: boolean
  errorMessage?: string
}) => {
  const {
    keywords,
    page = 1,
    page_size = 50,
    enabled = true,
    errorMessage,
  } = params || {}

  const query = useQuery({
    ...mcpServerListQueryOptions({ keywords, page, page_size }),
    enabled,
  })
  useEffect(() => {
    if (enabled && errorMessage && query.error) toast.error(errorMessage)
  }, [enabled, errorMessage, query.error])
  return query
}

/**
 * 获取 MCP 服务器详情
 */
export const useFetchMCPServerDetail = (mcpId: string, enabled = true) => {
  return useQuery({
    queryKey: mcpQueryKeys.serverDetail(mcpId),
    queryFn: () => mcpAPI.getServerDetail(mcpId),
    enabled: enabled && !!mcpId,
  })
}

/**
 * The stored server for a form that edits or tests it. The list leaves out the
 * request headers, and a form filled without them would erase them on saving.
 * Read anew each time a form opens, also beside another one that has it open,
 * and not again under what is typed there.
 */
export const useMCPServerRecord = (mcpId: string) => {
  const form = useId()
  return useQuery({
    queryKey: [...mcpQueryKeys.all, 'record', mcpId, form],
    queryFn: () => mcpAPI.getServerDetail(mcpId),
    staleTime: Infinity,
    gcTime: 0,
  })
}

/**
 * 获取多个服务器的工具列表（用于测试连接）
 * 注意：这会实际调用后端测试接口，请谨慎使用
 */
export const useFetchMCPTools = (
  mcpIds: string[],
  enabled = true,
  timeout?: number,
) => {
  return useQuery({
    queryKey: [...mcpQueryKeys.toolsByServers(mcpIds), { timeout }],
    queryFn: async () => {
      if (mcpIds.length === 0) return {}
      return mcpAPI.listTools({
        mcp_ids: mcpIds,
        ...(timeout === undefined ? {} : { timeout }),
      })
    },
    enabled: enabled && mcpIds.length > 0,
    staleTime: 60 * 1000, // 1 分钟内认为数据新鲜
  })
}

/**
 * 创建 MCP 服务器
 */
export const useCreateMCPServer = () => {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: CreateMCPServerRequest) => mcpAPI.createServer(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: mcpQueryKeys.servers() })
      toast.success('服务器创建成功')
    },
    onError: (error) => {
      toast.error(t(mcpConnectionErrorKey(error) ?? 'mcp.form.createFailed'))
    },
  })
}

/**
 * 更新 MCP 服务器
 */
export const useUpdateMCPServer = () => {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: UpdateMCPServerRequest) => mcpAPI.updateServer(data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: mcpQueryKeys.servers() })
      queryClient.invalidateQueries({
        queryKey: mcpQueryKeys.serverDetail(variables.mcp_id),
      })
      toast.success('服务器更新成功')
    },
    onError: (error) => {
      toast.error(t(mcpConnectionErrorKey(error) ?? 'mcp.form.updateFailed'))
    },
  })
}

/**
 * 删除 MCP 服务器
 */
export const useDeleteMCPServer = () => {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (mcpIds: string[]) => mcpAPI.deleteServers(mcpIds),
    onSuccess: (_, { length: count }) => {
      queryClient.invalidateQueries({ queryKey: mcpQueryKeys.servers() })
      toast.success(t('mcp.batch.operations.delete.success', { count }))
    },
    onError: (_, { length: count }) => {
      toast.error(t('mcp.batch.operations.delete.failed', { count }))
    },
  })
}

/** Tests a stored server as it is, with the headers the list leaves out. */
export const useTestMCPConnection = () => {
  const { t } = useTranslation()
  return useMutation({
    mutationFn: async (mcpId: string) => {
      const { url, server_type, headers, variables } =
        await mcpAPI.getServerDetail(mcpId)
      return mcpAPI.testConnection({
        url,
        server_type,
        timeout: 10,
        headers,
        variables,
      })
    },
    onError: (error) => {
      toast.error(t(mcpConnectionErrorKey(error) ?? 'mcp.form.testFailed'))
    },
  })
}

/**
 * 计算 MCP 统计数据（基于列表数据，不调用额外接口）
 */
export const useMCPStats = () => {
  const { data: serversData, isLoading } = useFetchMCPServers({
    page_size: 100,
  })

  const servers = serversData?.mcp_servers || []

  // 计算工具总数（从 variables.tools 中获取）
  const totalTools = servers.reduce((sum: number, server: MCPServer) => {
    const tools = getServerTools(server)
    return sum + tools.length
  }, 0)

  // 计算有工具的服务器数（视为活跃/在线）
  const activeServers = servers.filter((server: MCPServer) =>
    hasServerTools(server),
  ).length

  // 计算服务器类型数量
  const serverTypes = new Set(servers.map((s: MCPServer) => s.server_type)).size

  return {
    totalServers: servers.length,
    activeServers,
    totalTools,
    serverTypes,
    isLoading,
  }
}
