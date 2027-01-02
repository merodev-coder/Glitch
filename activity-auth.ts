export async function identify(code: string) {
  const client_id = process.env.DISCORD_CLIENT_ID,
    client_secret = process.env.DISCORD_CLIENT_SECRET
  if (!client_id || !client_secret || !code || code.length > 512) throw Error()
  const response = await fetch('https://discord.com/api/oauth2/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id, client_secret, grant_type: 'authorization_code', code }),
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
  })
  if (!response.ok) throw Error()
  const { access_token, scope } = await response.json()
  if (!access_token || scope !== 'identify') throw Error()
  const profile = await fetch('https://discord.com/api/v10/users/@me', {
    headers: { Authorization: 'Bearer ' + access_token },
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
  })
  if (!profile.ok) throw Error()
  const { id, username } = await profile.json()
  return { id, login: username, access: access_token }
}
