import { afterEach, describe, expect, test } from "bun:test"
import { backupKey, MIGRATION_BACKUP_NOTICE, migrationBackupPending } from "./storage"

describe("the settings backup", () => {
  afterEach(() => {
    localStorage.removeItem(MIGRATION_BACKUP_NOTICE)
  })

  test("sits beside the key it copies", () => {
    expect(backupKey("opencode.global.dat")).toBe("opencode.global.dat.backup")
    expect(backupKey("server.v3")).toBe("server.v3.backup")
  })

  test("a backup is pending until the app has said so", () => {
    expect(migrationBackupPending()).toBe(false)

    localStorage.setItem(MIGRATION_BACKUP_NOTICE, "1")
    expect(migrationBackupPending()).toBe(true)

    localStorage.removeItem(MIGRATION_BACKUP_NOTICE)
    expect(migrationBackupPending()).toBe(false)
  })

  test("another stored value is not a backup notice", () => {
    localStorage.setItem(MIGRATION_BACKUP_NOTICE, "0")
    expect(migrationBackupPending()).toBe(false)
  })
})
