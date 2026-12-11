// @refresh reload

import "./diagnostics"
import "./styles.css"
import { render } from "solid-js/web"
import { installConsoleFormat, installErrorLog } from "@opencode/app/desktop"
import { api } from "./api"
import { DesktopApp } from "./desktop-app"
import { startDesktopMenu } from "./platform/menu"
import { startDeepLinks } from "./startup/deep-links"
import { requireRendererRoot } from "./startup/root"
import { desktopVersion, initializeSentry } from "./startup/sentry"

// electron-log copies this window's console into renderer.log, where an object prints as `[object Object]` and
// a newline in a string splits one event into several lines. Format every call first, then log the errors.
installConsoleFormat(console)

// An error nobody caught is the one support cannot find. electron-log spies this window's console, so one
// line here lands in main.log, redacted, with no extra channel.
installErrorLog(window, (line) => console.error(line))

const root = requireRendererRoot()

const version = desktopVersion()

startDesktopMenu(api)

startDeepLinks(api)

render(() => <DesktopApp api={api} version={version} />, root)

void initializeSentry(version)
