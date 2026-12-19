/* global chrome */

const originInput = document.getElementById('origin')
const tokenInput = document.getElementById('token')
const saveBtn = document.getElementById('save')
const openProjectsBtn = document.getElementById('openProjects')
const openReraBtn = document.getElementById('openRera')
const statusEl = document.getElementById('status')
const lastSyncEl = document.getElementById('lastSync')

chrome.storage.local.get(['propcinityOrigin', 'ingestToken', 'lastSync'], (data) => {
  if (data.propcinityOrigin) originInput.value = data.propcinityOrigin
  if (data.ingestToken) tokenInput.value = data.ingestToken
  if (data.lastSync) {
    const label = data.lastSync.label || data.lastSync.reraId || 'Record'
    const detail = data.lastSync.detail || `${data.lastSync.changesCount ?? 0} change(s)`
    lastSyncEl.style.display = 'block'
    lastSyncEl.textContent = `Last synced: ${label} (${detail}) at ${new Date(data.lastSync.syncedAt).toLocaleString()}`
  }
})

saveBtn.addEventListener('click', () => {
  const raw = originInput.value.trim()
  let normalized = ''
  if (raw) {
    try {
      normalized = new URL(raw).origin
    } catch {
      statusEl.style.color = '#b91c1c'
      statusEl.textContent = 'Enter a valid URL like https://propcinity.in'
      return
    }
  }
  chrome.storage.local.set(
    {
      propcinityOrigin: normalized,
      ingestToken: tokenInput.value.trim(),
    },
    () => {
      statusEl.style.color = '#047857'
      statusEl.textContent = 'Settings saved.'
    },
  )
})

function openAdminPath(pathname) {
  const base = originInput.value.trim()
  if (!base) {
    statusEl.style.color = '#b91c1c'
    statusEl.textContent = 'Set your Propcinity Admin URL first.'
    return
  }
  try {
    const url = `${new URL(base).origin}${pathname}`
    chrome.tabs.create({ url })
  } catch {
    statusEl.style.color = '#b91c1c'
    statusEl.textContent = 'Invalid Propcinity Admin URL.'
  }
}

openProjectsBtn.addEventListener('click', () => openAdminPath('/admin/projects'))
openReraBtn.addEventListener('click', () => openAdminPath('/admin/rera'))
