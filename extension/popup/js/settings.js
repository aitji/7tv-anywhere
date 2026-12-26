caseSensitiveInput.addEventListener("change", async () => {
    draft.caseSensitive = caseSensitiveInput.checked
    syncDraftGlobals()
    renderNotice()
    renderEmoteBrowser()
    clearFeedback()
    updateSaveBar()
})

zeroWidthEmoteInput.addEventListener("change", () => {
    draft.zeroWidthEmote = zeroWidthEmoteInput.checked
    syncDraftGlobals()
    clearFeedback()
    updateSaveBar()
})

zeroWidthTextInput.addEventListener("change", () => {
    draft.zeroWidthText = zeroWidthTextInput.checked
    syncDraftGlobals()
    clearFeedback()
    updateSaveBar()
})

matchPrioritySelect.addEventListener("change", () => {
    draft.matchPriority = cleanMatchPriority(matchPrioritySelect.value)
    syncDraftGlobals()
    renderNotice()
    renderEmoteBrowser()
    clearFeedback()
    updateSaveBar()
})

siteRenderModeSelect.addEventListener("change", async () => {
    if (!hostname) return
    const selected = siteRenderModeSelect.value
    const { siteRenderModes: stored = {} } = await ext.storage.local.get("siteRenderModes")
    const next = stored && typeof stored === "object" ? { ...stored } : {}
    if (selected === "inherit") delete next[hostname]
    else next[hostname] = cleanRenderMode(selected)
    siteRenderModes = next
    await ext.storage.local.set({ siteRenderModes: next })
    showSiteAccessStatus(selected === "inherit"
        ? "Following the default performance mode"
        : `${cleanRenderMode(selected)} scanning applies only to ${hostname}`)
    renderSettingsData()
})

function setRenderModeDraft(value) {
    draft.renderMode = cleanRenderMode(value)
    syncDraftGlobals()
    clearFeedback()
    updateSaveBar()
}

renderModeSelect.addEventListener("change", () => setRenderModeDraft(renderModeSelect.value))

emoteHoverStyleSelect.addEventListener("change", () => {
    const style = cleanHoverStyle(emoteHoverStyleSelect.value)
    draft.emoteHoverStyle = style
    emoteHoverStyleSelect.value = style
    updateSaveBar()
})

emoteHoverLayoutSelect.addEventListener("change", () => {
    const layout = cleanHoverLayout(emoteHoverLayoutSelect.value)
    draft.emoteHoverLayout = layout
    emoteHoverLayoutSelect.value = layout
    updateSaveBar()
})

emoteHoverTemplateInput.addEventListener("input", () => {
    emoteHoverStatusEl.textContent = `Preview: ${formatHoverSample(emoteHoverTemplateInput.value)}`
})
emoteHoverTemplateInput.addEventListener("change", () => {
    const template = cleanHoverTemplate(emoteHoverTemplateInput.value)
    draft.emoteHoverTemplate = template
    emoteHoverTemplateInput.value = template
    emoteHoverStatusEl.textContent = `Preview: ${formatHoverSample(template)}`
    updateSaveBar()
})

emoteHoverDelayInput.addEventListener("input", () => {
    emoteHoverDelayValue.textContent = `${emoteHoverDelayInput.value} ms`
})
emoteHoverDelayInput.addEventListener("change", () => {
    const delay = cleanHoverDelay(emoteHoverDelayInput.value)
    draft.emoteHoverDelay = delay
    emoteHoverDelayInput.value = delay
    emoteHoverDelayValue.textContent = `${delay} ms`
    updateSaveBar()
})

pickerEnabledInput.addEventListener("change", async () => {
    pickerEnabled = pickerEnabledInput.checked
    await ext.storage.local.set({ pickerEnabled })
    showFeedback(pickerEnabled
        ? "The magnifying-glass picker appears beside focused text fields"
        : "The in-page picker is hidden. Colon autocomplete still works", false, pickerEnabled ? "Picker on" : "Picker off")
})

pickerLayoutSelect.addEventListener("change", async () => {
    pickerLayout = pickerLayoutSelect.value === "sidebar" ? "sidebar" : "tabs"
    pickerLayoutSelect.value = pickerLayout
    await ext.storage.local.set({ pickerLayout })
    showFeedback(pickerLayout === "sidebar"
        ? "Vertical category sidebar enabled"
        : "Horizontal category tabs enabled", false, "Layout")
})

resetPickerPositionBtn.addEventListener("click", async () => {
    if (!hostname) return
    siteControls.hidePopover()
    const state = await ext.storage.local.get("pickerTriggerPositions")
    const positions = state.pickerTriggerPositions && typeof state.pickerTriggerPositions === "object"
        ? { ...state.pickerTriggerPositions }
        : {}
    delete positions[hostname.toLowerCase()]
    await ext.storage.local.set({ pickerTriggerPositions: positions })
    showFeedback(`Picker button position reset on ${hostname}`, false, "Reset")
})

async function setMaintainerGuidance(enabled) {
    const previous = maintainerGuidance
    try {
        await ext.storage.local.set({ maintainerGuidance: enabled })
        maintainerGuidance = enabled
        maintainerGuidanceInput.checked = enabled
        refreshSiteRulesBtn.disabled = !enabled
        if (!enabled) {
            await ext.storage.local.remove(["siteCfg", "siteCfgAt"])
            siteRuleCount = 0
            siteRulesCachedAt = null
            isUnsupportedSite = false
            siteNote = null
            siteRuleFlag = null
            showFeedback("Disabled. No maintainer compatibility request will run", false, "Disabled")
        } else {
            const verdict = currentTabUrl ? await getVerdict(currentTabUrl) : null
            isUnsupportedSite = !!(verdict && verdict.unsupported)
            siteNote = verdict && verdict.note || null
            siteRuleFlag = verdict && verdict.flag || null
            siteRuleCount = Number(verdict && verdict.ruleCount) || 0
            showFeedback("Maintainer guidance enabled", false, "Enabled")
        }
        renderNotice()
        renderSettingsData()
    } catch (err) {
        maintainerGuidance = previous
        maintainerGuidanceInput.checked = previous
        refreshSiteRulesBtn.disabled = !previous
        throw err
    }
}

maintainerGuidanceInput.addEventListener("change", () => {
    setMaintainerGuidance(maintainerGuidanceInput.checked).catch(err => {
        maintainerGuidanceInput.checked = maintainerGuidance
        showFeedback(errorText(err), true)
    })
})

const backupKeys = [
    "enabled", "siteAccessDefault", "enabledSites", "disabledSites", "enabledUnsupportedSites",
    "customSets", "channelSettings", "emoteSize",
    "excludedEmote", "caseSensitive", "matchPriority",
    "renderMode", "siteRenderModes", "zeroWidthEmote", "zeroWidthText",
    "emoteHoverStyle", "emoteHoverLayout", "emoteHoverTemplate", "emoteHoverDelay",
    "pickerEnabled", "pickerLayout", "pickerFavorites", "pickerUsage", "pickerTriggerPositions",
    "maintainerGuidance"
]
const BACKUP_SCHEMA_VERSION = 7
const backupSet = set => {
    if (!set || typeof set !== "object") return set
    const { preview: _preview, ...clean } = set
    return clean
}

exportSettingsBtn.addEventListener("click", async () => {
    const settings = await ext.storage.local.get(backupKeys)
    settings.customSets = Array.isArray(settings.customSets)
        ? settings.customSets.map(backupSet)
        : []
    const payload = {
        format: "7tv-anywhere-settings",
        schemaVersion: BACKUP_SCHEMA_VERSION,
        extensionVersion: ext.runtime.getManifest().version,
        exportedAt: new Date().toISOString(),
        settings
    }
    const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `7tv-anywhere-settings-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    showFeedback(isDirty()
        ? "Saved settings exported! Your current draft was not included"
        : "Settings exported!", false, "Exported")
})

importSettingsBtn.addEventListener("click", async () => {
    const url = ext.runtime.getURL("popup/import.html")
    try {
        await ext.tabs.create({ url })
        showFeedback("Opened the settings importer in a new tab", false, "Opened")
    } catch {
        window.open(url, "_blank", "noopener")
    }
})

forceReinitializeBtn.addEventListener("click", () => showConfirm({
    title: "Reset channels?",
    body: "This removes saved channels and cached emotes, then rebuilds the default setup. Export your settings first if you may need them",
    actionLabel: "Reinitialize",
    danger: true,
    onAction: async () => {
        forceReinitializeBtn.disabled = true
        forceReinitializeBtn.textContent = "Reinitializing..."
        try {
            const result = await ext.runtime.sendMessage({ type: "FORCE_REINITIALIZE" })
            if (!result || !result.success) throw new Error((result && result.error) || "Reinitialization failed")
            location.reload()
        } catch (err) {
            showFeedback(errorText(err), true)
            forceReinitializeBtn.disabled = false
            forceReinitializeBtn.textContent = "Reset channels"
        }
    }
}))

refreshSiteRulesBtn.addEventListener("click", async () => {
    if (!maintainerGuidance) return
    refreshSiteRulesBtn.disabled = true
    refreshSiteRulesBtn.textContent = "Refreshing..."
    clearFeedback()
    try {
        const result = await ext.runtime.sendMessage({ type: "REFRESH_SITE_RULES" })
        if (!result || !result.success) throw new Error((result && result.error) || "Refresh failed")
        siteRuleCount = result.count
        siteRulesCachedAt = result.cachedAt || Date.now()
        if (currentTabUrl) {
            const verdict = await getVerdict(currentTabUrl)
            isUnsupportedSite = verdict.unsupported
            siteNote = verdict.note
            siteRuleFlag = verdict.flag
            renderNotice()
        }
        renderSettingsData()
        showFeedback(`Refreshed ${result.count} compatibility rule${result.count === 1 ? "" : "s"}!`, false, "Updated")
    } catch (err) {
        showFeedback(errorText(err), true)
    } finally {
        refreshSiteRulesBtn.disabled = false
        refreshSiteRulesBtn.textContent = "Refresh site rules"
    }
})

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !confirmOverlay.hidden) closeConfirm()
})
