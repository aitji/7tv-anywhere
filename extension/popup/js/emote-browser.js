const browserVirtualList = createBrowserVirtualList(browserListEl)
let browserRenderFrame = 0
let browserRenderTimer = 0

browserModeEmotesBtn.addEventListener("click", () => showBrowserMode("emotes"))
browserModeChannelsBtn.addEventListener("click", () => showBrowserMode("channels"))
for (const tab of [browserModeEmotesBtn, browserModeChannelsBtn]) {
    tab.addEventListener("keydown", event => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return
        event.preventDefault()
        const emotes = event.key === "Home" || (event.key !== "End" && tab === browserModeChannelsBtn)
        const next = emotes ? browserModeEmotesBtn : browserModeChannelsBtn
        if (next !== tab) next.click()
        next.focus()
    })
}
browserSearchInput.addEventListener("input", scheduleBrowserRender)
browserChannelFilter.addEventListener("change", () => {
    browserSetFilter.value = "all"
    syncBrowserSetFilter()
    renderEmoteBrowser(false)
})
browserSetFilter.addEventListener("change", () => renderEmoteBrowser(false))
browserBlockedOnlyInput.addEventListener("change", () => renderEmoteBrowser(false))
browserSetPreviewActionBtn.addEventListener("click", requestEnableBrowserSet)
browserSetOverlayDiscardBtn.addEventListener("click", closeBrowserSetSelection)
browserSetOverlayApplyBtn.addEventListener("click", applyBrowserSetSelection)
browserSetOverlay.addEventListener("click", event => {
    if (event.target === browserSetOverlay) closeBrowserSetSelection()
})

function scheduleBrowserRender() {
    if (browserRenderTimer) clearTimeout(browserRenderTimer)
    browserRenderTimer = setTimeout(() => {
        browserRenderTimer = 0
        if (browserRenderFrame) cancelAnimationFrame(browserRenderFrame)
        browserRenderFrame = requestAnimationFrame(() => {
            browserRenderFrame = 0
            renderEmoteBrowser(false)
        })
    }, 45)
}

function showBrowserMode(mode, { channelId = "all", setId = "all" } = {}) {
    browserMode = mode
    browserSearchInput.value = ""
    browserBlockedOnlyInput.checked = false
    syncBrowserChannelFilter(channelId)
    syncBrowserSetFilter(channelId, setId)
    renderEmoteBrowser(false)
}

function openBrowserChannel(channelId) {
    openBrowserSet(channelId, "all")
}

function openBrowserSet(channelId, setId) {
    selectPopupTab("browser", { channelId, setId })
}

function renderEmoteBrowser(syncFilters = true) {
    if (!browserListEl || panelBrowser.hidden) return

    if (syncFilters) {
        syncBrowserChannelFilter()
        syncBrowserSetFilter()
    }
    applyBrowserModeUi()

    if (browserMode === "channels") renderChannelBrowser()
    else renderLoadedEmotes()
}

function applyBrowserModeUi() {
    const emoteMode = browserMode === "emotes"
    browserModeEmotesBtn.classList.toggle("is-active", emoteMode)
    browserModeChannelsBtn.classList.toggle("is-active", !emoteMode)
    browserModeEmotesBtn.setAttribute("aria-selected", emoteMode ? "true" : "false")
    browserModeChannelsBtn.setAttribute("aria-selected", emoteMode ? "false" : "true")
    browserModeEmotesBtn.tabIndex = emoteMode ? 0 : -1
    browserModeChannelsBtn.tabIndex = emoteMode ? -1 : 0
    browserEmoteFiltersEl.hidden = !emoteMode
    if (!emoteMode) browserSetPreviewEl.hidden = true

    if (!emoteMode) {
        browserIntroEl.textContent = "Choose a channel, then browse all loaded emotes or open one set"
        browserSearchInput.placeholder = "Search channels or set names..."
        return
    }

    browserSearchInput.placeholder = "Search emote names..."
    const channelId = browserChannelFilter.value || "all"
    if (channelId === "all")
        return browserIntroEl.textContent = "Browse every loaded emote, or narrow the list by channel"
    browserIntroEl.textContent = "Control which channel copy is active when emote names overlap"
}
