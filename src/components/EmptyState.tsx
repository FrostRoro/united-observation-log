import { Icon, type IconName } from './Icon'

export function EmptyState({ icon, title }: { icon: IconName; title: string }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <Icon name={icon} size={26} />
      </div>
      <h2>{title}</h2>
    </div>
  )
}
