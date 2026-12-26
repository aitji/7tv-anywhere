init().catch(error => {
    console.error("Could not initialize popup", error)
    if (popupReady) {
        showFeedback(errorText(error), true)
        return
    }
    popup.hidden = true
    const failure = $("startup-error")
    failure.hidden = false
    failure.querySelector("button").addEventListener("click", () => location.reload())
}).finally(() => {
    popup.inert = false
    popup.setAttribute("aria-busy", "false")
})
