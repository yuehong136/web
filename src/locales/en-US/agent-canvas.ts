/** The canvas editor: controls, node picker, edges, menu and notes. */
export const canvasMessages = {
  controls: {
    label: 'Canvas controls',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    zoom: 'Zoom: {{zoom}}',
    fitView: 'Fit whole flow',
    fitSelection: 'Fit selected nodes',
    lock: 'Lock canvas',
    miniMap: 'Mini map',
    undo: 'Undo',
    redo: 'Redo',
  },
  panel: {
    resize: 'Resize panel',
    rename: 'Rename node',
  },
  clipboard: {
    onlyOne: 'A flow can have only one {{names}}, so it wasn’t added',
    notCopied: 'This node can’t be copied',
  },
  picker: {
    title: 'Add a node',
    search: 'Search nodes',
    recent: 'Recently used',
    noMatch: 'Nothing found for “{{query}}”',
    nothingLeft: 'There is nothing to add here',
    loadFailed: 'Couldn’t load the list of nodes',
    placeGone: 'That spot has changed, so nothing was added',
    problem: {
      nested: 'A loop or iteration can’t go inside another one',
      last: '“{{name}}” ends a path, so it can’t go in the middle of a connection',
      afterSource: '“{{name}}” can’t follow “{{source}}”',
      beforeTarget: '“{{target}}” can’t follow “{{name}}”',
    },
  },
  edge: {
    insert: 'Insert a node here',
  },
  menu: {
    label: 'Canvas',
    addNode: 'Add node',
    addNote: 'Add note',
    paste: 'Paste',
    selectAll: 'Select all',
  },
  note: {
    title: 'Title',
    text: 'Note',
    placeholder: 'Write something. Markdown works.',
    empty: 'Double-click to write',
  },
}
