const badgeWork = new Map()
let badgeId = 0
let badgeRev = 0

function startBadgeWork(kind = "fetch") {
    const id = ++badgeId
    badgeWork.set(id, kind)
    syncBadge().catch(() => { })
    return () => {
        badgeWork.delete(id)
        syncBadge().catch(() => { })
    }
}

async function syncBadge() {
    if (!ext.action) return
    const rev = ++badgeRev
    const {
        pendingDraft,
        initStatus,
        emoteLoadStatus,
        channelOperation,
        customSets,
        channelSettings,
        excludedEmote,
        emoteSize,
        caseSensitive,
        matchPriority,
        renderMode,
        zeroWidthEmote,
        zeroWidthText,
        emoteHoverStyle,
        emoteHoverLayout,
        emoteHoverTemplate,
        emoteHoverDelay
    } = await ext.storage.local.get([
        "pendingDraft", "initStatus", "emoteLoadStatus",
        "channelOperation", "customSets", "channelSettings",
        "excludedEmote", "emoteSize", "caseSensitive", "matchPriority", "renderMode",
        "zeroWidthEmote", "zeroWidthText", "emoteHoverStyle", "emoteHoverLayout", "emoteHoverTemplate", "emoteHoverDelay"
    ])
    if (rev !== badgeRev) return

    const work = [...badgeWork.values()]
    const loading = [initStatus, emoteLoadStatus, channelOperation]
        .some(status => status && !status.acknowledged
            && !status.cachedCount
            && ["resolving", "resolving-default", "loading-emotes", "loading"].includes(status.phase))
    const failed = [initStatus, emoteLoadStatus, channelOperation]
        .some(status => status && status.phase === "error" && !status.acknowledged && !status.cachedCount)

    let text = ""
    let color = "#676c7d"
    let title = "7TV Anywhere"
    // —
    if (work.includes("save")) {
        text = "…"
        color = "#8b5cf6"
        title += " — Saving changes"
    } else if (work.includes("fetch") || loading) {
        text = "…"
        color = "#58a6ff"
        title += " — Fetching data"
    } else if (failed) {
        text = "!"
        color = "#f56565"
        title += " — Something needs attention"
    } else if (hasDraftChanges(pendingDraft, {
        customSets, channelSettings, excludedEmote, emoteSize,
        caseSensitive, matchPriority, renderMode, zeroWidthEmote, zeroWidthText,
        emoteHoverStyle, emoteHoverLayout, emoteHoverTemplate, emoteHoverDelay
    })) {
        text = "?"
        color = "#f0b429"
        title += " — Unsaved changes"
    }

    await Promise.all([
        ext.action.setBadgeText({ text }),
        ext.action.setBadgeBackgroundColor({ color }),
        ext.action.setTitle({ title })
    ])
}

ext.storage.onChanged.addListener((change, area) => {
    if (area !== "local") return
    if (change.maintainerGuidance) {
        cfgCache = null
        siteruleSource = null
        siteRule = []
        siteCache.clear()
        if (change.maintainerGuidance.newValue === false) setCfgCache(LOCAL_CFG)
    }
    const key = [
        "pendingDraft", "initStatus", "emoteLoadStatus",
        "channelOperation", "maintainerGuidance"
    ]
    if (key.some(name => change[name])) syncBadge().catch(() => { })
})

const onboardingUrl = () => ext.runtime.getURL("popup/popup.html?onboarding=1")
const openOnboardingTab = async () => {
    try {
        const tabs = await ext.tabs.query({ url: onboardingUrl() })
        if (tabs[0]?.id !== undefined) return ext.tabs.update(tabs[0].id, { active: true })
    } catch { }
    return ext.tabs.create({ url: onboardingUrl() })
}
ext.runtime.onInstalled.addListener(details => {
    initialize().catch(() => { })
    getCfg().catch(() => { })
    syncBadge().catch(() => { })
    if (details?.reason === "install") openOnboardingTab().catch(() => { })
})
ext.runtime.onStartup?.addListener(() => {
    initialize().catch(() => { })
    getCfg().catch(() => { })
    syncBadge().catch(() => { })
})
ext.alarms?.onAlarm.addListener(e =>
    (e.name === PARTIAL_RETRY_ALARM) && reloadEmote().catch(() => { })
)

ext.runtime.onMessage.addListener((msg, _sender, sendRes) => {
    switch (msg && msg.type) {
        case "GET_APP_STATE":
            initialize().catch(() => { })
            reStaleOp()
                .then(() => ext.storage.local.get([
                    "initStatus", "emoteLoadStatus", "channelOperation", "pendingDraft"
                ]))
                .then(sendRes)
                .catch(err => sendRes({ error: errorText(err) }))
            return true

        case "GET_EMOTES": initialize()
            .then(() => getEmote())
            .then(emotes => sendRes({ emotes }))
            .catch(err => sendRes({ emotes: [], error: errorText(err) }))
            return true

        case "GET_SET_EMOTES": getSetEmotes(String(msg.setId || ""))
            .then(sendRes)
            .catch(err => sendRes({ emotes: [], error: errorText(err) }))
            return true

        case "RELOAD_EMOTES": reloadEmote()
            .then(result => sendRes({ success: true, emotes: result.emotes, warning: result.warning }))
            .catch(err => sendRes({ success: false, error: errorText(err) }))
            return true

        case "GET_SUGGESTIONS": getSugg(msg.query || "").then(suggestions => sendRes({ suggestions }))
            return true

        case "GET_PICKER_DATA": initialize()
            .then(() => getPickerData())
            .then(sendRes)
            .catch(err => sendRes({ emotes: [], channels: [], error: errorText(err) }))
            return true

        case "SYNC_SITE_ACCESS": syncAllSiteAccess()
            .then(allSites => sendRes({ success: true, allSites }))
            .catch(err => sendRes({ success: false, allSites: false, error: errorText(err) }))
            return true

        case "INJECT_SITE_RUNTIME": injectSiteRuntime(Number(msg.tabId))
            .then(sendRes)
            return true

        case "RESET_ALL_DATA": resetOptionalSiteAccess()
            .then(() => ext.storage.local.clear())
            .then(() => sendRes({ success: true }))
            .catch(err => sendRes({ success: false, error: errorText(err) }))
            return true

        case "ADD_CHANNEL_TO_DRAFT": addChannel(msg.query || "")
            .then(result => sendRes(result))
            .catch(err => sendRes({ error: errorText(err) }))
            return true

        case "RESOLVE_CHANNEL": resChannel(msg.query || "")
            .then(result => sendRes(result))
            .catch(err => sendRes({ error: errorText(err) }))
            return true

        case "SAVE_DRAFT": saveDraft(msg.draft)
            .then(result => sendRes(result))
            .catch(err => sendRes({ success: false, error: errorText(err) }))
            return true

        case "DISCARD_DRAFT": discardDraft()
            .then(() => sendRes({ success: true }))
            .catch(err => sendRes({ success: false, error: errorText(err) }))
            return true

        case "REFRESH_CHANNEL": getUser(msg.channelId)
            .then(user => (user ? channelRes(user) : { error: "Channel not found..." }))
            .then(result => sendRes(result))
            .catch(err => sendRes({ error: errorText(err) }))
            return true

        case "GET_TOP_LEVEL_SITE": {
            const url = _sender && _sender.tab && _sender.tab.url
                ? _sender.tab.url
                : String(msg.url || "")
            let hostname = ""
            try { hostname = new URL(url).hostname }
            catch { }
            sendRes({ hostname, url })
            return false
        }

        case "IS_SITE_UNSUPPORTED": getCfg()
            .then(({ siteRules }) => sendRes({
                ...siteVerdict(msg.url || "", siteRules),
                ruleCount: siteRules.length
            }))
            .catch(err => sendRes({ unsupported: false, note: null, error: errorText(err) }))
            return true

        case "FORCE_REINITIALIZE": forceReinitialize()
            .then(result => sendRes(result))
            .catch(err => sendRes({ success: false, error: errorText(err) }))
            return true

        case "REFRESH_SITE_RULES": getCfg(true)
            .then(async ({ siteRules }) => {
                const { siteCfgAt = null } = await ext.storage.local.get("siteCfgAt")
                sendRes({ success: true, count: siteRules.length, cachedAt: siteCfgAt })
            })
            .catch(err => sendRes({ success: false, error: errorText(err) }))
            return true

        default: return false
    }
})

ext.commands?.onCommand.addListener(async command => {
    if (command !== "toggle-extension") return
    const { enabled = true } = await ext.storage.local.get("enabled")
    await ext.storage.local.set({ enabled: !enabled })
})

syncBadge().catch(() => { })
