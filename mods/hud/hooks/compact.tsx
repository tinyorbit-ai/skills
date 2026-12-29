import type { EngineInterface, RenderInput } from 'claude-code'
import type { Pose, Role } from './crew'
import { MINI_WIDTH, miniPortrait, miniScene } from './crew'
import { playMini, stopFlight } from './flight'
import { oneLine } from './format'

type Summary = {
  role: Role
  pose: Pose
  motion: boolean
  loopIdle: boolean
  agents: boolean
  cellsOnly: boolean
  fallback: () => void
  title: string
  detail: string
  folded: boolean
  toggle?: () => void
}

export function compactHeader($: EngineInterface, e: RenderInput<'Pane'>, info: Summary) {
  const ui = $.ui.resolve(e)
  const { Box, Text, Button } = ui
  const { role, pose, motion, title, detail, folded, toggle } = info
  const single = e.props.scroll.bodyRows === 1
  const Svg = e.surface === 'desktop' && 'Svg' in ui ? ui.Svg : undefined
  const Raster = e.surface === 'terminal' && 'Raster' in ui ? ui.Raster : undefined
  const Image = e.surface === 'terminal' && 'Image' in ui ? ui.Image : undefined
  const mini = Raster && !single && e.props.bodyColumns >= 14
  const scene = miniScene(pose, info.agents, role === 'Reviewer')
  const frame = mini ? playMini($, scene, motion, info.loopIdle, !!Image && !info.cellsOnly, info.fallback) : undefined
  if (Raster && !mini) stopFlight()
  // The terminal adds three cells for the hotkey. Leave the status enough room.
  const short = e.surface === 'terminal' && e.props.bodyColumns < 25
  const label = short ? (folded ? '+' : '−') : (folded ? 'More' : 'Less')
  const size = single ? 1 : 2
  const color = pose === 'needs you' ? 'warning' : pose === 'failed' ? 'error' : scene === 'review' ? 'green' : 'claude'
  return (
    <Box flexDirection="row" gap={1} alignItems="center">
      {Svg ? (
        <Svg source={miniPortrait(scene, motion, info.loopIdle)} width={24 * size} height={16 * size}
          alt={`${scene === 'review' ? 'Lizard · Reviewer' : 'Clawd · Captain'} · ${pose}`} />
      ) : Image && frame && 'png' in frame ? (
        <Image key="portrait" columns={MINI_WIDTH} rows={2} source={{ png: frame.png }} alt={scene === 'review' ? 'Lizard' : 'Clawd'} />
      ) : Raster && frame && 'cells' in frame ? (
        <Raster key="portrait" columns={MINI_WIDTH} rows={2} cells={frame.cells} />
      ) : scene === 'review' ? (
        <Text backgroundColor="#98dc58" color="#0d0d0d"> ◔▟◉ </Text>
      ) : (
        <Text backgroundColor="#f35b46" color="#0d0d0d"> ▪ ▪ </Text>
      )}
      <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
        <Box flexDirection="row" justifyContent="space-between" gap={1}>
          <Text bold color={color} wrap="truncate-end">{single && pose === 'needs you' ? oneLine(detail, 200) : title}</Text>
          {toggle && (
            <Box flexShrink={0}>
              <Button plain key="more" hotkey="m" label={label} onPress={toggle} />
            </Box>
          )}
        </Box>
        {!single && <Text wrap="truncate-end" dimColor={pose !== 'needs you'}>{oneLine(detail, 200)}</Text>}
      </Box>
    </Box>
  )
}
