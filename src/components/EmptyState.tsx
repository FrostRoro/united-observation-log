import { Icon, type IconName } from './Icon'

export function EmptyState({
  icon,
  title,
  description,
  hint,
}: {
  icon: IconName
  title: string
  description: string
  hint?: string
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <Icon name={icon} size={26} />
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      {hint && <span className="empty-hint">{hint}</span>}
    </div>
  )
}
