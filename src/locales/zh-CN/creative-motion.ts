export const motionLabels = {
  pgWalkAI: 'AI 走位 · Kimodo',
  pgSequence: '编排整段动作',
  pgRetime: '只改抓取时机',
  pgMoves: '动作',
  pgMotionTools: '动作导演',
  pgNewWalk: '生成走位',
  pgNewBlock: '设计动作',
  pgShiftGrip: '调整抓取',
  pgWalkPrompt:
    '从右脚起步，向前走 80 厘米，在石台前站稳，低头看向星仪。星仪先留在台上。',
  pgBlockPrompt:
    '角色已经站稳。目光先落在星仪上，左手伸向星仪，在本镜第 32 帧接住，停顿后托起，微微转身。',
  pgDelayPrompt:
    '只在所选时段调整抓取。让她迟疑一下，触碰和托起都延后 {{n}} 帧。',
  pgWalkScope:
    'GPT 选择动作和落点，本机 Kimodo 生成步态并转到当前骨架。保留机位和灯光。',
  pgBlockScope: '导演编排动作、重心和手脚接触，交给本机求解。保留机位和灯光。',
  pgHandScope: '只改抓取侧手臂和交接时机。保留选区外动作、脚步和运镜。',
  pgWalkNeeds: '选择 60 至 144 帧的完整镜头，解锁下身轨道。',
  pgHandNeeds: '选区需要覆盖完整交接，且抓取侧手臂可编辑，最多 48 帧。',
  pgWaitingMotion: '动作参数已保存，等待本机推理',
  pgSampling: 'Kimodo 正在生成步态',
  pgMapping: '正在重定向骨骼并核对接触',
  pgResumeLocal: '继续本机生成',
  pgPaidDone: '已记录模型用量。继续时只运行本机动作模型。',
  locomotion_interrupted: '本机动作生成中断，已保留动作参数。',
  locomotion_unavailable: '本机动作模型尚未就绪，请检查安装或改用动作库。',
  motion_infeasible:
    '无法在当前时长和锁定条件下套用动作。请检查接触、骨架或轨道锁。',
  pgGaitSummary: '{{n}} 步 · {{samples}} 个采样 → {{frames}} 帧',
  pgMappingLimits: '{{n}} 条轨道触及关节限位',
  pgMotionSeed: '种子 {{n}}',
  pgGripShift: '触碰 {{from}} → {{to}} 帧',
  pgTouchAt: '触碰 {{from}} 帧 · 托起 {{to}} 帧',
  pgPlantL: '左脚',
  pgPlantR: '右脚',
  pgPalm: '掌心',
  pgAnchorNative: 'Blender 锚点偏差 · 最大值',
  pgAnchorRow: '{{n}} 帧 · {{mm}} mm',
  pgNumericScope:
    '本机推理只接收步幅、脚序、采样数与随机种子。生成结束后可先试演，再选择是否采纳。',
}
