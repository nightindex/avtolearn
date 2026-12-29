import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { activityDay, activityOf, weekEnding } from '../src/activity.ts'
import { emptyProfile, record, savePractice } from '../src/model.ts'
import { importGuest, mergeProfiles } from '../src/merge.ts'
import { decodeProfile, ProfileError } from '../src/profile.ts'
import { learningChanges } from '../src/learningChanges.ts'

const base = emptyProfile()
const start = Date.parse('2026-12-30T19:00:00Z')
assert.equal(activityDay(start - 1), '2026-12-30')
assert.equal(activityDay(start), '2026-12-31')
assert.equal(weekEnding('2027-01-05')[0], '2026-12-30')
const run = { mode: 'exam', ids: [7, 8] }
const exam = () => record(base, run, { 7: true, 8: false })
const a = exam()
const b = exam()
const joined = mergeProfiles(base, a, b)
assert.equal(Object.values(joined.activity)[0].attempts, 2)
assert.deepEqual(mergeProfiles(base, a, joined).activity, joined.activity)
assert.deepEqual(importGuest(base, a, joined, 'id').activity, joined.activity)
assert.throws(
  () => decodeProfile({ ...a, activity: { '2026-02-31': { attempts: 1, score: 1, total: 1 } } }, base),
  ProfileError,
)
const draft = {
  lang: 'uz',
  run: { mode: 'bank', fullBank: true, ids: [1, 2] },
  index: 1,
  answers: { 1: 234 },
  until: 0,
  elapsedMs: 123,
  savedAt: start,
}
const topic = { ...draft, run: { mode: 'topics', ids: [3, 4], topic: 'topic_firstAid', topicMode: 'all' } }
const mixed = { ...draft, run: { mode: 'random', ids: [5, 6] } }
const populated = {
  ...savePractice(savePractice(savePractice(base, draft), topic), mixed),
  saved: [8, 2, 1],
  savedTickets: [2, 1],
  reading: { last: 4, done: [3, 1], positions: { 1: 103.5, 2: 0 } },
  attempts: [
    { ...a.attempts[0], at: start },
    { ...b.attempts[0], at: start - 1 },
  ],
  completed: 2,
}
populated.bankDrafts.ru = { ...populated.bankDrafts.uz, lang: 'ru' }
const alice = '20000000-0000-4000-8000-000000000001'
const bob = '20000000-0000-4000-8000-000000000002'
const pg = new PGlite()
const rows = async (sql, args = []) => (await pg.query(sql, args)).rows
const read = async (id = alice) =>
  (await rows('select * from public.learner_profiles where user_id=$1', [id]))[0]
const insert = async (id, p) =>
  rows('insert into public.learner_profiles(user_id,profile) values ($1,$2) returning revision', [
    id,
    JSON.stringify(p),
  ])
const update = async (id, rev, p) =>
  rows('update public.learner_profiles set profile=$3 where user_id=$1 and revision=$2 returning revision', [
    id,
    rev,
    JSON.stringify(p),
  ])
const rpc = async (id, rev, changes) =>
  (await rows('select public.save_learner_changes($1,$2,$3) as rev', [id, rev, JSON.stringify(changes)]))[0]
    .rev
const owner = async (id) => pg.exec(`set role authenticated; set request.jwt.claim.sub = '${id}'`)
const tables = ['bookmarks', 'lesson_progress', 'practice_sessions', 'daily_activity']
const denied = { code: '42501' }
const invalid = { code: '23514' }
const json = (p) => JSON.parse(JSON.stringify(p))
try {
  await pg.exec(`
    create role authenticated; create role anon; create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${alice}'), ('${bob}');
    create function auth.uid() returns uuid language sql stable as $$
      select current_setting('request.jwt.claim.sub',true)::uuid
    $$;
    grant usage on schema auth to authenticated;
  `)
  const files = readdirSync('supabase/migrations')
    .filter((f) => f.endsWith('.sql'))
    .sort()
  const migrate = (f) => pg.exec(readFileSync('supabase/migrations/' + f, 'utf8'))
  for (const file of files.slice(0, 3)) await migrate(file)
  await owner(alice)
  await insert(alice, populated)
  const previous = await read()
  await pg.exec('reset role')
  await migrate('202612290003_study_activity.sql')
  const migrated = await read()
  assert.equal(migrated.revision, previous.revision)
  assert.deepEqual(migrated.updated_at, previous.updated_at)
  assert.deepEqual(migrated.profile, json({ ...populated, activity: activityOf(populated) }))
  const core = (await rows('select profile from avtolearn_private.learner_profiles'))[0].profile
  assert.deepEqual(core.saved, [])
  for (const field of ['savedTickets', 'bankDrafts', 'topicDrafts', 'mixedDrafts', 'reading', 'activity'])
    assert.equal(core[field], undefined)
  assert.equal((await rows('select * from public.bookmarks')).length, 5)
  assert.equal((await rows('select * from public.practice_sessions')).length, 4)
  assert.equal((await rows('select * from public.lesson_progress')).length, 4)
  assert.equal((await rows('select * from public.daily_activity')).length, 2)

  await pg.exec('set role anon')
  for (const table of [...tables, 'learner_profiles'])
    await assert.rejects(rows('select * from public.' + table), denied)
  await assert.rejects(rpc(alice, 1, learningChanges(base, a)), denied)
  await owner(bob)
  for (const table of tables) {
    assert.deepEqual(await rows('select * from public.' + table), [])
    await assert.rejects(rows('delete from public.' + table), denied)
    await assert.rejects(rows('insert into public.' + table + ' default values'), denied)
    await assert.rejects(rows('update public.' + table + ' set user_id=user_id'), denied)
  }
  await assert.rejects(rows('select * from avtolearn_private.counted_attempts'), denied)
  await assert.rejects(rows('select avtolearn_private.save_learner_changes($1,1,$2)', [alice, '{}']), denied)
  await assert.rejects(rpc(alice, 1, learningChanges(base, a)), denied)
  await assert.rejects(insert(alice, base), denied)
  assert.deepEqual(await update(alice, 1, base), [])
  assert.deepEqual(await insert(bob, populated), [{ revision: 1 }])
  assert.deepEqual((await read(bob)).profile, migrated.profile)
  await owner(alice)
  const p = decodeProfile(migrated.profile, base)
  const next = {
    ...p,
    saved: [2, 5],
    savedTickets: [],
    reading: { last: 2, done: [1], positions: { 4: 0, 2: 99.25 } },
    bankDrafts: { ru: p.bankDrafts.ru },
    topicDrafts: [],
    mixedDrafts: {},
  }
  const patch = learningChanges(p, next)
  assert.equal(await rpc(alice, 1, patch), 2)
  assert.equal(await rpc(alice, 1, patch), null)
  assert.deepEqual((await read()).profile, json(next))
  const clean = await read()
  for (const change of [
    { saved: ['7'] },
    { saved: null },
    { reading: { done: [2], positions: { 2: 'x' } } },
    { bankDrafts: { uz: { ...draft, index: 2 } } },
    { mixedDrafts: { wrong: mixed } },
    { activity: { '2026-01-02': { attempts: 1, total: 0, score: 1 } } },
    { bankDrafts: { uz: { ...draft, extra: 'x'.repeat(2097152) } } },
  ]) {
    await assert.rejects(
      rpc(alice, 2, { ...patch, profile: { dark: true, saved: [3], ...change }, attempts: a.attempts }),
      invalid,
    )
    assert.deepEqual(await read(), clean)
  }
  // Full writes replace the rolling window, so the same UUIDs must count only once.
  assert.deepEqual(await update(alice, 2, populated), [{ revision: 3 }])
  assert.deepEqual((await read()).profile, migrated.profile)
  assert.deepEqual(await update(alice, 3, base), [{ revision: 4 }])
  assert.deepEqual((await read()).profile.activity, migrated.profile.activity)
  assert.deepEqual(await update(alice, 4, populated), [{ revision: 5 }])
  assert.deepEqual((await read()).profile, migrated.profile)
  let full = p
  for (let i = 0; i < 105; i++) full = record(full, run, { 7: true, 8: true })
  assert.equal(await rpc(alice, 5, learningChanges(p, full)), 6)
  assert.equal(Object.keys(learningChanges(p, full).activity).length, 1)
  assert.equal(learningChanges(p, full).profile.activity, undefined)
  const finished = (await read()).profile
  const recovered = mergeProfiles(p, full, finished)
  assert.deepEqual(recovered.activity, finished.activity)
  assert.equal(recovered.completed, 107)
  const concurrent = mergeProfiles(p, full, record(p, run, { 7: false }))
  assert.equal(concurrent.completed, 108)
  assert.equal(
    Object.values(concurrent.activity).reduce((sum, d) => sum + d.attempts, 0),
    108,
  )
  assert.equal(finished.attempts.length, 100)
  assert.equal(
    Object.values(finished.activity).reduce((sum, d) => sum + d.attempts, 0),
    107,
  )
  assert.deepEqual(finished.activity, full.activity)
  assert.equal(await rpc(alice, 6, learningChanges(full, { ...full, dark: true })), 7)
  assert.deepEqual((await read()).profile.activity, full.activity)
  await pg.exec(`reset role; delete from auth.users where id='${alice}'`)
  for (const table of [...tables, 'avtolearn_private.counted_attempts']) {
    assert.deepEqual(await rows('select * from ' + table + ' where user_id=$1', [alice]), [])
    assert.ok((await rows('select * from ' + table + ' where user_id=$1', [bob])).length)
  }
  console.log('Passed study collection backfill, atomic saves, RLS, daily activity and retention checks')
} finally {
  await pg.close()
}
