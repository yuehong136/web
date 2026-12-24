import { useCallback } from 'react'
import useGraphStore from '../store'

/**
 * Hook for changing node name
 */
export const useChangeNodeName = () => {
  const changeNodeName = useCallback((nodeId: string, newName: string) => {
    const { getNode, nodes, updateNodeName } = useGraphStore.getState()
    const node = getNode(nodeId)
    if (!node) return false

    // Check if name is already taken
    const nameExists = nodes.some(
      (n) => n.id !== nodeId && n.data.name === newName,
    )

    if (nameExists) {
      return false
    }

    updateNodeName(nodeId, newName)
    return true
  }, [])

  const validateNodeName = useCallback((nodeId: string, name: string) => {
    if (!name.trim()) {
      return { valid: false, error: 'Name cannot be empty' }
    }

    const nameExists = useGraphStore
      .getState()
      .nodes.some((n) => n.id !== nodeId && n.data.name === name)

    if (nameExists) {
      return { valid: false, error: 'Name already exists' }
    }

    return { valid: true, error: null }
  }, [])

  return {
    changeNodeName,
    validateNodeName,
  }
}
