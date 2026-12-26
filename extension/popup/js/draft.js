function canonicalize(value) {
    if (Array.isArray(value)) return value.map(canonicalize)
    if (!value || typeof value !== "object") return value
    return Object.fromEntries(
        Object.keys(value)
            .sort()
            .map(key => [key, canonicalize(value[key])])
    )
}

function serializeComparableState(state) {
    const customSets = (state.customSets || []).map(set => ({
        ...set,
        enabled: set.enabled !== false
    }))
    const channelSettings = {}
    for (const [channelId, pref] of Object.entries(state.channelSettings || {})) {
        const clean = { ...(pref || {}) }
        delete clean.lastEnabledSetIds
        if (clean.alwaysMain !== true) delete clean.alwaysMain
        if (Object.keys(clean).length) channelSettings[channelId] = clean
    }
    const excludedEmote = cleanExcludedEmote(state.excludedEmote)
    return JSON.stringify(canonicalize({
        caseSensitive: state.caseSensitive === true,
        channelSettings,
        customSets,
        excludedEmote,
        emoteSize: cleanEmoteSize(state.emoteSize),
        matchPriority: cleanMatchPriority(state.matchPriority),
        renderMode: cleanRenderMode(state.renderMode),
        zeroWidthEmote: state.zeroWidthEmote !== false,
        zeroWidthText: state.zeroWidthText === true,
        emoteHoverStyle: cleanHoverStyle(state.emoteHoverStyle),
        emoteHoverLayout: cleanHoverLayout(state.emoteHoverLayout),
        emoteHoverTemplate: cleanHoverTemplate(state.emoteHoverTemplate),
        emoteHoverDelay: cleanHoverDelay(state.emoteHoverDelay)
    }))
}

const isDirty = (serialized = serializeComparableState(draft)) => serialized !== savedSerialized
let draftOperation = ""

function renderDraftStatus(dirty) {
    const state = draftOperation || (dirty ? "dirty" : "saved")
    const label = {
        dirty: "Unsaved",
        saving: "Saving…",
        discarding: "Discarding…",
        saved: "Saved"
    }[state]
    saveBar.dataset.state = state
    if (saveHintEl.textContent !== label) saveHintEl.textContent = label
    saveBtn.disabled = discardBtn.disabled = state !== "dirty" || channelOperationState?.phase === "resolving"
    saveBtn.setAttribute("aria-busy", String(state === "saving"))
}

function updateSaveBar() {
    const serialized = JSON.stringify(draft)
    const dirty = isDirty()
    renderDraftStatus(dirty)
    if (popupReady) renderSettingsData()

    if (!popupReady) return
    if (serialized === lastPersistedDraft) return
    lastPersistedDraft = serialized
    if (dirty) {
        ext.storage.local.set({
            pendingDraft: {
                customSets: cloneState(draft.customSets),
                channelSettings: cloneState(draft.channelSettings),
                excludedEmote: cloneState(draft.excludedEmote || []),
                emoteSize: cleanEmoteSize(draft.emoteSize),
                caseSensitive: draft.caseSensitive === true,
                matchPriority: cleanMatchPriority(draft.matchPriority),
                renderMode: cleanRenderMode(draft.renderMode),
                zeroWidthEmote: draft.zeroWidthEmote !== false,
                zeroWidthText: draft.zeroWidthText === true,
                emoteHoverStyle: cleanHoverStyle(draft.emoteHoverStyle),
                emoteHoverLayout: cleanHoverLayout(draft.emoteHoverLayout),
                emoteHoverTemplate: cleanHoverTemplate(draft.emoteHoverTemplate),
                emoteHoverDelay: cleanHoverDelay(draft.emoteHoverDelay),
                updatedAt: Date.now()
            }
        }).catch(() => { })
    } else ext.storage.local.remove("pendingDraft").catch(() => { })
}

async function saveDraft() {
    if (saveBtn.disabled || !isDirty()) return
    const submitted = cloneState(draft)
    clearFeedback()
    draftOperation = "saving"
    renderDraftStatus(true)

    try {
        const result = await ext.runtime.sendMessage({ type: "SAVE_DRAFT", draft: submitted })
        if (!result || !result.success) throw new Error((result && result.error) || "Save failed.")
        await syncStorageState()
        if (result.emotes) {
            setCount(result.emotes.length)
            setPopupEmote(result.emotes)
            renderEmoteBrowser()
            renderNotice()
        }
        if (result.warning) showFeedback(result.warning, true, "Warning")
    } catch (err) {
        showFeedback(errorText(err), true, "Save failed")
    } finally {
        draftOperation = ""
        updateSaveBar()
    }
}

saveBtn.addEventListener("click", saveDraft)
discardBtn.addEventListener("click", () => {
    if (discardBtn.disabled || !isDirty()) return
    showConfirm({
        title: "Discard changes?",
        body: "Your settings and channels will return to the last saved version.",
        actionLabel: "Discard changes",
        danger: true,
        onAction: async () => {
            draftOperation = "discarding"
            clearFeedback()
            renderDraftStatus(true)
            try {
                const result = await ext.runtime.sendMessage({ type: "DISCARD_DRAFT" })
                if (!result?.success) throw new Error(result?.error || "Could not discard changes.")
                draft = cloneState(saved)
                syncDraftGlobals()
                lastPersistedDraft = JSON.stringify(draft)
                channelOperationState = null
                renderChannelStatus()
                if (currentChannelId) closeManageView()
                renderHome()
                renderEmoteBrowser()
                renderNotice()
            } catch (err) {
                showFeedback(errorText(err), true, "Discard failed")
            } finally {
                draftOperation = ""
                updateSaveBar()
            }
        }
    })
})
emoteSizeInput.addEventListener("input", () => emoteSizeValue.textContent = `${emoteSizeInput.value}x`)
reloadBtn.addEventListener("click", async () => { await triggerReload() })
emoteSizeInput.addEventListener("change", () => {
    draft.emoteSize = cleanEmoteSize(emoteSizeInput.value)
    syncDraftGlobals()
    clearFeedback()
    updateSaveBar()
})

async function triggerReload() {
    const originalContent = clone(reloadBtn)
    reloadBtn.textContent = "Reloading..."
    reloadBtn.disabled = true
    clearFeedback()

    try {
        const res = await ext.runtime.sendMessage({ type: "RELOAD_EMOTES" })
        if (res && res.success) {
            const emotes = res.emotes || []
            setCount(emotes.length)
            setPopupEmote(emotes)
            renderEmoteBrowser()
            renderNotice()
            showFeedback(res.warning || "Emotes reloaded", !!res.warning, res.warning ? "Warning" : "Reloaded")
        } else showFeedback(errorText(res && res.error), true)
    } catch (err) { showFeedback(errorText(err), true) }

    reloadBtn.replaceChildren(...originalContent)
    reloadBtn.disabled = false
}
