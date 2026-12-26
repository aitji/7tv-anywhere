import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import path from "node:path"
import vm from "node:vm"
import { fileURLToPath } from "node:url"
import { createFakeDom } from "./fake-dom.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const read = file => readFile(path.join(root, file), "utf8")
const plain = value => JSON.parse(JSON.stringify(value))

async function createBrowserHarness() {
    const dom = createFakeDom()
    const sentMessages = []
    const virtualCalls = { mounts: [], refreshes: [] }
    const uiCalls = { notice: 0, save: 0, home: 0, manage: 0, render: 0 }
    let messageHandler = async () => ({})
    let confirmation = null

    const context = vm.createContext({
        ...dom,
        chrome: {
            runtime: {
                getURL: file => `moz-extension://test/${file}`,
                async sendMessage(message) {
                    sentMessages.push(message)
                    return messageHandler(message)
                }
            }
        },
        console,
        URL,
        structuredClone,
        cloneState: value => JSON.parse(JSON.stringify(value)),
        setTimeout,
        clearTimeout,
        browserVirtualList: {
            mount(items, render, estimate, options) {
                virtualCalls.mounts.push({ items, render, estimate, options })
            },
            refresh(keys) {
                virtualCalls.refreshes.push(keys)
            }
        },
        renderNotice() { uiCalls.notice++ },
        updateSaveBar() { uiCalls.save++ },
        renderHome() { uiCalls.home++ },
        renderManageView() { uiCalls.manage++ },
        renderEmoteBrowser() { uiCalls.render++ },
        showConfirm(value) { confirmation = value }
    })

    for (const file of [
        "extension/popup/js/state.js",
        "extension/popup/js/emote-browser-data.js",
        "extension/popup/js/emote-browser-channels.js",
        "extension/popup/js/emote-browser-emotes.js",
        "extension/popup/js/emote-browser-set-dialog.js"
    ]) vm.runInContext(await read(file), context, { filename: file })

    vm.runInContext(`
        globalThis.__browserTest = {
            browserSets,
            browserChannels,
            renderChannelBrowser,
            makeEmoteGroup,
            syncEmoteGroupState,
            renderLoadedEmotes,
            browserEmoteSearchScore,
            loadBrowserSetPreview,
            openBrowserSetSelection,
            applyBrowserSetSelection,
            updateBrowserSetSelectionWarning,
            requestEnableBrowserSet,
            selectedBrowserSet,
            setDraft(value) {
                draft = fillDraft(value)
                syncDraftGlobals()
            },
            getDraft() { return draft },
            setLoaded(value) { setPopupEmote(value) },
            setFilters(channelId, setId, blockedOnly = false) {
                browserChannelFilter.value = channelId
                browserSetFilter.value = setId
                browserBlockedOnlyInput.checked = blockedOnly
            },
            setSearch(value) { browserSearchInput.value = value },
            getPreview(channelId, setId) {
                return browserPreviewBySet.get(previewCacheKey(channelId, setId)) || null
            },
            getPreviewError(channelId, setId) {
                return browserPreviewError.get(previewCacheKey(channelId, setId)) || null
            },
            getPreviewUi() {
                return {
                    hidden: browserSetPreviewEl.hidden,
                    copyHidden: browserSetPreviewCopyEl.hidden,
                    title: browserSetPreviewTitleEl.textContent,
                    copy: browserSetPreviewCopyEl.textContent,
                    action: browserSetPreviewActionBtn.textContent
                }
            },
            getOverlay() {
                return {
                    hidden: browserSetOverlay.hidden,
                    warning: browserSetOverlayWarningEl.textContent,
                    inputs: [...browserSetOverlayListEl.querySelectorAll('input[type="checkbox"]')],
                    labels: [...browserSetOverlayListEl.children]
                }
            }
        }
    `, context)

    return {
        ...dom,
        api: context.__browserTest,
        sentMessages,
        virtualCalls,
        uiCalls,
        setMessageHandler(handler) { messageHandler = handler },
        getConfirmation() { return confirmation }
    }
}

const harness = await createBrowserHarness()
const { api } = harness

const sets = [
    { id: "halloween", setName: "Vedal Halloween", count: 966, channelId: "vedal", channelName: "vedal987", enabled: false },
    { id: "main", setName: "Main Set", count: 964, channelId: "vedal", channelName: "vedal987", enabled: true },
    { id: "christmas", setName: "Christmas set", count: 983, channelId: "vedal", channelName: "vedal987", enabled: false },
    { id: "no-emotes", setName: "No Emotes", count: 1, channelId: "vedal", channelName: "vedal987", enabled: false },
    { id: "looking", setName: "What u looking at?", count: 885, channelId: "vedal", channelName: "vedal987", enabled: false }
]
const loaded = [
    { name: "This", id: "vedal-this", url: "vedal.webp", channelId: "vedal", channelName: "vedal987", setId: "main", setName: "Main Set", priority: 4 },
    { name: "This", id: "camila-this", url: "camila.webp", channelId: "camila", channelName: "camila", setId: "camila-main", setName: "Main Set", priority: 2 },
    { name: "OnlyVedal", id: "only", url: "only.webp", channelId: "vedal", channelName: "vedal987", setId: "main", setName: "Main Set", priority: 3 }
]

api.setDraft({
    customSets: sets,
    channelSettings: { vedal: { alwaysMain: true, knownActiveSetId: "main" } },
    excludedEmote: ["This"],
    emoteSize: 2,
    caseSensitive: false,
    matchPriority: "channel",
    renderMode: "balanced"
})
api.setLoaded(loaded)

const orderedSets = plain(api.browserSets("vedal"))
assert.deepEqual(Array.from(orderedSets, set => set.setId), ["halloween", "main", "christmas", "no-emotes", "looking"])
assert.equal(orderedSets.find(set => set.setId === "main").loadedCount, 2)
assert.equal(orderedSets.find(set => set.setId === "christmas").loadedCount, 0)

const channels = plain(api.browserChannels())
assert.deepEqual(Array.from(channels, channel => channel.channelId), ["vedal", "camila"])
assert.equal(channels[0].emotes.length, 2)
assert.equal(channels[0].sets.length, 5)

api.setSearch("no-such-channel")
api.renderChannelBrowser()
assert.equal(harness.document.getElementById("browser-empty").hidden, false)
assert.equal(harness.document.getElementById("browser-summary").textContent, "0 channels")
api.setSearch("")
api.renderChannelBrowser()
assert.equal(harness.document.getElementById("browser-empty").hidden, true)

api.setFilters("vedal", "main")
api.renderLoadedEmotes()
assert.deepEqual(plain(api.getPreviewUi()), {
    hidden: true,
    copyHidden: true,
    title: "",
    copy: "",
    action: ""
})

const singleCard = api.makeEmoteGroup([loaded[2]])
assert.equal(singleCard.tagName, "ARTICLE")
assert.equal(singleCard.querySelectorAll(".emote-source-thumb").length, 1)
assert.equal(singleCard.querySelectorAll(".emote-source-provider").length, 1)
assert.equal(singleCard.querySelectorAll(".emote-source-list").length, 0)
assert.equal(singleCard.querySelector("[data-source-status]").textContent, "Active")
assert.equal(singleCard.querySelector(".emote-source-thumb").title, "OnlyVedal (vedal987)")
assert.equal(singleCard.querySelector(".emote-source-provider").title, "7TV")
assert.equal(singleCard.querySelectorAll(".emote-source-provider svg").length, 1)
const thumb = singleCard.querySelector(".emote-source-thumb")
assert.equal(thumb.classList.contains("is-loading"), true)
thumb.dispatchEvent({ type: "load" })
assert.equal(thumb.classList.contains("is-loading"), false)
const failedThumb = api.makeEmoteGroup([loaded[2]]).querySelector(".emote-source-thumb")
failedThumb.dispatchEvent({ type: "error" })
assert.equal(failedThumb.classList.contains("is-loading"), false)
assert.equal(failedThumb.classList.contains("is-unavailable"), true)
assert.equal(failedThumb.src, "moz-extension://test/icons/icon-32.png")

const twitchCard = api.makeEmoteGroup([{ ...loaded[2], provider: "twitch", setName: "Twitch" }])
assert.equal(twitchCard.querySelector(".emote-source-provider").title, "Twitch")
assert.equal(twitchCard.querySelectorAll(".emote-source-provider.twitch").length, 1)
const overlayCard = api.makeEmoteGroup([{ ...loaded[2], zeroWidth: true }])
assert.equal(overlayCard.querySelector(".emote-source-provider").title, "7TV")
assert.equal(overlayCard.querySelector(".emote-source-overlay").title, "Overlaying")

assert.ok(api.browserEmoteSearchScore({ name: "Alert", channelName: "other" }, "a")
    < api.browserEmoteSearchScore({ name: "WideAlert", channelName: "other" }, "a"))
assert.equal(api.browserEmoteSearchScore({ name: ":0", channelName: "vedal987" }, "a"), Infinity)
api.setFilters("all", "all")
api.setSearch("a")
api.renderLoadedEmotes()
assert.deepEqual(
    Array.from(harness.virtualCalls.mounts.at(-1).items, ([name]) => name),
    ["onlyvedal"]
)
api.setSearch("")

const duplicateCard = api.makeEmoteGroup(loaded.slice(0, 2))
assert.equal(duplicateCard.querySelectorAll(".emote-source-thumb").length, 2)
assert.equal(duplicateCard.querySelectorAll(".emote-source-provider").length, 2)
assert.equal(duplicateCard.querySelectorAll(".emote-source-overlay").length, 0)
assert.equal(duplicateCard.querySelectorAll(".emote-source-row").length, 2)
assert.equal(duplicateCard.querySelector("[data-group-action]").textContent, "Restore all")

const vedalRow = duplicateCard.querySelectorAll(".emote-source-row")
    .find(row => row._emote.channelId === "vedal")
const vedalAction = vedalRow.querySelector("[data-source-action]")
assert.equal(vedalAction.textContent, "Restore")
vedalAction.click()
assert.deepEqual(plain(api.getDraft().excludedEmote), [{ name: "This", channelId: "camila" }])
assert.deepEqual(harness.virtualCalls.refreshes.at(-1), "this")
api.syncEmoteGroupState(duplicateCard, loaded.slice(0, 2))
assert.equal(vedalRow.querySelector("[data-source-status]").textContent, "Active")
assert.equal(vedalAction.textContent, "Block")

vedalAction.click()
api.syncEmoteGroupState(duplicateCard, loaded.slice(0, 2))
assert.deepEqual(
    Array.from(plain(api.getDraft().excludedEmote), rule => rule.channelId).sort(),
    ["camila", "vedal"]
)
assert.equal(vedalRow.querySelector("[data-source-status]").textContent, "Blocked")
assert.equal(vedalAction.textContent, "Restore")
assert.ok(harness.uiCalls.notice >= 2)
assert.ok(harness.uiCalls.save >= 2)

api.setFilters("vedal", "christmas")
api.requestEnableBrowserSet()
const confirmation = harness.getConfirmation()
assert.equal(confirmation.title, "Stop following the main set?")
assert.equal(confirmation.actionLabel, "Choose sets")
assert.match(confirmation.body, /Christmas set/)
confirmation.onAction()
let overlay = api.getOverlay()
assert.equal(overlay.hidden, false)
assert.deepEqual(Array.from(overlay.inputs, input => input.value), ["halloween", "main", "christmas", "no-emotes", "looking"])
assert.equal(overlay.labels[2].classList.contains("is-focused"), true)
assert.equal(overlay.inputs.find(input => input.value === "christmas").checked, true)
assert.match(overlay.warning, /Duplicate names use the higher set/)
assert.match(overlay.labels[1].textContent, /Main set/)

for (const input of overlay.inputs) input.checked = input.value === "christmas"
api.updateBrowserSetSelectionWarning()
assert.equal(api.getOverlay().warning, "")
api.applyBrowserSetSelection()
const appliedDraft = plain(api.getDraft())
assert.deepEqual(
    Array.from(appliedDraft.customSets.filter(set => set.enabled), set => set.id),
    ["christmas"]
)
assert.equal(appliedDraft.channelSettings.vedal.alwaysMain, false)
assert.equal(api.getOverlay().hidden, true)
assert.equal(harness.uiCalls.home, 1)
assert.equal(harness.uiCalls.save >= 3, true)

api.setFilters("vedal", "christmas")
harness.setMessageHandler(async message => {
    assert.deepEqual(plain(message), { type: "GET_SET_EMOTES", setId: "christmas" })
    return {
        setName: "Christmas set",
        emotes: [{ name: "Snow", id: "snow", url: "snow.webp" }]
    }
})
const loadingPreview = api.loadBrowserSetPreview(api.selectedBrowserSet())
const browserList = harness.document.getElementById("browser-list")
assert.equal(browserList.getAttribute("aria-busy"), "true")
assert.equal(harness.document.getElementById("browser-empty").hidden, true)
await loadingPreview
assert.equal(browserList.getAttribute("aria-busy"), "false")
api.renderLoadedEmotes()
assert.deepEqual(plain(harness.sentMessages.at(-1)), { type: "GET_SET_EMOTES", setId: "christmas" })
assert.equal(api.getPreviewUi().hidden, false)
assert.equal(api.getPreviewUi().copyHidden, false)
assert.equal(api.getPreviewUi().title, "Christmas set")
assert.equal(api.getPreviewUi().copy, "Save to apply")
api.getDraft().customSets.find(set => set.id === "christmas").enabled = false
api.renderLoadedEmotes()
assert.equal(api.getPreviewUi().copy, "Read-only preview")
assert.equal(api.getPreviewUi().action, "Enable set")
const preview = plain(api.getPreview("vedal", "christmas"))
assert.equal(preview.length, 1)
assert.deepEqual(preview[0], {
    name: "Snow",
    id: "snow",
    url: "snow.webp",
    channelId: "vedal",
    channelName: "vedal987",
    setId: "christmas",
    setName: "Christmas set",
    previewOnly: true,
    priority: 0
})

harness.setMessageHandler(async () => ({ error: "7TV unavailable" }))
api.setFilters("vedal", "no-emotes")
await api.loadBrowserSetPreview(api.selectedBrowserSet())
assert.match(api.getPreviewError("vedal", "no-emotes"), /7TV unavailable/)

async function testSetLoadPriority() {
    const stored = {
        customSets: [
            { id: "first", setName: "First", channelId: "vedal", channelName: "vedal987", enabled: true },
            { id: "second", setName: "Second", channelId: "vedal", channelName: "vedal987", enabled: true },
            { id: "other", setName: "Other", channelId: "camila", channelName: "camila", enabled: true }
        ],
        channelSettings: {
            vedal: { twitchId: "85498365" },
            camila: { twitchEmote: false }
        },
        emoteSize: 2
    }
    const setData = {
        global: [{ id: "global-neuro", name: "NeuroJAM", data: { host: { url: "//cdn/global" } } }],
        first: [
            { id: "first-copy", name: "Same", data: { flags: 256, host: { url: "//cdn/first" } } },
            { id: "first-should", name: "ShouldICelebrate", data: { host: { url: "//cdn/first" } } }
        ],
        second: [{ id: "second-copy", name: "Same", data: { host: { url: "//cdn/second" } } }],
        other: [{ id: "other-copy", name: "Same", data: { host: { url: "//cdn/other" } } }]
    }
    const fetched = []
    const changeListeners = []
    const context = vm.createContext({
        console,
        setTimeout,
        clearTimeout,
        CACHE_TTL_MS: 60_000,
        PARTIAL_RETRY_MS: 5_000,
        EMOTE_CACHE_VERSION: 1,
        EMOTE_FETCH_CONCURRENCY: 4,
        PARTIAL_RETRY_ALARM: "retry",
        SEVEN_TV_API: "https://7tv.test/v3",
        TWITCH_EMOTE_API: "https://emotes.test/v1",
        clamp: value => Number(value) || 2,
        errorText: value => String(value),
        refreshMain: async sets => sets,
        setEmoteLoadStatus: async () => { },
        fetchWithTimeout: async url => {
            fetched.push(url)
            if (url.includes("/channel/")) return {
                ok: true,
                async json() {
                    return [{
                        provider: 0,
                        code: "vedalCheer",
                        urls: [
                            { size: "1x", url: "https://static-cdn.jtvnw.net/emoticons/v2/123/default/light/1.0" },
                            { size: "2x", url: "https://static-cdn.jtvnw.net/emoticons/v2/123/default/light/2.0" }
                        ]
                    }]
                }
            }
            const id = url.split("/").at(-1)
            return {
                ok: true,
                async json() { return { id, name: id, emotes: setData[id] || [] } }
            }
        },
        ext: {
            runtime: { getURL: value => `moz-extension://test/${value}` },
            storage: {
                local: {
                    async get() { return stored },
                    async set(value) { Object.assign(stored, value) }
                },
                onChanged: { addListener(listener) { changeListeners.push(listener) } }
            },
            alarms: { create() { }, clear() { } },
            tabs: { async query() { return [] }, async sendMessage() { } }
        }
    })
    vm.runInContext(await read("extension/background/30-emotes.js"), context, {
        filename: "extension/background/30-emotes.js"
    })
    vm.runInContext("globalThis.__loadEmote = loadEmote", context)

    const result = plain(await context.__loadEmote())
    const vedal = result.emotes.find(emote => emote.channelId === "vedal" && emote.name === "Same")
    const camila = result.emotes.find(emote => emote.channelId === "camila" && emote.name === "Same")
    assert.equal(vedal.id, "first-copy")
    assert.equal(vedal.setId, "first")
    assert.equal(vedal.priority, 1)
    assert.equal(vedal.provider, "7tv")
    assert.equal(vedal.zeroWidth, true)
    assert.equal(camila.id, "other-copy")
    assert.equal(camila.priority, 3)
    const twitch = result.emotes.find(emote => emote.name === "vedalCheer")
    assert.equal(twitch.id, "123")
    assert.equal(twitch.url, "https://static-cdn.jtvnw.net/emoticons/v2/123/default/light/2.0")
    assert.equal(twitch.setName, "Twitch")
    assert.equal(twitch.provider, "twitch")
    const localHype = result.emotes.filter(emote => emote.setId === "twitch:hype-train")
    assert.deepEqual(localHype.map(emote => emote.name).sort(), ["EvilJAM", "NeuroJAM", "ShouldICelebrate"])
    assert.equal(localHype.find(emote => emote.name === "EvilJAM").url, "moz-extension://test/emotes/EvilJAM/2.gif")
    assert.equal(localHype.find(emote => emote.name === "EvilJAM").channelId, "global")
    assert.equal(localHype.find(emote => emote.name === "EvilJAM").channelName, "Global 7TV")
    assert.equal(localHype.find(emote => emote.name === "NeuroJAM").url, "moz-extension://test/emotes/NeuroJAM/2.gif")
    assert.equal(localHype.find(emote => emote.name === "ShouldICelebrate").url, "moz-extension://test/emotes/ShouldICelebrate/2.gif")
    assert.equal(result.emotes.find(emote => emote.name === "ShouldICelebrate").provider, "7tv")
    assert.equal(result.emotes.find(emote => emote.name === "NeuroJAM").provider, "7tv")
    assert.equal(fetched.filter(url => url.includes("/channel/")).length, 1)
    assert.match(fetched.find(url => url.includes("/channel/")), /85498365/)
}

async function testVirtualList() {
    const dom = createFakeDom()
    dom.window.innerHeight = 250
    dom.document.documentElement.clientHeight = 250
    const context = vm.createContext({ ...dom, console })
    vm.runInContext(await read("extension/popup/js/browser-virtual-list.js"), context, {
        filename: "extension/popup/js/browser-virtual-list.js"
    })
    vm.runInContext("globalThis.__createVirtualList = createBrowserVirtualList", context)

    const container = dom.document.createElement("div")
    const list = context.__createVirtualList(container)
    const renderCount = new Map()
    const patchCount = new Map()
    const render = item => {
        renderCount.set(item.id, (renderCount.get(item.id) || 0) + 1)
        const row = dom.document.createElement("article")
        row.dataset.itemId = item.id
        row.textContent = item.label
        return row
    }
    const patch = (node, item) => {
        patchCount.set(item.id, (patchCount.get(item.id) || 0) + 1)
        node.textContent = item.label
    }
    const items = Array.from({ length: 20 }, (_, index) => ({ id: String(index), label: `Item ${index}`, version: 1 }))

    list.mount(items, render, () => 100, {
        key: item => item.id,
        version: item => item.version,
        patch
    })
    dom.flushAnimationFrames()
    assert.equal(container.children.length, 20)
    assert.equal(container.children.filter(slot => slot.childElementCount > 0).length, 4)

    const firstSlot = container.children[0]
    const firstNode = firstSlot.firstElementChild
    const updated = items.map(item => item.id === "0" ? { ...item, label: "Updated" } : item)
    list.mount(updated, render, () => 100, {
        key: item => item.id,
        version: item => item.version,
        patch
    })
    dom.flushAnimationFrames()
    assert.equal(container.children[0], firstSlot)
    assert.equal(container.children[0].firstElementChild, firstNode)

    list.refresh("0")
    dom.flushAnimationFrames()
    assert.equal(firstNode.textContent, "Updated")
    assert.equal(patchCount.get("0"), 1)
    assert.equal(renderCount.get("0"), 1)

    dom.window._scrollY = 1500
    dom.window.dispatch("scroll")
    dom.flushAnimationFrames()
    assert.equal(firstSlot.childElementCount, 0)
    assert.equal(firstSlot.getAttribute("aria-hidden"), "true")
    assert.ok(container.children.slice(13, 18).some(slot => slot.childElementCount > 0))

    const retainedSlot = container.children[15]
    list.mount(updated.slice(10), render, () => 100, {
        key: item => item.id,
        version: item => item.version,
        patch
    })
    dom.flushAnimationFrames()
    assert.equal(container.children.length, 10)
    assert.equal(container.children[5], retainedSlot)

    list.destroy()
    assert.equal(container.children.length, 0)
}

async function testSetMoveControls() {
    const context = vm.createContext({ ...createFakeDom(), chrome: {}, sets, updateSaveBar() {} })
    for (const module of ["state", "channel-list", "channel-manage", "emote-browser-emotes"]) {
        const file = `extension/popup/js/${module}.js`
        vm.runInContext(await read(file), context, { filename: file })
    }
    vm.runInContext(`
        draft.customSets = sets.slice(0, 2).map(set => ({ ...set }))
        draft.channelSettings.vedal = { knownActiveSetId: "main" }
        loadedEmoteList = [
            { channelId: "vedal", provider: "twitch", name: "Wave", url: "wave.webp" },
            { channelId: "camila", provider: "twitch", name: "Clap", url: "clap.webp" }
        ]
        openManageView("vedal")
    `, context)
    assert.equal(context.document.getElementById("always-main-active").textContent, "Main Set")
    const samples = context.document.getElementById("twitch-samples")
    assert.equal(samples.childElementCount, 1)
    assert.equal(samples.firstElementChild.alt, "Wave")
    const list = context.document.getElementById("manage-set-list")
    const follow = context.document.getElementById("always-main-toggle")
    const reason = context.document.getElementById("set-follow-reason")
    const action = context.document.getElementById("set-follow-action")
    assert.equal(reason.textContent, "Manual selection")
    follow.addEventListener("click", () => {
        follow.checked = !follow.checked
        follow.dispatchEvent({ type: "change" })
    })
    action.focus()
    for (const locked of [true, false]) {
        action.click()
        assert.equal(context.document.activeElement, action)
        assert.equal(follow.checked, locked)
        assert.equal(context.document.getElementById("set-follow-guide").hidden, false)
        assert.equal(reason.textContent, locked ? "Following 7TV’s main set" : "Manual selection")
        assert.equal(action.textContent, locked ? "Unlock sets" : "Follow main set")
        for (const card of list.children) {
            const toggle = card.querySelector(".switch")
            assert.equal(toggle.disabled, locked)
            assert.equal(!!toggle.querySelector("svg"), locked)
            assert.equal(toggle.getAttribute("aria-describedby"), locked ? "set-follow-reason" : null)
            assert.equal(toggle.getAttribute("aria-checked"), String(card.dataset.setId === "main"))
        }
    }
    vm.runInContext(`
        draft.customSets.forEach(set => { set.enabled = true })
        loadedEmoteList = draft.customSets.map(set => ({ setId: set.id, name: "Wave" }))
        renderManageView()
    `, context)
    assert.equal(reason.title, "Duplicate names use the higher set.")
    action.click()
    assert.equal(reason.title, "")
    const buttons = () => list.querySelectorAll(".move-btn")
    const [firstUp, firstDown, lastUp, lastDown] = buttons()
    assert.ok(firstUp.disabled && lastDown.disabled)
    assert.ok(!firstDown.disabled && !lastUp.disabled)
    assert.equal(firstDown.getAttribute("aria-label"), "Move down")
    assert.equal(lastUp.getAttribute("aria-label"), "Move up")
    assert.equal(firstDown.querySelector("svg").getAttribute("aria-hidden"), "true")
    firstDown.click()
    assert.equal(list.children[0].dataset.setId, "main")
    buttons()[2].click()
    assert.equal(list.children[0].dataset.setId, "halloween")

    const samplesForSet = Array.from({ length: 11 }, (_, i) => ({ name: `Wave${i}`, url: `${i}.webp` }))
    const refresh = {
        channel: { id: "vedal", name: "vedal987" },
        sets: [{ id: "new", name: "New main", count: 1000, preview: samplesForSet }],
        activeSetId: "new"
    }
    vm.runInContext(`
        draft.channelSettings.vedal = { alwaysMain: false, twitchEmote: false, lastEnabledSetIds: ["main"] }
        draft.customSets.forEach(set => { set.enabled = true })
    `, context)
    const snapshot = () => plain(vm.runInContext("draft", context))
    const manual = snapshot()
    assert.equal(context.resetChannelSets({ ...refresh, sets: [] }), false)
    assert.deepEqual(snapshot(), manual)
    assert.equal(context.resetChannelSets(refresh), true)
    assert.equal(context.resetChannelSets(refresh), true)
    context.renderManageView()
    const restored = snapshot()
    assert.equal(restored.channelSettings.vedal.alwaysMain, true)
    assert.equal(restored.channelSettings.vedal.twitchEmote, undefined)
    assert.ok(context.document.getElementById("twitch-emote-toggle").checked)
    assert.equal(restored.channelSettings.vedal.lastEnabledSetIds, undefined)
    assert.equal(restored.channelSettings.vedal.knownActiveSetId, "new")
    assert.deepEqual(restored.customSets.filter(set => set.enabled).map(set => set.id), ["new"])
    assert.ok(follow.checked && list.querySelector(".switch").disabled)
    assert.equal(list.lastElementChild.querySelector(".preview-strip").childElementCount, 10)
}

async function testBrowserEntry() {
    const context = vm.createContext({
        ...createFakeDom(), chrome: {}, sets, loaded,
        createBrowserVirtualList: () => ({ mount() {} })
    })
    for (const module of [
        "state", "site-controls", "emote-browser-data", "emote-browser-emotes",
        "emote-browser-channels", "emote-browser-set-dialog", "emote-browser"
    ]) {
        const file = `extension/popup/js/${module}.js`
        vm.runInContext(await read(file), context, { filename: file })
    }
    const el = id => context.document.getElementById(id)
    const markup = await read("extension/popup/popup.html")
    assert.ok(markup.indexOf('id="browser-mode-emotes"') < markup.indexOf('id="browser-mode-channels"'))
    vm.runInContext('draft.customSets = sets; setPopupEmote(loaded); selectPopupTab("browser")', context)
    assert.equal(el("browser-mode-emotes").getAttribute("aria-selected"), "true")
    assert.equal(el("browser-emote-filters").hidden, false)
    el("browser-mode-channels").click()
    assert.equal(el("browser-mode-channels").getAttribute("aria-selected"), "true")
    vm.runInContext('openBrowserSet("vedal", "main")', context)
    assert.equal(el("browser-channel-filter").value, "vedal")
    assert.equal(el("browser-set-filter").value, "main")
    el("browser-search").value = "only"
    el("browser-blocked-only").checked = true
    vm.runInContext('selectPopupTab("settings"); selectPopupTab("browser")', context)
    assert.equal(el("browser-mode-emotes").tabIndex, 0)
    assert.equal(el("browser-mode-channels").tabIndex, -1)
    assert.equal(el("browser-channel-filter").value, "all")
    assert.equal(el("browser-set-filter").value, "all")
    assert.equal(el("browser-search").value, "")
    assert.equal(el("browser-blocked-only").checked, false)
}

await testBrowserEntry()
await testSetLoadPriority()
await testSetMoveControls()
await testVirtualList()
console.log("verified emote browsing, 7TV priority, Twitch channel loading, scoped blocking, set preview/selection, and virtual-list lifecycle")
