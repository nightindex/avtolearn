import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { catalogVersion, currentTicketResult, resumeBank } from '../src/catalogProgress.ts'
import { emptyProfile, latestPractice, mistakes, record, savePractice, storageKey } from '../src/model.ts'
import { decodeProfile, ProfileError } from '../src/profile.ts'
import { openLearner } from '../src/learner.ts'

const { ids, tickets } = JSON.parse(readFileSync('public/catalog/index.json', 'utf8'))
const base = emptyProfile()
const { schemaVersion, ...legacy } = base
const decode = (p) => decodeProfile(p, emptyProfile())
assert.deepEqual(mistakes(decode({ latest: { 7: false }, attempts: [] })), [7])
assert.deepEqual(mistakes(decode({ ...legacy, latest: { 7: false } })), [])
assert.equal(decode(legacy).schemaVersion, 1)
for (const p of [
  { ...base, schemaVersion: 2 },
  { ...base, daily: null },
  { ...base, mistakeIds: '1' },
  { ...base, latest: { 7: 'false' } },
  { ...base, attempts: [null] },
  { ...base, bankDrafts: { uz: {} } },
  { ...base, reading: { done: 1 } },
])
  assert.throws(() => decode(p), ProfileError)

const oldIds = ids.filter((id) => ![12312, 12315, 12318, 12321, 12324, 12327].includes(id))
const draft = {
  lang: 'uz',
  run: { mode: 'bank', fullBank: true, ids: oldIds },
  index: 60,
  answers: { [oldIds[0]]: 12, [oldIds[1]]: 34 },
  until: 0,
  translated: { [oldIds[1]]: { lang: 'ru', correct: true } },
}
const upgraded = latestPractice(decode({ ...legacy, bankDrafts: { uz: draft } }), ids)
assert.equal(upgraded.catalogVersion, catalogVersion(ids))
assert.deepEqual(upgraded.answers, draft.answers)
assert.deepEqual(upgraded.translated, draft.translated)
assert.equal(upgraded.index, 60)
assert.deepEqual(upgraded.run.ids, ids)
assert.equal(resumeBank(draft, [oldIds[60], oldIds[0]]).index, 0)
const removed = resumeBank(draft, [oldIds[0], 99999])
assert.deepEqual(removed.answers, { [oldIds[0]]: 12 })
assert.deepEqual(removed.translated, {})
assert.equal(removed.index, 1)
assert.equal(resumeBank(draft, [99999]), undefined)
assert.deepEqual(decode(JSON.parse(JSON.stringify(savePractice(base, upgraded)))).bankDrafts.uz, upgraded)

const t65 = tickets.find((t) => t.id === 65)
const prior = { ...t65, ids: t65.ids.map((id) => (id === 12312 ? 12095 : id)) }
const pass = (t) =>
  record(
    base,
    { mode: 'tickets', ticket: t.id, ids: [...t.ids].reverse() },
    Object.fromEntries(t.ids.map((id) => [id, true])),
    { lang: 'uz', answers: {} },
  )
assert.equal(currentTicketResult(pass(prior), t65), undefined)
assert.equal(currentTicketResult(pass(t65), t65).score, 20)
const t66 = tickets.find((t) => t.id === 66)
const original66 = { id: 66, ids: [12315, 12318, 12321, 12324] }
const oldResult = decode(pass(original66))
assert.equal(currentTicketResult(oldResult, t66), undefined)
assert.equal(oldResult.attempts[0].score, 4)
assert.equal(oldResult.latest[12327], undefined)
assert.equal(currentTicketResult(pass(t66), t66).score, 5)
for (const ticket of tickets) {
  const p = pass(ticket)
  delete p.ticketResults[ticket.id].ticketVersion
  delete p.attempts[0].ticketVersion
  assert.equal(currentTicketResult(decode(p), ticket).score, ticket.ids.length)
  const old = { ...p, attempts: [] }
  delete old.ticketResults[ticket.id].ticketVersion
  // The frozen legacy signatures predate both the replacement in 65 and the expansion of 66.
  assert.equal(!!currentTicketResult(decode(old), ticket), ![65, 66].includes(ticket.id))
}
const cleared = decode({ ...legacy, attempts: pass(t65).attempts, ticketResults: {} })
assert.deepEqual(cleared.ticketResults, {})

// Use the production Supabase client with a local transport and explicit sync ticks.
let remote = { revision: 1, profile: legacy }
let failure
let writes = 0
const db = createClient('https://example.invalid', 'test-key', {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: {
    fetch: async (url, options) => {
      if (new URL(url).pathname.endsWith('/rpc/save_learner_changes')) {
        // The older database still accepts owner-only full writes during rollout.
        return Response.json({ code: 'PGRST202', message: 'Missing RPC' }, { status: 404 })
      }
      const query = new URL(url).searchParams
      assert.equal(query.get('user_id'), 'eq.alice')
      const rev = query.get('revision')
      if (options.method === 'PATCH') {
        writes++
        if (failure)
          return Response.json({ code: failure.code, message: 'Rejected' }, { status: failure.status })
        if (rev !== 'eq.' + remote.revision) return Response.json([])
        remote = { revision: remote.revision + 1, profile: JSON.parse(options.body).profile }
        return Response.json([{ revision: remote.revision }])
      }
      return Response.json(remote.revision > Number(rev.slice(3)) ? [remote] : [])
    },
  },
})
const cache = new Map()
globalThis.localStorage = {
  get length() {
    return cache.size
  },
  key: (i) => [...cache.keys()][i],
  getItem: (key) => cache.get(key) ?? null,
  setItem: (key, value) => cache.set(key, value),
  removeItem: (key) => cache.delete(key),
}
globalThis.window = { setTimeout() {}, clearTimeout() {} }
const open = () => openLearner({ id: 'alice' }, db)
const prefix = storageKey + '.pending.'
const a = await open()
const b = await open()
a.set((p) => ({ ...p, saved: [101] }))
b.set((p) => ({ ...p, saved: [202] }))
assert.equal(cache.size, 2)
cache.set(prefix + 'bob', 'another account')
cache.set(prefix + 'alice.bad', '{')
cache.set(
  prefix + 'alice',
  JSON.stringify({ base: remote, profile: { ...legacy, saved: [303] }, token: 'old' }),
)
const recovered = await open()
assert.equal(recovered.recoveryWarning, true)
assert.deepEqual(new Set(recovered.state.p.saved), new Set([101, 202, 303]))
// A still-active tab changes its slot after the recovery scan.
b.set((p) => ({ ...p, saved: [202, 404] }))
assert.equal(await recovered.flush(), true)
assert.equal(cache.size, 3)
assert.equal(await b.flush(), true)
assert.deepEqual(new Set(remote.profile.saved), new Set([101, 202, 303, 404]))
assert.equal(cache.get(prefix + 'bob'), 'another account')
assert.equal(cache.get(prefix + 'alice.bad'), '{')
assert.equal(cache.size, 2)
cache.clear()

const learner = await open()
learner.set((p) => ({ ...p, latest: { 42: false }, mistakeIds: [42] }))
failure = { status: 400, code: '23514' }
const before = writes
assert.equal(await learner.flush(), false)
assert.equal(learner.state.status, 'rejected')
assert.equal(learner.rejectedSaveOnDevice, true)
await learner.sync()
const restored = await open()
await restored.sync()
assert.equal(writes, before + 1)
assert.equal(restored.state.status, 'rejected')
assert.equal(restored.rejectedSaveOnDevice, true)
assert.deepEqual(mistakes(restored.state.p), [42])
failure = undefined
await restored.retry()
assert.equal(restored.state.status, 'saved')
assert.deepEqual(mistakes(remote.profile), [42])
assert.equal(cache.size, 0)
failure = { status: 503, code: 'unavailable' }
restored.set((p) => ({ ...p, mistakeIds: [] }))
await restored.sync()
assert.equal(restored.state.status, 'offline')
failure = undefined
await restored.sync()
assert.deepEqual(mistakes(remote.profile), [])
assert.equal(cache.size, 0)
// A failed cache replacement must not leave a stale retry after a successful cloud write.
restored.set((p) => ({ ...p, name: 'First' }))
const save = localStorage.setItem
localStorage.setItem = () => {
  throw new Error('Quota exceeded')
}
restored.set((p) => ({ ...p, name: 'Second' }))
assert.equal(restored.state.status, 'storage')
failure = { status: 413, code: 'too_large' }
await restored.sync()
assert.equal(restored.rejectedSaveOnDevice, false)
assert.equal(restored.state.status, 'storage')
failure = undefined
await restored.retry()
assert.equal(remote.profile.name, 'Second')
assert.equal(cache.size, 0)
localStorage.setItem = save
remote = { revision: 20, profile: { ...base, schemaVersion: 2 } }
await assert.rejects(open(), ProfileError)
cache.set(storageKey, JSON.stringify(remote.profile))
const guest = await openLearner(undefined, null)
guest.set((p) => ({ ...p, dark: true }))
assert.equal(guest.state.status, 'storage')
assert.equal(JSON.parse(cache.get(storageKey)).schemaVersion, 2)
console.log('Passed profile validation, catalog upgrades, pending recovery and sync retry checks')
