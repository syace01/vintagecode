import { describe, expect, test } from "bun:test"
import {
  canStartGate,
  checkedLabel,
  clearOfflineFailure,
  checkRunning,
  STATUS_TTL_MS,
  statusFresh,
  cleanDeviceName,
  errorCode,
  expiringSoon,
  GRACE_MS,
  graceLeft,
  expiryParts,
  LOW_MS,
  NAME_MAX,
  normalizeKey,
  remaining,
} from "./display"

const NOW = 1_700_000_000_000

describe("remaining", () => {
  test("splits 23 h 41 m into hours and minutes", () => {
    const exp = Math.floor(NOW / 1000) + 23 * 3600 + 41 * 60

    expect(remaining(exp, NOW)).toEqual({ expired: false, low: false, hours: 23, minutes: 41 })
  })

  test("one second left is not expired and is low", () => {
    const sound = remaining(Math.floor(NOW / 1000) + 1, NOW)

    expect(sound.expired).toBe(false)
    expect(sound.low).toBe(true)
    expect(sound.hours).toBe(0)
    expect(sound.minutes).toBe(0)
  })

  test("the exact end is expired", () => {
    expect(remaining(Math.floor(NOW / 1000), NOW).expired).toBe(true)
  })

  test("a past lease shows nothing left", () => {
    const past = remaining(Math.floor(NOW / 1000) - 3600, NOW)

    expect(past).toEqual({ expired: true, low: false, hours: 0, minutes: 0 })
  })

  test("an exp of zero is expired", () => {
    expect(remaining(0, NOW)).toEqual({ expired: true, low: false, hours: 0, minutes: 0 })
  })

  test("the low flag starts just under two hours", () => {
    const base = Math.floor(NOW / 1000)

    expect(remaining(base + LOW_MS / 1000 - 1, NOW).low).toBe(true)
    expect(remaining(base + LOW_MS / 1000, NOW).low).toBe(false)
  })

  test("minutes roll over at the hour", () => {
    const exp = Math.floor(NOW / 1000) + 3600 + 59 * 60 + 59

    expect(remaining(exp, NOW)).toMatchObject({ hours: 1, minutes: 59 })
  })
})

describe("graceLeft", () => {
  test("a check made now leaves the whole day", () => {
    expect(graceLeft(NOW, NOW)).toBe(GRACE_MS)
  })

  test("counts down from the last good check", () => {
    expect(graceLeft(NOW - 23 * 3_600_000, NOW)).toBe(3_600_000)
  })

  test("the window ends exactly one day after the check", () => {
    expect(graceLeft(NOW - GRACE_MS, NOW)).toBe(0)
    expect(graceLeft(NOW - GRACE_MS - 1, NOW)).toBe(0)
  })

  test("a clock moved backwards buys no more than a day", () => {
    expect(graceLeft(NOW + 5 * 3_600_000, NOW)).toBe(GRACE_MS)
  })

  test("nothing stored answers nothing", () => {
    expect(graceLeft(0, NOW)).toBe(0)
    expect(graceLeft(undefined, NOW)).toBe(0)
    expect(graceLeft(Number.NaN, NOW)).toBe(0)
  })
})

describe("canStartGate", () => {
  test("a certain offline stops the gate", () => {
    expect(canStartGate(false)).toBe(false)
  })

  test("online and unknown both let it start", () => {
    expect(canStartGate(true)).toBe(true)
    expect(canStartGate(undefined)).toBe(true)
  })
})

describe("checkRunning", () => {
  test("names the two phases that hold a request", () => {
    expect(checkRunning("checking")).toBe("checking")
    expect(checkRunning("activating")).toBe("activating")
  })

  test("lets every other phase act", () => {
    expect(checkRunning("locked")).toBeUndefined()
    expect(checkRunning("waiting")).toBeUndefined()
    expect(checkRunning("ready")).toBeUndefined()
  })
})

describe("cleanDeviceName", () => {
  test("trims the ends and folds inner spaces and tabs", () => {
    expect(cleanDeviceName("  Studio\t\t PC  ")).toBe("Studio PC")
  })

  test("cuts a long paste to the row width", () => {
    expect(cleanDeviceName("x".repeat(NAME_MAX + 20))).toBe("x".repeat(NAME_MAX))
  })

  test("turns an empty or control-only draft into an empty name", () => {
    expect(cleanDeviceName("   ")).toBe("")
    expect(cleanDeviceName("\u0000\u0007")).toBe("")
  })
})

describe("expiringSoon", () => {
  const DAY = 24 * 3_600_000

  test("starts one millisecond under a day", () => {
    expect(expiringSoon((NOW + DAY - 1) / 1000, NOW)).toBe(true)
    expect(expiringSoon((NOW + DAY) / 1000, NOW)).toBe(false)
  })

  test("still warns under two hours, and stops once expired", () => {
    expect(expiringSoon((NOW + LOW_MS - 1) / 1000, NOW)).toBe(true)
    expect(expiringSoon(NOW / 1000, NOW)).toBe(false)
    expect(expiringSoon((NOW - 1000) / 1000, NOW)).toBe(false)
  })
})

describe("statusFresh", () => {
  test("an answer is used for 30 seconds", () => {
    expect(statusFresh(1000, 1000)).toBe(true)
    expect(statusFresh(1000, 1000 + STATUS_TTL_MS - 1)).toBe(true)
  })

  test("the 30-second edge is stale", () => {
    expect(statusFresh(1000, 1000 + STATUS_TTL_MS)).toBe(false)
  })

  test("a missing stamp, or one from the future, is not fresh", () => {
    expect(statusFresh(0, 1000)).toBe(false)
    expect(statusFresh(Number.NaN, 1000)).toBe(false)
    expect(statusFresh(2000, 1000)).toBe(false)
  })
})

describe("checkedLabel", () => {
  test("says nothing before the first check", () => {
    expect(checkedLabel(0)).toBe("")
    expect(checkedLabel(Number.NaN)).toBe("")
    expect(checkedLabel(-1)).toBe("")
  })

  test("a check from today is the time only", () => {
    const at = new Date(2026, 4, 6, 9, 5).getTime()
    const now = new Date(2026, 4, 6, 18, 0).getTime()

    expect(checkedLabel(at, now)).toBe("09:05")
  })

  test("an older check carries its day", () => {
    const at = new Date(2026, 0, 3, 14, 41).getTime()
    const now = new Date(2026, 4, 6, 18, 0).getTime()

    expect(checkedLabel(at, now)).toBe("Jan 3, 14:41")
  })
})

describe("expiryParts", () => {
  test("reads the local date, month name and padded time", () => {
    const at = new Date(2026, 11, 12, 8, 4)
    expect(expiryParts(at.getTime() / 1000)).toEqual({ month: "Dec", day: "12", time: "08:04" })
  })

  test("gives a dash instead of NaN for a broken exp", () => {
    expect(expiryParts(Number.NaN)).toEqual({ month: "—", day: "—", time: "—" })
  })
})

describe("errorCode", () => {
  test("keeps the server's word and adds the prefix", () => {
    expect(errorCode("no_seats")).toBe("E-NO_SEATS")
    expect(errorCode("invalid_key")).toBe("E-INVALID_KEY")
  })

  test("a lease for another device is E-DEVICE", () => {
    expect(errorCode("device")).toBe("E-DEVICE")
    expect(errorCode("expired")).toBe("E-EXPIRED")
  })

  test("turns a phrase into one code", () => {
    expect(errorCode(" Bad Request ")).toBe("E-BAD_REQUEST")
  })

  test("never answers a bare prefix", () => {
    expect(errorCode("")).toBe("E-GATE")
    expect(errorCode("  ")).toBe("E-GATE")
  })
})

describe("normalizeKey", () => {
  test("keeps a clean key as it is", () => {
    expect(normalizeKey("VC-E4WEY-SPPJ9-S9TZA-T5Z5J")).toBe("VC-E4WEY-SPPJ9-S9TZA-T5Z5J")
  })

  test("fixes lower case", () => {
    expect(normalizeKey("vc-e4wey-sppj9-s9tza-t5z5j")).toBe("VC-E4WEY-SPPJ9-S9TZA-T5Z5J")
  })

  test("turns spaces into dashes", () => {
    expect(normalizeKey("  vc e4wey sppj9 s9tza t5z5j ")).toBe("VC-E4WEY-SPPJ9-S9TZA-T5Z5J")
  })

  test("accepts the long dash from a document", () => {
    expect(normalizeKey("VC\u2014E4WEY\u2013SPPJ9\u2010S9TZA\u2212T5Z5J")).toBe(
      "VC-E4WEY-SPPJ9-S9TZA-T5Z5J",
    )
  })

  test("collapses repeated dashes and trims the ends", () => {
    expect(normalizeKey("--vc--e4wey--sppj9--s9tza--t5z5j--")).toBe("VC-E4WEY-SPPJ9-S9TZA-T5Z5J")
  })

  test("an empty string stays empty", () => {
    expect(normalizeKey("   ")).toBe("")
  })

  test("adds the prefix when only the four payload groups were copied", () => {
    expect(normalizeKey("e4wey-sppj9-s9tza-t5z5j")).toBe("VC-E4WEY-SPPJ9-S9TZA-T5Z5J")
    expect(normalizeKey("E4WEY SPPJ9 S9TZA T5Z5J")).toBe("VC-E4WEY-SPPJ9-S9TZA-T5Z5J")
  })

  test("does not prefix something that is already the wrong shape", () => {
    // A partial paste must reach the server and come back "not recognised", not become a
    // valid-looking key the server has never issued.
    expect(normalizeKey("E4WEY-SPPJ9")).toBe("E4WEY-SPPJ9")
    expect(normalizeKey("VC-E4WEY-SPPJ9")).toBe("VC-E4WEY-SPPJ9")
  })
})

describe("clearOfflineFailure", () => {
  const offline = errorCode("offline")

  test("an offline failure is cleared when the network comes back", () => {
    expect(clearOfflineFailure({ code: offline, error: "You are offline." }, offline)).toEqual({
      code: undefined,
      error: "",
    })
  })

  test("another failure is left as it was", () => {
    const state = { code: errorCode("no_seats"), error: "That key is active elsewhere." }

    expect(clearOfflineFailure(state, offline)).toBe(state)
  })

  test("a card with no failure is left alone", () => {
    const state = { error: "" }

    expect(clearOfflineFailure(state, offline)).toBe(state)
  })
})
