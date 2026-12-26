async function init() {
    const appStatePromise = ext.runtime.sendMessage({ type: "GET_APP_STATE" }).catch(() => ({}))
    const tabInfo = await getTabInfo()
    currentTabId = tabInfo.id
    currentTabUrl = tabInfo.url
    hostname = tabInfo.hostname
    if (hostname) {
        siteLabel.textContent = siteLabel.title = hostname
        $("controls-site").textContent = hostname
    } else {
        toggleSiteBtn.disabled = true
        siteLabel.textContent = "No website"
        $("controls-site").textContent = "Unavailable here"
    }
    const verdict = tabInfo.url
        ? await getVerdict(tabInfo.url)
        : { unsupported: false, note: null, flag: null, ruleCount: 0 }
    isUnsupportedSite = verdict.unsupported
    siteNote = verdict.note
    siteRuleFlag = verdict.flag
    renderNotice()

    const appState = await appStatePromise
    const stored = await ext.storage.local.get([
        "disabledSites", "enabledUnsupportedSites", ...DRAFT_KEYS, "emoteSet",
        "initStatus", "emoteLoadStatus", "channelOperation", "siteCfg", "siteCfgAt", "siteRenderModes", "maintainerGuidance",
        "siteAccessDefault", "enabledSites", "pickerEnabled", "pickerLayout", "pickerTriggerPositions"
    ])
    syncPickerReset(stored.pickerTriggerPositions)

    const {
        disabledSites = [],
        enabledUnsupportedSites = [],
        emoteSet = [],
        initStatus = appState.initStatus,
        emoteLoadStatus = appState.emoteLoadStatus,
        channelOperation,
        maintainerGuidance: storedMaintainerGuidance = true,
        siteCfg: storedSiteCfg = null,
        siteCfgAt = null,
        siteRenderModes: storedSiteRenderModes = {},
        siteAccessDefault: storedSiteAccessDefault = false,
        enabledSites: storedEnabledSites = [],
        pickerEnabled: storedPickerEnabled = true,
        pickerLayout: storedPickerLayout = "sidebar"
    } = stored

    siteAccessDefault = typeof hasAllSitesPermission === "function"
        ? await hasAllSitesPermission()
        : storedSiteAccessDefault === true
    enabledSites = Array.isArray(storedEnabledSites) ? storedEnabledSites : []
    if (hostname) setCurrentSiteSwitch(currentSiteIsOn(hostname, {
        enabledSites,
        disabledSites,
        enabledUnsupportedSites
    }))

    restoreDraft(stored)
    channelOperationState = channelOperation || null

    const loadedEmotes = Array.isArray(emoteSet) ? emoteSet : []
    setCount(loadedEmotes.length)
    setPopupEmote(loadedEmotes)
    syncDraftGlobals()
    emoteHoverStatusEl.textContent = `Preview: ${formatHoverSample(emoteHoverTemplateInput.value)}`
    pickerEnabled = storedPickerEnabled !== false
    pickerLayout = storedPickerLayout === "sidebar" ? "sidebar" : "tabs"
    pickerEnabledInput.checked = pickerEnabled
    pickerLayoutSelect.value = pickerLayout
    siteRuleCount = Array.isArray(storedSiteCfg && storedSiteCfg.siteRules)
        ? storedSiteCfg.siteRules.length
        : verdict.ruleCount
    siteRulesCachedAt = siteCfgAt || null
    siteRenderModes = storedSiteRenderModes && typeof storedSiteRenderModes === "object"
        ? storedSiteRenderModes
        : {}
    siteRenderModeSelect.disabled = !hostname
    siteRenderModeSelect.value = hostname && siteRenderModes[hostname]
        ? cleanRenderMode(siteRenderModes[hostname])
        : "inherit"
    maintainerGuidance = storedMaintainerGuidance !== false
    maintainerGuidanceInput.checked = maintainerGuidance
    refreshSiteRulesBtn.disabled = !maintainerGuidance

    popupReady = true
    renderActivity(initStatus, emoteLoadStatus, channelOperation)
    renderHome()
    renderEmoteBrowser(true)
    renderSettingsData()
    if (typeof renderSiteAccess === "function") await renderSiteAccess()
    if (typeof consumeSiteAccessPermissionResult === "function") await consumeSiteAccessPermissionResult()
    refreshStorageUsage()
    updateSaveBar()
    renderNotice()
    reEmoteCount()
    if (typeof maybeStartOnboarding === "function") await maybeStartOnboarding()
}

function syncPickerReset(positions) {
    const offset = hostname && positions?.[hostname.toLowerCase()]
    resetPickerPositionBtn.disabled = !Number.isFinite(offset?.x) || !Number.isFinite(offset?.y)
        || (offset.x === 0 && offset.y === 0)
}

function renderActivity(initStatus, emoteLoadStatus, channelOperation) {
    if (initStatus !== undefined) initStatusState = initStatus
    if (emoteLoadStatus !== undefined) emoteLoadStatusState = emoteLoadStatus
    if (channelOperation !== undefined) channelOperationState = channelOperation
    renderNotice()
    channelCardsEl.setAttribute("aria-busy", String(!draft.customSets.length && isLoadingContent()))
    if (!loadedEmoteList.length && !panelBrowser.hidden) renderEmoteBrowser()
    renderChannelStatus()
    updateSaveBar()
}

function renderSettingsData() {
    const channelCount = new Set(draft.customSets.map(set => set.channelId)).size
    dataVersionEl.textContent = ext.runtime.getManifest().version
    dataEmotesEl.textContent = `${loadedEmoteList.length} source emote${loadedEmoteList.length === 1 ? "" : "s"}`
    dataChannelsEl.textContent = `${channelCount} channel${channelCount === 1 ? "" : "s"} · ${draft.customSets.length} set${draft.customSets.length === 1 ? "" : "s"}`
    dataExcludedEl.textContent = `${cleanExcludedEmote(draft.excludedEmote).length} rule${cleanExcludedEmote(draft.excludedEmote).length === 1 ? "" : "s"}`
    dataMatchingEl.textContent = `${draft.caseSensitive ? "case-sensitive" : "ignore case"} · ${cleanMatchPriority(draft.matchPriority) === "case" ? "case first" : "channel first"}`
    const siteMode = hostname && siteRenderModes[hostname]
    dataPerformanceEl.textContent = siteMode
        ? `${cleanRenderMode(draft.renderMode)} global · ${cleanRenderMode(siteMode)} here`
        : cleanRenderMode(draft.renderMode)
    dataDraftEl.textContent = isDirty() ? "Unsaved changes" : "No pending changes"

    siteRulesSummaryEl.hidden = !maintainerGuidance
    siteRulesSummaryEl.title = siteRuleFlag === "not_support" ? "Off by default on this site"
        : siteRuleFlag === "support" ? "Supported site" : "No special rule for this site"
    siteRulesSummaryEl.textContent = siteRulesCachedAt
        ? `${siteRuleCount} rule${siteRuleCount === 1 ? "" : "s"} · Updated ${new Date(siteRulesCachedAt).toLocaleDateString()}`
        : "No rules downloaded yet"
}

async function refreshStorageUsage() {
    if (typeof ext.storage.local.getBytesInUse !== "function") {
        dataStorageEl.textContent = "Unavailable"
        return
    }
    try {
        const bytes = await ext.storage.local.getBytesInUse(null)
        dataStorageEl.textContent = bytes < 1024
            ? `${bytes} B`
            : bytes < 1024 * 1024
                ? `${(bytes / 1024).toFixed(1)} KB`
                : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    } catch {
        dataStorageEl.textContent = "Unavailable"
    }
}

let storageUsageTimer = null
function queueStorageUsageRefresh() {
    clearTimeout(storageUsageTimer)
    storageUsageTimer = setTimeout(refreshStorageUsage, 500)
}

const DRAFT_KEYS = [
    "customSets", "channelSettings", "excludedEmote", "emoteSize",
    "caseSensitive", "matchPriority", "renderMode", "zeroWidthEmote", "zeroWidthText",
    "emoteHoverStyle", "emoteHoverLayout", "emoteHoverTemplate", "emoteHoverDelay", "pendingDraft"
]

function restoreDraft(state) {
    saved = fillDraft({
        ...state,
        customSets: migrateSet(state.customSets),
        channelSettings: state.channelSettings || {}
    })
    savedSerialized = serializeComparableState(saved)
    const pending = state.pendingDraft
    draft = validDraft(pending)
        ? fillDraft({ ...pending, customSets: migrateSet(pending.customSets) }, saved)
        : cloneState(saved)
    lastPersistedDraft = JSON.stringify(draft)
}

let storageSyncTimer = null
let storageSyncRevision = 0
function queueStorageStateSync() {
    clearTimeout(storageSyncTimer)
    storageSyncTimer = setTimeout(syncStorageState, 0)
}

async function syncStorageState() {
    clearTimeout(storageSyncTimer)
    const revision = ++storageSyncRevision
    const state = await ext.storage.local.get(DRAFT_KEYS)
    if (revision !== storageSyncRevision) return
    restoreDraft(state)
    syncDraftGlobals()
    emoteHoverStatusEl.textContent = `Preview: ${formatHoverSample(emoteHoverTemplateInput.value)}`

    if (currentChannelId && !draft.customSets.some(s => s.channelId === currentChannelId))
        closeManageView()
    else if (currentChannelId) renderManageView()
    renderHome()
    renderEmoteBrowser()
    renderNotice()
    updateSaveBar()
}

ext.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return
    queueStorageUsageRefresh()
    const pending = changes.pendingDraft?.newValue
    const pendingMatchesDraft = changes.pendingDraft && (validDraft(pending)
        ? serializeComparableState(fillDraft(pending, saved)) === serializeComparableState(draft)
        : !pending && !isDirty())
    if (DRAFT_KEYS.some(key => changes[key] && (key !== "pendingDraft" || !pendingMatchesDraft)))
        queueStorageStateSync()

    if (changes.initStatus || changes.emoteLoadStatus || changes.channelOperation) {
        if (changes.channelOperation)
            channelOperationState = changes.channelOperation.newValue || null
        const getValue = (key) => changes[key] && changes[key].newValue
        renderActivity(
            getValue("initStatus"),
            getValue("emoteLoadStatus"),
            getValue("channelOperation")
        )
    }

    if (changes.emoteSet && Array.isArray(changes.emoteSet.newValue)) {
        const emotes = changes.emoteSet.newValue
        setCount(emotes.length)
        setPopupEmote(emotes)
        renderEmoteBrowser()
        renderNotice()
        renderSettingsData()
    }
    if (changes.siteCfg) {
        const cfg = changes.siteCfg.newValue
        siteRuleCount = Array.isArray(cfg && cfg.siteRules) ? cfg.siteRules.length : 0
    }
    if (changes.siteCfgAt) siteRulesCachedAt = changes.siteCfgAt.newValue || null
    if (changes.maintainerGuidance) {
        maintainerGuidance = changes.maintainerGuidance.newValue !== false
        maintainerGuidanceInput.checked = maintainerGuidance
        refreshSiteRulesBtn.disabled = !maintainerGuidance
        if (!maintainerGuidance) {
            isUnsupportedSite = false
            siteNote = null
            siteRuleFlag = null
            renderNotice()
        }
    }
    if (changes.siteRenderModes) {
        siteRenderModes = changes.siteRenderModes.newValue && typeof changes.siteRenderModes.newValue === "object"
            ? changes.siteRenderModes.newValue
            : {}
        siteRenderModeSelect.value = hostname && siteRenderModes[hostname]
            ? cleanRenderMode(siteRenderModes[hostname])
            : "inherit"
    }
    if (changes.pickerTriggerPositions) syncPickerReset(changes.pickerTriggerPositions.newValue)
    if (changes.pickerEnabled) {
        pickerEnabled = changes.pickerEnabled.newValue !== false
        pickerEnabledInput.checked = pickerEnabled
    }
    if (changes.pickerLayout) {
        pickerLayout = changes.pickerLayout.newValue === "sidebar" ? "sidebar" : "tabs"
        pickerLayoutSelect.value = pickerLayout
    }
    if (changes.siteAccessDefault || changes.enabledSites || changes.disabledSites
        || changes.enabledUnsupportedSites) {
        if (changes.siteAccessDefault) siteAccessDefault = changes.siteAccessDefault.newValue === true
        if (changes.enabledSites) enabledSites = Array.isArray(changes.enabledSites.newValue)
            ? changes.enabledSites.newValue : []
        renderSiteAccess?.().catch(() => { })
    }
    if (changes.siteCfg || changes.siteCfgAt || changes.siteRenderModes || changes.maintainerGuidance) renderSettingsData()
})

async function reEmoteCount() {
    try {
        const { emotes } = await ext.runtime.sendMessage({ type: "GET_EMOTES" })
        if (!emotes) return

        setCount(emotes.length)
        setPopupEmote(emotes)
        renderEmoteBrowser()
        renderNotice()
        renderSettingsData()
    } catch { }
}

const migrateSet = (stored) => (Array.isArray(stored) ? stored : []).map(s => {
    if (s.channelId) return s
    const [channelName, setName] = (s.label || "").split(" \u2013 ").length === 2
        ? s.label.split(" \u2013 ")
        : [s.label || s.id, s.label || s.id]

    return {
        id: s.id,
        setName: setName || s.label || s.id,
        count: null,
        preview: [],
        channelId: channelName || s.id,
        channelName: channelName || s.id,
        enabled: true
    }
})

async function getTabInfo() {
    try {
        const [tab] = await ext.tabs.query({ active: true, currentWindow: true })
        if (!tab?.url || !/^https?:\/\//i.test(tab.url))
            return { id: null, hostname: null, url: null }
        return {
            id: Number.isInteger(tab.id) ? tab.id : null,
            hostname: new URL(tab.url).hostname || null,
            url: tab.url
        }
    } catch { return { id: null, hostname: null, url: null } }
}

async function getVerdict(url) {
    try {
        const res = await ext.runtime.sendMessage({ type: "IS_SITE_UNSUPPORTED", url })
        return {
            unsupported: !!(res && res.unsupported),
            note: (res && res.note) || null,
            flag: (res && res.flag) || null,
            ruleCount: Number(res && res.ruleCount) || 0
        }
    } catch { return { unsupported: false, note: null, flag: null, ruleCount: 0 } }
}
