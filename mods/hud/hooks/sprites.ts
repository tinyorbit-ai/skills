export const palette: Record<string, number> = {
  r: 0xff6047, d: 0xcd4032, k: 0x08070b, n: 0x263352, s: 0x43516c,
  g: 0x98dc58, f: 0x418449, m: 0xcefa8b, b: 0x60cffa, i: 0xc3f1ff,
  y: 0xffc547, a: 0xe58427, p: 0xea578b, v: 0x987bf5, w: 0xfff3da,
}

type Draw = (x: number, y: number, ...lines: string[]) => void

// The full pane and the offline compact animation use the same drawing.
export function drawLizard(draw: Draw, offset: number, lift = 0, blink = false, glint = false): void {
  draw(0, 5, '..fffg', '.fggggf', 'fgf..gg', 'fg.gf.g', 'fg..fgg', '.fgffggg', '..fffgfgf')
  draw(5, 1, '....g..g', '...fgffgf', '..gmggggggg', '..gggwwwgggg', '..gggwkkgggggf',
    '..gggwwwgggggg', '.fggggggfffff', '.gggggmmmmmm', 'gggggmmmg', 'fgfgmmmfg', '..gf...gf', '.ggg..ggg')
  if (blink) draw(10, 4, 'ggg', 'kkk', 'ggg')
  draw(12 + offset, 6 - lift, '.yyy.', 'ywiiy', glint ? 'yiwwy' : 'yibby', 'ybbiy', '.yyy.', '....a', '.....a')
}
