import {
  ApplicationCommandOptionType as Option,
  ApplicationCommandType as Command,
  type ApplicationCommandData,
  type ApplicationCommandSubCommandData,
  type ChatInputApplicationCommandData,
  type LocalizationMap,
} from 'discord.js'

const isSlash = (item: ApplicationCommandData): item is ChatInputApplicationCommandData =>
  item.type === undefined || item.type === Command.ChatInput

function length(original: string, translations?: LocalizationMap) {
  return Math.max(original.length, ...Object.values(translations ?? {}).map((text) => text?.length ?? 0))
}

// Discord counts option and choice text, including the longest localization for each field.
// https://docs.discord.com/developers/interactions/application-commands
function toSubcommand(spec: ChatInputApplicationCommandData) {
  // These settings cannot be preserved on an individual subcommand.
  if (
    spec.defaultMemberPermissions != null ||
    spec.nsfw ||
    spec.dmPermission != null ||
    spec.integrationTypes ||
    spec.contexts
  )
    return
  const { name, description, nameLocalizations, descriptionLocalizations } = spec
  const options: NonNullable<ApplicationCommandSubCommandData['options']>[number][] = []
  let size = length(name, nameLocalizations) + length(description, descriptionLocalizations)
  for (const option of spec.options ?? []) {
    if (option.type === Option.Subcommand || option.type === Option.SubcommandGroup) return
    options.push(option)
    size +=
      length(option.name, option.nameLocalizations) +
      length(option.description, option.descriptionLocalizations)
    if ('choices' in option) {
      for (const choice of option.choices ?? []) {
        size += length(choice.name, choice.nameLocalizations) + String(choice.value).length
      }
    }
  }
  const child: ApplicationCommandSubCommandData = {
    type: Option.Subcommand,
    name,
    description,
    nameLocalizations,
    descriptionLocalizations,
    options,
  }
  return { child, size }
}

type Candidate = NonNullable<ReturnType<typeof toSubcommand>>
type Bucket = { size: number; items: Candidate[] }
const description = 'More commands for this server'
const capacity = 8000 - description.length - 32 // reserve the longest valid group name
function pack(candidates: Candidate[]) {
  const buckets: Bucket[] = []
  for (const candidate of candidates.toSorted((a, b) => b.size - a.size)) {
    let bucket = buckets.find((b) => b.items.length < 25 && b.size + candidate.size <= capacity)
    if (!bucket) {
      bucket = { size: 0, items: [] }
      buckets.push(bucket)
    }
    bucket.size += candidate.size
    bucket.items.push(candidate)
  }
  return buckets
}

function select(candidates: Candidate[], excess: number) {
  if (excess <= 0) return []
  // One new root consumes one slot, so each can save at most 24 slots.
  const minimum = excess + Math.ceil(excess / 24)
  const smallest = candidates.toSorted((a, b) => a.size - b.size)
  for (let count = minimum; count <= Math.min(candidates.length, excess + 100); count++) {
    for (const order of [candidates, smallest]) {
      const groups = pack(order.slice(0, count))
      if (count - groups.length >= excess) return groups.filter((group) => group.items.length > 1)
    }
  }
  throw new Error('Too many top-level Discord commands. Disable some commands before syncing.')
}

export function layout(input: ApplicationCommandData[], reserved: string[] = []) {
  const slash = input.filter(isSlash)
  const taken = new Set(reserved)
  const excess = slash.length + taken.size - 100
  for (const spec of slash) {
    if (taken.has(spec.name)) throw new Error('Conflicting slash command /' + spec.name)
    taken.add(spec.name)
  }
  const paths = new Map<string, string>()
  const aliases = new Map<string, Set<string>>()
  const specs: ApplicationCommandData[] = []
  // The caller appends custom commands last. Search from that end to keep
  // familiar built-ins directly accessible when the server exceeds 100 commands.
  const candidates: Candidate[] = []
  if (excess > 0) {
    for (const spec of slash.toReversed()) {
      const item = toSubcommand(spec)
      if (item && item.size <= capacity) candidates.push(item)
    }
  }
  let sequence = 1
  const generated: ApplicationCommandData[] = []
  for (const { items } of select(candidates, excess)) {
    while (taken.has('more' + sequence)) sequence++
    const name = 'more' + sequence++
    const options = items.map((item) => item.child).sort((a, b) => a.name.localeCompare(b.name, 'en'))
    aliases.set(name, new Set(options.map((child) => child.name)))
    for (const child of options) paths.set(child.name, '/' + name + ' ' + child.name)
    generated.push({ name, description, type: Command.ChatInput, options })
  }
  for (const spec of input) {
    if (isSlash(spec)) {
      if (paths.has(spec.name)) continue
      paths.set(spec.name, '/' + spec.name)
    }
    specs.push(spec)
  }
  function resolve(name: string, subcommand: string | null) {
    const children = aliases.get(name)
    if (children) return subcommand && children.has(subcommand) ? subcommand : ''
    return paths.get(name) === '/' + name ? name : ''
  }
  return { specs: [...specs, ...generated], labels: Object.fromEntries(paths), resolve }
}
