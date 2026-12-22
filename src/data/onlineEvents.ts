const weekdayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function onlineDateLabel(date: string): string {
  return `${Number(date.slice(5, 7))}.${Number(date.slice(8, 10))}`
}

export function onlineWeekday(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return weekdayNames[new Date(year, month - 1, day).getDay()]
}
