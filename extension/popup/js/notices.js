const channelPreview = $("channel-preview")
const feedbackPreview = $("feedback-preview")
const statusDetail = $("status-detail")
const statusDetailText = $("status-detail-text")

function positionNotice(panel) {
    const atTop = panel === noticeBanner
    const row = saveBar.getBoundingClientRect()
    const edge = atTop ? siteNotices.getBoundingClientRect().bottom + 9 : window.innerHeight - row.top + 4
    panel.style.left = `${row.left}px`
    panel.style.setProperty("--row-width", `${row.width}px`)
    panel.style.setProperty("--edge", `${edge}px`)
}

for (const panel of [noticeBanner, statusDetail]) {
    panel.addEventListener("beforetoggle", event => {
        if (event.newState === "open") positionNotice(panel)
    })
    window.addEventListener("resize", () => {
        if (panel.matches(":popover-open")) positionNotice(panel)
    })
}
popupScroll.addEventListener("scroll", () => {
    if (noticeBanner.matches(":popover-open")) noticeBanner.hidePopover()
})

for (const button of document.querySelectorAll(".notice-close, .status-dismiss"))
    button.appendChild(makeIcon("remove"))

for (const preview of [channelPreview, feedbackPreview]) {
    preview.appendChild(createNoticeIcon("info"))
    preview.appendChild(document.createElement("span"))
    preview.addEventListener("click", () => {
        statusDetail.dataset.source = preview.id
        statusDetailText.textContent = preview.title
    })
}

function setPreview(preview, label, message) {
    const summary = preview.querySelector("span")
    if (summary.textContent !== label) summary.textContent = label
    preview.title = message
    preview.setAttribute("aria-label", `${label}. Show details`)
    if (statusDetail.dataset.source === preview.id && statusDetail.matches(":popover-open"))
        statusDetailText.textContent = message
}

let feedbackTimer
function clearFeedback() {
    clearTimeout(feedbackTimer)
    feedback.hidden = true
    actionStatus.textContent = ""
    siteRenderModeStatusEl.textContent = ""
}

function showFeedback(message, error = false, summary = "", target = actionStatus) {
    clearFeedback()
    if (!message) return
    feedback.classList.toggle("is-error", error)
    feedback.hidden = false
    target.textContent = message
    feedbackPreview.setAttribute("aria-describedby", target.id)
    setPreview(feedbackPreview, summary || (error ? "Error" : "Details"), message)
    if (!error) feedbackTimer = setTimeout(clearFeedback, 5500)
}

$("feedback-dismiss").addEventListener("click", clearFeedback)

function renderNotice() {
    const entries = []

    if (initStatusState && initStatusState.phase !== "ready" && !initStatusState.acknowledged) {
        entries.push({
            key: "init-status",
            storageKey: "initStatus",
            message: initStatusState.message,
            kind: initStatusState.phase === "error" ? "error" : "info",
            loading: ["resolving", "resolving-default", "loading-emotes", "loading"].includes(initStatusState.phase),
            dismissible: initStatusState.phase === "error" && !initStatusState.acknowledged
        })
    }
    if (emoteLoadStatusState && ["loading", "error"].includes(emoteLoadStatusState.phase)
        && !emoteLoadStatusState.cachedCount
        && !emoteLoadStatusState.acknowledged) {
        entries.push({
            key: "emote-load-status",
            storageKey: "emoteLoadStatus",
            message: emoteLoadStatusState.message,
            kind: emoteLoadStatusState.phase === "error" ? "error" : "info",
            loading: emoteLoadStatusState.phase === "loading",
            dismissible: emoteLoadStatusState.phase === "error" && !emoteLoadStatusState.acknowledged
        })
    }
    if (isUnsupportedSite) {
        entries.push({
            key: "site-unsupported",
            message: "Off by default on this site. Some features may not work if you enable it.",
            kind: "warning"
        })
    }
    if (siteNote) entries.push({
        key: "site-note",
        message: String(siteNote),
        kind: "info",
        emotes: true
    })
    const uniqueEntries = entries.filter((entry, index) =>
        entry.message && !dismissedNotice.has(entry.key)
        && entries.findIndex(other => other.message === entry.message) === index
    )
    noticeText.replaceChildren(...uniqueEntries.map(renderNoticeRow))
    siteNotices.hidden = !uniqueEntries.length
    if (!uniqueEntries.length) {
        if (noticeBanner.matches(":popover-open")) noticeBanner.hidePopover()
        return
    }
    const kind = uniqueEntries.some(entry => entry.kind === "error") ? "error"
        : uniqueEntries.some(entry => entry.kind === "warning") ? "warning" : "info"
    if (siteNotices.className !== `is-${kind}`) {
        siteNotices.className = `is-${kind}`
        siteNotices.replaceChildren(createNoticeIcon(kind))
    }
    const label = kind === "error" ? "Extension error" : kind === "warning" ? "Site warning"
        : uniqueEntries.some(entry => entry.loading) ? "Loading" : "Site note"
    siteNotices.setAttribute("aria-label", `${label}. Show details`)
    siteNotices.title = uniqueEntries.map(entry => entry.message).join("\n")
}

function renderNoticeRow(entry) {
    const row = document.createElement("span")
    row.className = `notice-row is-${entry.kind}`
    const heading = document.createElement("strong")
    heading.textContent = entry.key === "site-note" ? "Site note" : entry.key === "site-unsupported"
        ? "Site warning" : entry.loading ? "Loading" : entry.kind === "error" ? "Extension error" : "Extension"
    row.appendChild(heading)
    const line = document.createElement("span")
    if (entry.emotes) appendNoticeText(line, entry.message)
    else line.textContent = entry.message
    row.appendChild(line)

    if (entry.dismissible) {
        const dismiss = document.createElement("button")
        dismiss.className = "notice-dismiss"
        dismiss.type = "button"
        dismiss.textContent = "Dismiss"
        dismiss.addEventListener("click", () => dismissNotice(entry))
        row.appendChild(dismiss)
    }
    return row
}

async function dismissNotice(entry) {
    dismissedNotice.add(entry.key)
    renderNotice()
    if (!entry.storageKey) return
    const state = await ext.storage.local.get(entry.storageKey)
    const status = state[entry.storageKey]
    if (status) await ext.storage.local.set({
        [entry.storageKey]: { ...status, acknowledged: true, acknowledgedAt: Date.now() }
    })
}

function createNoticeIcon(kind) {
    const svg = document.createElementNS(SVG_NS, "svg")
    svg.classList.add("icon")
    svg.setAttribute("viewBox", "0 0 16 16")
    svg.setAttribute("fill", "none")
    svg.setAttribute("aria-hidden", "true")

    const addPath = (d, extra = {}) => {
        const path = document.createElementNS(SVG_NS, "path")
        path.setAttribute("d", d)
        path.setAttribute("stroke", "currentColor")
        path.setAttribute("stroke-width", "1.25")
        path.setAttribute("stroke-linecap", "round")
        for (const [name, value] of Object.entries(extra)) path.setAttribute(name, value)
        svg.appendChild(path)
    }

    if (kind === "warning") {
        addPath("M8 1.5 14.5 13h-13L8 1.5Z", { "stroke-linejoin": "round" })
        addPath("M8 6.25v3.25M8 11.75h.01")
    } else if (kind === "error") {
        addPath("M8 14.25A6.25 6.25 0 1 0 8 1.75a6.25 6.25 0 0 0 0 12.5Z")
        addPath("M8 4.6V9m0 2.2h.01")
    } else {
        addPath("M8 14.25A6.25 6.25 0 1 0 8 1.75a6.25 6.25 0 0 0 0 12.5Z")
        addPath("M8 7.25v4M8 5.1h.01")
    }
    return svg
}

function appendNoticeText(container, text) {
    const token = /:?([A-Za-z0-9_]+):?/g
    let match
    let lastIndex = 0
    while ((match = token.exec(text)) !== null) {
        const emote = findPopupEmote(match[1])
        if (!emote) continue
        if (match.index > lastIndex)
            container.appendChild(document.createTextNode(text.slice(lastIndex, match.index)))
        const img = popupImage(emote.url, emote.name, "notice-emote")
        img.title = emote.channelName ? `${emote.name} (${emote.channelName})` : emote.name
        container.appendChild(img)
        lastIndex = token.lastIndex
    }
    if (lastIndex < text.length)
        container.appendChild(document.createTextNode(text.slice(lastIndex)))
}

function lookupSummary(status) {
    if (status.phase === "resolving") return "Finding…"
    if (status.phase === "done") return status.changed === false ? "Unchanged" : "Added"
    if (status.empty) return "No input"
    return /^couldn['’]t find\b/i.test(status.message) ? "Not found" : "Failed"
}

function renderChannelStatus() {
    clearTimeout(channelStatusHideTimer)
    const status = channelOperationState
    const now = Date.now()
    const maxAge = status && status.phase === "done"
        ? 60 * 1000
        : status && status.phase === "error"
            ? 10 * 60 * 1000
            : null
    const remaining = maxAge === null
        ? null
        : maxAge - (now - (status.updatedAt || now))
    const visible = !!status && !status.acknowledged && (remaining === null || remaining > 0)
    const busy = visible && status.phase === "resolving"

    channelStatus.classList.toggle("hidden", !visible)
    channelStatus.classList.toggle("is-error", visible && status.phase === "error")
    channelStatus.classList.toggle("is-done", visible && status.phase === "done")
    channelStatusSpinner.hidden = !busy
    const message = visible ? status.message || "" : ""
    if (findHint.textContent !== message) findHint.textContent = message
    if (visible) setPreview(channelPreview, lookupSummary(status), message)
    channelQueryInput.disabled = busy
    findSetsBtn.disabled = busy
    findSetsBtn.setAttribute("aria-busy", String(busy))
    findSetsBtn.setAttribute("aria-label", busy ? "Finding channel" : "Find")
    channelStatusDismissBtn.hidden = !visible || busy

    if (visible && remaining !== null)
        channelStatusHideTimer = setTimeout(dismissChannelStatus, remaining + 20)
    else if (status && !status.acknowledged && remaining !== null && remaining <= 0)
        channelStatusHideTimer = setTimeout(dismissChannelStatus, 0)
}

async function dismissChannelStatus() {
    const current = channelOperationState
    channelOperationState = null
    renderChannelStatus()
    updateSaveBar()
    const { channelOperation } = await ext.storage.local.get("channelOperation")
    if (!channelOperation || current && current.id && channelOperation.id !== current.id) return
    await ext.storage.local.set({
        channelOperation: { ...channelOperation, acknowledged: true, acknowledgedAt: Date.now() }
    })
}

channelStatusDismissBtn.addEventListener("click", dismissChannelStatus)
