# Nexus home health

The private 447 Settings → System details panel shows the latest local status and expandable coverage, offline-at-start list and recent recoveries. A launch agent runs independently of Vite and Ollama roughly every minute while the Mac is awake and the user is logged in. The visible dashboard reads its summary every 30 seconds and flags a check older than three minutes. The dashboard and automated advice still use their own existing connections. No background calendar collection, push notifications or device commands.

## Local files

Use Finder → Go → Go to Folder and enter `~/.config/park-ave-digital-twin/Nexus`. This directory stays outside the repository.

- `NEXUS.md` supplies the first 1,200 characters of shared guidance to the next generated dashboard briefing. Keep it general and non-sensitive. Existing cached responses may remain for 15–30 minutes. Standalone Ollama chat is separate.
- `Family` links to the existing private profile Markdown files. Home, Preferences and freeform Memory notes are manual references. The explicitly approved Review files described below are the only exception.
- `rules.json` is read on each poll. Add exact entity IDs from `inventory.json` to `ignore` for seasonal exclusions or `watch` for explicit availability checks, including previously unavailable devices. Use valid JSON and nonnegative numbers. The monitor reports stale status if repeated polls cannot complete.
- `inventory.json` holds the latest device and entity directory. `status.json` holds the dashboard summary. `nexus.sqlite` holds the timers, last successful poll, alert lifecycle and selected readings. Observations and cleared alerts are retained for 90 days by default. It does not archive full Home Assistant responses, calendar events, locations or motion history.
- The agent reads the existing private connection, room sensor and thermostat files. The WebSocket allows authentication and requests only the two registries and current states. No credential is embedded in the service, browser or launch agent. It also checks the local Ollama model list. No cloud AI, HA writes or monitoring listener.

## Humidity preference

[Comfort guidance](comfort.mjs) treats 40% through 50% as preferred, inclusive. The monitor skips invalid, stale and ignored readings. Its home report groups rooms above and below the band with quiet suggestions. The shared assistant receives the preference and anonymous counts. The older humidityPercent and humidityMinutes settings are ignored. No humidity value can open an alert or command a device. Separate moisture detector alarms and stale sensor checks are unchanged.

## Behavior

Routine notices stay under System details. An HA connection failure after a retry, reported detector alarms, persistent thermostat or detector loss, lack of heating progress, active problem sensors and an automatic backup failure can override the homepage briefing immediately once their rules fire. The service polls and may miss short events. Never rely on this as a substitute for dedicated alarms. A heat call is a thermostat signal and cannot establish burner ignition.

- Mapped temperature and humidity sensors, thermostats, available lights and switches, alarm inputs and explicit watch entries have a 15-minute availability grace period. Previously unavailable switches and lights enter monitoring on first successful observation. Unavailable entities are not necessarily broken devices.
- Room reports older than six hours, room batteries at or below 20%, battery flags, an automatic backup age over eight days and an unavailable local model are routine. Missing backup entities cannot establish backup status.
- Heating progress requires a reported heating call below target with less than 0.5°F rise over 45 minutes. Gaps over three minutes or loss of HA restart continuous timers. Previously reported detector alarms persist until an explicit clear or exclusion.
- After sleep or sign-in, allow a few minutes for status to recover. If an alert seems wrong, check the original entity in HA. The monitor never changes its state.

## Maintenance

Run from the Digital Twin directory on macOS with the current Node 24 installation. Reinstall after changing monitor.mjs or moving the Node executable. The installer preserves private rules, guidance and history. The copied monitor runs outside Documents to avoid background filesystem access issues.

```sh
node tools/nexus/install.mjs
launchctl print "gui/$(id -u)/local.park-ave.nexus"
```

To stop the agent until login, run `launchctl bootout "gui/$(id -u)/local.park-ave.nexus"`. To disable future automatic starts, also move `~/Library/LaunchAgents/local.park-ave.nexus.plist` out of LaunchAgents. This leaves all private data intact.

## Historical observations

The local monitor refreshes the Settings → System details → Home health → Recurring patterns report hourly. It uses up to 14 days of SQLite observations. The `pattern_reports` table keeps the results for the same retention period as the raw observations. No calendar data enters this analysis. Reports are suggestions for review. They do not write to the family profiles, approved memories or model weights.

Each six-hour Eastern period needs 24 distinct ten-minute bins per date. A condition must recur on at least three dates and at least 70% of comparable dates. Nexus reports a room averaging at least 3°F away from at least two other rooms, humidity averaging below 40% or above 50%, or heat requested on at least 60% of samples. Heat samples do not measure burner operation. Availability incidents use a separate rule of three distinct dates in the window. Gaps are excluded. Calendar-day counts on the summary include partial dates.

The Ollama Nexus preset runs separately. It has no direct access to history, files, devices or calendars. Start a new conversation to use updated preset instructions.

## Voyager history

The private 447 server and the login agent share voyager.mjs. The installer stages dependencies under Nexus/runtime. Reinstall with `node tools/nexus/install.mjs` after editing the agent, archive, Voyager or Recorder adapters. Standalone Ollama chat has no database access.

On the configured Mac the server invokes Homebrew psql through a local Unix socket with peer authentication, a dedicated reader and a four-second statement timeout. The owner-maintained SQL in the private Nexus/reader.sql records the initial grants and views. It is a setup record, not an idempotent upgrade script. Review sensor identity, units and grants when replacing a device. No database access is needed on display clients.

- nexus.samples returns scoped changes and missing markers. Temperatures use °F, humidity uses %, motion and thermostat heat requests use 0/1. The climate entity provides separate measured and target values. Unknown heat minutes indicate unobserved time. This does not measure burner ignition.
- nexus.health requires a heartbeat within two minutes and snapshot, quality and Recorder checks within 15 minutes. nexus.reports distinguishes new reports from changes. Climate readings older than six hours stop extending forward. Durations use elapsed UTC time. A prior state can seed a chart for up to seven days of lookback. Explicit gaps and suspect samples remain missing.
- Home → Indoor climate uses /park-history. Recorder is a labeled fallback for failed reads or absent series. For a manual rollback, pass a rejecting loader to chartHistory in the middleware and restart Vite. Live states still use the existing subscription.
- Settings → System details → Home health → Voyager shows 24-hour coverage and averages. Only rounded extrema of room means and a room count enter the shared local model prompt when at least two rooms have full temperature coverage and the summary is fresh.
- The first seven elapsed days include roughly hourly GET-only comparisons while awake and logged in. Nexus stores timestamp and match/difference counts in SQLite voyager_check. A mismatch can reflect ingestion lag. Review the time window before interpreting differences. Existing pattern calculations are unchanged.

## Overnight comparison

Settings → System details → Home health → Overnight shows the seven most recent completed Eastern nights, from 10 PM to 6 AM. Select a date to see the hourly chart for the night beginning on that date. The private rules.json overnight object selects room and compareWith (two distinct room names from the private sensor map). Remove that object to disable this report.

The login agent calculates hourly sample means from Voyager in each room, then averages the two comparison rooms equally. Each elapsed hour contributes equally to a nightly average, including seven- and nine-hour daylight saving nights. A missing or invalid hourly input excludes that night. These averages can differ from the duration-weighted 24-hour report. A finding requires an absolute difference above 3°F in the same direction on at least three nights and at least 70% of complete nights. This does not establish a cause.

One derived report in local SQLite is replaced hourly, on a new completed night or when the mapped sensors change. No additional Home Assistant requests, model prompts or database grants are used. Weekly evidence is hidden if the agent is overdue or Voyager unavailable.


## Phase 4 personal guidance

Keep profile Markdown and all review files in private configuration. The profile reader accepts Preparation minutes (0–180, default 30), Favorite activities, Recurring responsibilities, Reminders to avoid, Quote themes and Prepare the day before. Existing How to talk to me sets tone. Titles are filtered by the selected person and calendar copy. Personal plans use the existing week, local Eastern day boundaries and matching home forecast. For specific preparation cues the model ranks bounded options. For open-ended personal briefings the local model can write suggestions. Favorite quotes have priority over thematic reflections. Avoid putting sensitive information on a shared screen. The profile buttons are filters, not access controls.

The login agent can create one pending Markdown proposal per overnight comparison and direction under Nexus/Memory/Review. It never changes an existing decision. The private Phase 4 guide documents scope, evidence and dates. Only approved Note lines enter prompts, for a single selected person or Household on the shared briefing. Review and expiry dates are exclusive. Feedback stays in Markdown. The shared Home Assistant monitor does not store personal calendars or prompts. Reinstall the agent after editing memory.mjs.

## Standalone Mac app

[Nexus Chat](chat/README.md) supplies separate, authenticated read-only lookups outside the dashboard. The standalone Ollama preset remains separate and unchanged. The private family calendar sync now also projects a short-lived local owner and shared planning summary when configured.

## Phase 6 · Home insights

Open Home → Home insights or Settings → System details → Home health → Home insights. No chat or device controls are embedded. The local agent computes this view from the same read-only polls, SQLite observations and Voyager results. No new external service, raw history store or database grants are required.

- The header compares the latest valid room temperatures. An hourly comparison needs at least 4°F separation even between the warmer room’s lowest and cooler room’s highest recorded value, no known gaps in that hour and recent live confirmation. Step-held sensor readings are estimates between reports. Only the rounded lower bound enters the shared prompt. This is a comfort observation, never a fault diagnosis.
- Connected minutes count the last poll in each sampled minute over the trailing day. Failed checks count all failed polls including retries on a later poll in the same minute. Missing minutes remain unknown. Paired counts use both recorded room metrics for the currently mapped IDs. A repeated value is not evidence of a new transmission. Battery values require a fresh percentage on the same registered device.
- Heating is demand from the primary mapped thermostat. Only an observed zero followed by one counts as a start. Unknown intervals end runs. A run at a window edge may be partial.
- Optional private rules.json keys are firstFloorRoom (exact confirmed room name), powerEntity and energyEntity (individually verified sensor IDs). Without confirmation, meters show discovery only. Readings require matching device classes and W, kW, Wh or kWh within 15 minutes. Energy is a register reading, never assumed to be daily use. No meters are summed. Moisture coverage counts currently exposed non-ignored binary moisture states. The existing alarm monitor retains unresolved alerts separately. No off-site delivery is configured.

Run npm test and npm run build before refreshing the user agent with node tools/nexus/install.mjs. The agent reads private mappings on each poll. Verify the next local report before relying on a newly mapped source.

## Phases 7, 8 and 10

Home insights → Looking ahead uses seven days of local Voyager data, refreshed at the hour. It compares the next Eastern clock hour across at least three observed dates. It adds the median paired hourly change to the current room temperature only with recent live readings and at least three paired dates whose changes span at most 3°F. History-only rows indicate insufficient support for an estimate. Only a possible difference of 4°F or more enters shared briefing context, without room names. This is an indoor baseline with no adjustment for weather or equipment schedules.

Heat calls require observed transitions, with missing states breaking the run. Calls over three hours are excluded. Recovery requires a fixed target, at least a degree of initial deficit and a reading within half a degree by the end of the call. Five qualifying observations are required for each median. No equipment operation is inferred.

In private Family Markdown, use Morning guidance, Afternoon guidance and Evening guidance for personal dashboard priorities. Helpful suggestions, Skip suggestions and Skip quotes accept case-insensitive comma or newline separated fragments. Helpful matches narrow eligible ranked actions. Skip applies to optional suggestions and reflections. Calendar entries and priority alerts remain available. See Preferences/Feedback.md. New recurring observations create pending files under Memory/Review. Existing decisions are preserved. Usefulness can be blank, helpful, useful or yes to keep a valid approval eligible. Other values suppress the note. Review and expiry dates still apply.

Settings → System details → Home health → Local alerts shows Mac notification policy and last submission. Preferences/notifications.json sets desktop, minimum (urgent, attention or routine), quietStart, quietEnd and waitMinutes. Defaults are attention or higher, quiet 21–07 Eastern and five minutes delay for nonurgent alerts. Urgent events bypass time limits. The dashboard remains independent. The agent groups simultaneous incidents, records a submission once per open alert and level and retries command failures after 15 minutes. Only generic local text is submitted. No remote push service, new network listener or Home Assistant write. Delivery depends on Mac availability, session permissions and Focus. Do not rely on it as a primary safety alarm.

## Daily digest and independent checks

Family briefing → More about today → Daily digest combines the last completed Eastern 10 PM–6 AM window, alert changes since its start and a current, filtered calendar preview. The local SQLite digest uses the last observation in each minute. Unknown demand stays unknown. The demand comparison requires at least 95% known minutes on both nights and equal window lengths. These are sampled thermostat requests. Compare against Voyager with care because it integrates durations between state changes.

Today & tomorrow reads the existing selected calendar copies on the client. It flags same-person busy overlaps, short transitions, changes of physical location, school exceptions, advance preparation and weather at home during an event. Missing or partial weather is omitted. The preview suppresses stale calendars. The local monitor stores no new schedule details. Existing Google refresh and local model boundaries are unchanged.

Running node tools/nexus/install.mjs refreshes two per-user agents. The independent local.park-ave.nexus.watch agent checks monitor freshness and the model and Home Assistant status in its report, reads SQLite in read-only mode and queries only Voyager health timestamps. Three or more recorded connection interruptions in a rolling day trigger review. The separate watch.json file records current incidents and notification attempts outside Git. No private details are sent to the Mac notification service. Attention alerts honor local quiet hours and the configured delay. The dashboard flags stale independent reports after three minutes.

Both jobs depend on an awake, logged-in Mac. The watcher can flag the main job stopping while the Mac is running. It cannot report a powered-off Mac remotely. Model availability means the configured model was listed, not that a generation completed. Verification uses synthetic incidents and calendar entries without sending test notifications.
