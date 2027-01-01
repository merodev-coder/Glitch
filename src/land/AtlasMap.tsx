import { useState, type CSSProperties } from 'react'
import { Castle, Flag, Crosshair, Dices, CircleDot, Gem, ArrowUpRight } from 'lucide-react'
import { games, venues, type Player } from '../../land-model'
import { hex, extent } from './atlas'

const places = [{ label: 'Central plaza', x: 0, z: 0, color: 0x9f78ff }, ...venues]
const icons = [Gem, Flag, Castle, Crosshair, CircleDot, Dices]
const at = (x: number, z: number) => ({
  left: 50 + (x * 100) / extent + '%',
  top: 50 + (z * 100) / extent + '%',
})
export function AtlasMap({
  image,
  pos,
  players,
  travel,
}: {
  image: HTMLCanvasElement
  pos: { x: number; y: number }
  players: Player[]
  travel: (x: number, y: number) => void
}) {
  const [selected, focus] = useState(-1)
  const jump = (i: number) => travel(places[i].x, i ? places[i].z : 24)
  return (
    <div className="gl-atlas">
      <div className="atlas-chart">
        <canvas
          width={image.width}
          height={image.height}
          ref={(el) => {
            el?.getContext('2d')?.drawImage(image, 0, 0)
          }}
        />
        <span className="atlas-north">
          ▲<br />N
        </span>
        {players.map((v) => (
          <i key={v.id} className="atlas-other" style={at(v.x, v.y)} title={v.name} />
        ))}
        {places.map((v, i) => {
          const Icon = icons[i]
          return (
            <button
              key={v.label}
              aria-label={'Travel to ' + v.label}
              className="atlas-pin"
              data-selected={selected === i}
              data-above={Math.abs(pos.x - v.x) < 75 && pos.y > v.z && pos.y - v.z < 90}
              style={{ ...at(v.x, v.z), '--pin': hex(v.color) } as CSSProperties}
              onClick={() => jump(i)}
              onFocus={() => focus(i)}
              onPointerEnter={() => focus(i)}
              onPointerLeave={() => focus(-1)}
            >
              <Icon size={19} strokeWidth={2.6} />
              <span>{v.label}</span>
            </button>
          )
        })}
        <i className="atlas-here" style={at(pos.x, pos.y)} title="You" />
      </div>
      <div className="atlas-places">
        <div className="atlas-key">
          <i /> You <i /> Nearby players
        </div>
        {places.map((v, i) => {
          const Icon = icons[i]
          return (
            <button
              key={v.label}
              className="gl-option"
              data-selected={selected === i}
              onFocus={() => focus(i)}
              onPointerEnter={() => focus(i)}
              onPointerLeave={() => focus(-1)}
              onClick={() => jump(i)}
            >
              <span style={{ background: hex(v.color) }}>
                <Icon size={18} />
              </span>
              <b>
                {i ? i + ' · ' : ''}
                {v.label}
                <small>
                  {i ? games[i - 1] : 'Spawn'} · {Math.round(Math.hypot(pos.x - v.x, pos.y - v.z))} m
                </small>
              </b>
              <ArrowUpRight size={16} />
            </button>
          )
        })}
        <p>Choose a pin or destination to travel. Press M to return.</p>
      </div>
    </div>
  )
}
