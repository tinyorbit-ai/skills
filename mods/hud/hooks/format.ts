export const oneLine = (text: string, max = 80): string => {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

export const ago = (ms: number): string => {
  const seconds = Math.max(0, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  return `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}`
}

export const since = (ms: number): string => (ms < 10_000 ? 'just now' : `${ago(ms)} ago`)

export const kTokens = (tokens: number): string => (tokens < 1000 ? `${tokens} tok` : `${(tokens / 1000).toFixed(1)}k tok`)
