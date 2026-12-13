function onboardingFactIcon(kind) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
    svg.classList.add("onboarding-fact-icon")
    svg.setAttribute("viewBox", "0 0 24 24")
    svg.setAttribute("aria-hidden", "true")
    const paths = kind === "local"
        ? ["M3 10.5 12 3l9 7.5", "M5 9v12h14V9", "M9 21v-6h6v6"]
        : kind === "cdn"
            ? ["M4 5h16v14H4z", "m4 16 4-4 3 3 3-3 6 6", "M8.5 9.5h.01"]
            : ["M12 3 20 7v5c0 4.5-3 7.5-8 9-5-1.5-8-4.5-8-9V7l8-4Z", "m8 12 2.5 2.5L16 9"]
    for (const value of paths) {
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
        path.setAttribute("d", value)
        path.setAttribute("fill", "none")
        path.setAttribute("stroke", "currentColor")
        path.setAttribute("stroke-linecap", "round")
        path.setAttribute("stroke-linejoin", "round")
        path.setAttribute("stroke-width", "2")
        svg.appendChild(path)
    }
    return svg
}
function onboardingPickerNavIcon(kind) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
    svg.setAttribute("viewBox", "0 0 24 24")
    svg.setAttribute("aria-hidden", "true")
    const paths = kind === "favorites"
        ? ["m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"]
        : ["M3 12a9 9 0 1 0 3-6.7", "M3 4v5h5", "M12 7v5l3 2"]
    for (const value of paths) {
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
        path.setAttribute("d", value)
        path.setAttribute("fill", kind === "favorites" ? "currentColor" : "none")
        path.setAttribute("stroke", kind === "favorites" ? "none" : "currentColor")
        path.setAttribute("stroke-linecap", "round")
        path.setAttribute("stroke-linejoin", "round")
        path.setAttribute("stroke-width", "2")
        svg.appendChild(path)
    }
    return svg
}
const ONBOARDING_GLOBAL_EMOTES = Object.freeze([
    { name: "SteerR", url: "https://cdn.7tv.app/emote/01FHPDFPMG000DWASEV07BSCYM/2x.webp" },
    { name: "gachiGASM", url: "https://cdn.7tv.app/emote/01FAKVAFMR0002EV4FV3363QF2/2x.webp" },
    { name: "BasedGod", url: "https://cdn.7tv.app/emote/01GF45RANR000BJ4F8N4T65B56/2x.webp" },
    { name: "FeelsDankMan", url: "https://cdn.7tv.app/emote/01GCVYQFF00002V2TK95VWTGZJ/2x.webp" },
    { name: "GuitarTime", url: "https://cdn.7tv.app/emote/01GFB08JM800048HXB8RN3PMP7/2x.webp" },
    { name: "WAYTOODANK", url: "https://cdn.7tv.app/emote/01F6SNN2NG00084KDG590K6YRK/2x.webp" },
    { name: "PartyParrot", url: "https://cdn.7tv.app/emote/01FKXHN0JR0008TM5NY9QEGD84/2x.webp" },
    { name: "AYAYA", url: "https://cdn.7tv.app/emote/01FA841T9R000F2KCFA5ASYWAG/2x.webp" },
    { name: "RoxyPotato", url: "https://cdn.7tv.app/emote/01GF404SJ00003T6Y8KR7ZM4MK/2x.webp" },
    { name: "Stare", url: "https://cdn.7tv.app/emote/01GG6EVR5R000B459ANBH4M6FV/2x.webp" },
    { name: "ppL", url: "https://cdn.7tv.app/emote/01GGAMJWSG0001NC1SF5SDCFW9/2x.webp" },
    { name: "FeelsWeirdMan", url: "https://cdn.7tv.app/emote/01GGAKCS280008AF0TWTNXK2SH/2x.webp" },
    { name: "RebeccaBlack", url: "https://cdn.7tv.app/emote/01GGAKN5M000098X2GFGCJZ597/2x.webp" },
    { name: "AlienDance", url: "https://cdn.7tv.app/emote/01GGA4YJ1R000BT5S1SGB5R6SH/2x.webp" },
    { name: "ApuApustaja", url: "https://cdn.7tv.app/emote/01GGADZG4R000CAJR0D0T9BH4T/2x.webp" }
])
function onboardingWorkflowPreview() {
    const preview = onboardingElement("div", "onboarding-flow-preview")
    const head = onboardingElement("div", "onboarding-flow-head")
    head.appendChild(onboardingElement("strong", "onboarding-flow-title", "Type and render"))
    const stage = onboardingElement("div", "onboarding-flow-stage")
    const message = onboardingElement("div", "onboarding-flow-message")
    const avatar = onboardingElement("span", "onboarding-flow-avatar", "7")
    const bubble = onboardingElement("div", "onboarding-flow-bubble")
    const rendered = onboardingElement("span", "onboarding-flow-rendered")
    const token = onboardingElement("span", "onboarding-flow-token")
    token.append(onboardingImage("", "huggies"), document.createTextNode("HUGGIES"))
    rendered.appendChild(token)
    bubble.append(
        onboardingElement("span", "onboarding-flow-prefix", "I love "),
        onboardingElement("span", "onboarding-flow-raw", "HUGGIES"),
        rendered,
        onboardingElement("span", "onboarding-flow-suffix", "!")
    )
    message.append(avatar, bubble)
    const suggestion = onboardingElement("div", "onboarding-flow-suggestion")
    suggestion.append(onboardingImage("", "huggies"), onboardingElement("span", "", "HUGGIES"), onboardingElement("small", "", "7TV emote"))
    stage.append(message, suggestion)
    preview.append(head, stage)
    requestAnimationFrame(() => playOnboardingWorkflow(stage))
    return preview
}
function playOnboardingWorkflow(stage) {
    if (!stage) return
    stage.classList.remove("is-playing")
    if (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches) {
        stage.classList.add("is-playing")
        return
    }
    void stage.offsetWidth
    stage.classList.add("is-playing")
}
function pickerPreview() {
    const preview = onboardingElement("div", `onboarding-picker-preview${onboardingPrefs.pickerLayout === "sidebar" ? " sidebar" : ""}`)
    const toolbar = onboardingElement("div", "onboarding-picker-toolbar")
    toolbar.append(
        onboardingElement("div", "onboarding-picker-search", "Search emotes or channels"),
        onboardingElement("div", "onboarding-picker-sort", "Channel order"),
        onboardingElement("span", "onboarding-picker-close")
    )
    preview.appendChild(toolbar)
    const nav = onboardingElement("div", "onboarding-picker-nav")
    const channelMap = new Map()
    for (const emote of loadedEmoteList) {
        const id = String(emote.channelId || "global")
        if (id === "global" || channelMap.has(id)) continue
        channelMap.set(id, { name: emote.channelName || id, avatarUrl: emote.channelAvatarUrl || "" })
    }
    const categories = [
        { name: "Favorites", short: "", iconKind: "favorites" },
        { name: "Frequently used", short: "", iconKind: "frequent" },
        { name: "Global", short: "G", avatarUrl: ext.runtime.getURL("icons/icon.svg") },
        ...Array.from(channelMap.values()).slice(0, 3).map(channel => ({
            ...channel,
            short: channel.name.slice(0, 2).toUpperCase()
        }))
    ]
    const categoryLimit = onboardingPrefs.pickerLayout === "sidebar" ? 4 : 6
    for (const category of categories.slice(0, categoryLimit)) {
        const item = onboardingElement("span")
        item.title = category.name
        if (category.avatarUrl) {
            const image = document.createElement("img")
            image.referrerPolicy = "no-referrer"
            image.src = category.avatarUrl
            image.alt = ""
            item.appendChild(image)
        } else if (category.iconKind) item.appendChild(onboardingPickerNavIcon(category.iconKind))
        else item.appendChild(onboardingElement("i", "", category.short))
        if (onboardingPrefs.pickerLayout === "tabs") item.appendChild(document.createTextNode(category.name))
        nav.appendChild(item)
    }
    const body = onboardingElement("div", "onboarding-picker-body")
    body.appendChild(onboardingElement("strong", "", "Global 7TV"))
    const grid = onboardingElement("div", "onboarding-picker-grid")
    const emotes = ONBOARDING_GLOBAL_EMOTES.slice(0, 5)
    for (let i = 0; i < 5; i++) {
        const button = onboardingElement("button", "onboarding-picker-emote")
        button.type = "button"
        const emote = emotes[i]
        const image = onboardingImage("", "loaded")
        image.referrerPolicy = "no-referrer"
        image.src = emote.url
        const name = emote.name
        image.alt = name
        button.title = `${name} · Global 7TV`
        const provider = typeof makeProviderIcon === "function"
            ? makeProviderIcon(emote || { provider: "7tv" })
            : onboardingElement("span", "onboarding-picker-provider")
        provider.className = "onboarding-picker-provider"
        provider.setAttribute("aria-hidden", "true")
        if (!provider.firstElementChild) {
            const providerImage = document.createElement("img")
            providerImage.referrerPolicy = "no-referrer"
            providerImage.src = ext.runtime.getURL("icons/icon.svg")
            providerImage.alt = ""
            provider.appendChild(providerImage)
        }
        button.append(
            image,
            onboardingElement("span", "onboarding-picker-name", name),
            provider,
            onboardingElement("span", "onboarding-picker-favorite", "☆")
        )
        button.addEventListener("click", () => {
            grid.querySelectorAll(".onboarding-picker-emote").forEach(item => item.classList.remove("is-picked"))
            button.classList.add("is-picked")
            preview.classList.remove("is-picked")
            void preview.offsetWidth
            preview.classList.add("is-picked")
        })
        grid.appendChild(button)
    }
    body.appendChild(grid)
    preview.append(nav, body)
    return preview
}
function renderPickerOnboarding(container) {
    container.appendChild(onboardingIntro(
        "The magnifying-glass button opens beside a focused text field. Search, favorite, and recent-use data stay on this device."
    ))
    const fields = onboardingFields()
    fields.appendChild(onboardingCheckbox("Show the in-page picker", "pickerEnabled"))
    const choices = onboardingElement("div", "onboarding-choice-grid")
    for (const [value, title, description] of [
        ["tabs", "Horizontal tabs", "Categories run across the top"],
        ["sidebar", "Vertical sidebar", "Compact shortcuts run down the left"]
    ]) {
        const button = onboardingElement("button", `onboarding-choice${onboardingPrefs.pickerLayout === value ? " is-selected" : ""}`)
        button.type = "button"
        button.append(onboardingElement("strong", "", title), onboardingElement("span", "", description))
        button.addEventListener("click", () => {
            onboardingPrefs.pickerLayout = value
            persistOnboardingSession().catch(() => { })
            choices.querySelectorAll(".onboarding-choice").forEach(choice =>
                choice.classList.toggle("is-selected", choice === button))
            preview.replaceChildren(pickerPreview())
        })
        choices.appendChild(button)
    }
    fields.append(choices)
    const preview = onboardingElement("div", "onboarding-preview")
    preview.classList.add("onboarding-live-preview")
    preview.appendChild(pickerPreview())
    fields.appendChild(preview)
    container.appendChild(fields)
}
