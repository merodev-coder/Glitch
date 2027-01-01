/**
 * One Redis invocation serializes competing bot events and web requests.
 * Validate both balances before writing either. Lua errors do not roll back
 * writes made earlier in a Redis script.
 */
export const transact = String.raw`
local profiles, scores, links = KEYS[1], KEYS[2], KEYS[3]
local mode, source, name, other = ARGV[1], ARGV[2], ARGV[3], ARGV[4]
local amount, now, rules = tonumber(ARGV[5]), tonumber(ARGV[6]), cjson.decode(ARGV[7])
local day = math.floor(now / 86400)
local limit = 1000000000000

local function reject(reason)
  return cjson.encode({ error = reason })
end

local function canonical(id)
  return redis.call('HGET', links, id) or id
end

local function loadProfile(id)
  local raw = redis.call('HGET', profiles, id)
  if not raw then
    return {
      name = '', xp = 0, points = 0, owned = { default = true }, theme = 'default',
      daily = -1, work = 0, workDay = day, last = -rules.cooldownSeconds
    }
  end
  local p = cjson.decode(raw)
  if p.workDay ~= day then p.workDay, p.work = day, 0 end
  return p
end

local function save(id, p)
  redis.call('HSET', profiles, id, cjson.encode(p))
  redis.call('ZADD', scores, p.xp, id)
end

local id = canonical(source)
local p = loadProfile(id)
local earned, xpEarned, dirty = 0, 0, false
if name ~= '' and name ~= p.name and (id == source or p.name == '') then
  p.name, dirty = name, true
end

if mode == 'daily' then
  if p.daily < day then
    p.daily = day
    earned = rules.daily
  end
elseif mode == 'work' then
  if p.work >= rules.workLimit then return reject('You reached your work limit. Try again at midnight UTC.') end
  p.work = p.work + 1
  earned = rules.work
elseif mode == 'message' then
  if now - p.last >= rules.cooldownSeconds then
    local before = math.floor(p.xp / rules.xpPerLevel)
    p.last, xpEarned = now, rules.xpPerMessage
    p.xp = p.xp + xpEarned
    local level = math.floor(p.xp / rules.xpPerLevel)
    if level > before then
      earned = rules.levelBonus
      if level % rules.milestoneEvery == 0 then earned = earned + rules.milestoneBonus end
    end
  end
elseif mode == 'gift' then
  p.bonus = math.min(100000, (p.bonus or 0) + amount)
  dirty = true
elseif mode == 'wear' then
  local slot, index = string.match(other, '^(%a+)%-(%d)
  earned = amount
elseif mode == 'transfer' then
  local to = canonical(other)
  if to == id then return reject('Choose another member to receive the points.') end
  local target = loadProfile(to)
  if p.points < amount then return reject('You do not have enough points.') end
  if target.points + amount > limit then return reject('That balance would be too high.') end
  target.points = target.points + amount
  save(to, target)
  earned = -amount
elseif mode == 'buy' then
  if not p.owned[other] then
    if p.points < amount then return reject('You do not have enough points for that theme.') end
    p.owned[other] = true
    earned = -amount
  end
elseif mode == 'equip' then
  if not p.owned[other] then return reject('Unlock this theme before using it.') end
  p.theme, dirty = other, true
elseif mode == 'merge' then
  -- Keep an immutable redirect so a late web request cannot recreate a
  -- second account or claim rewards again using the old GitHub identifier.
  local owner = redis.call('HGET', links, 'owner:' .. other)
  if owner and owner ~= source then return reject('This Discord account is already linked.') end
  if id ~= source and id ~= other then return reject('This GitHub account is already linked.') end
  if id == source then
    local target = loadProfile(other)
    local duplicate = 0
    if target.daily == day and p.daily == day then duplicate = rules.daily end
    local work = target.work + p.work
    duplicate = duplicate + math.max(0, work - rules.workLimit) * rules.work
    target.points = target.points + p.points - duplicate
    if target.points < 0 then return reject('Daily rewards were already spent. Try linking tomorrow.') end
    if target.points > limit then return reject('That balance would be too high.') end
    if target.name == '' then target.name = p.name end
    target.last = math.max(p.last, target.last)
    target.xp = p.xp + target.xp
    target.daily = math.max(p.daily, target.daily)
    target.work = math.min(work, rules.workLimit)
    for sku in pairs(p.owned) do target.owned[sku] = true end
    if p.theme ~= 'default' then target.theme = p.theme end
    redis.call('HSET', links, source, other, 'owner:' .. other, source)
    redis.call('HDEL', profiles, source)
    redis.call('ZREM', scores, source)
    p, id, dirty = target, other, true
  end
elseif mode ~= 'profile' then
  return reject('Unknown reward action.')
end

p.points = p.points + earned
if p.points < 0 then return reject('This balance cannot go below zero.') end
if p.points > limit then return reject('That balance would be too high.') end
if dirty or earned ~= 0 or xpEarned ~= 0 then save(id, p) end

local rank = redis.call('ZREVRANK', scores, id)
local owned = {}
for sku in pairs(p.owned) do table.insert(owned, sku) end
table.sort(owned)
return cjson.encode({
  id = id, name = p.name, xp = p.xp, points = p.points,
  look = p.look, items = p.items, bonus = p.bonus, theme = p.theme, owned = owned, claimedToday = p.daily == day, workToday = p.work,
  rank = rank and rank + 1 or 0, xpEarned = xpEarned, earned = earned
})
`

/** A single read gives a consistent page while members gain XP. */
export const ranking = String.raw`
local offset, limit = tonumber(ARGV[1]), tonumber(ARGV[2])
local ids = redis.call('ZREVRANGE', KEYS[2], offset, offset + limit - 1)
if #ids == 0 then return {} end
local profiles = redis.call('HMGET', KEYS[1], unpack(ids))
local rows = {}
for i, id in ipairs(ids) do
  local profile = cjson.decode(profiles[i])
  rows[i] = {id, profile.name, profile.xp}
end
return rows
`
)
  p.look, p.items = p.look or {}, p.items or {}
  if not p.items[other] then
    local bonus = math.min(p.bonus or 0, amount)
    if p.points < amount - bonus then return reject('Not enough points.') end
    p.bonus = (p.bonus or 0) - bonus
    earned = bonus - amount
    p.items[other] = true
  end
  p.look[slot], dirty = tonumber(index), true
elseif mode == 'adjust' then
  earned = amount
elseif mode == 'transfer' then
  local to = canonical(other)
  if to == id then return reject('Choose another member to receive the points.') end
  local target = loadProfile(to)
  if p.points < amount then return reject('You do not have enough points.') end
  if target.points + amount > limit then return reject('That balance would be too high.') end
  target.points = target.points + amount
  save(to, target)
  earned = -amount
elseif mode == 'buy' then
  if not p.owned[other] then
    if p.points < amount then return reject('You do not have enough points for that theme.') end
    p.owned[other] = true
    earned = -amount
  end
elseif mode == 'equip' then
  if not p.owned[other] then return reject('Unlock this theme before using it.') end
  p.theme, dirty = other, true
elseif mode == 'merge' then
  -- Keep an immutable redirect so a late web request cannot recreate a
  -- second account or claim rewards again using the old GitHub identifier.
  local owner = redis.call('HGET', links, 'owner:' .. other)
  if owner and owner ~= source then return reject('This Discord account is already linked.') end
  if id ~= source and id ~= other then return reject('This GitHub account is already linked.') end
  if id == source then
    local target = loadProfile(other)
    local duplicate = 0
    if target.daily == day and p.daily == day then duplicate = rules.daily end
    local work = target.work + p.work
    duplicate = duplicate + math.max(0, work - rules.workLimit) * rules.work
    target.points = target.points + p.points - duplicate
    if target.points < 0 then return reject('Daily rewards were already spent. Try linking tomorrow.') end
    if target.points > limit then return reject('That balance would be too high.') end
    if target.name == '' then target.name = p.name end
    target.last = math.max(p.last, target.last)
    target.xp = p.xp + target.xp
    target.daily = math.max(p.daily, target.daily)
    target.work = math.min(work, rules.workLimit)
    for sku in pairs(p.owned) do target.owned[sku] = true end
    if p.theme ~= 'default' then target.theme = p.theme end
    redis.call('HSET', links, source, other, 'owner:' .. other, source)
    redis.call('HDEL', profiles, source)
    redis.call('ZREM', scores, source)
    p, id, dirty = target, other, true
  end
elseif mode ~= 'profile' then
  return reject('Unknown reward action.')
end

p.points = p.points + earned
if p.points < 0 then return reject('This balance cannot go below zero.') end
if p.points > limit then return reject('That balance would be too high.') end
if dirty or earned ~= 0 or xpEarned ~= 0 then save(id, p) end

local rank = redis.call('ZREVRANK', scores, id)
local owned = {}
for sku in pairs(p.owned) do table.insert(owned, sku) end
table.sort(owned)
return cjson.encode({
  id = id, name = p.name, xp = p.xp, points = p.points,
  theme = p.theme, owned = owned, claimedToday = p.daily == day, workToday = p.work,
  rank = rank and rank + 1 or 0, xpEarned = xpEarned, earned = earned
})
`

/** A single read gives a consistent page while members gain XP. */
export const ranking = String.raw`
local offset, limit = tonumber(ARGV[1]), tonumber(ARGV[2])
local ids = redis.call('ZREVRANGE', KEYS[2], offset, offset + limit - 1)
if #ids == 0 then return {} end
local profiles = redis.call('HMGET', KEYS[1], unpack(ids))
local rows = {}
for i, id in ipairs(ids) do
  local profile = cjson.decode(profiles[i])
  rows[i] = {id, profile.name, profile.xp}
end
return rows
`
