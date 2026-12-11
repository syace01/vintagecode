import { describe, expect, test } from "bun:test"
import { DEVICE_HASH_PREFIX, deviceHash } from "../src/device"

const ID = "vc-0123456789abcdef0123456789abcdef"
const SALT = "a-test-salt"

describe("the stored device id", () => {
  test("the same id gives the same hash", async () => {
    expect(await deviceHash(ID, SALT)).toBe(await deviceHash(ID, SALT))
  })

  test("two ids give two hashes", async () => {
    expect(await deviceHash(ID, SALT)).not.toBe(await deviceHash("vc-ffffffffffffffffffffffffffffffff", SALT))
  })

  test("another salt gives another hash", async () => {
    expect(await deviceHash(ID, SALT)).not.toBe(await deviceHash(ID, "another-salt"))
  })

  test("the hash is 32 hex characters after the prefix", async () => {
    const hash = await deviceHash(ID, SALT)

    expect(hash.startsWith(DEVICE_HASH_PREFIX)).toBe(true)
    expect(hash.slice(DEVICE_HASH_PREFIX.length)).toMatch(/^[a-f0-9]{32}$/)
  })

  test("the id itself is not in the hash", async () => {
    const hash = await deviceHash(ID, SALT)

    expect(hash.includes(ID.slice(3))).toBe(false)
    expect(hash.includes(ID.slice(3, 19))).toBe(false)
  })

  test("a device hash still fits the shape the table and the seat list use", async () => {
    // The seat release route checks the shape of what it is given; a stored hash is 35 characters like the id.
    expect((await deviceHash(ID, SALT)).length).toBe(ID.length)
  })
})
