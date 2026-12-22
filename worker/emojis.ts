export const DEFAULT_EMOJIS = ['🍼', '㊗️', '🤣', '❓', '❤️']

export const EVENT_EMOJIS = ['❤️', '👍', '🤔', '😭', '😐']

export const EMOJI_OPTIONS = [
  ...DEFAULT_EMOJIS,
  '😂',
  '😭',
  '🥺',
  '😍',
  '🤔',
  '😱',
  '😡',
  '🥳',
  '👏',
  '🙏',
  '✨',
  '🔥',
  '⚡',
  '💡',
  '🎉',
  '🌸',
  '🌙',
  '🎵',
  '📸',
  '🍻',
  '💀',
  '👀',
  '🤝',
  '😅',
  '🥹',
  '🤯',
]

export function isAllowedEmoji(value: unknown): value is string {
  return typeof value === 'string' && EMOJI_OPTIONS.includes(value)
}

export function isAllowedEventEmoji(value: unknown): value is string {
  return typeof value === 'string' && EVENT_EMOJIS.includes(value)
}

export function pickTopEmojis(counts: Record<string, number>): string[] {
  const entries = Object.entries(counts).filter(([, count]) => count > 0)
  if (entries.length === 0) return [...DEFAULT_EMOJIS]

  const order = new Map(EMOJI_OPTIONS.map((emoji, index) => [emoji, index]))
  return entries
    .sort((a, b) => {
      const countDiff = b[1] - a[1]
      if (countDiff !== 0) return countDiff
      return (order.get(a[0]) ?? Number.MAX_SAFE_INTEGER) - (order.get(b[0]) ?? Number.MAX_SAFE_INTEGER)
    })
    .slice(0, 5)
    .map(([emoji]) => emoji)
}
