import type { Snapshot } from '../../land-model'
import { gameClient } from '../game-client'
export { embedded } from '../game-client'
export const { api, connect } = gameClient<Snapshot>('land')
