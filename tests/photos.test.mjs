import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, sql } from './engine.mjs'

test('photos: members change only their own, admins any', async () => {
  const { db, as, q } = await fresh()
  await db.exec('create publication supabase_realtime'); await db.exec(sql('platform.sql')); await db.exec(sql('photos.sql'))   // a second run must be harmless
  await db.exec(`update members set mobile='+91 90000 00002' where id=1`)
  const uid = async m => { await db.exec('reset role'); return (await q('select user_id from app_users where mobile=$1', [m]))[0].user_id }
  const me = await uid('9000000002'), boss = await uid('9000000001'), mine = `photos/${me}/a.jpg`
  const put = name => q(`insert into storage.objects(bucket_id,name) values ('files',$1)`, [name])
  const set = (id, p) => q('select set_my_photo($1,$2)', [id, p])
  const photo = async id => (await q('select photo_path p from members where id=$1', [id]))[0].p

  await as('9000000002')
  await put(mine); await set(1, mine); assert.equal(await photo(1), mine)
  await assert.rejects(set(2, mine), /only your own/)
  await assert.rejects(set(1, `photos/${boss}/a.jpg`), /Could not save/)
  await assert.rejects(put(`photos/${boss}/a.jpg`), /row-level security/)
  await assert.rejects(put('bill.jpg'), /row-level security/)
  assert.equal((await q(`update members set name='X' where id=1 returning 1`)).length, 0)
  await set(1, null); assert.equal(await photo(1), null)
  await as('9000000001')
  await put('any.jpg'); await q(`update members set photo_path='any.jpg' where id=2`); assert.equal(await photo(2), 'any.jpg')
  await as('9000000002')
  assert.equal((await q(`delete from storage.objects returning name`)).map(x => x.name).join(), mine)   // the admin's file stays
  await as('9000000009')
  await assert.rejects(set(1, null), /no access/); await assert.rejects(put('photos/00000000-0000-0000-0000-00000000dead/a.jpg'), /row-level security/)
})
