import { type ClassValue, clsx } from 'clsx'
import { twMerge } from '@/lib/tailwind-merge'
import i18n, { getCurrentLanguage } from '@/locales/i18n'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDate(date: Date | string | number): string {
  const d = new Date(date)
  return new Intl.DateTimeFormat(getCurrentLanguage(), {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

// 专门处理时间戳格式的函数
export function formatTimestamp(timestamp: number): string {
  // 处理毫秒级时间戳
  // 检查时间戳是否合理（应该在1970年之后，2100年之前）
  if (timestamp < 0 || timestamp > 4102444800000) {
    // 2100年的时间戳
    console.warn('Invalid timestamp:', timestamp)
    return i18n.t('common.invalidTime', '无效时间')
  }

  const date = new Date(timestamp)

  // 检查日期是否有效
  if (isNaN(date.getTime())) {
    console.warn('Invalid date from timestamp:', timestamp)
    return i18n.t('common.invalidTime', '无效时间')
  }

  return new Intl.DateTimeFormat(getCurrentLanguage(), {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false, // 使用24小时制
  }).format(date)
}

// 简洁时间格式化（只显示时分）
export function formatTimestampCompact(timestamp: number): string {
  if (timestamp < 0 || timestamp > 4102444800000) {
    console.warn('Invalid timestamp:', timestamp)
    return i18n.t('common.invalidTime', '无效时间')
  }

  const date = new Date(timestamp)

  if (isNaN(date.getTime())) {
    console.warn('Invalid date from timestamp:', timestamp)
    return i18n.t('common.invalidTime', '无效时间')
  }

  const locale = getCurrentLanguage()

  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000)
  const dateOnly = new Date(date.getFullYear(), date.getMonth(), date.getDate())

  // 如果是今天，只显示时分
  if (dateOnly.getTime() === today.getTime()) {
    return new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date)
  }

  // 如果是昨天，显示"昨天 时:分"
  if (dateOnly.getTime() === yesterday.getTime()) {
    return `${i18n.t('common.yesterday', '昨天')} ${new Intl.DateTimeFormat(
      locale,
      {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      },
    ).format(date)}`
  }

  // 如果是今年，显示月-日 时:分
  if (date.getFullYear() === now.getFullYear()) {
    return new Intl.DateTimeFormat(locale, {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date)
  }

  // 其他情况显示年-月-日 时:分
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

// 详细时间格式化
export function formatTimestampDetailed(timestamp: number): string {
  if (timestamp < 0 || timestamp > 4102444800000) {
    console.warn('Invalid timestamp:', timestamp)
    return i18n.t('common.invalidTime', '无效时间')
  }

  const date = new Date(timestamp)

  if (isNaN(date.getTime())) {
    console.warn('Invalid date from timestamp:', timestamp)
    return i18n.t('common.invalidTime', '无效时间')
  }

  return new Intl.DateTimeFormat(getCurrentLanguage(), {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date)
}

// 相对时间格式化
export function formatRelativeTime(timestamp: number): string {
  if (timestamp < 0 || timestamp > 4102444800000) {
    console.warn('Invalid timestamp:', timestamp)
    return i18n.t('common.invalidTime', '无效时间')
  }

  const now = Date.now()
  // Clocks differ by a little; a time that is plainly ahead is shown as it is.
  if (timestamp - now > 60 * 60000) return formatTimestampCompact(timestamp)
  const minutes = Math.floor((now - timestamp) / 60000)
  if (minutes < 1) return i18n.t('common.justNow', '刚刚')
  const hours = Math.floor(minutes / 60)
  // Counts midnights: 40 hours can reach back past yesterday. Rounded, because
  // a day with a clock change is not 24 hours long.
  const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0)
  const days = Math.round((midnight(now) - midnight(timestamp)) / 86400000)
  const ago = (
    count: number,
    unit: Intl.RelativeTimeFormatUnit,
    numeric: 'auto' | 'always' = 'auto',
  ) =>
    new Intl.RelativeTimeFormat(getCurrentLanguage(), { numeric }).format(
      -count,
      unit,
    )

  if (minutes < 60) return ago(minutes, 'minute')
  if (hours < 24) return ago(hours, 'hour')
  if (days < 30) return ago(days, 'day')
  // "1 month ago", not "last month": 30 days are no calendar month.
  if (days < 365) return ago(Math.floor(days / 30), 'month', 'always')
  return ago(Math.floor(days / 365), 'year', 'always')
}

export function formatBytes(bytes: number, decimals = 2): string {
  if (bytes === 0) return '0 Bytes'

  const k = 1024
  const dm = decimals < 0 ? 0 : decimals
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB']

  const i = Math.floor(Math.log(bytes) / Math.log(k))

  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i]
}

export function generateId(): string {
  return Math.random().toString(36).substr(2, 9)
}

export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number,
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout | null = null

  return (...args: Parameters<T>) => {
    if (timeout) clearTimeout(timeout)
    timeout = setTimeout(() => func(...args), wait)
  }
}

export function throttle<T extends (...args: any[]) => any>(
  func: T,
  limit: number,
): (...args: Parameters<T>) => void {
  let inThrottle: boolean

  return (...args: Parameters<T>) => {
    if (!inThrottle) {
      func(...args)
      inThrottle = true
      setTimeout(() => (inThrottle = false), limit)
    }
  }
}

export async function copyToClipboard(text: string): Promise<void> {
  // 优先使用 Clipboard API（需要 HTTPS 或 localhost）
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      // 权限被拒绝时继续尝试兼容方案
    }
  }

  return new Promise((resolve, reject) => {
    // 兼容方案：使用 execCommand
    // 创建一个临时的 textarea 元素
    const textArea = document.createElement('textarea')

    // 设置要复制的文本
    textArea.value = text

    // 设置为只读，防止移动设备上弹出键盘
    textArea.setAttribute('readonly', '')

    // 将元素放在屏幕外
    textArea.style.cssText = `
      position: fixed;
      top: -9999px;
      left: -9999px;
      width: 1px;
      height: 1px;
      padding: 0;
      border: none;
      outline: none;
      box-shadow: none;
      background: transparent;
    `

    // 获取当前活跃元素，用于确定插入位置
    // 在模态框（如 Sheet）中，将 textarea 插入到模态框内部，避免被 focus trap 干扰
    const activeElement = document.activeElement as HTMLElement
    const container = activeElement?.closest('[role="dialog"]') || document.body

    container.appendChild(textArea)

    // 选中文本
    textArea.focus()
    textArea.select()
    textArea.setSelectionRange(0, text.length)

    let successful = false
    try {
      successful = document.execCommand('copy')
    } catch {
      // execCommand 失败，将返回 reject
    }

    // 移除临时元素
    textArea.remove()

    // 恢复焦点
    if (activeElement && typeof activeElement.focus === 'function') {
      try {
        activeElement.focus()
      } catch {
        // 忽略焦点恢复失败
      }
    }

    if (successful) {
      resolve()
    } else {
      reject(new Error('execCommand copy failed'))
    }
  })
}

export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text
  return text.slice(0, maxLength) + '...'
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * 将 File 对象转换为 Base64 字符串
 *
 * 用于图片上传场景，将用户选择的图片文件转换为纯 Base64 编码字符串，
 * 去除 Data URL 前缀（如 "data:image/png;base64,"），便于通过 JSON 接口传输。
 *
 * @param file - 要转换的 File 对象
 * @returns 返回纯 Base64 编码字符串的 Promise，如果文件为空则返回 undefined
 *
 * @example
 * const file = inputElement.files[0];
 * const base64 = await fileToBase64(file);
 * // base64 是纯 Base64 字符串，不含 "data:image/xxx;base64," 前缀
 */
export async function fileToBase64(file: File): Promise<string | undefined> {
  if (!file) {
    return undefined
  }

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()

    reader.addEventListener('load', () => {
      // 去除 Data URL 前缀（如 "data:image/png;base64,"），只保留纯 Base64 内容
      const result = reader.result?.toString() ?? ''
      resolve(result.replace(/^data:[^;]+;base64,/, ''))
    })

    reader.addEventListener('error', () => {
      reject(new Error('文件读取失败'))
    })

    reader.readAsDataURL(file)
  })
}
