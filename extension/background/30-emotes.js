const EMOTE_STATE_KEYS = Object.freeze([
    "emoteSet", "getEmoteAt", "emoteSetSize", "emoteSize",
    "emoteSetPartial", "emoteSetKey", "customSets", "channelSettings", "lastReWarn"
])
const TWITCH_HYPE_TRAIN_EMOTES = Object.freeze([
    ["ShouldICelebrate", "ShouldICelebrate"],
    ["NeuroJAM", "NeuroJAM"],
    ["EvilJAM", "EvilJAM"]
])
const LOADED_SET_PREVIEW_COUNT = 11
let emoteStateCache = null
const isZeroWidthEmote = emote => (Number(emote && emote.data && emote.data.flags) & 256) !== 0

async function readEmoteState() {
    if (emoteStateCache) return emoteStateCache
    emoteStateCache = await ext.storage.local.get(EMOTE_STATE_KEYS)
    return emoteStateCache
}

function patchEmoteState(values) {
    if (!emoteStateCache) return
    Object.assign(emoteStateCache, values)
}

ext.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !emoteStateCache) return
    for (const key of EMOTE_STATE_KEYS) {
        if (!(key in changes)) continue
        if (changes[key].newValue === undefined) delete emoteStateCache[key]
        else emoteStateCache[key] = changes[key].newValue
    }
})

async function getEmote() {
    const state = await readEmoteState()
    const {
        emoteSet,
        getEmoteAt,
        emoteSetSize,
        emoteSize,
        emoteSetPartial,
        emoteSetKey,
        customSets: customSet = []
    } = state
    const size = emoteSetSize === clamp(emoteSize)
    const key = cacheKey(customSet, state.channelSettings)
    const keyOk = emoteSetKey === key
    const ttl = emoteSetPartial ? PARTIAL_RETRY_MS : CACHE_TTL_MS
    const needsPreviewRefresh = Array.isArray(customSet) && customSet.some(set => {
        if (!set || set.enabled === false) return false
        const count = Number(set.count)
        const expected = count > 0 ? Math.min(PREVIEW_EMOTE_COUNT, count) : 0
        return expected > (Array.isArray(set.preview) ? set.preview.length : 0)
    })
    const fresh = Array.isArray(emoteSet) && emoteSet.length && getEmoteAt
        && Date.now() - getEmoteAt < ttl && size && keyOk && !needsPreviewRefresh

    if (fresh) return emoteSet
    const canRefreshInBackground = Array.isArray(emoteSet) && emoteSet.length && size && keyOk
    if (canRefreshInBackground) {
        reloadEmote().catch(() => { })
        return emoteSet
    }
    try {
        const res = await reloadEmote()
        return res.emotes
    } catch (err) {
        const canFallback = Array.isArray(emoteSet) && emoteSet.length && size && keyOk
        if (!canFallback) throw err

        const warning = `Using cached emotes because refresh failed: ${errorText(err)}`
        await setEmoteLoadStatus("ready", `Using ${emoteSet.length} cached emotes`, {
            count: emoteSet.length,
            warning,
            stale: true,
            finishedAt: Date.now()
        })
        return emoteSet
    }
}

function cacheKey(customSet, channelSetting = {}) {
    const id = customSet.filter(s => s.enabled !== false).map(s => s.id)
    const twitch = twitchChannels(customSet, channelSetting).map(channel => channel.ref)
    return JSON.stringify([EMOTE_CACHE_VERSION, "global", ...id, "twitch", ...twitch])
}

let emoteFly = null
async function reloadEmote() {
    if (emoteFly) return emoteFly
    emoteFly = mutateDraft(async () => {
        const previous = await readEmoteState()
        const cachedCount = Array.isArray(previous.emoteSet) ? previous.emoteSet.length : 0
        await setEmoteLoadStatus(
            "loading",
            cachedCount ? "Refreshing emotes..." : "Loading emotes...",
            { cachedCount }
        )
        try {
            const res = await loadEmote()
            await setEmoteLoadStatus("ready", `Loaded ${res.emotes.length} emotes!`, {
                count: res.emotes.length,
                finishedAt: Date.now(),
                warning: res.warning || null
            })
            return res
        } catch (err) {
            await setEmoteLoadStatus("error", "Emotes could not be loaded...", {
                error: String(err),
                cachedCount,
                finishedAt: Date.now()
            })
            throw err
        }
    })

    try { return await emoteFly }
    finally { emoteFly = null }
}

async function getSetData(id, retry = false) {
    try {
        const res = await fetchWithTimeout(`${SEVEN_TV_API}/emote-sets/${id}`)
        if (!res.ok) throw new Error(`emote-sets/${id}: HTTP ${res.status}`)
        return await res.json()
    } catch (err) {
        if (retry) throw err
        await new Promise(resolve => setTimeout(resolve, 400))
        return getSetData(id, true)
    }
}

const setPreviewCache = new Map()
async function getSetEmotes(id) {
    if (!id || !/^[A-Za-z0-9]+$/.test(id)) throw new Error("Invalid emote set ID")
    const state = await readEmoteState()
    const size = clamp(state.emoteSize)
    const cached = setPreviewCache.get(id)
    if (cached && cached.size === size && Date.now() - cached.at < 10 * 60 * 1000)
        return cached.value

    const data = await getSetData(id)
    const emotes = (data.emotes || [])
        .filter(emote => emote && emote.name && emote.data && emote.data.host && emote.data.host.url)
        .map(emote => ({
            name: emote.name,
            id: emote.id,
            url: `https:${emote.data.host.url}/${size}x.webp`,
            provider: "7tv",
            zeroWidth: isZeroWidthEmote(emote)
        }))
    const value = {
        setId: data.id || id,
        setName: data.name || id,
        count: emotes.length,
        emotes
    }
    setPreviewCache.set(id, { at: Date.now(), size, value })
    return value
}

function twitchChannels(customSet, channelSetting) {
    const channel = new Map()
    customSet.forEach((set, order) => {
        const pref = channelSetting && channelSetting[set.channelId]
        if (!pref || pref.twitchEmote === false) return
        const ref = String(pref.twitchId || pref.twitchLogin || set.twitchId || set.twitchLogin || set.channelName || "").trim()
        if (!/^\d+$/.test(ref) && !/^[A-Za-z0-9_]+$/.test(ref)) return
        const previous = channel.get(set.channelId)
        const value = {
            channelId: set.channelId,
            channelName: set.channelName,
            channelAvatarUrl: set.channelAvatarUrl || "",
            ref,
            priority: order + 1
        }
        channel.set(set.channelId, previous ? { ...previous, ...value } : value)
    })
    return [...channel.values()]
}

function twitchEmoteUrl(emote, size) {
    const url = Array.isArray(emote && emote.urls) ? emote.urls : []
    const wanted = `${size}x`
    return String((url.find(item => item && item.size === wanted)
        || url.find(item => item && item.size === "4x")
        || url.at(-1)
        || {}).url || "").trim()
}

function normalizeTwitchEmote(emote, channel, size) {
    if (!emote || Number(emote.provider) !== 0 || !emote.code) return null
    const url = twitchEmoteUrl(emote, size)
    if (!/^https:\/\/static-cdn\.jtvnw\.net\//i.test(url)) return null
    const id = (url.match(/\/emoticons\/v2\/([^/]+)/) || [])[1] || `twitch:${emote.code}`
    return {
        name: emote.code,
        id,
        url,
        channelId: channel.channelId,
        channelName: channel.channelName,
        channelAvatarUrl: channel.channelAvatarUrl,
        setId: `twitch:${channel.ref}`,
        setName: "Twitch",
        provider: "twitch",
        priority: channel.priority
    }
}

async function getTwitchChannelEmotes(channel, size) {
    const res = await fetchWithTimeout(`${TWITCH_EMOTE_API}/channel/${encodeURIComponent(channel.ref)}/emotes/twitch`)
    if (!res.ok) throw new Error(`Twitch emotes for ${channel.channelName}: HTTP ${res.status}`)
    const data = await res.json()
    if (!Array.isArray(data)) throw new Error(`Twitch emotes for ${channel.channelName}: invalid response`)
    return data.map(emote => normalizeTwitchEmote(emote, channel, size)).filter(Boolean)
}

async function loadEmote() {
    const state = await readEmoteState()
    let customSet = Array.isArray(state.customSets) ? state.customSets : []
    const size = clamp(state.emoteSize)
    const channelSetting = state.channelSettings && typeof state.channelSettings === "object"
        ? state.channelSettings
        : {}
    customSet = await refreshMain(customSet, channelSetting)
    patchEmoteState({ customSets: customSet, channelSettings: channelSetting })

    const enabledSet = customSet.filter(s => s.enabled !== false)
    const id = ["global", ...enabledSet.map(s => s.id)]
    const task = await settleLimited(id, EMOTE_FETCH_CONCURRENCY, setId => getSetData(setId))
    const twitchSource = twitchChannels(customSet, channelSetting)
    const twitchTask = await settleLimited(twitchSource, EMOTE_FETCH_CONCURRENCY, channel => getTwitchChannelEmotes(channel, size))

    const bySourceName = new Map()
    let anyOk = false
    let customSetPreviewChanged = false
    const setFail = []
    task.forEach((item, index) => {
        if (item.status !== "fulfilled") {
            if (index > 0) setFail.push(labelSet(enabledSet[index - 1]) || id[index])
            return
        }

        anyOk = true
        const source = index > 0 ? enabledSet[index - 1] : null
        const channelId = source ? source.channelId : "global"
        const channelName = source ? source.channelName : "Global 7TV"
        const setId = source ? source.id : "global"
        const setName = source ? source.setName : "Global 7TV"
        const channelAvatarUrl = source
            ? normalizeLoadedAvatarUrl(source.channelAvatarUrl
                || item.value.owner?.avatar_url
                || item.value.owner?.avatarUrl)
            : ""
        if (source && (!Array.isArray(source.preview) || source.preview.length < LOADED_SET_PREVIEW_COUNT)) {
            const preview = (item.value.emotes || [])
                .slice(0, LOADED_SET_PREVIEW_COUNT)
                .filter(emote => emote && emote.name && emote.data && emote.data.host && emote.data.host.url)
                .map(emote => ({ name: emote.name, url: `https:${emote.data.host.url}/1x.webp` }))
            if (preview.length > (Array.isArray(source.preview) ? source.preview.length : 0)) {
                source.preview = preview
                customSetPreviewChanged = true
            }
        }
        for (const emote of item.value.emotes || []) {
            if (!emote || !emote.name || !emote.data || !emote.data.host || !emote.data.host.url) continue
            const sourceKey = `${channelId}\0${emote.name}`
            if (bySourceName.has(sourceKey)) continue
            const entry = {
                name: emote.name,
                id: emote.id,
                url: `https:${emote.data.host.url}/${clamp(size)}x.webp`,
                channelId,
                channelName,
                channelAvatarUrl,
                setId,
                setName,
                provider: "7tv",
                priority: index
            }
            if (isZeroWidthEmote(emote)) entry.zeroWidth = true
            bySourceName.set(sourceKey, entry)
        }
    })

    const twitchFail = []
    twitchTask.forEach((item, index) => {
        const source = twitchSource[index]
        if (item.status !== "fulfilled") {
            twitchFail.push(source.channelName || source.ref)
            return
        }
        for (const entry of item.value) {
            const sourceKey = `${entry.channelId}\0${entry.name}`
            if (!bySourceName.has(sourceKey)) bySourceName.set(sourceKey, entry)
        }
    })

    for (const [name, asset] of TWITCH_HYPE_TRAIN_EMOTES) {
        bySourceName.set(`twitch-hype-train\0${name}`, {
            name,
            id: `twitch:hype-train:${name}`,
            url: ext.runtime.getURL(`emotes/${asset}/${clamp(size)}.gif`),
            channelId: "global",
            channelName: "Global 7TV",
            setId: "twitch:hype-train",
            setName: "Hype Train",
            provider: "twitch",
            priority: 0
        })
    }

    if (!anyOk) throw new Error("Could not reach 7TV, check your connection and try again...")
    const emote = Array.from(bySourceName.values())

    const namesByChannel = new Map()
    const overlapChannels = new Set()
    task.forEach((item, index) => {
        if (index === 0 || item.status !== "fulfilled") return
        const source = enabledSet[index - 1]
        const names = namesByChannel.get(source.channelId) || new Set()
        const currentSetNames = new Set()
        for (const emote of item.value.emotes || []) {
            const name = String(emote && emote.name || "").toLowerCase()
            if (!name || currentSetNames.has(name)) continue
            currentSetNames.add(name)
            if (names.has(name)) overlapChannels.add(source.channelId)
            names.add(name)
        }
        namesByChannel.set(source.channelId, names)
    })
    const overlap = Array.from(overlapChannels)
        .map(channelId => (customSet.find(s => s.channelId === channelId) || {}).channelName || channelId)

    const warn = []
    if (setFail.length) warn.push(`Couldn't load ${setFail.join(", ")}; the set may no longer be public...`)
    if (twitchFail.length) warn.push(`Couldn't load Twitch emotes for ${twitchFail.join(", ")}...`)
    if (overlap.length)
        warn.push(`Multiple sets are enabled for ${overlap.join(", ")}, so emotes with the same name may override each other...`)
    const warning = warn.length ? warn.join(" ") : null

    const partial = setFail.length > 0 || twitchFail.length > 0
    const nextState = {
        emoteSet: emote,
        getEmoteAt: Date.now(),
        emoteSetSize: size,
        emoteSetPartial: partial,
        emoteSetKey: cacheKey(customSet, channelSetting),
        lastReWarn: warning
    }
    if (customSetPreviewChanged) nextState.customSets = customSet
    await ext.storage.local.set(nextState)
    patchEmoteState(nextState)

    if (partial) ext.alarms?.create(PARTIAL_RETRY_ALARM, { delayInMinutes: PARTIAL_RETRY_MS / 60000 })
    else ext.alarms?.clear(PARTIAL_RETRY_ALARM)

    try { // notify
        const tab = await ext.tabs.query({})
        await Promise.allSettled(tab.map(item =>
            ext.tabs.sendMessage(item.id, { type: "EMOTES_UPDATED" }).catch(() => { })
        ))
    } catch { }
    return { emotes: emote, warning }
}

function normalizeLoadedAvatarUrl(value) {
    const url = String(value || "").trim()
    if (url.startsWith("//")) return `https:${url}`
    return /^https:\/\//i.test(url) ? url : ""
}


function labelSet(set) {
    if (!set) return null
    return set.setName ? `${set.channelName || ""} – ${set.setName}`.replace(/^ – /, "") : set.label
}

async function settleLimited(items, limit, worker) {
    const out = Array(items.length)
    let next = 0
    const count = Math.max(1, Math.min(limit || 1, items.length || 1))
    await Promise.all(Array.from({ length: count }, async () => {
        while (next < items.length) {
            const index = next++
            try {
                out[index] = { status: "fulfilled", value: await worker(items[index], index) }
            } catch (reason) {
                out[index] = { status: "rejected", reason }
            }
        }
    }))
    return out
}
