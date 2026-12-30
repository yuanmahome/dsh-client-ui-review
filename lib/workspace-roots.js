import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// The official launcher supplies profileContext; Desktop also supplies an
// explicit workspace. Capture cwd once for hosts without a profile context.
const launchCwd = process.cwd()

function workspacePaths(workspace, environment) {
  const paths = []
  if (typeof workspace?.path === 'string' && workspace.path !== '') paths.push(workspace.path)
  else if (typeof workspace?.root === 'string' && workspace.root !== '') paths.push(workspace.root)
  for (const resource of environment?.resources ?? []) {
    if (resource?.kind === 'dir' && typeof resource.path === 'string' && resource.path !== '') paths.push(resource.path)
  }
  return paths
}

export function collectWorkspaceRoots(ctx) {
  const profile = ctx?.get?.('profileContext')
  const roots = new Set([process.env.DSH_DESKTOP_WORKSPACE || profile?.cwd || launchCwd])
  const registry = ctx?.get?.('workspaceRegistry')
  if (typeof registry?.list === 'function') {
    // Read the live registry on every request, including removals. Never grant
    // access using a stale on-disk copy when the official service is available.
    for (const workspace of registry.list()) {
      const environment = workspace?.defaultEnvironmentId === undefined ? undefined
        : registry.environments?.get?.(workspace.defaultEnvironmentId)
      for (const path of workspacePaths(workspace, environment)) roots.add(path)
    }
  } else {
    const home = profile?.home || process.env.DSH_HOME
    if (typeof home === 'string' && home !== '') {
      try {
        const data = JSON.parse(readFileSync(join(home, 'storages', 'workspace.json'), 'utf8'))
        const table = data?.tables?.workspaces ?? {}
        const records = Array.isArray(data?.global?.workspaceIds)
          ? data.global.workspaceIds.map(id => table[id]).filter(Boolean) : Object.values(table)
        for (const record of records) {
          const environment = data?.tables?.environments?.[record?.defaultEnvironmentId]
          for (const path of workspacePaths(record, environment)) roots.add(path)
        }
      } catch {
        // A minimal host may have no workspace persistence yet.
      }
    }
  }
  return [...roots]
}
