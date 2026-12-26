/**
 * Adapted from shadcn/ui's file-tree-demo (MIT), Copyright (c) 2023 shadcn.
 * https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/apps/v4/examples/base/file-tree-demo.tsx
 */
import { useMemo, useState, type KeyboardEvent } from 'react'
import { ChevronRightIcon, FileIcon, FolderIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'

type FileNode =
  | { type: 'file'; name: string; path: string }
  | { type: 'folder'; name: string; path: string; children: FileNode[] }

type SkillFiles = readonly { path: string }[]

/** Keep API order and exact file paths. A folder key includes its trailing slash. */
function fileNodes(files: SkillFiles, prefix: string) {
  const roots: FileNode[] = []
  const folders = new Map<string, FileNode[]>()
  const seen = new Set<string>()
  for (const { path } of files) {
    if (!path.startsWith(prefix) || seen.has(path)) continue
    seen.add(path)
    const parts = path.slice(prefix.length).split('/')
    const name = parts.pop()
    if (!name || parts.includes('')) continue
    let parent = prefix
    let children = roots
    for (const part of parts) {
      parent += part + '/'
      let group = folders.get(parent)
      if (!group) {
        group = []
        folders.set(parent, group)
        children.push({
          type: 'folder',
          name: part,
          path: parent,
          children: group,
        })
      }
      children = group
    }
    children.push({ type: 'file', name, path })
  }
  return roots
}

// Preserve native Tab, Enter and Space. Moving focus never opens a preview.
function navigate(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const button = event.currentTarget
  const list = button.closest('[data-slot="skill-file-tree"]')
  if (!list) return
  const expanded = button.getAttribute('aria-expanded')
  switch (event.key) {
    case 'ArrowRight':
      if (expanded === null) return
      event.preventDefault()
      if (expanded === 'false') button.click()
      else button.nextElementSibling?.querySelector('button')?.focus()
      return
    case 'ArrowLeft': {
      event.preventDefault()
      if (expanded === 'true') button.click()
      else {
        const parent = button.closest('ul')
        if (parent !== list)
          parent?.closest('li')?.querySelector('button')?.focus()
      }
      return
    }
    case 'ArrowDown':
    case 'ArrowUp':
    case 'Home':
    case 'End': {
      event.preventDefault()
      const rows = [...list.querySelectorAll('button')].filter(
        (row) => !row.closest('[hidden]'),
      )
      const index = rows.indexOf(button)
      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? rows.length - 1
            : index + (event.key === 'ArrowDown' ? 1 : -1)
      rows[next]?.focus()
    }
  }
}

type Selection = {
  selected: string
  onSelect: (path: string) => void
}

interface FileTreeNodeProps extends Selection {
  node: FileNode
  collapsed: ReadonlySet<string>
  onToggle: (path: string, open: boolean) => void
}

function FileTreeNode({
  node,
  selected,
  onSelect,
  collapsed,
  onToggle,
}: FileTreeNodeProps) {
  switch (node.type) {
    case 'folder':
      return (
        <Collapsible
          render={<li />}
          open={!collapsed.has(node.path)}
          onOpenChange={(open) => onToggle(node.path, open)}
        >
          <CollapsibleTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                title={node.path}
                className="group w-full min-w-0 justify-start gap-space-xs px-space-xs font-normal"
                onKeyDown={navigate}
              />
            }
          >
            <ChevronRightIcon
              aria-hidden="true"
              className="size-icon-xs transition-transform group-data-panel-open:rotate-90 motion-reduce:transition-none"
            />
            <FolderIcon aria-hidden="true" />
            <span className="truncate">{node.name}</span>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul
              aria-label={node.name}
              className="ms-space-sm border-s border-line-subtle ps-space-xs"
            >
              {node.children.map((child) => (
                <FileTreeNode
                  key={child.path}
                  node={child}
                  selected={selected}
                  onSelect={onSelect}
                  collapsed={collapsed}
                  onToggle={onToggle}
                />
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      )
    case 'file':
      return (
        <li>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full min-w-0 justify-start gap-space-xs px-space-xs font-normal aria-current:bg-accent-soft aria-current:font-medium aria-current:text-accent-fg"
            title={node.path}
            aria-current={selected === node.path ? 'true' : undefined}
            onClick={() => onSelect(node.path)}
            onKeyDown={navigate}
          >
            <FileIcon aria-hidden="true" />
            <span className="truncate">{node.name}</span>
          </Button>
        </li>
      )
  }
}

export function SkillFileTree({
  files,
  prefix = '',
  selected,
  onSelect,
}: Selection & { files: SkillFiles; prefix?: string }) {
  const nodes = useMemo(() => fileNodes(files, prefix), [files, prefix])
  const [state, setState] = useState(() => ({
    selected,
    collapsed: new Set<string>(),
  }))

  // A different URL selection reveals just its ancestors. An ordinary
  // rerender must not undo a user's choice to fold the current folder.
  if (state.selected !== selected) {
    const collapsed = new Set(state.collapsed)
    for (const folder of collapsed) {
      if (selected.startsWith(folder)) collapsed.delete(folder)
    }
    setState({ selected, collapsed })
  }

  const toggle = (path: string, open: boolean) => {
    setState((previous) => {
      const collapsed = new Set(previous.collapsed)
      if (open) collapsed.delete(path)
      else collapsed.add(path)
      return { ...previous, collapsed }
    })
  }

  return (
    <ul
      data-slot="skill-file-tree"
      className="flex w-full min-w-0 flex-col text-sm"
    >
      {nodes.map((node) => (
        <FileTreeNode
          key={node.path}
          node={node}
          selected={selected}
          onSelect={onSelect}
          collapsed={state.collapsed}
          onToggle={toggle}
        />
      ))}
    </ul>
  )
}
