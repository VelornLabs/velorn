import test from 'node:test'
import assert from 'node:assert/strict'
import { canStopQueueJob, wasStoppedByUser, STOPPED_JOB_STATUS, STOPPED_JOB_MESSAGE } from '../src/utils/stopQueueJob.mjs'

test('a waiting job can always be stopped, local or cloud', () => {
  for (const status of ['queued', 'paused']) {
    assert.equal(canStopQueueJob({ id: 'a', status }), true)
    assert.equal(canStopQueueJob({ id: 'a', status }, { isCloud: true }), true)
  }
})

test('a job being made here can be stopped, a paid cloud one cannot', () => {
  for (const status of ['uploading', 'configuring', 'queuing', 'running']) {
    assert.equal(canStopQueueJob({ id: 'a', status }), true)
    assert.equal(canStopQueueJob({ id: 'a', status }, { isCloud: true }), false)
  }
})

test('a job that is saving or finished cannot be stopped', () => {
  for (const status of ['saving', 'done', 'error', 'cancelled', '']) {
    assert.equal(canStopQueueJob({ id: 'a', status }), false)
  }
  assert.equal(canStopQueueJob(null), false)
  assert.equal(canStopQueueJob({ status: 'queued' }), false)
})

test('only a job the person stopped counts as stopped', () => {
  assert.equal(wasStoppedByUser({ status: STOPPED_JOB_STATUS, error: STOPPED_JOB_MESSAGE }), true)
  assert.equal(wasStoppedByUser({ status: 'cancelled', error: 'Something else' }), false)
  assert.equal(wasStoppedByUser({ status: 'error', error: STOPPED_JOB_MESSAGE }), false)
})
