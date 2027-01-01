import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, makeTrack, tracks, raceState, laps } from './track.ts'
test('four distinct closed racing islands with two-lap CPU races', () => {
  const lengths = new Set<number>()
  for (const [i] of tracks.entries()) {
    const course = makeTrack(i)
    lengths.add(Math.round(course.length))
    assert.ok(course.at(0).position.distanceTo(course.at(course.length).position) < 0.01)
    const ai = raceState()
    for (let j = 0; j < 12000 && !ai.finish; j++) advance(ai, course, 0.01, 0, 0, false)
    assert.equal(ai.finish, 'CPU wins')
    assert.ok(ai.bot >= course.length * laps)
    const player = raceState()
    for (let j = 0; j < 12000 && !player.finish; j++) {
      advance(
        player,
        course,
        0.01,
        1,
        Math.min(
          1,
          Math.max(-1, (course.bend(player.meters) * player.speed ** 2 * 0.012 - 2 * player.side) / 14),
        ),
        player.boost > 10,
      )
      assert.ok(Math.abs(player.side) < 8)
    }
    assert.equal(player.finish, 'You win')
  }
  assert.equal(lengths.size, 4)
})
test('race countdown, acceleration, boost and brake', () => {
  const s = raceState(),
    t = makeTrack(0)
  advance(s, t, 0.01, 1, 1, true)
  assert.equal(s.speed, 0)
  s.elapsed = 1
  for (let i = 0; i < 200; i++) advance(s, t, 0.01, 1, 0, true)
  assert.ok(s.speed > 25 && s.boost < 40)
  const speed = s.speed
  advance(s, t, 0.01, -1, 0, false)
  assert.ok(s.speed < speed)
})
