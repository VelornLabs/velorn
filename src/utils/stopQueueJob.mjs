// Which generation jobs a person may stop one at a time, from a shot card.
//
// A job still waiting has cost nothing, so it can always be stopped. A job
// that is already being made can be stopped only when it runs on this
// computer: a paid cloud job keeps running (and is still charged) after we
// stop listening, so stopping it would only throw the paid result away.

const WAITING = new Set(['queued', 'paused'])
const WORKING = new Set(['uploading', 'configuring', 'queuing', 'running'])

export const STOPPED_JOB_STATUS = 'cancelled'
export const STOPPED_JOB_MESSAGE = 'Stopped'

function statusOf(job) {
  return String(job?.status || '').toLowerCase()
}

export function isWaitingJob(job) {
  return WAITING.has(statusOf(job))
}

export function isWorkingJob(job) {
  return WORKING.has(statusOf(job))
}

export function canStopQueueJob(job, { isCloud = false } = {}) {
  if (!job?.id) return false
  if (isWaitingJob(job)) return true
  if (isWorkingJob(job)) return !isCloud
  return false
}

// A job the person stopped is not a failure: the card should not say "failed".
export function wasStoppedByUser(job) {
  return statusOf(job) === STOPPED_JOB_STATUS && job?.error === STOPPED_JOB_MESSAGE
}
