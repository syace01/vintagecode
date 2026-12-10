import type { ElectronNative } from "../preload/types"

declare global {
  interface ImportMetaEnv {
    readonly OPENCODE_TEST_ONBOARDING: boolean
    readonly VITE_VINTAGECODE_LICENSE_URL?: string
    readonly VITE_VINTAGECODE_LICENSE_KEY?: string
    readonly VITE_VINTAGECODE_LICENSE_BYPASS?: string
  }

  interface Window {
    electron: ElectronNative
    __OPENCODE__?: {
      deepLinks?: string[]
    }
  }
}
