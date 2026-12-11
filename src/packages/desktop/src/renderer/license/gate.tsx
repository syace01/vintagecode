// The free-key gate.
//
// VintageCode is free. A user gets a key by completing one Work.ink gate, and the
// key that comes back is a signed lease bound to this device. There are no
// plans, no upgrade buttons, and no payment forms in the app.
//
// Flow:
//   1. stored lease -> verify offline -> straight in
//   2. "Get a free key" -> open <license>/v1/gate/workink/start?uid=<device>
//   3. Work.ink postbacks the server, the server stashes a key for this device
//   4. the gate polls /v1/claim?uid=<device>, receives the key, activates, stores
//      the lease, and the app opens
//
// The server URL and public key are compile-time constants (license/config.ts).

import { useLanguage } from "@opencode/app/desktop"
import { Show, For, createEffect, createSignal, onCleanup, onMount, type JSX } from "solid-js"
import type { ElectronAPI } from "../api-types"
import {
  ACTIVATE_TIMEOUT_MS,
  CLAIM_POLL_MS,
  CLAIM_TIMEOUT_MS,
  CLAIM_URL,
  GATE_START,
  LICENSE_KEYS,
  LICENSE_KID,
  LICENSE_PUBLIC_KEY,
  LICENSE_URL,
  SITE_URL,
  STATUS_URL,
  STORAGE,
} from "./config"
import {
  canStartGate,
  checkedLabel,
  clearOfflineFailure,
  checkRunning,
  cleanDeviceName,
  errorCode,
  expiringSoon,
  expiryParts,
  graceLeft,
  NAME_MAX,
  normalizeKey,
  remaining,
  statusFresh,
  type GatePhase,
} from "./display"
import { createKeyServerClient } from "./gate-net"
import { verifyLease, type Claims } from "./verify"

// One client for the three calls to the key server, so the breaker sees every one of them. It lives outside the
// component: a second card for the same page must not start with a fresh allowance of failures.
const keyServer = createKeyServerClient({ fetch: (input, init) => fetch(input, init) })

type Phase = GatePhase

type Ladder = {
  checkpoints: number
  tierMax: number
  hours: number
  nextHours: number
  steps: number[]
}

const ERRORS: Record<string, string> = {
  no_seats: "license.error.noSeats",
  expired: "license.error.expired",
  revoked: "license.error.revoked",
  bad_request: "license.error.badRequest",
  bad_lease: "license.error.badLease",
  invalid_key: "license.error.invalidKey",
  too_many: "license.error.tooMany",
  server: "license.error.server",
  gate_unconfigured: "license.error.gateUnconfigured",
}

// The server answers these when the fault is on its side: a limiter, a missing migration, a
// dependency having a bad day. A gate the user already completed must not be thrown away because of
// one of those, so the poll keeps trying until its deadline instead of stopping on the first one.
const TRANSIENT = new Set([429, 500, 502, 503, 504])

// A double click, or a gate resumed after a restart, can ask for the ladder twice in a row. The
// answer changes at most once a day, so a 30-second copy is safe and saves a round trip.
let statusCache: { uid: string; at: number; data: Partial<Ladder> } | undefined

export function LicenseGate(props: { api: ElectronAPI; children: JSX.Element }) {
  const language = useLanguage()
  const [phase, setPhase] = createSignal<Phase>("checking")
  const [claims, setClaims] = createSignal<Claims>()
  const [input, setInput] = createSignal("")
  const [error, setError] = createSignal<string | undefined>("")
  const [code, setCode] = createSignal("")
  const [notice, setNotice] = createSignal<string | undefined>("")
  const [showKey, setShowKey] = createSignal(false)
  const [elapsed, setElapsed] = createSignal(0)
  const [ladder, setLadder] = createSignal<Ladder>()
  const [copied, setCopied] = createSignal(false)
  const [canRetry, setCanRetry] = createSignal(false)
  const [pastDue, setPastDue] = createSignal(false)
  const [noSeats, setNoSeats] = createSignal(false)
  const [deviceName, setDeviceName] = createSignal("")
  const [draftName, setDraftName] = createSignal("")
  const [editingName, setEditingName] = createSignal(false)
  const [revealed, setRevealed] = createSignal(false)
  const [checkedAt, setCheckedAt] = createSignal(0)
  // Hours left in the offline grace, 0 when the app opened on a live lease.
  const [grace, setGrace] = createSignal(0)

  let poll: ReturnType<typeof setInterval> | undefined
  let copiedTimer: ReturnType<typeof setTimeout> | undefined
  let firstAction: HTMLButtonElement | undefined
  let keyField: HTMLInputElement | undefined
  // When the wait for a key began, for the timing line. 0 when no gate is running.
  let gateStarted = 0
  let attempted = ""

  // One network step at a time. While one runs, nothing that would start a second can be pressed,
  // and the card says which step holds the buttons.
  const busy = () => checkRunning(phase()) !== undefined

  // The card can be finished with a keyboard: focus lands on the first action when the card opens,
  // and moves into the key field when the field is asked for. The focus is queued because on the
  // first pass the node does not exist yet. It lands once, so a failed attempt does not pull the
  // cursor away from the retry button.
  let landed = false
  createEffect(() => {
    if (phase() !== "locked" || showKey() || landed) return
    landed = true
    queueMicrotask(() => firstAction?.focus())
  })

  createEffect(() => {
    if (!showKey()) return
    queueMicrotask(() => keyField?.focus())
  })

  // Three cases wear the same card frame and each needs its own first line: a first run, a key that
  // ran out, and a key that is already on three devices.
  const heading = () =>
    noSeats()
      ? language.t("license.noSeats.title")
      : pastDue()
        ? language.t("license.pastDue.title")
        : language.t("license.title")
  const subhead = () =>
    noSeats()
      ? language.t("license.noSeats.copy")
      : pastDue()
        ? language.t("license.pastDue.copy")
        : language.t("license.copy")

  function applyLadder(data: Partial<Ladder>) {
    if (typeof data.checkpoints !== "number" || typeof data.tierMax !== "number") return
    if (typeof data.hours !== "number" || typeof data.nextHours !== "number") return

    setLadder({
      checkpoints: data.checkpoints,
      tierMax: data.tierMax,
      hours: data.hours,
      nextHours: data.nextHours,
      steps: Array.isArray(data.steps) && data.steps.length > 0 ? data.steps : [data.hours],
    })
  }

  async function refreshLadder() {
    const uid = device()

    if (statusCache && statusCache.uid === uid && statusFresh(statusCache.at)) {
      applyLadder(statusCache.data)
      return
    }

    try {
      const response = await keyServer.request(STATUS_URL(uid))
      if (!response.ok) return
      const data = (await response.json()) as Partial<Ladder>
      statusCache = { uid, at: Date.now(), data }
      applyLadder(data)
    } catch {
      // The ladder is informational; a dropped fetch must not block the gate.
    }
  }

  function device(): string {
    let id = localStorage.getItem(STORAGE.device)

    if (!id) {
      id = `vc-${crypto.randomUUID().replace(/-/g, "")}`
      localStorage.setItem(STORAGE.device, id)
    }

    return id
  }

  // Every failure also goes to the run's license.log with its code, so support can match a report
  // to a line. A missing log line must never hold up the gate, so the promise is not awaited.
  function report() {
    try {
      void props.api.logGateError(code(), error() ?? "").catch(() => undefined)
    } catch {
      // A gate must still show its error when the log bridge is missing.
    }
  }

  // A check that ends well is worth a time stamp. The chip says when this machine last saw the
  // lease verify, so a key carried over from a week ago does not look freshly checked.
  function markChecked() {
    const at = Date.now()
    localStorage.setItem(STORAGE.checkedAt, String(at))
    setCheckedAt(at)
  }

  // A gate that takes four minutes is a network problem, not a user problem, and the run's log is
  // where that becomes visible. The wait start is the anchor, so a gate resumed after a restart
  // reports the whole wait, not the part since the restart. A pasted key has no wait to report.
  function reportTiming(outcome: string) {
    const started = gateStarted
    gateStarted = 0
    if (started <= 0) return

    try {
      void props.api.logGateTiming(Math.round((Date.now() - started) / 1000), outcome).catch(() => undefined)
    } catch {
      // A timing line must never hold up a gate.
    }
  }

  function stopPoll() {
    if (poll !== undefined) {
      clearInterval(poll)
      poll = undefined
    }
    setElapsed(0)
  }

  // A gate that was started but whose key never reached this window. The key itself waits on the
  // server; this only remembers when the wait began, and forgets it once the wait is past its
  // deadline. Nothing secret is stored.
  function pendingGate(): number {
    const at = Number(localStorage.getItem(STORAGE.pending) ?? 0)

    if (!Number.isFinite(at) || at <= 0 || Date.now() - at >= CLAIM_TIMEOUT_MS) {
      localStorage.removeItem(STORAGE.pending)
      return 0
    }

    return at
  }

  // A gate finished before a crash leaves its key on the server for this device. Take the wait up
  // again instead of sending the visitor through a second gate.
  function resumePending(): boolean {
    const at = pendingGate()

    if (at <= 0) return false

    setPhase("waiting")
    setNotice(language.t("license.resumed"))
    setElapsed(Math.floor((Date.now() - at) / 1000))
    watchForKey(at)
    return true
  }

  onCleanup(stopPoll)
  onCleanup(() => {
    if (copiedTimer !== undefined) clearTimeout(copiedTimer)
  })

  // The id is 35 characters of hex that nobody can retype without a mistake, and
  // support asks for it exactly. Copy it, then say so for two seconds.
  async function copyDevice() {
    const ok = await props.api
      .writeClipboardText(device())
      .then(() => true)
      .catch(() => false)

    if (!ok) return

    setCopied(true)
    if (copiedTimer !== undefined) clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => setCopied(false), 2000)
  }

  // A name is only a label for this machine: it is stored here and never sent. A blank draft
  // removes it, so the row goes back to the un-named wording instead of holding an empty string.
  function saveName() {
    const clean = cleanDeviceName(draftName())

    if (clean) localStorage.setItem(STORAGE.name, clean)
    else localStorage.removeItem(STORAGE.name)

    setDeviceName(clean)
    setEditingName(false)
  }

  function openName() {
    setDraftName(deviceName())
    setEditingName(true)
  }

  onMount(() => {
    // A network that comes back makes an offline line untrue. Clear it, so the card works again without a restart.
    const online = () => {
      const current = { code: code() || undefined, error: error() ?? "" }

      if (clearOfflineFailure(current, errorCode("offline")) === current) return
      setCode("")
      setError("")
    }

    window.addEventListener("online", online)
    onCleanup(() => window.removeEventListener("online", online))
  })

  onMount(async () => {
    // The hidden `--gate-reset` launch clears the stored licence once, so a test can start from the
    // first-run card: the lease, the pending-gate note and the last check time, and nothing else.
    // The device name and id are left alone, because they belong to the machine, not to a key.
    if (props.api.getWindowBootstrap().gateResetRequested) {
      localStorage.removeItem(STORAGE.lease)
      localStorage.removeItem(STORAGE.pending)
      localStorage.removeItem(STORAGE.checkedAt)
    }

    // The name lives on this machine only, so it is read before any network work.
    setDeviceName(localStorage.getItem(STORAGE.name) ?? "")
    // The last good check is local as well, so the chip can show it before any network answer.
    setCheckedAt(Number(localStorage.getItem(STORAGE.checkedAt) ?? 0))

    // Dev-only escape hatch for working on the app itself; compiled out of
    // production bundles because import.meta.env.DEV is false there.
    if (import.meta.env.DEV && import.meta.env.VITE_VINTAGECODE_LICENSE_BYPASS === "1") {
      setPhase("ready")
      return
    }

    const stored = localStorage.getItem(STORAGE.lease)

    if (!stored) {
      void refreshLadder()
      if (resumePending()) return

      setPhase("locked")
      return
    }

    const result = await verifyLease(stored, LICENSE_PUBLIC_KEY, { hwid: device(), keys: LICENSE_KEYS })

    if (result.ok) {
      markChecked()
      setClaims(result.claims)
      setPhase("ready")
      return
    }

    // A lease that only fails because the clock says it ended can still open the app for the day
    // after the last check that passed. The stored check time is read here and never written, so
    // the window closes on its own, and the lease stays where it is: the next start lands in this
    // branch again until the window is spent, then the card says the key ended.
    // A key from a finished gate outranks the window: the user did that work, and a fresh key is
    // worth more than a day of grace. So the window is taken only when nothing is waiting.
    const waiting = pendingGate() > 0
    const left = result.reason === "expired" && !waiting ? graceLeft(checkedAt()) : 0

    if (left > 0) {
      setGrace(Math.ceil(left / 3_600_000))
      setPhase("ready")
      return
    }

    // Expired leases are the normal case; a bad signature is not. Either way
    // the stored token is useless, and the gate asks for a key.
    localStorage.removeItem(STORAGE.lease)
    void refreshLadder()

    // A key from a finished gate may still wait for this device, and it is worth more than the
    // sentence about the lease that just expired.
    if (resumePending()) return

    // An expired lease is not a mistake the user made, so the card says the time ran out and
    // points at the key page instead of showing the first-run wording with an error line.
    setPastDue(result.reason === "expired")
    setNotice("")
    setPhase("locked")
  })

  async function activate(raw: string) {
    const value = normalizeKey(raw)
    setCanRetry(false)
    setPastDue(false)
    setNoSeats(false)

    if (!value) {
      setCode(errorCode("empty_key"))
      setError(language.t("license.error.empty"))
      report()
      return
    }

    // The key the poll received never passes through the input box, so the retry button needs the
    // last key this card tried, not the text someone typed.
    attempted = value

    setPhase("activating")
    setError("")
    setNotice(language.t("license.activating"))

    try {
      const response = await keyServer.request(`${LICENSE_URL}/v1/activate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: value, hwid: device() }),
        // A check that hangs must end in the card's error line and its Retry button, not in a dead button.
        signal: AbortSignal.timeout(ACTIVATE_TIMEOUT_MS),
      })

      const data = (await response.json().catch(() => ({}))) as {
        lease?: string
        error?: string
      }

      if (!response.ok) {
        const key = ERRORS[data.error ?? ""]
        // The server has a verdict, so taking the same key up again cannot help.
        localStorage.removeItem(STORAGE.pending)
        setPastDue(false)
        setNoSeats(data.error === "no_seats")
        setPhase("locked")
        setNotice("")
        reportTiming(`refused_${response.status}`)
        setCode(errorCode(data.error ?? `http_${response.status}`))
        setError(key ? language.t(key) : language.t("license.error.generic", { status: response.status }))
        report()
        return
      }

      if (!data.lease) {
        setPhase("locked")
        setNotice("")
        reportTiming("no_lease")
        setCode(errorCode("no_lease"))
        setError(language.t("license.error.noLease"))
        report()
        return
      }

      const verified = await verifyLease(data.lease, LICENSE_PUBLIC_KEY, { hwid: device(), keys: LICENSE_KEYS })

      if (!verified.ok) {
        // The server already spent this key, so a resume would wait for nothing.
        localStorage.removeItem(STORAGE.pending)
        setPhase("locked")
        setNotice("")
        // The verifier names the fault, so support gets `E-DEVICE` for a lease minted for another
        // machine instead of one flat "verify" code for every way a lease can fail.
        reportTiming(`verify_${verified.reason}`)
        setCode(errorCode(verified.reason))
        // A wrong clock has a fix the person can do, so it gets its own sentence instead of the name of the fault.
        setError(
          verified.reason === "clock"
            ? language.t("license.error.clock")
            : `${language.t("license.error.verify")} (${verified.reason})`,
        )
        report()
        return
      }

      localStorage.setItem(STORAGE.lease, data.lease)
      // The key is now a lease on this device, so there is nothing left to resume.
      localStorage.removeItem(STORAGE.pending)
      markChecked()
      setClaims(verified.claims)
      setNotice("")
      setPhase("ready")
      // After the lease is stored, not before: a full or disabled storage throws, and the line must
      // then say the gate failed rather than that it handed over a key.
      reportTiming("key_received")
    } catch {
      setPhase("locked")
      setNotice("")
      // `failed`, not `network`: this catch also covers a 200 that does not parse and a lease that
      // cannot be stored, and the log should not blame the network for a full disk.
      reportTiming("failed")
      // The last key this card tried is kept, so the same call can be made again without a paste.
      setCanRetry(true)
      setCode(errorCode("network"))
      // After five failures the server is left alone for a minute: say that, not "check your connection".
      setError(language.t(keyServer.isOpen() ? "license.error.serverDown" : "license.error.unreachable"))
      report()
    }
  }

  async function startFree() {
    // A gate that cannot reach the network mints nothing, and the browser page it opens only
    // shows a network error. Say so on the card instead, and leave the phase alone so the button
    // is there to press once the network is back.
    if (!canStartGate(typeof navigator === "undefined" ? undefined : navigator.onLine)) {
      setCode(errorCode("offline"))
      setError(language.t("license.error.offline"))
      report()
      return
    }

    stopPoll()
    setPastDue(false)
    setNoSeats(false)
    setPhase("waiting")
    setError("")
    setNotice("")
    void refreshLadder()

    const opened = await props.api.openBrowser(GATE_START(device())).catch(() => false)

    if (!opened) {
      setPhase("locked")
      setCode(errorCode("browser"))
      setError(language.t("license.error.browser"))
      report()
      return
    }

    const startedAt = Date.now()
    localStorage.setItem(STORAGE.pending, String(startedAt))
    setElapsed(0)
    watchForKey(startedAt)
  }

  // Polls /v1/claim from `startedAt` until the deadline. A fresh gate and a wait resumed after a
  // restart share it, so both end the same way.
  function watchForKey(startedAt: number) {
    gateStarted = startedAt
    const deadline = startedAt + CLAIM_TIMEOUT_MS

    poll = setInterval(async () => {
      if (Date.now() > deadline) {
        stopPoll()
        localStorage.removeItem(STORAGE.pending)
        setPhase("locked")
        reportTiming("timeout")
        setCode(errorCode("timeout"))
        setError(language.t("license.error.timeout") ?? "")
        report()
        return
      }

      setElapsed(Math.floor((Date.now() - startedAt) / 1000))

      try {
        const response = await keyServer.request(CLAIM_URL(device()))

        if (response.status === 202) {
          applyLadder((await response.json()) as Partial<Ladder>)
          // Any answer means the server is reachable again, and a resumed wait has been picked up.
          setNotice("")
          return
        }

        if (!response.ok) {
          // A 5xx or a 429 is the server's problem, not a verdict on the gate the user already
          // finished. Keep polling; the deadline above is what ends the wait.
          if (TRANSIENT.has(response.status)) {
            setNotice(language.t("license.error.server"))
            return
          }

          stopPoll()
          localStorage.removeItem(STORAGE.pending)
          setPhase("locked")
          reportTiming(`claim_${response.status}`)
          setCode(errorCode(`claim_${response.status}`))
          setError(language.t("license.error.claimStatus", { status: response.status }) ?? "")
          report()
          return
        }

        const data = (await response.json()) as { ready?: boolean; key?: string } & Partial<Ladder>

        if (data.ready && data.key) {
          stopPoll()
          applyLadder(data)
          await activate(data.key)
        }
      } catch {
        // A dropped poll is not a failed gate; keep waiting until the deadline.
      }
    }, CLAIM_POLL_MS)
  }

  // A key is copied from the key page, so the field can take it from the clipboard in one press.
  // A blocked clipboard leaves the field as it was; typing and a pasted key both still work.
  async function pasteKey() {
    try {
      const text = await navigator.clipboard.readText()

      if (!text.trim()) return

      setInput(text.trim())
      setShowKey(true)
      setError("")
    } catch {
      // No clipboard permission, or nothing in it: the field stays as it was.
    }
  }

  function cancel() {
    reportTiming("cancelled")
    stopPoll()
    localStorage.removeItem(STORAGE.pending)
    setPhase("locked")
    setError("")
    setNotice("")
  }

  function signOut() {
    localStorage.removeItem(STORAGE.lease)
    localStorage.removeItem(STORAGE.checkedAt)
    setGrace(0)
    setCheckedAt(0)
    setClaims(undefined)
    setPhase("locked")
    setNotice("")
  }

  return (
    <>
      <style>{CSS}</style>

      <Show
        when={phase() === "ready"}
        fallback={
          <div class="fc-gate">
            <div class="fc-gate-card">
              <div class="fc-gate-brand">
                <span class="fc-gate-dot" />
                <span>{language.t("license.brand")}</span>
              </div>

              <h1 class="fc-gate-title">{heading()}</h1>
              <p class="fc-gate-copy">{subhead()}</p>

              <Show when={pastDue()}>
                <p class="fc-gate-note">
                  <button
                    class="fc-gate-link"
                    onClick={() => props.api.openExternal(`${SITE_URL}/#key`)}
                  >
                    {language.t("license.pastDue.link")}
                  </button>
                </p>
              </Show>

              <Show when={ladder()}>
                {(value) => (
                  <div class="fc-gate-ladder">
                    <div class="fc-gate-ladder-row">
                      <For each={value().steps}>
                        {(hours, index) => (
                          <span
                            class="fc-gate-step"
                            classList={{ "fc-gate-step-on": index() < value().checkpoints }}
                          >
                            {hours}h
                          </span>
                        )}
                      </For>
                    </div>
                    <div class="fc-gate-ladder-note">
                      {value().checkpoints === 0
                        ? language.t("license.ladder.empty", { hours: value().steps[0] ?? value().hours })
                        : value().nextHours > 0
                          ? language.t("license.ladder.next", { hours: value().nextHours })
                          : language.t("license.ladder.max", { hours: value().hours })}
                    </div>
                    <Show when={value().checkpoints > 0}>
                      <div class="fc-gate-ladder-note">
                        {language.t("license.ladder.checkpoint", {
                          at: value().checkpoints,
                          total: value().tierMax,
                          hours: value().hours,
                        })}
                      </div>
                    </Show>
                  </div>
                )}
              </Show>

              <Show when={phase() === "checking"}>
                <p class="fc-gate-note">
                  <span class="fc-gate-spinner" /> {language.t("license.checking")}
                </p>
              </Show>

              <Show when={phase() !== "checking"}>
                <div class="fc-gate-actions">
                  <button
                    ref={(element) => (firstAction = element)}
                    class="fc-gate-primary"
                    onClick={() => void startFree()}
                    disabled={phase() === "waiting" || busy()}
                    title={busy() ? language.t("license.blocked") : undefined}
                  >
                    {phase() === "waiting"
                      ? elapsed() > 0
                        ? language.t("license.waiting.progress", { seconds: elapsed() })
                        : language.t("license.waiting")
                      : language.t("license.getKey")}
                  </button>

                  <Show when={phase() === "waiting"}>
                    <button class="fc-gate-secondary" onClick={cancel}>
                      {language.t("license.cancel")}
                    </button>
                  </Show>

                  <Show when={phase() !== "waiting"}>
                    <button
                      class="fc-gate-secondary"
                      aria-expanded={showKey()}
                      onClick={() => setShowKey(!showKey())}
                    >
                      {showKey() ? language.t("license.hideKey") : language.t("license.haveKey")}
                    </button>
                  </Show>
                </div>

                <Show when={showKey() || phase() === "activating"}>
                  <div class="fc-gate-form">
                    <input
                      ref={(element) => (keyField = element)}
                      class="fc-gate-input"
                      type={revealed() ? "text" : "password"}
                      value={input()}
                      spellcheck={false}
                      autocomplete="off"
                      aria-label={language.t("license.keyField")}
                      placeholder={language.t("license.placeholder")}
                      onInput={(event) => setInput(event.currentTarget.value)}
                      onKeyDown={(event) => {
                        // Escape closes the field, unless a check owns it.
                        if (event.key === "Escape" && !busy()) {
                          setShowKey(false)
                          return
                        }
                        // Enter in the field must obey the same block as the button beside it, or a
                        // second activate spends the key while the first one is still in flight.
                        if (event.key !== "Enter" || busy()) return
                        void activate(input())
                      }}
                    />
                    <button
                      class="fc-gate-primary fc-gate-inline"
                      onClick={() => void activate(input())}
                      disabled={busy()}
                      title={busy() ? language.t("license.blocked") : undefined}
                    >
                      {language.t("license.activate")}
                    </button>
                    {/* A key is long and easy to mistype, so it starts masked and can be read back. */}
                    <button class="fc-gate-link" onClick={() => setRevealed(!revealed())}>
                      {revealed() ? language.t("license.hide") : language.t("license.show")}
                    </button>
                    <button class="fc-gate-link" onClick={() => void pasteKey()}>
                      {language.t("license.paste")}
                    </button>
                  </div>
                </Show>

                <Show when={busy()}>
                  <p class="fc-gate-note fc-gate-blocked">{language.t("license.blocked")}</p>
                </Show>

                <Show when={notice()}>
                  <p class="fc-gate-note" aria-live="polite">
                    <Show when={phase() === "activating"}>
                      <span class="fc-gate-spinner" />
                    </Show>
                    {notice()}
                  </p>
                </Show>

                <Show when={error()}>
                  <p class="fc-gate-error" role="alert">
                    <Show when={!noSeats()}>{error()} </Show>
                    <span class="fc-gate-code">{code()}</span>
                  </p>
                </Show>

                <Show when={canRetry()}>
                  <div class="fc-gate-actions fc-gate-retry">
                    <button class="fc-gate-secondary" onClick={() => void activate(attempted)}>
                      {language.t("license.retry")}
                    </button>
                  </div>
                </Show>
              </Show>

              <div class="fc-gate-name-row">
                <Show
                  when={editingName()}
                  fallback={
                    <>
                      <span class="fc-gate-device-name">
                        {deviceName() || language.t("license.deviceName.none")}
                      </span>
                      <button class="fc-gate-link" onClick={openName}>
                        {deviceName()
                          ? language.t("license.deviceName.edit")
                          : language.t("license.deviceName.add")}
                      </button>
                    </>
                  }
                >
                  <input
                    class="fc-gate-input fc-gate-name-input"
                    value={draftName()}
                    maxlength={NAME_MAX}
                    spellcheck={false}
                    autocomplete="off"
                    autofocus
                    placeholder={language.t("license.deviceName.placeholder")}
                    onInput={(event) => setDraftName(event.currentTarget.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") saveName()
                      if (event.key === "Escape") setEditingName(false)
                    }}
                  />
                  <button class="fc-gate-primary fc-gate-inline" onClick={saveName}>
                    {language.t("license.deviceName.save")}
                  </button>
                  <button class="fc-gate-secondary fc-gate-inline" onClick={() => setEditingName(false)}>
                    {language.t("license.deviceName.cancel")}
                  </button>
                </Show>
              </div>

              <div class="fc-gate-device-row">
                <span>{language.t("license.claimCode")}</span>
                <span class="fc-gate-device">{device()}</span>
                <button class="fc-gate-copyid" onClick={() => void copyDevice()}>
                  {copied() ? language.t("license.copied") : language.t("license.copyId")}
                </button>
              </div>

              <div class="fc-gate-foot">
                <span>{language.t("license.foot")}</span>
                <button class="fc-gate-link" onClick={() => props.api.openExternal(`${SITE_URL}/#key`)}>
                  {language.t("license.why")}
                </button>
              </div>

              <p class="fc-gate-legal">{language.t("license.legal")}</p>
              {/* The About panel sits behind this card, so a user who cannot pass the gate cannot
                  read the id there. Support asks for it exactly when the gate fails, so it is here
                  too, from the same constant that verifies the lease. */}
              <p class="fc-gate-legal">{language.t("license.keyId", { kid: LICENSE_KID })}</p>
            </div>
          </div>
        }
      >
        <Show when={grace()}>
          {(hours) => (
            <div class="fc-gate-chip fc-gate-chip-grace">
              <span class="fc-gate-dot" />
              <span>{language.t("license.chip.grace", { hours: hours() })}</span>
              {/* The window is not a key, so the chip says so and offers the way back to the card. */}
              <button onClick={signOut}>{language.t("license.signOut")}</button>
            </div>
          )}
        </Show>
        <Show when={claims()}>
          {(value) => {
            const left = () => remaining(value().exp)
            return (
              <div
                class="fc-gate-chip"
                classList={{ "fc-gate-chip-low": left().low }}
                title={`${value().kid.slice(0, 8)}`}
              >
                <span class="fc-gate-dot" />
                <span>
                  {left().low
                    ? language.t("license.chip.low", {
                        plan: value().plan,
                        minutes: left().hours * 60 + left().minutes,
                      })
                    : language.t("license.chip.detail", {
                        plan: value().plan,
                        hours: left().hours,
                        minutes: left().minutes,
                      })}
                </span>
                <Show when={!left().expired}>
                  <span class="fc-gate-chip-until">{language.t("license.chip.until", expiryParts(value().exp))}</span>
                </Show>
                <Show when={checkedLabel(checkedAt())}>
                  {(label) => (
                    <span class="fc-gate-chip-checked">
                      {language.t("license.checked", { time: label() })}
                    </span>
                  )}
                </Show>
                <Show when={expiringSoon(value().exp)}>
                  <button
                    class="fc-gate-chip-warn"
                    title={language.t("license.chip.warn")}
                    onClick={() => props.api.openExternal(`${SITE_URL}/#key`)}
                  >
                    {language.t("license.chip.getKey")}
                  </button>
                </Show>
                <button onClick={signOut}>{language.t("license.signOut")}</button>
              </div>
            )
          }}
        </Show>
        {props.children}
      </Show>
    </>
  )
}

const CSS = `
.fc-gate {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--background-base, #0b0d10);
  color: var(--text-base, #e8eaed);
  z-index: 50;
  padding: 24px;
}

.fc-gate-card {
  width: min(460px, 100%);
  border: 1px solid var(--border-weak-base, #1f242b);
  border-radius: 18px;
  background: var(--surface-base, #0d1014);
  padding: 32px;
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.5);
}

.fc-gate-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--text-weak, #9aa3ad);
  text-transform: uppercase;
}

.fc-gate-dot {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  background: #24e07a;
  box-shadow: 0 0 12px #24e07a;
}

.fc-gate-title {
  margin: 22px 0 10px;
  font-size: 28px;
  line-height: 1.15;
  letter-spacing: -0.02em;
}

.fc-gate-copy {
  margin: 0 0 22px;
  color: var(--text-weak, #9aa3ad);
  font-size: 14px;
  line-height: 1.55;
}

.fc-gate-link {
  appearance: none;
  border: 0;
  background: transparent;
  padding: 0;
  color: var(--text-weak, #9aa3ad);
  font-size: 11px;
  text-decoration: underline;
  cursor: pointer;
  white-space: nowrap;
}

.fc-gate-link:hover { color: var(--text-base, #e8eaed); }

.fc-gate-ladder {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: -6px 0 20px;
}

.fc-gate-ladder-row {
  display: flex;
  gap: 6px;
}

.fc-gate-step {
  border: 1px solid var(--border-weak-base, #252b33);
  border-radius: 999px;
  padding: 3px 12px;
  color: var(--text-weak, #9aa3ad);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.fc-gate-step-on {
  border-color: #24e07a;
  background: rgba(36, 224, 122, 0.08);
  color: #24e07a;
}

.fc-gate-ladder-note {
  color: var(--text-weaker, #6d7681);
  font-size: 12px;
}

.fc-gate-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.fc-gate-primary {
  appearance: none;
  border: 0;
  border-radius: 12px;
  background: #24e07a;
  color: #06130b;
  font-size: 14px;
  font-weight: 700;
  padding: 13px 16px;
  cursor: pointer;
}

.fc-gate-primary:hover:not(:disabled) { filter: brightness(1.06); }
.fc-gate-primary:disabled { opacity: 0.55; cursor: default; }

.fc-gate-secondary {
  appearance: none;
  border: 1px solid var(--border-weak-base, #252b33);
  border-radius: 12px;
  background: transparent;
  color: var(--text-base, #e8eaed);
  font-size: 14px;
  font-weight: 600;
  padding: 12px 16px;
  cursor: pointer;
}

.fc-gate-secondary:hover { background: var(--surface-hover-base, #14181d); }

.fc-gate-form {
  display: flex;
  gap: 8px;
  margin-top: 14px;
}

.fc-gate-input {
  flex: 1;
  min-width: 0;
  border: 1px solid var(--border-weak-base, #252b33);
  border-radius: 12px;
  background: var(--background-weak-base, #0a0c0f);
  color: var(--text-base, #e8eaed);
  font-family: var(--font-family-mono, ui-monospace, monospace);
  font-size: 13px;
  padding: 12px 14px;
  outline: none;
}

.fc-gate-input:focus { border-color: #24e07a; }
.fc-gate-inline { width: auto; padding-inline: 18px; }

.fc-gate-spinner {
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-right: 6px;
  border: 2px solid rgba(154, 163, 173, 0.35);
  border-top-color: #24e07a;
  border-radius: 999px;
  vertical-align: -1px;
  animation: fc-gate-spin 0.8s linear infinite;
}

@keyframes fc-gate-spin {
  to { transform: rotate(360deg); }
}

.fc-gate-note {
  margin: 18px 0 0;
  color: var(--text-weak, #9aa3ad);
  font-size: 13px;
}

.fc-gate-retry { margin-top: 10px; }

.fc-gate-blocked {
  margin-top: 10px;
  color: var(--text-weaker, #6d7681);
  font-size: 12px;
}

.fc-gate-code {
  font-family: var(--font-family-mono, ui-monospace, monospace);
  color: #f2a5ac;
  white-space: nowrap;
}

.fc-gate-error {
  margin: 16px 0 0;
  border-left: 2px solid #f2616d;
  padding-left: 10px;
  color: #f2a5ac;
  font-size: 13px;
  line-height: 1.5;
}

.fc-gate-name-row {
  margin-top: 10px;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 18px;
  color: var(--text-weaker, #6d7681);
  font-size: 11px;
}

.fc-gate-device-name {
  color: var(--text-base, #e8eaed);
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fc-gate-name-input {
  flex: 1;
  min-width: 0;
}

.fc-gate-device-row {
  margin-top: 24px;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  color: var(--text-weaker, #6d7681);
  font-size: 11px;
}

.fc-gate-legal {
  margin: 8px 0 0;
  color: var(--text-weaker, #6d7681);
  font-size: 11px;
  line-height: 1.5;
}

.fc-gate-foot {
  margin-top: 10px;
  padding-top: 12px;
  border-top: 1px solid var(--border-weak-base, #1b2026);
  display: flex;
  justify-content: space-between;
  gap: 12px;
  color: var(--text-weaker, #6d7681);
  font-size: 11px;
}

.fc-gate-device {
  font-family: var(--font-family-mono, ui-monospace, monospace);
  user-select: all;
  overflow-wrap: anywhere;
  text-align: right;
  flex: 1;
}

.fc-gate-copyid {
  appearance: none;
  border: 1px solid var(--border-weak-base, #252b33);
  border-radius: 999px;
  background: transparent;
  color: var(--text-weak, #9aa3ad);
  font-size: 11px;
  padding: 3px 10px;
  cursor: pointer;
  flex: none;
}

.fc-gate-copyid:hover { background: var(--surface-hover-base, #14181d); }

.fc-gate-chip {
  position: fixed;
  right: 14px;
  bottom: 14px;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 8px;
  border: 1px solid var(--border-weak-base, #1f242b);
  border-radius: 999px;
  background: var(--surface-base, #0d1014);
  padding: 6px 10px;
  color: var(--text-weak, #9aa3ad);
  font-size: 11px;
}

.fc-gate-chip-warn { color: #f2c06d !important; }

.fc-gate-chip-until {
  color: var(--text-weaker, #6d7681);
  white-space: nowrap;
}

.fc-gate-chip-checked {
  color: var(--text-weaker, #6d7681);
  white-space: nowrap;
}

.fc-gate-chip button {
  border: 0;
  background: transparent;
  color: var(--text-weak, #9aa3ad);
  font-size: 11px;
  cursor: pointer;
  text-decoration: underline;
}

.fc-gate-chip-grace {
  border-color: #f5c451;
  color: #f7d38a;
}

.fc-gate-chip-grace .fc-gate-dot {
  background: #f5c451;
  box-shadow: 0 0 12px #f5c451;
}

.fc-gate-chip-low {
  border-color: #f2616d;
  color: #f2a5ac;
}

.fc-gate-chip-low .fc-gate-dot {
  background: #f2616d;
  box-shadow: 0 0 12px #f2616d;
}
`
