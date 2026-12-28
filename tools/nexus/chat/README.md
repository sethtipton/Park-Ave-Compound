# Nexus Chat for Mac

Open Nexus Chat from the current user’s Applications folder. Unlock with the Mac owner account. Lock or clear when done. Five minutes without typing or sending, screen lock, sleep and user switching clear the session. This is a single-owner app. Anyone able to unlock that Mac account has the same access. The app is a convenience lock, not a separate account or file encryption boundary.

The native SwiftUI app starts a fixed local Node worker per message via private pipes. No chat server, transcript file, remote endpoint or device-control handler is installed. It retains at most 30 turns in memory and passes the last three turns to local Ollama for general conversation. The separate standalone Ollama preset has no data tools. Home facts are calculated by code. General conversation has no automatic household lookup.

- Ask about room temperature or humidity last night, the last 24 hours or the last week. The overnight window is the latest completed 10 PM to 6 AM Eastern. History uses Voyager with gaps and a six-hour carry limit. Heat requests report the last observed call in seven days, never burner operation.
- Current room readings and forecasts depend on the private 447 local feed. Device notices use the independent local monitor. Stale results are limited or unavailable.
- Preparation for today or tomorrow uses the name in Nexus/Chat/owner, its profile guidance and explicitly approved personal notes. The existing private family calendar sync projects two days of event categories, dates, times and visibility into Nexus/Chat/agenda.json. It includes the configured owner's and shared sources in the server selection, independent of temporary display filters. No titles, locations, descriptions, IDs or guest lists. This file is user-only and unencrypted. The server schedules cleanup after 15 minutes. If interrupted a file can remain, but the app rejects stale copies. Open the private dashboard to resume normal sync if needed. Chat never refreshes Google.
- The Mac account and its local application files must be trusted. Credentials stay in the existing services. Questions never become SQL, shell commands or network addresses.

## Maintenance

Quit the app and run `bash tools/nexus/chat/install.sh` from the project with Swift and Node 24 on the path after updating the worker, its dependencies or the Node path. The installer builds and ad-hoc signs a local app. Set the owner in the private configuration directory before relying on calendar sync. Removing that owner file disables further projections. Run `npm test` and verify locked startup, the three starter questions and lock behavior on the target machine. Do not bypass authentication to automate private calendar tests.
