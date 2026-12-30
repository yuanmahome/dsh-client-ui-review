import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { collectWorkspaceRoots } from '../lib/workspace-roots.js'

const base = resolve('.tmp')
mkdirSync(base, { recursive: true })
const home = mkdtempSync(join(base, 'workspace-compat-'))
const previousWorkspace = process.env.DSH_DESKTOP_WORKSPACE
delete process.env.DSH_DESKTOP_WORKSPACE
try {
  const first = join(home, 'first')
  const second = join(home, 'second')
  const removed = join(home, 'removed')
  mkdirSync(join(home, 'storages'))
  const legacy = { get: key => key === 'profileContext' ? { cwd: home } : key === 'workspaceRegistry' ? { list: () => [{ path: first }] } : undefined }
  assert.ok(collectWorkspaceRoots(legacy).includes(first))
  let registered = [{ defaultEnvironmentId: 'active' }]
  let resources = [{ kind: 'dir', path: first }, { kind: 'dir', path: second }, { kind: 'file', path: removed }]
  const registry = { list: () => registered, environments: { get: id => id === 'active' ? { resources } : undefined } }
  const modern = { get: key => key === 'profileContext' ? { cwd: home, home } : key === 'workspaceRegistry' ? registry : undefined }
  writeFileSync(join(home, 'storages', 'workspace.json'), JSON.stringify({ tables: { workspaces: { stale: { path: removed } } } }))
  assert.ok(collectWorkspaceRoots(modern).includes(first))
  assert.ok(collectWorkspaceRoots(modern).includes(second))
  assert.ok(!collectWorkspaceRoots(modern).includes(removed))
  resources = [{ kind: 'dir', path: second }]
  assert.ok(!collectWorkspaceRoots(modern).includes(first))
  registered = []
  assert.ok(!collectWorkspaceRoots(modern).includes(second))
  assert.ok(!collectWorkspaceRoots(modern).includes(removed), 'live registry never falls back to stale disk grants')
  const disk = { get: key => key === 'profileContext' ? { cwd: home, home } : undefined }
  writeFileSync(join(home, 'storages', 'workspace.json'), JSON.stringify({ global: { workspaceIds: ['active'] }, tables: {
    workspaces: { active: { defaultEnvironmentId: 'env1' }, deleted: { defaultEnvironmentId: 'env2' } },
    environments: { env1: { resources: [{ kind: 'dir', path: first }] }, env2: { resources: [{ kind: 'dir', path: removed }] } },
  } }))
  assert.ok(collectWorkspaceRoots(disk).includes(first))
  assert.ok(!collectWorkspaceRoots(disk).includes(removed))
  console.log('PASS legacy paths and current environment resources; live removals, resource kinds, active-workspace membership and stale-storage exclusion')
} finally {
  if (previousWorkspace !== undefined) process.env.DSH_DESKTOP_WORKSPACE = previousWorkspace
  rmSync(home, { recursive: true, force: true })
}
