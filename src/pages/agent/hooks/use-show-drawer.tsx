import get from 'lodash/get'
import React, { useCallback, useEffect, useState } from 'react'
import { Operator } from '../constant'
import useGraphStore from '../store'

function useSetModalState() {
  const [visible, setVisible] = useState(false)

  const showModal = useCallback(() => setVisible(true), [])
  const hideModal = useCallback(() => setVisible(false), [])

  return { visible, showModal, hideModal }
}

/** One opening of the form; another one each time. */
export interface FormOpening {
  /** A click leaves the focus on the canvas, where the arrow keys and the
   * shortcuts go on working. Opened in any other way, the form takes it. */
  focus: boolean
}

/** Whether other nodes are selected instead of the one whose form is open. A
 * drag selects its node at once, but counts only when it is dropped. */
function isSelectionElsewhere({
  nodes,
  clickedNodeId,
}: ReturnType<typeof useGraphStore.getState>) {
  const selected = nodes.filter((node) => node.selected)
  return (
    selected.length > 0 &&
    !selected.some((node) => node.dragging || node.id === clickedNodeId)
  )
}

const useShowFormDrawer = () => {
  const {
    visible: formDrawerVisible,
    hideModal: hideFormDrawer,
    showModal: showFormDrawer,
  } = useSetModalState()

  const [formOpening, setFormOpening] = useState<FormOpening>()

  const openNodeForm = useCallback(
    (nodeId: string, toolId?: string, byPointer = false) => {
      const { getOperatorTypeFromId, setClickedNodeId, setClickedToolId } =
        useGraphStore.getState()
      const operatorType = getOperatorTypeFromId(nodeId)
      if (
        (operatorType === Operator.Tool && !toolId) ||
        operatorType === Operator.LoopStart ||
        operatorType === Operator.ExitLoop
      ) {
        return
      }
      setClickedNodeId(nodeId)
      setClickedToolId(toolId)
      // On a locked canvas the click selected nothing: another node may still
      // be highlighted.
      if (isSelectionElsewhere(useGraphStore.getState()))
        useGraphStore.getState().selectNodeIds([nodeId])
      setFormOpening({ focus: !byPointer })
      showFormDrawer()
    },
    [showFormDrawer],
  )

  const handleShow = useCallback(
    (e: React.MouseEvent<Element>, nodeId: string) => {
      const { dataset, parentElement } = e.target as HTMLElement
      const tool = dataset.tool || parentElement?.dataset.tool
      const toolId = dataset.toolId || parentElement?.dataset.toolId
      // A click made with the keyboard or by a screen reader has no detail.
      openNodeForm(nodeId, toolId || tool, e.detail > 0)
    },
    [openNodeForm],
  )

  return {
    formDrawerVisible,
    formOpening,
    hideFormDrawer,
    showFormDrawer: handleShow,
    openNodeForm,
  }
}

const ExcludedNodes = [Operator.Note, Operator.Placeholder, Operator.File]

export function useShowDrawer({
  onOpenSingleDebug,
}: {
  onOpenSingleDebug?: (nodeId: string) => void
}) {
  const { showFormDrawer, ...drawer } = useShowFormDrawer()

  const onNodeClick = useCallback(
    (
      e: React.MouseEvent<Element>,
      node: { id: string; data?: { label?: string } },
    ) => {
      // These clicks collect nodes for a selection.
      if (e.ctrlKey || e.metaKey || e.shiftKey) return
      if (
        get(e.target, 'dataset.play') === 'true' ||
        get(e.target, 'parentNode.dataset.play') === 'true'
      ) {
        onOpenSingleDebug?.(node.id)
        return
      }

      if (!ExcludedNodes.some((x) => x === node.data?.label)) {
        showFormDrawer(e, node.id)
      }
    },
    [onOpenSingleDebug, showFormDrawer],
  )

  return { ...drawer, showFormDrawer, onNodeClick }
}

/** Beside the canvas the form outlives a press on another node. It must not
 * go on showing one node while the canvas highlights another. */
export function useHideFormOnSelectionElsewhere(hideFormDrawer: () => void) {
  useEffect(
    () =>
      useGraphStore.subscribe((state, before) => {
        if (
          state.nodes !== before.nodes &&
          isSelectionElsewhere(state) &&
          !isSelectionElsewhere(before)
        )
          hideFormDrawer()
      }),
    [hideFormDrawer],
  )
}

export function useHideFormSheetOnNodeDeletion({
  hideFormDrawer,
}: {
  hideFormDrawer: () => void
}) {
  const clickedNodeId = useGraphStore((state) => state.clickedNodeId)
  const exists = useGraphStore((state) =>
    state.nodes.some((node) => node.id === state.clickedNodeId),
  )

  useEffect(() => {
    if (!exists) {
      hideFormDrawer()
    }
  }, [clickedNodeId, exists, hideFormDrawer])
}
