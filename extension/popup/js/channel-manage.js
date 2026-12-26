let homeScroll = 0
const openManageView = (id) => {
    homeScroll = popupScroll.scrollTop
    currentChannelId = id
    viewHome.hidden = true
    viewManage.hidden = false
    popupScroll.scrollTop = 0
    renderManageView()
    backBtn.focus({ preventScroll: true })
}

const closeManageView = () => {
    currentChannelId = null
    viewManage.hidden = true
    viewHome.hidden = false
    renderHome()
    popupScroll.scrollTop = homeScroll
}

backBtn.addEventListener("click", closeManageView)

function showConfirm({ title, body, actionLabel, danger = false, onAction }) {
    confirmTitle.textContent = title
    confirmBody.textContent = body
    confirmActionBtn.textContent = actionLabel
    confirmActionBtn.className = `${danger ? "btn-danger" : "btn-primary"} btn-full`
    confirmAction = onAction
    confirmOverlay.hidden = false
    confirmCancelBtn.focus()
}

function closeConfirm() {
    confirmOverlay.hidden = true
    confirmAction = null
}

confirmCancelBtn.addEventListener("click", closeConfirm)
confirmOverlay.addEventListener("click", event => {
    if (event.target === confirmOverlay) closeConfirm()
})
confirmActionBtn.addEventListener("click", async () => {
    const action = confirmAction
    closeConfirm()
    if (action) await action()
})

const asChannelSet = () => draftChannelSets(currentChannelId)
const visibleChannelSets = () => asChannelSet()
function renderManageView() {
    const set = visibleChannelSets()
    if (!set.length) return closeManageView()

    const name = set[0].channelName
    const enabled = set.filter(s => s.enabled !== false)
    const pref = draft.channelSettings[currentChannelId] || {}
    const sumSet = sumEmotes(set)

    manageChannelTitle.textContent = manageChannelTitle.title = name
    manageChannelSummary.textContent = `${enabled.length}/${set.length} sets · ${sumSet} emote${sumSet == 1 ? '' : 's'}`
    alwaysMainToggle.checked = !!pref.alwaysMain
    twitchEmoteCard.hidden = !Object.prototype.hasOwnProperty.call(draft.channelSettings, currentChannelId)
    twitchEmoteToggle.checked = pref.twitchEmote !== false

    const activeSetIds = new Set(enabled.map(item => item.id))
    const namesBySet = new Map()
    let hasOverlap = false
    for (const emote of loadedEmoteList) {
        if (!activeSetIds.has(emote.setId)) continue
        const key = caseSensitive ? emote.name : String(emote.name).toLowerCase()
        const setIds = namesBySet.get(key) || new Set()
        setIds.add(emote.setId)
        namesBySet.set(key, setIds)
        if (setIds.size > 1) {
            hasOverlap = true
            break
        }
    }
    renderSetMode(alwaysMainToggle.checked, hasOverlap)

    const main = set.find(s => s.id === pref.knownActiveSetId)
    alwaysMainActive.textContent = alwaysMainActive.title = main?.setName || "Refresh to check"
    $("main-provider").replaceChildren(makeSourceSvg("0 0 28 20", SOURCE_SEVEN_ICON, "channel-provider", "7TV"))
    $("twitch-provider").replaceChildren(makeSourceSvg("0 0 24 24", SOURCE_TWITCH_ICON, "channel-provider", "Twitch"))
    const twitch = loadedEmoteList.filter(emote => emote.channelId === currentChannelId && emote.provider === "twitch")
    for (const [id, samples] of [["main-samples", main?.preview || []], ["twitch-samples", twitch]]) {
        $(id).replaceChildren(...samples.slice(0, 3).map(emote => popupImage(emote.url, emote.name)))
    }

    manageSetListEl.replaceChildren()
    set.forEach((item, index) => manageSetListEl.appendChild(renderSetCard(item, pref, index, set.length)))
}

function renderSetCard(set, pref, index, total) {
    const willActive = pref.knownActiveSetId && set.id === pref.knownActiveSetId
    const locked = !!pref.alwaysMain

    const card = document.createElement("div")
    card.className = "card card-draggable" + (willActive ? " is-main-set" : "")
    card.draggable = true
    card.dataset.setId = set.id

    card.addEventListener("dragstart", (e) => {
        card.classList.add("dragging")
        e.dataTransfer.effectAllowed = "move"
        e.dataTransfer.setData("text/plain", set.id)
    })
    card.addEventListener("dragend", () => {
        card.classList.remove("dragging")
        commitSetOrderDOM()
    })

    const top = document.createElement("div")
    top.className = "card-top"

    const dragHandle = document.createElement("span")
    dragHandle.className = "drag-handle"
    dragHandle.appendChild(makeIcon("drag"))
    dragHandle.title = "Drag to reorder priority"
    top.appendChild(dragHandle)

    const prioBadge = document.createElement("span")
    prioBadge.className = "priority-badge"
    prioBadge.textContent = index + 1
    prioBadge.title = "Priority order, sets higher in the list win when emote names collide"
    top.appendChild(prioBadge)
    top.appendChild(makeMoveControls(index, total, direction => moveSet(set.id, direction)))

    const name = document.createElement("span")
    name.className = "card-name"
    if (willActive) name.appendChild(makeIcon("star"))
    const nameText = document.createElement("span")
    nameText.className = "card-name-text"
    nameText.textContent = set.setName
    nameText.title = set.setName
    name.appendChild(nameText)
    top.appendChild(name)

    const removeBtn = document.createElement("button")
    removeBtn.className = "card-icon-btn"
    removeBtn.appendChild(makeIcon("remove"))
    removeBtn.title = "Remove this set"
    removeBtn.addEventListener("click", () => {
        draft.customSets = draft.customSets.filter(s => s !== set)
        renderManageView()
        updateSaveBar()
    })
    top.appendChild(removeBtn)
    card.appendChild(top)

    const sub = document.createElement("div")
    sub.className = "card-sub"
    const txt = `emote${set.count == 1 ? '' : 's'}`
    sub.textContent = willActive
        ? `${set.count ?? "?"} ${txt} · Main set`
        : `${set.count ?? "?"} ${txt}`
    card.appendChild(sub)

    if (set.preview?.length) card.appendChild(makePreviewStrip(set.preview))

    const bottom = document.createElement("div")
    bottom.className = "card-bottom"

    const on = set.enabled !== false
    const status = document.createElement("span")
    status.className = "card-status " + (on ? "on" : "off")
    status.textContent = on ? "Enabled" : "Disabled"
    bottom.appendChild(status)

    const actions = document.createElement("div")
    actions.className = "card-actions"

    const browseBtn = document.createElement("button")
    browseBtn.className = "btn-secondary btn-compact"
    browseBtn.type = "button"
    browseBtn.textContent = "Browse"
    browseBtn.title = `Open ${set.setName} in Browse`
    browseBtn.addEventListener("click", () => openBrowserSet(set.channelId, set.id))
    actions.appendChild(browseBtn)

    const toggle = makeSwitch(on, {
        disabled: locked,
        title: locked ? 'Turn off "Follow main set" to choose sets' : ''
    })

    if (locked) {
        toggle.setAttribute("aria-describedby", "set-follow-reason")
        toggle.querySelector(".switch-knob").appendChild(makeIcon("lock"))
    } else toggle.addEventListener("click", () => {
        set.enabled = !on
        renderManageView()
        updateSaveBar()
    })
    toggle.setAttribute("aria-label", `Enable ${set.setName}`)
    actions.appendChild(toggle)
    bottom.appendChild(actions)
    card.appendChild(bottom)

    return card
}

manageSetListEl.addEventListener("dragover", (e) => {
    const drag = manageSetListEl.querySelector(".dragging")
    if (!drag) return
    e.preventDefault()

    const afterElement = getDragEl(manageSetListEl, e.clientY)
    if (afterElement == null) manageSetListEl.appendChild(drag)
    else manageSetListEl.insertBefore(drag, afterElement)
})

function commitSetOrderDOM() {
    const visual = [...manageSetListEl.querySelectorAll(".card-draggable")].map(el => el.dataset.setId)
    if (!visual.length) return

    const byId = new Map(draft.customSets.filter(s => s.channelId === currentChannelId).map(s => [s.id, s]))
    const orderChannel = visual.map(id => byId.get(id)).filter(Boolean)

    let i = 0
    draft.customSets = draft.customSets.map(s => s.channelId === currentChannelId ? orderChannel[i++] : s)

    renderManageView()
    updateSaveBar()
}

function moveSet(setId, direction) {
    const visual = visibleChannelSets()
    const from = visual.findIndex(set => set.id === setId)
    const to = from + direction
    if (from < 0 || to < 0 || to >= visual.length) return
        ;[visual[from], visual[to]] = [visual[to], visual[from]]
    const reordered = visual
    let index = 0
    draft.customSets = draft.customSets.map(set =>
        set.channelId === currentChannelId ? reordered[index++] : set
    )
    renderManageView()
    updateSaveBar()
}

function renderSetMode(following, hasOverlap) {
    const warn = !following && hasOverlap
    setFollowReason.classList.toggle("overlap", warn)
    setFollowReason.title = warn ? "Duplicate names use the higher set." : ""
    const message = following ? "Following 7TV’s main set"
        : warn ? "Higher set wins ties" : "Manual selection"
    if (setFollowReason.textContent !== message) {
        const label = document.createElement("span")
        label.textContent = message
        setFollowReason.replaceChildren(makeIcon(following ? "lock" : "unlock"), label)
    }
    setFollowAction.textContent = following ? "Unlock sets" : "Follow main set"
    setFollowAction.title = following ? "Turn off Follow main set" : "Use only the channel’s main 7TV set"
}

setFollowAction.addEventListener("click", () => alwaysMainToggle.click())

alwaysMainToggle.addEventListener("change", () => {
    const sets = asChannelSet()
    if (!sets.length) return

    const pref = draft.channelSettings[currentChannelId] || {}
    if (alwaysMainToggle.checked) {
        const mainId = pref.knownActiveSetId || visibleChannelSets()[0].id
        sets.forEach(s => { s.enabled = s.id === mainId })
        draft.channelSettings[currentChannelId] = { ...pref, alwaysMain: true }
    } else draft.channelSettings[currentChannelId] = { ...pref, alwaysMain: false }

    renderManageView()
    updateSaveBar()
})

twitchEmoteToggle.addEventListener("change", () => {
    const pref = { ...(draft.channelSettings[currentChannelId] || {}) }
    if (twitchEmoteToggle.checked) delete pref.twitchEmote
    else pref.twitchEmote = false
    draft.channelSettings[currentChannelId] = pref
    renderManageView()
    updateSaveBar()
})

function resetChannelSets({ channel, sets, activeSetId }) {
    const byId = new Map(sets.map(set => [set.id, set]))
    if (!activeSetId || !byId.has(activeSetId)) return false

    const tracked = asChannelSet()
    if (!tracked.some(set => set.id === activeSetId)) {
        const main = {
            id: activeSetId,
            channelId: currentChannelId,
            channelName: channel.name,
            channelAvatarUrl: channel.avatarUrl || "",
            twitchId: channel.twitchId || "",
            twitchLogin: channel.twitchLogin || ""
        }
        draft.customSets.push(main)
        tracked.push(main)
    }
    for (const set of tracked) {
        set.enabled = set.id === activeSetId
        const fresh = byId.get(set.id)
        if (!fresh) continue
        set.setName = fresh.name
        set.count = fresh.count
        set.preview = fresh.preview || []
    }
    const { lastEnabledSetIds, twitchEmote, ...pref } = draft.channelSettings[currentChannelId] || {}
    draft.channelSettings[currentChannelId] = {
        ...pref,
        alwaysMain: true,
        knownActiveSetId: activeSetId,
        twitchId: channel.twitchId || pref.twitchId || "",
        twitchLogin: channel.twitchLogin || pref.twitchLogin || "",
        mainRefreshedAt: Date.now()
    }
    return true
}

hardReloadChannelBtn.addEventListener("click", async () => {
    hardReloadChannelBtn.classList.add("spinning")
    hardReloadChannelBtn.disabled = true

    const channelId = currentChannelId
    const result = await ext.runtime.sendMessage({ type: "REFRESH_CHANNEL", channelId })
        .catch(error => ({ error }))
    hardReloadChannelBtn.classList.remove("spinning")
    hardReloadChannelBtn.disabled = false

    if (currentChannelId !== channelId) return
    if (!result || result.error || result.type !== "channel")
        return showFeedback(errorText(result && result.error, "Couldn't reach 7TV"), true)

    if (!resetChannelSets(result))
        return showFeedback("Couldn't load the main 7TV set. Your selection is unchanged.", true)
    showFeedback("Following the main 7TV set with Twitch emotes enabled.", false, "Channel reset")
    renderManageView()
    updateSaveBar()
})
