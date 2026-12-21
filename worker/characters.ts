export const CHARACTERS = [
  '花譜',
  '理芽',
  '春猿火',
  'ヰ世界情緒',
  '幸祜',
  '佳鏡院',
  '御莉姫',
  '硝子宮',
  '美古途',
  '夕凪機',
  '氷夏至',
  '存流',
  '明透',
  'CIEL',
  'Sooda',
  'CHINO',
  'MYU',
  'NEFFY',
  'RARA',
  'VITTE',
  '其他',
  '综合',
]

/**
 * Returns the single display / filter tag. Multiple selected characters are
 * represented by 综合; no selection also falls back to 综合.
 */
export function resolveCharacterTag(value: unknown): string | null {
  if (value === undefined || value === null) return '综合'
  if (!Array.isArray(value)) return null
  if (value.length > CHARACTERS.length) return null
  const selected: string[] = []
  for (const item of value) {
    if (typeof item !== 'string' || !CHARACTERS.includes(item)) return null
    if (!selected.includes(item)) selected.push(item)
  }
  if (selected.length === 0 || selected.includes('综合') || selected.length > 1) return '综合'
  return selected[0]
}
