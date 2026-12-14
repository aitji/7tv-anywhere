const cloneState = (state) => JSON.parse(JSON.stringify(state))
const validDraft = (state) => state
    && Array.isArray(state.customSets)
    && state.channelSettings
    && typeof state.channelSettings === "object"
    && !Array.isArray(state.channelSettings)
const setSwitch = (btn, on) => btn.setAttribute("aria-checked", on ? "true" : "false")
const isOn = (btn) => btn.getAttribute("aria-checked") === "true"
const setCount = (count) => {
    emoteCountEl.textContent = Number.isFinite(Number(count)) ? `${Number(count)} emotes loaded` : ""
}



function selectPopupTab(tab) {
    tabBtns.forEach(btn => {
        const active = btn.dataset.tab === tab
        btn.classList.toggle("is-active", active)
        btn.setAttribute("aria-selected", active ? "true" : "false")
        btn.tabIndex = active ? 0 : -1
    })
    panelEmotes.hidden = tab !== "emotes"
    panelBrowser.hidden = tab !== "browser"
    panelSettings.hidden = tab !== "settings"
    if (tab === "browser") renderEmoteBrowser(true)
}

tabBtns.forEach(btn => btn.addEventListener("click", () => {
    const tab = btn.dataset.tab
    selectPopupTab(tab)
    if (tab === "browser" && typeof showBrowserChannels === "function") showBrowserChannels()
}))
tabBtns.forEach(btn => btn.addEventListener("keydown", event => {
    if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(event.key)) return
    event.preventDefault()
    const tabs = [...tabBtns]
    const index = tabs.indexOf(btn)
    const next = event.key === "Home" ? 0
        : event.key === "End" ? tabs.length - 1
            : (index + (event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1) + tabs.length) % tabs.length
    selectPopupTab(tabs[next].dataset.tab)
    tabs[next].focus()
}))
