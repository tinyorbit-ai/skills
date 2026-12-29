import type { HudAgent } from '../types'
import type { Pose, Role } from './crew'

export const REVIEW_SKILLS = ['lizard', 'code-review', 'forge-review', 'review']

const job = (text: string): Role | undefined => {
  if (/\b(lizard|reviews?|reviewer|reviewing)\b/.test(text)) return 'Reviewer'
  if (/\b(explore|explorer|scout|research|researcher|search|investigate|plan)\b/.test(text)) return 'Scout'
  if (/\b(tests?|tester|testing|qa|verify|validation)\b/.test(text)) return 'Tester'
  if (/\b(design|designer|ux|ui|illustrate|art)\b/.test(text)) return 'Designer'
  if (/\b(builder|build|code|coder|implement|fix|refactor|developer|engineer)\b/.test(text)) return 'Builder'
  return undefined
}

const title = (s: string) => s.toLowerCase().replace(/[_-]/g, ' ')

export const roleOf = (a: HudAgent): Role => {
  if (a.reviewing) return 'Reviewer'
  const identity = job(title(a.type)) ?? job(title(a.name ?? ''))
  if (identity) return identity
  const label = title(a.label).trim()
  if (/^(?:(?:pr|code|security|branch|diff|pull request) )?review(?:er|ing)?\b|^lizard\b/.test(label)) return 'Reviewer'
  return job(label.replace(/\b(lizard|reviews?|reviewer|reviewing)\b/g, '')) ?? 'Helper'
}

export const poseOf = (a: HudAgent, at: number, live: boolean): Pose => {
  if (a.status === 'completed') return 'done'
  if (a.status === 'failed' || a.status === 'error') return 'failed'
  if (!live) return 'stopped'
  if (a.approvalTool) return 'needs you'
  if (a.status === 'idle') return 'ready'
  if (a.status === 'waiting' || a.status === 'pending') return 'waiting'
  const active = a.steps.findLast(step => step.state === 'run')
  if (active && at - active.at >= 20_000) return 'coffee'
  return 'working'
}
