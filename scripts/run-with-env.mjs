#!/usr/bin/env node

/**
 * 设置环境变量后运行命令，供 package.json 的脚本使用。
 *
 * npm 在 Windows 上用 cmd.exe 执行脚本，不认 `NAME=value command` 写法。
 *
 * 用法：node scripts/run-with-env.mjs NAME=value [NAME=value ...] <命令> [参数 ...]
 */

import { spawn } from 'node:child_process'

const ASSIGNMENT = /^([A-Za-z_]\w*)=(.*)$/su

const args = process.argv.slice(2)
const env = { ...process.env }
while (args.length > 0) {
  const assignment = ASSIGNMENT.exec(args[0])
  if (assignment === null) break
  env[assignment[1]] = assignment[2]
  args.shift()
}

if (args.length === 0) {
  console.error('usage: run-with-env.mjs NAME=value [...] <command> [args ...]')
  process.exit(1)
}

// The shell finds npm and the node_modules/.bin shims, which are .cmd files on
// Windows. Quote what npm passes through after `--`, such as a path with spaces.
const quote = (arg) =>
  /^[\w@%+=:,./\\-]+$/u.test(arg) ? arg : `"${arg.replaceAll('"', '\\"')}"`

const child = spawn(args.map(quote).join(' '), {
  env,
  shell: true,
  stdio: 'inherit',
})
child.once('error', (error) => {
  console.error(`run-with-env: ${error.message}`)
  process.exitCode = 1
})
child.once('exit', (code) => {
  process.exitCode = code ?? 1
})
