const glyphs: Record<string, string[]> = {
  G: ['0111110', '1100011', '1100000', '1100000', '1101111', '1100011', '1100011', '0111110'],
  L: ['1100000', '1100000', '1100000', '1100000', '1100000', '1100000', '1100000', '1111111'],
  I: ['1111', '1111', '0110', '0110', '0110', '0110', '1111', '1111'],
  T: ['11111111', '11111111', '00011000', '00011000', '00011000', '00011000', '00011000', '00011000'],
  C: ['0111110', '1100011', '1100000', '1100000', '1100000', '1100000', '1100011', '0111110'],
  H: ['1100011', '1100011', '1100011', '1111111', '1111111', '1100011', '1100011', '1100011'],
  B: ['1111110', '1100011', '1100011', '1111110', '1100011', '1100011', '1100011', '1111110'],
  O: ['0111110', '1100011', '1100011', '1100011', '1100011', '1100011', '1100011', '0111110'],
}
function line(word: string) {
  let x = 0,
    d = ''
  for (const letter of word) {
    const rows = glyphs[letter]
    rows.forEach((row, y) => {
      for (const m of row.matchAll(/1+/g)) {
        const w = m[0].length
        d += 'M' + (x + m.index!) + ',' + y + 'h' + w + 'v1h-' + w + 'Z'
      }
    })
    x += rows[0].length + 1
  }
  return d
}
export function Title() {
  return (
    <h1 aria-label="Glitch Bot">
      <svg aria-hidden="true" viewBox="0 0 46 17.5" fill="currentColor" shapeRendering="crispEdges">
        <path d={line('GLITCH')} />
        <path transform="translate(0 9.5)" d={line('BOT')} />
      </svg>
    </h1>
  )
}
export function Mark() {
  return (
    <svg width="44" height="36" viewBox="0 0 22 18" aria-label="Glitch" fill="currentColor">
      <path
        fillRule="evenodd"
        d="M10 0h5v1h2v2h2v2h1v2h1v3h1v3h-2v1h-2v1h-2v1h-2v1h-4v-1H8v-1H6v-2H2v-2h4V9H4V7h3V5H2V3h6V2h2zM9 8v3h2V8zm6 0v3h2V8zM0 7h2v2H0z"
      />
    </svg>
  )
}
