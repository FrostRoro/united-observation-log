export interface OnlineEvent {
  id: string
  date: string
  title: string
  startTime: string
  endTime: string
  venue: string
  status: string
}

export const onlineEvents: OnlineEvent[] = [
  {
    id: 'online-vwp',
    date: '2026-12-24',
    title: 'V.W.P 新企划特别放送',
    startTime: '20:00',
    endTime: '22:00',
    venue: '线上观测 · 特别放送',
    status: '即将开始',
  },
  {
    id: 'online-kafu',
    date: '2026-12-20',
    title: '花譜 线上直播同步观测',
    startTime: '19:00',
    endTime: '21:30',
    venue: '线上观测 · 直播间',
    status: '已结束',
  },
  {
    id: 'online-fes',
    date: '2026-10-04',
    title: '神椿音乐节 · 线上同步观测',
    startTime: '18:00',
    endTime: '22:00',
    venue: '线上观测 · 主舞台',
    status: '已结束',
  },
]

const weekdayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function onlineDateLabel(date: string): string {
  return `${Number(date.slice(5, 7))}.${Number(date.slice(8, 10))}`
}

export function onlineWeekday(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return weekdayNames[new Date(year, month - 1, day).getDay()]
}
