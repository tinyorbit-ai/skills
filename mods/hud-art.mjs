// The supplied portrait has a 12 × 8 silhouette. Four pixels per square
// leave room for a one-pixel reflection inside each eye at terminal size.
import { drawLizard, palette } from './hud/hooks/sprites.ts'

export const width = 48, height = 32, fps = 15
export const lengths = {
  idle: 60, typing: 36, code: 45, review: 36, alarm: 36,
  book: 60, think: 45, done: 45, failed: 36,
  coffee: 60, sleep: 60, search: 45, terminal: 60, grow: 60, mail: 45,
}
const blinks = {
  idle: 19, typing: 28, code: 36, alarm: 15, book: 46, think: 8, coffee: 44,
  search: 27, terminal: 39, grow: 13, mail: 32,
}
const colors = {
  ...palette, r: 0xff6047, h: 0xff8664, k: 0x08070b, w: 0xffffff,
  t: 0x738aaf, l: 0xb5c6e2, j: 0x593534, u: 0x54f3c3, e: 0xffe6ae, o: 0x20243c,
}
const wave = (t, period, amount = 1) => Math.round(amount * Math.sin(t * 2 * Math.PI / period))
const arc = (t, start, end, amount) =>
  t <= start || t >= end ? 0 : Math.round(amount * Math.sin((t-start)*Math.PI/(end-start)))

export function render(name, t) {
  if (!Object.hasOwn(lengths, name) || !Number.isInteger(t) || t < 0 || t >= lengths[name]) {
    throw Error('Unknown HUD frame: ' + name + '/' + t)
  }
  const pixels = new Uint32Array(width * height)
  const box = (x, y, w, h, key) => {
    const ink = colors[key]
    if (ink === undefined || x < 0 || y < 0 || x + w > width || y + h > height ||
        w < 1 || h < 1 || ![x, y, w, h].every(Number.isInteger)) {
      throw Error([name, t, 'bad rectangle', x, y, w, h, key].join(' '))
    }
    const color = (ink << 8) | 255
    for (let row = y; row < y+h; row++) pixels.fill(color, row*width+x, row*width+x+w)
  }
  const dot = (x, y, key) => box(x, y, 1, 1, key)
  const tile = (x, y, size, ...rows) => {
    for (const [j, row] of rows.entries()) for (let i=0; i<row.length; i++) {
      if (row[i] !== '.') box(x+i*size, y+j*size, size, size, row[i])
    }
  }
  const panel = (x,y,w,h,key) => {
    box(x+1,y,w-2,h,key)
    box(x,y+1,w,h-2,key)
  }
  const spark = (x,y) => tile(x-2, y-2, 1, '..y..','..y..','yywyy','..y..','..y..')
  const hand = (x,y) => {
    box(x,y+1,7,5,'d')
    box(x,y,7,5,'h')
    box(x,y+1,7,4,'r')
  }

  if (name === 'review') {
    const slide = t<5 || t>=29 ? 0 : t<9 || t>=22 ? 1 : 2
    drawLizard((x,y,...rows) => tile(3+x*2, 1+y*2, 2, ...rows),
      slide, t>=12 && t<19 ? 1 : 0, t>=30 && t<32, t>=14 && t<17)
    if (t>=14 && t<17) spark(43,10)
    return pixels
  }

  const screen = ['code','terminal','search'].includes(name)
  const side = ['alarm','coffee','grow','mail','think','failed','sleep'].includes(name)
  const jump = name==='done' ? arc(t,5,21,6)+arc(t,23,34,3) : 0
  const shake = name==='failed' && t>=4 && t<21 ? wave(t,4,2) : 0
  const u = screen ? 2 : side || name==='done' ? 3 : 4
  const x = (screen ? 1 : side ? (name==='failed' ? 2 : 0) : 24-6*u) + shake
  const y = screen ? 13 : side ? 6 : name==='done' ? 7-jump : 0
  const bob = name==='typing' ? Number(t%6===2) : name==='sleep' ? 3+wave(t,60,2)
    : name==='done' ? arc(t,0,5,1) : Number(t>=29 && t<=35)
  const reach = name==='idle' ? arc(t,30,51,6) : name==='done' ? jump : name==='mail' ? arc(t,10,26,4) : 0
  const glance = name==='idle' ? (t<7 || t>48 ? 0 : t<22 ? -2 : 2)
    : name==='book' ? wave(t-7,30,2) : screen || side && name!=='alarm' ? 1 : 0
  const gaze = ['typing','book'].includes(name) ? 2 : name==='think' ? -1 : 0
  const blink = blinks[name]
  const closed = name==='sleep' || blink !== undefined && (t===blink || t===blink+1)
  const happy = jump>0 || name==='grow' && t>=33 && t<50 || name==='coffee' && t>=23 && t<32
  // Feet stay planted as the body settles. Articulate the arms at the shoulder.
  for (const foot of [2,4,7,9]) box(x+foot*u,y+6*u,u,2*u,'r')
  box(x+2*u,y+bob,8*u,6*u-bob,'r')
  box(x,y+2*u+bob-(name==='done' ? jump : 0),2*u,2*u,'r')
  box(x+10*u,y+2*u+bob-reach,2*u,2*u,'r')
  for (const offset of [3,7]) {
    const a = x+offset*u+Math.floor(u/2)+glance
    const b = y+u+bob+gaze
    const size = Math.max(3,u)
    if (closed) box(a,b+size-1,size,1,'k')
    else if (happy) tile(a-1,b,1,'.kkk.','kk.kk','k...k')
    else {
      box(a,b,size,size,'k')
      dot(a+size-2,b+1,'w')
    }
  }

  switch (name) {
    case 'idle':
      if (t>=37 && t<44) spark(44,3)
      break
    case 'typing': {
      panel(1,19,46,13,'o')
      panel(1,18,46,12,'t')
      box(2,19,44,10,'s')
      for (let i=0; i<10; i++) for (let row=0; row<2; row++) {
        const lit = i===(Math.floor(t/3)*3)%10 && row===Number(t%6<3)
        box(4+i*4,20+row*3,3,2,lit?'u':row?'l':'w')
      }
      box(13,26,22,2,'l')
      for (const sign of [-1,1]) {
        const a = 20+sign*11+wave(t+sign*2,18,3)
        const b = 14+wave(t+sign*1.5,6,3)
        box(a-1,b+1,10,6,'d')
        box(a,b,8,6,'r')
        box(a+1,b+1,6,1,'h')
      }
      break
    }
    case 'code':
    case 'terminal':
    case 'search': {
      panel(23,3,25,22,'s')
      panel(23,2,25,22,'t')
      box(25,4,21,18,'o')
      box(25,4,21,3,'n')
      for (const [i,key] of ['r','y','u'].entries()) box(26+i*3,4,2,2,key)
      box(33,24,5,4,'s')
      box(26,28,18,2,'l')
      if (name==='code') {
        const chars = 13+Math.floor(t*1.3)
        for (let row=0;row<4;row++) {
          const n = Math.min([12,9,13,6][row],Math.max(0,chars-row*15))
          const x0=27+(row%2)*2
          if (n) box(x0,9+row*3,n,2,['p','u','b','y'][row])
          if (chars>=row*15 && chars<row*15+15 && t%10<7) box(x0+n+1,9+row*3,1,2,'w')
        }
      } else if (name==='terminal') {
        tile(27,8,1,'uu','.uu','..uu','.uu','uu')
        const count = Math.min(9,Math.floor(t/3))
        if (count) box(33,10,count,2,'w')
        if (t%12<8) box(34+count,9,2,4,'u')
        if (t>=29) tile(31,14,1,'........gg','.......gg.','gg....gg..','.gg..gg...','..gggg....','...gg.....')
      } else {
        for (let j=0;j<3;j++) box(27,9+j*4,15-3*j,2,j===1?'b':'t')
        tile(30+wave(t,45,4),8+wave(t,15),1,'..yyyyy..','.ywwiiiy.','ywiiibbby','ywibbbbby',
          'yibbbbiiy','ybbbbiiby','.ybbbiiy.','..yyyyyaa','.......aaa','........aaa','.........aa')
      }
      const beat = t%6
      box(16,26,12,4,'s')
      for (let i=0;i<4;i++) box(17+i*3,26,2,2,'i')
      box(17+Number(beat>=3)*3,22+Number(beat===1 || beat===4)*2,5,4,'r')
      break
    }
    case 'alarm': {
      const buzz = t%18<11 ? wave(t,4) : 0
      const top = 3+wave(t,12)
      tile(27+buzz,top,2,'.yyy...yyy','yahya.ayhy','..aaaaaa..','.ayyyyyya.',
        '.ywwkwwwy.','aywwkwwwya','aywwkkkwya','aywwwwwwya','.ywwwwwwy.','.ayyyyyya.','..aaaaaa..','..o....o..')
      hand(25,19+buzz)
      if (t%18<10) { spark(24,3); box(46,0,2,2,'y') }
      break
    }
    case 'coffee': {
      const lift = arc(t,10,45,6)
      const cx = 30-Math.floor(lift*0.8), top = 16-lift
      panel(cx+9,top+3,8,7,'w')
      box(cx+12,top+5,3,3,'o')
      panel(cx,top,13,12,'i')
      box(cx,top,13,10,'w')
      box(cx+1,top+1,11,2,'j')
      tile(cx+4,top+5,1,'rr.rr','rrrrr','.rrr.','..r..')
      hand(cx-3,top+5)
      for (let i=0;i<2;i++) for (let j=0;j<6;j++) {
        box(cx+3+i*5+wave(t+2*j+5*i,15),top-2-j-Math.floor(t/5)%2,2,1,j<3?'i':'t')
      }
      break
    }
    case 'book': {
      for (const a of [6,24]) {
        box(a,16,18,13,'b')
        box(a+1,15,16,12,'w')
        for (let j=0; j<3; j++) box(a+3,17+j*3,12-j*2,1,'t')
      }
      box(22,17,4,13,'n')
      const turn = t%30
      if (turn>=15 && turn<27) {
        const n = turn-15, page = 38-Math.round(28*n/11)
        const peak = arc(n,0,11,4)
        box(Math.min(page,23),16-peak,Math.abs(23-page)+1,10,'i')
        box(page,16-peak,2,10,'l')
      }
      hand(3,19); hand(38,19)
      break
    }
    case 'think': {
      panel(28,1,20,10,'i')
      box(31,11,4,2,'i'); box(28,14,2,2,'i')
      for (let i=0;i<3;i++) {
        const active = Math.floor(t/5)%3===i
        box(31+i*5,5-Number(active)*2,3,3,active?'b':'n')
      }
      hand(23,17+wave(t,15))
      break
    }
    case 'done':
      for (let i=0;i<14;i++) {
        const a = (i%2 ? 37 : 1)+(i*7)%9, drop = (t+i*8)%45
        if (drop<29) box(a,drop,2,3,['b','y','g','p','u'][i%5])
      }
      if (jump>2) { spark(3,8); spark(44,5) }
      break
    case 'failed':
      panel(31,2,16,15,'d')
      panel(31,1,16,14,'p')
      tile(35,4,1,'ww....ww','www..www','.wwwwww.','..wwww..','..wwww..','.wwwwww.','www..www','ww....ww')
      if (t>=6 && t<26) tile(3,4+Math.floor((t-6)/2),1,'..b..','.bbb.','bbbbb','bibbb','.bbb.')
      break
    case 'sleep': {
      const drift = Math.floor(t/10)
      tile(32,8+wave(t,30),2,'iiii','..i.','.i..','iiii')
      if (t>9 && t<54) tile(41,7-drift,1,'bbbbbb','....bb','...bb.','..bb..','.bb...','bbbbbb')
      break
    }
    case 'grow': {
      const rise = Math.min(12,Math.floor(t/2),Math.ceil((60-t)/1.4))
      box(36,21-rise,3,rise+1,'f')
      tile(28,17-rise,2,'ggg','fmgg','..ff')
      tile(38,15-rise,2,'..ggg','.gmmf','gggf','ff')
      panel(31,22,13,9,'a')
      box(29,20,17,4,'e')
      box(32,24,11,2,'d')
      if (rise>=10) {
        tile(34,13-rise,1,'..ppp..','..ppp..','ppyyypp','ppyyypp','..ppp..','..ppp..')
        if (t>=30 && t<42) spark(44,3)
      }
      break
    }
    case 'mail': {
      const progress = Math.max(0,Math.min(1,(t-11)/22))
      const left = 23+Math.round(8*progress), top = 17-Math.round(16*progress)
      if (progress>0.76) { box(left-5,top+2,3,2,'b'); box(left-3,top+5,2,2,'i') }
      panel(left,top,17,12,'i')
      box(left+1,top+1,15,9,'w')
      for (let j=0; j<7; j++) {
        box(left+1+j,top+1+j,2,1,'t')
        box(left+14-j,top+1+j,2,1,'t')
      }
      box(left+7,top+6,3,3,'r')
      if (t<14) hand(20,21)
      break
    }
  }
  return pixels
}
