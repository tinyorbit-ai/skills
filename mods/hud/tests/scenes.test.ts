import { expect, test } from 'claude-code/testing'
import { scenes } from '../hooks/scenes'

test('the idle glance keeps every pixel when it plays only once', async () => {
  const { animation, once } = scenes.idle
  expect(once === animation.replace('steps(1,end) infinite', 'steps(1,end) 1')).toBe(true)
})
