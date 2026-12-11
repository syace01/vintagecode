// @refresh reload

import "./diagnostics"
import "./styles.css"
import { render } from "solid-js/web"
import { installErrorLog } from "@opencode/app/desktop"
import { api } from "./api"
import { DesktopApp } from "./desktop-app"
import { startDesktopMenu } from "./platform/menu"
import { startDeepLinks } from "./startup/deep-links"
import { requireRendererRoot } from "./startup/root"
import { desktopVersion, initializeSentry } from "./startup/sentry"

// An error nobody caught is the one support cannot find. electron-log spies this window's console, so one
// line here lands in main.log, redacted, with no extra channel.
installErrorLog(window, (line) => console.error(line))

const root = requireRendererRoot()

const version = desktopVersion()

startDesktopMenu(api)

startDeepLinks(api)

render(() => <DesktopApp api={api} version={version} />, root)

void initializeSentry(version)
