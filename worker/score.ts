export interface DeityScoreInput {
  ratingAverage: number | null | undefined
  ratingCount: number
  reactionCount: number
  commentCount: number
}

/**
 * 神人指数（满分 100）：
 * - 用户评分均值：50 分，按 avg / 5 折算；
 * - 评分人数：20 分，20 人封顶，每人 1 分；
 * - 贴表情数量：20 分，30 个封顶；
 * - 评论数量：10 分，10 条封顶。
 */
export function computeDeityScore({
  ratingAverage,
  ratingCount,
  reactionCount,
  commentCount,
}: DeityScoreInput): number {
  const average =
    typeof ratingAverage === 'number' && Number.isFinite(ratingAverage)
      ? Math.max(0, Math.min(5, ratingAverage))
      : 0
  const safeRatingCount = Math.max(0, Math.min(20, Number.isFinite(ratingCount) ? ratingCount : 0))
  const safeReactionCount = Math.max(
    0,
    Math.min(30, Number.isFinite(reactionCount) ? reactionCount : 0),
  )
  const safeCommentCount = Math.max(0, Math.min(10, Number.isFinite(commentCount) ? commentCount : 0))

  const score =
    (average / 5) * 50 +
    safeRatingCount +
    (safeReactionCount / 30) * 20 +
    safeCommentCount
  return Math.round(score * 10) / 10
}
