export interface CharacterGroup {
  label: string
  members: string[]
}

export const CHARACTER_GROUPS: CharacterGroup[] = [
  { label: 'V.W.P', members: ['花譜', '理芽', '春猿火', 'ヰ世界情緒', '幸祜'] },
  {
    label: '少女革命计划',
    members: ['佳鏡院', '御莉姫', '硝子宮', '美古途', '夕凪機', '氷夏至'],
  },
  { label: 'albemuth', members: ['存流', '明透'] },
  { label: '空爽', members: ['CIEL', 'Sooda'] },
  { label: 'VALIS', members: ['CHINO', 'MYU', 'NEFFY', 'RARA', 'VITTE'] },
  { label: '其他', members: ['其他'] },
  { label: '综合', members: ['综合'] },
]

export const CHARACTERS = CHARACTER_GROUPS.flatMap((group) => group.members)

export function resolveCharacterTag(selected: string[]): string {
  const valid = selected.filter((name) => CHARACTERS.includes(name))
  if (valid.length === 0 || valid.includes('综合') || valid.length > 1) return '综合'
  return valid[0]
}
