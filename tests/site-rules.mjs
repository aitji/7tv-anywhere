import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import path from "node:path"
import vm from "node:vm"
import { fileURLToPath } from "node:url"
import { backgroundModules } from "../scripts/extension-layout.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const event = { addListener() { } }
const storageListener = []
const storageEvent = { addListener(listener) { storageListener.push(listener) } }
const storageData = {}
const actionState = { text: "", color: "", title: "" }
const browser = {
    runtime: {
        onInstalled: event,
        onStartup: event,
        onMessage: event,
        getManifest: () => ({ version: "test" }),
        getURL: value => `moz-extension://test/${value}`
    },
    storage: {
        onChanged: storageEvent,
        local: {
            async get() { return storageData },
            async set(value) {
                const changes = {}
                for (const [key, newValue] of Object.entries(value)) {
                    changes[key] = { oldValue: storageData[key], newValue }
                    storageData[key] = newValue
                }
                for (const listener of storageListener) listener(changes, "local")
            },
            async remove(keys) {
                const changes = {}
                for (const key of Array.isArray(keys) ? keys : [keys]) {
                    if (!(key in storageData)) continue
                    changes[key] = { oldValue: storageData[key], newValue: undefined }
                    delete storageData[key]
                }
                for (const listener of storageListener) listener(changes, "local")
            }
        }
    },
    alarms: {
        onAlarm: event,
        create() { },
        clear() { }
    },
    action: {
        async setBadgeText({ text }) { actionState.text = text },
        async setBadgeBackgroundColor({ color }) { actionState.color = color },
        async setTitle({ title }) { actionState.title = title }
    },
    tabs: {
        async query() { return [] },
        async sendMessage() { }
    }
}

const context = vm.createContext({
    browser,
    URL,
    AbortController,
    fetch,
    setTimeout,
    clearTimeout,
    console
})
for (const file of backgroundModules) {
    const source = await readFile(path.join(root, "extension", file), "utf8")
    vm.runInContext(source, context, { filename: file })
}
vm.runInContext(
    `globalThis.__siteRuleTest = {
        siteVerdict, clsComment, errorText,
        initialize, forceReinitialize, reStaleOp, syncBadge, startBadgeWork,
        getDraft, saveDraft, discardDraft, addChannel,
        getEmote, reloadEmote, refreshMain, getSugg, caseFit, resChannel,
        channelRes, activeId, getSet, getUser, getTwitch,
        cleanExcludedEmote, makeExclusionMatcher, isEmoteExcluded, isZeroWidthEmote, getCfg
    };`,
    context
)

const {
    siteVerdict,
    clsComment,
    errorText,
    ...internal
} = context.__siteRuleTest
for (const [name, value] of Object.entries(internal))
    assert.equal(typeof value, "function", `${name} must be available across background modules`)
assert.equal(errorText(new Error("No connection.")), "No connection...")
assert.equal(errorText(null), "Something went wrong...")

storageData.maintainerGuidance = false
const localCfg = await context.__siteRuleTest.getCfg(true)
assert.equal(localCfg.siteRules.length, 0)
assert.ok(localCfg.commonChannel.vedal987)
storageData.maintainerGuidance = true

const cleanRules = context.__siteRuleTest.cleanExcludedEmote([
    " This ",
    { name: "This", channelId: "vedal" },
    { name: "This", channelId: "vedal" },
    { name: "This", channelId: "camila" },
    { name: "", channelId: "ignored" },
    null
])
assert.deepEqual(JSON.parse(JSON.stringify(cleanRules)), [
    "This",
    { name: "This", channelId: "vedal" },
    { name: "This", channelId: "camila" }
])
const sourceMatcher = context.__siteRuleTest.makeExclusionMatcher([
    { name: "This", channelId: "camila" }
], false)
assert.equal(sourceMatcher({ name: "THIS", channelId: "camila" }), true)
assert.equal(sourceMatcher({ name: "This", channelId: "vedal" }), false)
const globalMatcher = context.__siteRuleTest.makeExclusionMatcher(["this"], false)
assert.equal(globalMatcher({ name: "This", channelId: "camila" }), true)
assert.equal(globalMatcher({ name: "THIS", channelId: "vedal" }), true)
assert.equal(context.__siteRuleTest.isZeroWidthEmote({ data: { flags: 256 } }), true)
assert.equal(context.__siteRuleTest.isZeroWidthEmote({ data: { flags: 0 } }), false)
assert.equal(context.__siteRuleTest.isZeroWidthEmote({ data: { flags: 257 } }), true)

storageData.pendingDraft = { customSets: [], channelSettings: {} }
await context.__siteRuleTest.syncBadge()
assert.equal(actionState.text, "")

storageData.pendingDraft = {
    customSets: [{ id: "set", channelId: "channel", enabled: true }],
    channelSettings: {}
}
await context.__siteRuleTest.syncBadge()
assert.equal(actionState.text, "?")
assert.match(actionState.title, /Unsaved changes/)

storageData.channelOperation = { phase: "resolving" }
await context.__siteRuleTest.syncBadge()
assert.equal(actionState.text, "…")
assert.match(actionState.title, /Fetching data/)

storageData.channelOperation = { phase: "error" }
await context.__siteRuleTest.syncBadge()
assert.equal(actionState.text, "!")
assert.match(actionState.title, /needs attention/)

storageData.channelOperation.acknowledged = true
await context.__siteRuleTest.syncBadge()
assert.notEqual(actionState.text, "!")

storageData.channelOperation = null
const finishSave = context.__siteRuleTest.startBadgeWork("save")
await context.__siteRuleTest.syncBadge()
assert.equal(actionState.text, "…")
assert.match(actionState.title, /Saving changes/)
finishSave()

Object.assign(storageData, {
    emoteSet: [
        { name: "Clap", id: "title", url: "https://example.com/title.webp", priority: 1 },
        { name: "cLAP", id: "mixed", url: "https://example.com/mixed.webp", priority: 5 },
        { name: "CLAP", id: "upper", url: "https://example.com/upper.webp", priority: 9 },
        { name: "LETSGO", id: "go", url: "https://example.com/go.webp", priority: 1 },
        { name: "ShouldICelebrate", id: "hype", setId: "twitch:hype-train", url: "moz-extension://test/emotes/ShouldICelebrate/2.gif", priority: 0 }
    ],
    getEmoteAt: Date.now(),
    emoteSetSize: 2,
    emoteSize: 2,
    emoteSetPartial: false,
    emoteSetKey: JSON.stringify([8, "global", "twitch"]),
    customSets: [],
    excludedEmote: [],
    caseSensitive: false,
    matchPriority: "channel"
})
assert.equal((await context.__siteRuleTest.getSugg("letsgo"))[0]?.name, "LETSGO")
assert.equal((await context.__siteRuleTest.getSugg("ShouldICelebra")).length, 0)
const clap = await context.__siteRuleTest.getSugg("clap")
assert.deepEqual(
    Array.from(clap.slice(0, 3), item => item.name),
    ["CLAP", "cLAP", "Clap"]
)
await browser.storage.local.set({ matchPriority: "case" })
const caseFirstClap = await context.__siteRuleTest.getSugg("clap")
assert.deepEqual(
    Array.from(caseFirstClap.slice(0, 3), item => item.name),
    ["Clap", "cLAP", "CLAP"]
)
await browser.storage.local.set({
    emoteSet: [...storageData.emoteSet, {
        name: "cLap",
        id: "tie",
        url: "https://example.com/tie.webp",
        priority: 10
    }]
})
assert.equal((await context.__siteRuleTest.getSugg("clap"))[0]?.name, "cLap")
await browser.storage.local.set({ excludedEmote: ["clap"] })
assert.equal((await context.__siteRuleTest.getSugg("CLAP")).length, 0)
await browser.storage.local.set({ excludedEmote: [], caseSensitive: true })
assert.equal((await context.__siteRuleTest.getSugg("letsgo")).length, 0)
assert.equal((await context.__siteRuleTest.getSugg("LETSGO"))[0]?.name, "LETSGO")
await browser.storage.local.set({
    emoteSet: [
        { name: "This", id: "one", url: "https://example.com/one.webp", channelId: "one", channelName: "vedal987", priority: 1 },
        { name: "This", id: "two", url: "https://example.com/two.webp", channelId: "two", channelName: "camila", priority: 5 }
    ],
    excludedEmote: [{ name: "This", channelId: "two" }],
    caseSensitive: false,
    matchPriority: "channel"
})
assert.equal((await context.__siteRuleTest.getSugg("This"))[0]?.channelId, "one")
await browser.storage.local.set({ excludedEmote: ["this"] })
assert.equal((await context.__siteRuleTest.getSugg("This")).length, 0)
const rawConfig = await readFile(path.join(root, "sites.jsonc"), "utf8")
const { siteRules } = JSON.parse(clsComment(rawConfig))
const verdict = (url, rules = siteRules) => siteVerdict(url, rules)

assert.equal(verdict("https://youtube.com").flag, "support")
assert.equal(verdict("https://youtube.com/").flag, "support")
assert.equal(verdict("https://www.youtube.com/watch?v=abc").flag, "support")
assert.equal(verdict("https://evilyoutube.com/").flag, null)

assert.equal(verdict("https://discord.com/channels/1").flag, "not_support")
assert.equal(verdict("https://sub.discord.com/channels/1").flag, null)

assert.match(
    verdict("https://vedal.ai/pendsmthngonmydsk/").note,
    /without her permission/
)
assert.equal(verdict("https://vedal.ai/another-page").note, ":vedal: :vedal: :vedal:")
assert.equal(verdict("https://neurosama.com").note, ":Wokege: lavalamp warning")
assert.equal(verdict("https://neurosama.com/").note, ":Wokege: lavalamp warning")

assert.equal(
    verdict("https://anything.example/path", [{
        flag: "support",
        host: "",
        note: "global"
    }]).note,
    "global"
)

assert.equal(
    verdict("https://legacy.example/", [{
        flag: "support",
        pattern: "https://legacy.example",
        note: "legacy"
    }]).note,
    "legacy"
)

console.log(`verified ${siteRules.length} compatibility rules and matcher behavior`)

const channel = {
    id: "camila", username: "camila", emote_sets: [{ id: "main" }],
    connections: [{ platform: "TWITCH", id: "123", emote_set_id: "main" }]
}
let startRefresh, finishRefresh
const started = new Promise(resolve => { startRefresh = resolve })
const paused = new Promise(resolve => { finishRefresh = resolve })
context.fetch = async url => {
    if (url.endsWith("/emote-sets/global")) {
        startRefresh()
        await paused
    }
    const data = url.endsWith("/users/twitch/123") ? { user: channel, emote_set_id: "main" }
        : url.endsWith("/users/camila") ? channel
        : url.endsWith("/emote-sets/main") ? {
            id: "main", name: "Main", emotes: [
                { id: "wave", name: "CamilaWave", data: { host: { url: "//cdn/wave" } } }
            ]
        } : []
    return { ok: true, json: async () => data }
}
await browser.storage.local.remove(["pendingDraft", "channelOperation"])
await browser.storage.local.set({ customSets: [], channelSettings: {}, isInitDone: true })
assert.equal((await internal.addChannel("123")).changed, true)
const duplicate = await internal.addChannel("123")
assert.equal(duplicate.changed, false)
assert.match(duplicate.message, /in your draft/)
assert.equal(storageData.pendingDraft.customSets.length, 1)
const previous = internal.reloadEmote()
await started
const saving = internal.saveDraft(await internal.getDraft())
await new Promise(resolve => setImmediate(resolve))
finishRefresh()
await previous
const result = await saving
assert.equal(result.success, true)
assert.equal(storageData.pendingDraft, undefined)
assert.equal(storageData.channelOperation, undefined)
assert.ok(storageData.channelSettings.camila.mainRefreshedAt)
assert.ok(result.emotes.some(item => item.name === "CamilaWave"))
assert.equal((await internal.getSugg("CamilaWave"))[0]?.channelId, "camila")
assert.match((await internal.addChannel("123")).message, /already saved/)
assert.equal(storageData.pendingDraft, undefined)
console.log("verified one save loads the new channel even during an earlier emote refresh")

storageData.maintainerGuidance = false
let mainAvailable = false
context.fetch = async url => {
    const id = url.split("/").at(-1)
    if (id === "shared" && !mainAvailable) return { ok: false }
    const data = url.endsWith("/users/twitch/85498365")
        ? { user: { id: "vedal", username: "vedal987", emote_sets: [{ id: "owned" }] }, emote_set_id: "shared" }
        : url.includes("/emote-sets/") ? {
            id, name: id, emotes: [{ id, name: id, data: { host: { url: "//cdn/" + id } } }]
        } : []
    return { ok: true, json: async () => data }
}
await assert.rejects(internal.forceReinitialize(), /main 7TV set/)
assert.equal(storageData.customSets[0].channelId, "camila")
mainAvailable = true
await internal.forceReinitialize()
await internal.reloadEmote()
assert.equal(storageData.channelSettings.vedal.alwaysMain, true)
assert.equal(storageData.channelSettings.vedal.knownActiveSetId, "shared")
assert.deepEqual(Array.from(storageData.customSets, set => [set.id, set.enabled]), [["owned", false], ["shared", true]])
assert.ok(storageData.emoteSet.some(emote => emote.setId === "shared"))
console.log("verified reset follows the equipped 7TV set and preserves existing channels on lookup failure")
