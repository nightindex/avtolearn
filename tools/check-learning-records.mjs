import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { createClient } from '@supabase/supabase-js'
import { emptyProfile, record, mistakes, evaluatePractice } from '../src/model.ts'
import { importGuest, mergeProfiles } from '../src/merge.ts'
import { decodeProfile } from '../src/profile.ts'
import { openLearner } from '../src/learner.ts'
import { learningChanges } from '../src/learningChanges.ts'

const base = emptyProfile()
const ticket = { mode: 'tickets', ticket: 65, ids: [1, 2] }
const first = record(base, ticket, { 1: true, 2: false }, { lang: 'uz', answers: { 1: 5, 2: 9 } })
const second = record(base, ticket, { 1: false, 2: true })
second.attempts[0].at = first.attempts[0].at
assert.notEqual(first.attempts[0].id, second.attempts[0].id)
const merged = mergeProfiles(base, first, second)
assert.equal(merged.attempts.length, 2)
assert.equal(merged.completed, 2)
assert.equal(mergeProfiles(base, first, merged).completed, 2)
assert.equal(mergeProfiles(base, first, merged).attempts.length, 2)
assert.equal(importGuest(base, first, merged, 'different-browser').completed, 2)
assert.throws(() => decodeProfile({ ...first, attempts: [...first.attempts, ...first.attempts] }, base))

const legacy = JSON.parse(JSON.stringify(first))
delete legacy.schemaVersion
delete legacy.attempts[0].id
delete legacy.ticketResults[65].id
legacy.attempts.push({ ...legacy.attempts[0] })
legacy.completed = 2
legacy.mistakeIds = [2, 1, 3]
const before = decodeProfile(legacy, base)
assert.equal(before.attempts[0].id, before.ticketResults[65].id)
assert.notEqual(before.attempts[0].id, before.attempts[1].id)
assert.deepEqual(decodeProfile(legacy, base), before)

const alice = '10000000-0000-4000-8000-000000000001'
const bob = '10000000-0000-4000-8000-000000000002'
const carol = '10000000-0000-4000-8000-000000000003'
const pg = new PGlite()
const migrate = (name) => pg.exec(readFileSync('supabase/migrations/' + name + '.sql', 'utf8'))
const rows = async (sql, args = []) => (await pg.query(sql, args)).rows
const snapshot = async (id) => (await rows('select * from learner_profiles where user_id=$1', [id]))[0]
const insert = (id, profile) =>
  rows('insert into learner_profiles(user_id, profile) values ($1,$2) returning revision', [
    id,
    JSON.stringify(profile),
  ])
const update = (id, revision, profile) =>
  rows('update learner_profiles set profile=$3 where user_id=$1 and revision=$2 returning revision', [
    id,
    revision,
    JSON.stringify(profile),
  ])
const save = async (id, rev, delta) =>
  (await rows('select save_learner_changes($1,$2,$3) as revision', [id, rev, JSON.stringify(delta)]))[0]
    .revision
const owner = (id) => pg.exec(`set role authenticated; set request.jwt.claim.sub='${id}'`)
const denied = { code: '42501' }
const invalid = { code: '23514' }

try {
  await pg.exec(`
    create role authenticated; create role anon;
    create schema auth;
    create table auth.users (id uuid primary key);
    insert into auth.users values ('${alice}'), ('${bob}'), ('${carol}');
    create function auth.uid() returns uuid language sql stable as $$
      select current_setting('request.jwt.claim.sub',true)::uuid
    $$;
    grant usage on schema auth to authenticated;
  `)
  await migrate('202612250001_learner_profiles')
  await insert(alice, legacy)
  await update(alice, 1, legacy)
  await insert(bob, { latest: { 1: false }, attempts: [] })
  const original = await snapshot(alice)
  await migrate('202612290001_profile_validation')
  await migrate('202612290002_learning_records')

  const migrated = await snapshot(alice)
  assert.equal(migrated.revision, original.revision)
  assert.deepEqual(migrated.updated_at, original.updated_at)
  assert.deepEqual(decodeProfile(migrated.profile, base), before)
  assert.deepEqual(mistakes(decodeProfile((await snapshot(bob)).profile, base)), [1])
  const core = (
    await rows('select profile from avtolearn_private.learner_profiles where user_id=$1', [alice])
  )[0].profile
  assert.deepEqual(core.latest, {})
  assert.deepEqual(core.mistakeIds, [])
  assert.deepEqual(core.attempts, [])

  await pg.exec('set role anon')
  for (const table of ['exam_attempts', 'question_progress', 'learner_profiles'])
    await assert.rejects(rows('select * from ' + table), denied)
  await assert.rejects(save(alice, 2, learningChanges(before, before)), denied)
  await owner(alice)
  assert.deepEqual(await rows('select user_id from learner_profiles'), [{ user_id: alice }])
  assert.equal((await rows('select * from exam_attempts')).length, 2)
  assert.equal((await rows('select * from question_progress')).length, 3)
  for (const table of ['exam_attempts', 'question_progress', 'avtolearn_private.learner_profiles']) {
    await assert.rejects(rows('delete from ' + table), denied)
    await assert.rejects(rows('update ' + table + ' set user_id = user_id'), denied)
    await assert.rejects(rows('insert into ' + table + ' default values'), denied)
  }
  await assert.rejects(rows('update learner_profiles set revision = 1'), denied)
  await assert.rejects(rows('delete from learner_profiles'), denied)
  await assert.rejects(insert(carol, base), denied)
  await assert.rejects(save(bob, 1, learningChanges(base, first)), denied)
  await assert.rejects(
    rows("select avtolearn_private.write_records($1,'[]','{}','[]',true)", [alice]),
    denied,
  )
  assert.deepEqual(await update(bob, 1, first), [])
  await assert.rejects(update(alice, 2, { ...first, latest: { 1: 'bad' } }), invalid)

  const changed = { ...before, dark: true, mistakeIds: [] }
  const delta = learningChanges(before, changed)
  assert.equal(delta.profile.attempts, undefined)
  assert.equal(delta.profile.latest, undefined)
  assert.equal(delta.profile.mistakeIds, undefined)
  assert.equal(delta.attempts.length, 0)
  assert.deepEqual(delta.questions, {
    1: { correct: true, mistake: null },
    2: { correct: false, mistake: null },
    3: null,
  })
  assert.equal(await save(alice, 2, delta), 3)
  assert.equal(await save(alice, 2, delta), null)
  assert.deepEqual(await update(alice, 2, first), [])
  assert.deepEqual(decodeProfile((await snapshot(alice)).profile, base), changed)
  const clean = await snapshot(alice)
  const bad = learningChanges(changed, first)
  bad.questions = { 10: { correct: false, mistake: -1 } }
  await assert.rejects(save(alice, 3, bad), invalid)
  await assert.rejects(save(alice, 3, { ...delta, attempts: legacy.attempts }), invalid)
  await assert.rejects(save(alice, 3, { ...delta, profile: { ...delta.profile, goal: 0 } }), invalid)
  await assert.rejects(
    save(alice, 3, {
      ...delta,
      attempts: [{ ...second.attempts[0], extra: 'x'.repeat(2097152) }],
    }),
    invalid,
  )
  assert.deepEqual(await snapshot(alice), clean)

  // A legacy full write still advances the same revision and updates both child tables.
  assert.deepEqual(await update(alice, 3, first), [{ revision: 4 }])
  assert.deepEqual((await snapshot(alice)).profile, JSON.parse(JSON.stringify(first)))
  await owner(carol)
  assert.deepEqual(await rows('select * from exam_attempts'), [])
  assert.deepEqual(await rows('select * from question_progress'), [])
  assert.deepEqual(await insert(carol, first), [{ revision: 1 }])
  assert.deepEqual((await snapshot(carol)).profile, JSON.parse(JSON.stringify(first)))
  await assert.rejects(insert(carol, first), { code: '23505' })
  assert.equal(await save(carol, 1, learningChanges(first, merged)), 2)
  assert.equal((await snapshot(carol)).profile.attempts.length, 2)
  await owner(bob)
  const old = decodeProfile((await snapshot(bob)).profile, base)
  await save(bob, 1, learningChanges(old, { ...old, goal: 50 }, true))
  const upgraded = (await snapshot(bob)).profile
  assert.equal(upgraded.schemaVersion, 1)
  assert.deepEqual(upgraded.mistakeIds, [1])
  await owner(alice)

  // Pass real Supabase request bodies into PostgreSQL, including stale revisions.
  const requests = []
  const db = createClient('https://example.invalid', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (url, options) => {
        const { pathname, searchParams } = new URL(url)
        if (pathname.endsWith('/rpc/save_learner_changes')) {
          const { p_user_id, p_revision, p_changes } = JSON.parse(options.body)
          requests.push(p_changes)
          return Response.json(await save(p_user_id, p_revision, p_changes))
        }
        assert.equal(options.method, 'GET')
        assert.equal(searchParams.get('user_id'), 'eq.' + alice)
        const current = await snapshot(alice)
        return Response.json(
          current.revision > Number(searchParams.get('revision').slice(3)) ? [current] : [],
        )
      },
    },
  })
  const cache = new Map()
  globalThis.localStorage = {
    get length() {
      return cache.size
    },
    key: (i) => [...cache.keys()][i],
    getItem: (k) => cache.get(k) ?? null,
    setItem: (k, v) => cache.set(k, v),
    removeItem: (k) => cache.delete(k),
  }
  globalThis.window = { setTimeout() {}, clearTimeout() {} }
  const a = await openLearner({ id: alice }, db)
  const b = await openLearner({ id: alice }, db)
  a.set((p) => evaluatePractice(p, 7, false))
  b.set((p) => record(p, { mode: 'exam', ids: [8] }, { 8: true }))
  assert.equal(await a.flush(), true)
  assert.deepEqual(Object.keys(requests[0].questions), ['7'])
  assert.deepEqual(requests[0].attempts, [])
  assert.equal(await b.flush(), true)
  assert.equal(requests.length, 3)
  assert.equal(requests[1].attempts[0].id, requests[2].attempts[0].id)
  const latest = (await snapshot(alice)).profile
  assert.deepEqual(latest.latest, { 1: true, 2: false, 7: false, 8: true })
  assert.deepEqual(latest.mistakeIds, [2, 7])
  assert.equal(latest.attempts.length, 2)
  assert.equal(cache.size, 0)
  b.set((p) => ({ ...p, dark: true }))
  assert.equal(await b.flush(), true)
  assert.deepEqual(requests.at(-1).attempts, [])
  assert.deepEqual(requests.at(-1).questions, {})
  assert.deepEqual(requests.at(-1).profile, { dark: true })

  // Exercise review pruning and eviction beyond the retained history.
  b.set((p) => {
    for (let i = 0; i < 105; i++)
      p = record(p, { mode: 'exam', ids: [9] }, { 9: true }, { lang: 'uz', answers: { 9: 1 } })
    return p
  })
  assert.equal(await b.flush(), true)
  assert.equal((await rows('select id from exam_attempts')).length, 100)
  assert.equal((await rows('select id from exam_attempts where review is not null')).length, 10)
  assert.equal((await rows("select id from exam_attempts where details ? 'examIds'")).length, 90)
  assert.deepEqual((await snapshot(alice)).profile.attempts, JSON.parse(JSON.stringify(b.state.p.attempts)))
  b.set((p) => record(p, { mode: 'exam', ids: [10] }, { 10: true }, { lang: 'uz', answers: { 10: 1 } }))
  assert.equal(await b.flush(), true)
  assert.equal(requests.at(-1).attempts.length, 2)
  assert.equal(requests.at(-1).removed.length, 1)
  assert.deepEqual((await snapshot(alice)).profile.attempts, JSON.parse(JSON.stringify(b.state.p.attempts)))
  await pg.exec(`reset role; delete from auth.users where id='${alice}'`)
  for (const table of ['exam_attempts', 'question_progress', 'learner_profiles']) {
    assert.deepEqual(await rows('select * from ' + table + ' where user_id=$1', [alice]), [])
    assert.ok((await rows('select * from ' + table + ' where user_id=$1', [carol])).length)
  }
  console.log('Passed UUID, relational backfill, isolation, atomic sync, compatibility and retention checks')
} finally {
  await pg.close()
}
