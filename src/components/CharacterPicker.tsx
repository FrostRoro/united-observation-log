import { CHARACTER_GROUPS, resolveCharacterTag } from '../data/characters'

export function CharacterPicker({
  value,
  onChange,
  label = '角色标签',
}: {
  value: string[]
  onChange: (next: string[]) => void
  label?: string
}) {
  const currentTag = resolveCharacterTag(value)
  const toggle = (name: string) => {
    onChange(value.includes(name) ? value.filter((item) => item !== name) : [...value, name])
  }

  return (
    <div className="character-picker">
      <div className="character-picker-head">
        <span>{label}</span>
        <small>当前显示：{currentTag}</small>
      </div>
      <div className="character-picker-groups">
        {CHARACTER_GROUPS.map((group) => (
          <div className="character-group" key={group.label}>
            <span className="character-group-label">{group.label}</span>
            <div className="character-options">
              {group.members.map((member) => (
                <label className="character-option" key={member}>
                  <input
                    type="checkbox"
                    checked={value.includes(member)}
                    onChange={() => toggle(member)}
                  />
                  <span>{member}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function CharacterFilter({
  value,
  onChange,
}: {
  value: string
  onChange: (next: string) => void
}) {
  return (
    <label className="field character-filter">
      <span>角色筛选</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="all">全部角色</option>
        {CHARACTER_GROUPS.map((group) => (
          <optgroup label={group.label} key={group.label}>
            {group.members.map((member) => (
              <option value={member} key={member}>
                {member}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  )
}
