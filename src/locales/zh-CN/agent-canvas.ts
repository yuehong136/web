/** 编排画布：控制条、节点选择器、连线、右键菜单和注释。 */
export const canvasMessages = {
  controls: {
    label: '画布控制',
    zoomIn: '放大',
    zoomOut: '缩小',
    zoom: '缩放：{{zoom}}',
    fitView: '显示整个流程',
    fitSelection: '显示选中的节点',
    lock: '锁定画布',
    miniMap: '小地图',
    undo: '撤销',
    redo: '重做',
  },
  panel: {
    resize: '调整面板宽度',
    rename: '重命名节点',
  },
  clipboard: {
    onlyOne: '每个流程只能有一个 {{names}}，这次没有添加',
    notCopied: '这里选中的节点不能复制',
  },
  picker: {
    title: '添加节点',
    search: '搜索节点',
    recent: '最近使用',
    noMatch: '没有找到“{{query}}”',
    nothingLeft: '这里没有可添加的节点',
    loadFailed: '节点列表加载失败',
    placeGone: '这个位置已经变了，没有添加节点',
    problem: {
      nested: '循环和迭代里不能再放循环或迭代',
      last: '“{{name}}”是一条路径的终点，不能插在连线中间',
      afterSource: '“{{name}}”不能接在“{{source}}”后面',
      beforeTarget: '“{{name}}”后面不能接“{{target}}”',
    },
  },
  edge: {
    insert: '在这里插入节点',
  },
  menu: {
    label: '画布',
    addNode: '添加节点',
    addNote: '添加注释',
    paste: '粘贴',
    selectAll: '全选',
  },
  note: {
    title: '标题',
    text: '注释内容',
    placeholder: '写点什么，支持 Markdown',
    empty: '双击添加内容',
  },
}
