import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import vm from "node:vm"
import { createFakeDom } from "./fake-dom.mjs"

let respond, confirm, submitted
let stored = {}
const requests = []
const ui = vm.createContext({
    ...createFakeDom(),
    chrome: { storage: {
        onChanged: { addListener() {} },
        local: {
            async get() { return structuredClone(stored) },
            async set(values) { Object.assign(stored, structuredClone(values)) },
            async remove(key) { delete stored[key] }
        }
    }, runtime: {
        getManifest: () => ({ version: "test" }),
        sendMessage(message) {
            requests.push(message.type)
            if (message.type === "SAVE_DRAFT") submitted = structuredClone(message.draft)
            return new Promise(resolve => { respond = resolve })
        }
    } },
    clearTimeout, setTimeout,
    showConfirm({ onAction }) { confirm = onAction },
    renderHome() {}, renderEmoteBrowser() {}
})
for (const name of ["state", "site-controls", "notices", "draft", "lifecycle"]) {
    const file = new URL(`../extension/popup/js/${name}.js`, import.meta.url)
    vm.runInContext(await readFile(file, "utf8"), ui, { filename: file.pathname })
}
const { edit, save, lookup, note } = vm.runInContext(`
    saved = fillDraft({})
    draft = cloneState(saved)
    savedSerialized = serializeComparableState(saved)
    updateSaveBar()
    const testApi = {
        edit() {
            draft.caseSensitive = !draft.caseSensitive
            updateSaveBar()
        },
        save: saveDraft,
        lookup(status) {
            channelOperationState = status
            renderChannelStatus()
            updateSaveBar()
        },
        note(message) {
            siteNote = message
            renderNotice()
        }
    }
    testApi
`, ui)

const el = id => ui.document.getElementById(id)
el("notice-banner").hidePopover = () => {}
ui.document.createTextNode = text => {
    const node = ui.document.createElement("span")
    node.textContent = text
    return node
}
function check(label, disabled) {
    assert.equal(el("save-hint").textContent, label)
    for (const id of ["save-btn", "discard-btn"]) {
        assert.equal(el(id).disabled, disabled)
        assert.ok(!el(id).hidden)
    }
}

check("Saved", true)
edit()
check("Unsaved", false)
const first = save()
check("Saving…", true)
await save()
assert.deepEqual(requests, ["SAVE_DRAFT"])
respond({ success: false, error: "Storage unavailable" })
await first
check("Unsaved", false)
assert.match(el("action-status").textContent, /Storage unavailable/)
assert.equal(el("feedback-preview").textContent, "Save failed")
assert.equal(el("feedback-preview").title, el("action-status").textContent)
el("feedback-preview").click()
assert.equal(el("status-detail-text").textContent, el("action-status").textContent)

const retry = save()
stored = submitted
respond({ success: true })
await retry
check("Saved", true)
assert.equal(el("feedback").hidden, true)

edit()
el("discard-btn").click()
const discard = confirm()
check("Discarding…", true)
respond({ success: false, error: "Discard failed" })
await discard
check("Unsaved", false)
assert.match(el("action-status").textContent, /Discard failed/)

el("discard-btn").click()
const retryDiscard = confirm()
respond({ success: true })
await retryDiscard
check("Saved", true)
assert.equal(el("feedback").hidden, true, el("action-status").textContent)
const query = "long-name".repeat(24)
const progress = `Finding "${query}" in the background...`
const failure = `Couldn't find "${query}" as a set, channel, or Twitch username.`
const preview = el("channel-preview")
lookup({ phase: "resolving", message: progress })
assert.equal(preview.textContent, "Finding…")
assert.equal(preview.title, progress)
preview.click()
assert.equal(el("status-detail-text").textContent, progress)
el("status-detail").matches = selector => selector === ":popover-open"
lookup({ phase: "error", message: failure })
assert.equal(preview.textContent, "Not found")
assert.equal(preview.title, failure)
assert.equal(el("find-hint").textContent, failure)
assert.equal(el("status-detail-text").textContent, failure)
lookup({ phase: "done", message: "Already in your draft", changed: false })
assert.notEqual(preview.textContent, "Added")
lookup(null)
note("Maintainer message")
assert.equal(el("site-notices").title, "Maintainer message")
assert.equal(el("site-notices").firstElementChild.tagName, "SVG")
assert.equal(el("notice-text").childElementCount, 1)
check("Saved", true)
note(null)
assert.equal(el("site-notices").hidden, true)

vm.runInContext("popupReady = true", ui)
const sync = vm.runInContext("syncStorageState", ui)
stored.pendingDraft = {
    ...stored,
    customSets: [{ id: "main", channelId: "camila", enabled: true }],
    channelSettings: { camila: { alwaysMain: true, knownActiveSetId: "main" } }
}
await sync()
check("Unsaved", false)
const adding = save()
stored = submitted
stored.channelSettings.camila.mainRefreshedAt = 123
stored.customSets[0].preview = [{ name: "Wave" }]
await sync()
check("Saving…", true)
respond({ success: true, emotes: [{ channelId: "camila", name: "Wave" }] })
await adding
check("Saved", true)
assert.equal(stored.pendingDraft, undefined)
assert.equal(vm.runInContext("saved.channelSettings.camila.mainRefreshedAt", ui), 123)
await sync()
check("Saved", true)

edit()
const saving = save()
stored = submitted
await sync()
edit()
respond({ success: true })
await saving
check("Unsaved", false)
assert.notEqual(stored.pendingDraft.caseSensitive, stored.caseSensitive)
console.log("verified draft actions, failures, retries, lookup details and site notes")
