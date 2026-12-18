import test from 'node:test'
import assert from 'node:assert/strict'
import { archiveExercise,costExercise,changeExercise } from '../lib/exercises.js'
import { checkFiles } from '../app/record-view.js'

test('changing the publication, trigger or outcome fails the normal archive check',async()=>{
  const files=await archiveExercise()
  const baseline=await checkFiles(files,'','')
  assert.equal(baseline.events,3)
  assert.equal(baseline.counts.evaluated,1)
  for(const i of [0,1,2]){
    await assert.rejects(checkFiles(changeExercise(files,i),'',''),/digest mismatch/)
    assert.deepEqual(await checkFiles(files,'',''),baseline)
  }
  assert.throws(()=>changeExercise(files,3))
})

test('each altered net result fails the normal cost check for the correct row',async()=>{
  const files=costExercise()
  const baseline=await checkFiles(files,'','')
  assert.equal(baseline.positivesBefore,2)
  assert.equal(baseline.positivesAfter,1)
  assert.equal(baseline.n,3)
  for(const i of [0,1,2]){
    await assert.rejects(checkFiles(changeExercise(files,i),'',''),new RegExp('row '+(i+1)))
    assert.deepEqual(await checkFiles(files,'',''),baseline)
  }
})
