# Park Avenue Digital Twin

A React and Three.js viewer for two Blender properties. Park Avenue pairs a moving view of the house with a family calendar, weather and Home Assistant readings. Ferguson uses the same viewer with its own cameras, lighting and seasonal scenes.

## Start from a fresh checkout

Use Node.js 22.13 or later. Node 24 is recommended. From the repository root, install dependencies, run the tests and build the default viewer.

```sh
npm ci
npm test
npm run build
```

**The repository contains the viewer and export tools.** Rendering a home requires its private 3D files. The tests and frontend builds can run without a Blender master, a Google account or a Home Assistant connection.

| Goal | Command | Local files |
| --- | --- | --- |
| Open [Park Avenue](http://127.0.0.1:4478/) | `npm run dev` | `public/park-ave/compound.glb` |
| Open [Ferguson](http://127.0.0.1:8113/) | `npm run ferguson` | `public/ferguson/ferguson.glb` |
| Export the saved Park model | `npm run model` | Blender 4.5 and the source set by `BLENDER_SOURCE` or the site profile |
| Build the Ferguson viewer | `TWIN_SITE=ferguson npm run build` | Add the model before packaging an offline display |
| Check the wall and phone layouts | `npm run check:wall` | Chrome and the Park development server on port 4478 |

Keep models, renders, personal schedules, device mappings, credentials and generated builds private. Store local overrides in `.local/` and service credentials in the appropriate directory under `~/.config/`. Review any build before sharing it. Vite can include local scene overrides and assets in the output.

## Dashboard guide

- **Ambient** keeps Upcoming on the left and Weather on the right, with the house visible between the cards and the bottom controls. Tap either heading to fold it. Compact windows scroll inside the cards.
- **[Family planning](#family-planning)** combines a 24-hour briefing, personal agendas and Today, Tomorrow and 7 days views. Select an appointment to open its details.
- **Explore** controls the camera, weather and [seasonal scenes](#curated-scenes). The holiday icon opens a read-aloud story. Use the gear to set camera timing and event layout.
- **Home** shows room history, thermostat readings and [Nexus health](tools/nexus/README.md). [Glass Lab](GLASS.md) previews the interface materials.
- **[Private Wi-Fi](#private-park-wi-fi-dashboard)** serves the authenticated household dashboard. [Browser tours](#browser-tours) use separate guest builds.

### Family display

- Tap a named event under **Upcoming** or **Family calendar → Today** to see the details and correct the illustrated activity. The choice follows the same title and person on this browser. Select **Auto** to forget the override. Matching uses whole words and a general calendar icon for unknown activities. Community calendars can have a specific activity or a notice label.
- The first two profiles have a [Today timeline](src/DayGlance.tsx). Tap **Your day at a glance** for the timed list and daily thought. Solid bars use each person’s color, red marks now and stripes show one calendar opening of at least 30 minutes. An opening describes only the visible personal calendar. All-day entries or failed selected sources suppress it. The [schedule logic](src/adultSchedule.ts) uses Eastern day boundaries, highlights transitions under 30 minutes, and previews tomorrow from 5 PM or after the last timed plan. Weather suggestions use fresh home forecasts covering the relevant event.
- The family rows reuse the current Family calendar selection and exclude community listings, free events and unavailable sources. Only the adult’s own calendar feeds the grid. Family coordination uses existing data in the browser, with no additional calendar queries or personal profile fields.
- The next two profiles have a child’s **My day** view. Keep this order when editing private assignments. My day introduces the next event from the visible week in a sentence alongside the full calendar. It counts Eastern dates, including across daylight saving changes. The empty-day sentence appears only if the selected calendars are available and have no entries today. From 5 AM until 11 AM Eastern, the [four morning steps](src/FamilyDay.tsx) earn a star each. Checks are saved on this browser per child until the next Eastern day. A [read-aloud thought and challenge](src/kidsAdvice.ts) adapt to the day and next activity. Quiet ideas start at 7 PM. The local assistant ranks prepared choices, with an immediate local fallback.
- Clothing ideas cover the next six hours on the card and the selected forecast hours when expanded. Blue bars show hourly precipitation probability and the key shows the highest supplied chance. Missing forecasts never count as dry hours.
- **Home** compares the two floors and softly highlights rooms below 40% or above 50% humidity. The band marks a household preference. Fresh readings can prompt a suggestion without raising a humidity alert or changing equipment. See **Settings → System details** for diagnostics and Glass Lab.
- Tap the moon beside the date for the eight phases, the next primary phase in Eastern time, local daylight, day of year, a history story, a related discovery and a daily riddle. Tap **Show answer** to reveal the answer. No online lookup is needed at display time.

### Almanac sources

[Primary phase instants](src/moonPhases.json) are UTC minutes since the Unix epoch from the [U.S. Naval Observatory phase tables](https://aa.usno.navy.mil/data/api), beginning with the first new moon of 2025. Append the next year's four-phase sequence before the final entry in December 2035. The disk and illumination percentage interpolate between quarters. Daylight uses the viewer's local solar approximation and a flat horizon.

[Calendar facts](src/dateFacts.json) include all 366 month and day pairs. Each row stores a year, a read-aloud story and a key into [Inventions and discoveries](src/discoveries.json). The date belongs to the historical event. The companion topic explores a related idea, which can come from a different year. The [riddle list](src/riddles.json) rotates by Eastern calendar date on a continuous 31-day cycle. The answer closes when the date changes.

Sources include [Nobel Prize birthdays and award records](https://api.nobelprize.org/v1/laureate.json), [shuttle launch dates and payloads](https://en.wikipedia.org/wiki/List_of_Space_Shuttle_missions), [NASA flight summaries](https://www.nasa.gov/mission/sts-70/), [NASA solar eclipse tables](https://eclipse.gsfc.nasa.gov/SEcat5/SEcatalog.html), [eclipse types](https://science.nasa.gov/eclipses/types/), [USNO lunar phases](https://aa.usno.navy.mil/data/MoonPhases) and [Rossini’s leap-day birthday](https://museonazionalerossini.it/eng/biography/).

## Run on the Mac

Double-click **Open Park Avenue.command** or **Open Ferguson.command** on this Mac. Each opens its existing local dashboard or starts it first. Keep the terminal open while using the viewer.

Ambient opens with site-local time. Tap Explore to move around, choose cameras, set lighting and select any available scenes. Drag to orbit, pinch or scroll to zoom, and pan with two fingers or the right mouse button. Tap the active view to reset it. Returning to Ambient clears temporary date previews. Manual lighting and scene choices stay local to that home. Choose Auto and Automatic for real-time behavior.

The private 447 Ambient and Explore → Auto cameras share a Front yard → Back yard → Overview loop. Defaults give each view a full 60-second, 5° pan with moves of 10, 10 and 6 seconds. Use the top-right gear for per-view pan and travel times in seconds. Save settings stores all six times and the upcoming event layout in this browser. The gear also reports the viewport and pixel density. Drag directly on the house in either mode. The story reader stays open until dismissed. Elsewhere, after 90 seconds without interaction the display closes panels, cancels unsaved timing edits, clears date previews and returns to Ambient. A deliberate pause persists. Reduced motion starts paused.

Run `npm run check:wall` with Chrome installed and the private 447 server running. This uses synthetic appointments to check the portrait Calendar Max at 720 × 1280, 1080 × 1920 and 1440 × 2560, phone sizes including 402 × 874 and 440 × 956, tablet sizes in both orientations, square windows and short landscape screens. It checks the gap above the controls and scrolling inside each card. Keep any optional WALL_SHOTS directory private. The house and some live readings can appear in captures.

For the private 447 [interface palette](src/park-theme.css), Day uses light colors. Dusk and Night use dark colors. Auto reads the Home Assistant sun state through the existing local subscription. Only a night flag reaches the browser. The local solar calculation supplies a fallback if the state is missing. These preferences leave the guest and Ferguson views independent.

Explore eases between presets along curved paths. Select another view to redirect from the current position or start dragging, pinching or scrolling to take control. System reduced motion skips flights. During **Loading…**, the current decorations remain visible while the next asset downloads, shaders compile and textures upload. The surroundings change color in step with the decorations. A failed scene load returns to Original.

### Export and launch

- The Park export uses filtered textures for closely spaced solar cells and cedar door boards. Blender retains the individual parts. The viewer adds two warm lights over the 441 front doors at dusk.
- `npm run model` exports the saved master to `public/park-ave/compound.glb`. The default is `../../Blender/Working/ParkAveCompound_v1.40_441_Sliders.blend`. Override it with `export BLENDER_SOURCE="/absolute/path/to/new-master.blend"` in your terminal. Set `BLENDER_BIN` if Blender is outside /Applications.
- `npm run dev` starts the viewer and data service at [127.0.0.1:4478](http://127.0.0.1:4478/). Drag to orbit, right-drag to pan and scroll to zoom. Stop with Control-C.

- `npm run ferguson` serves the actual [Ferguson viewer](http://127.0.0.1:8113/) with eight exterior views, including Deck and Solar. It works offline and starts without readings.
- `TWIN_SITE=ferguson npm run model` exports the meter-scale 8113_V22_Birthday_Porch.blend. Use FERGUSON_SOURCE for a relocated copy. V8 exports include baked shading and a treeline mask. Re-export after moving architecture or trees. The V1 normalization pass only applies to the old shell. Use an incremented copy for further work. The local authoring notes live in `Project Support/Ferguson/v18/README.md` in the Blender workspace. See the [tree credits](FERGUSON.md).
- Run `TWIN_SITE=ferguson npm run scene -- Christmas` and repeat for Halloween and Birthday. The Birthday export uses the shared 8113 collection for private entries with garden and heritage designs. Ferguson has no generic birthday selection. The private .local/ferguson/scenes.json replaces the public template. Restart Vite and rebuild the gift after edits. Never commit the personal schedule. Porch lights and manual sunlight are visual previews. Auto uses approximate solar orientation.
- `npm run gift` on the Mac creates **dist/Ferguson Display.zip** from the Ferguson build only. Review the Ferguson calendar and public assets before copying. The [setup guide](FERGUSON.md) is included in the archive. Keep the entire dist directory on the development machine. It also contains Park Avenue.

### Media on Park Avenue

The private **Media** tab appears after the profiles when a player reports on, playing, buffering or paused. On each feed connection the server discovers player IDs and listens for changes. Only a boolean reaches the ambient view. The panel polls Home Assistant while open and hides players with unknown or unavailable states. The local server uses the existing credentials and returns filtered player states. Only explicit taps issue playback, track, volume, mute or power commands, after a fresh capability check. Devices can report different controls while off. The Chrome check uses simulated players and commands.

### Weather on either dashboard

Private 447 Explore shows room temperatures, other sensor readings and each available thermostat’s current temperature, target and activity. It reuses the existing read-only stream. The private 447 card averages available current readings for each metric independently. Expand the forecast and open Current sources for temperatures, wind and relative humidity. The local service requests a rounded Kent grid from [Open-Meteo](https://open-meteo.com/en/docs) and KAKR observations from the [National Weather Service](https://www.weather.gov/documentation/services-web-api) every ten minutes on demand. Public readings expire after 90 minutes. Home Assistant provides the hourly forecast and scene conditions.

Choose **Explore → Weather**. Start with Manual and a preset, then drag any slider. Wind direction is the direction it comes from, clockwise from north. Wind speed is in mph, and the transition time controls weather changes in seconds. Other sliders are visual percentages. Choose Disabled for the ordinary sky or Reset to restore Automatic with a three-second transition and clear the manual settings. Weather persists separately per site and runs in Ambient too.

Automatic selects the first usable [weather entity](https://contributors.home-assistant.io/core/entities/weather/) in the existing private sensor list. The same filtered [WebSocket subscription](https://contributors.home-assistant.io/core/internals/websocket-api/) provides current conditions. The adapter sends a recognized condition, supported wind speed converted to mph, bearing and cloud coverage when present. No additional connection or write access is needed. If the source disappears, Automatic eases back to clear and Manual still works. Effects interpret conditions. No depth, precipitation rate or forecast is reported as measured. Hail uses the mixed preset, and thunderstorms have no flashing effect.

The display uses one optional draw per precipitation type and caches directional shadows while orbiting. Wind-only motion runs at a lower cadence. Reduced motion pauses drifting particles and foliage. Ferguson's web export samples its broadleaf cards at a lower resolution while preserving the Blender masters. Re-export with the matching site profile after a source change.

### Choosing a home

Leave `TWIN_SITE` unset for Park Avenue. Use `TWIN_SITE=ferguson npm run build` for the second build after exporting the house. Each server serves its own `public/<site>/` assets. Each build goes into `dist/<site>/`. Keep both private. The static build has no readings service. Unknown site IDs fail at startup.

Each folder in [profiles](profiles) supplies a site.json and scenes.json. Restart the relevant dev server after editing either file. The first named view opens on launch. Coordinates are meters, Y up, with the camera six feet above grade unless an explicit y is provided. A null readings profile without a private sensors.json skips the connection and browser subscription. Credentials for an enabled site live in `~/.config/<site>-digital-twin/connection`. Use a separate sensor map for each home.

For private dates, copy that home's scenes.json into `.local/<site>/scenes.json` and edit the copy. It replaces the full schedule for that home, including for scene exports. It stays out of Git but is visible in the local viewer and its build. Restart after edits.

### Park Avenue authoring

Save in Blender, run `npm run model` in another terminal, then refresh. React and CSS edits hot reload. The exporter opens Scene / ViewLayer in background Blender, converts inches to meters, retains placement IDs and reuses evaluated meshes. It replaces the GLB only after a placement check. No Blender save or watcher. As in the earlier study, procedural noise finishes use approximate diffuse colors. The private model and generated assets are excluded from Git.

## Optional Home Assistant setup for Park Avenue

1. Copy `sensors.example.json` to `.local/sensors.json` if missing (create `.local` first). Edit that one local file to choose 447 labels and entity IDs. Use sensor states or the temperature attribute of a weather entity. Restart the dev server after configuration changes.
2. In an existing least-privileged Home Assistant account with access to those readings, go to **Profile → Security → Long-lived access tokens**. Keep the token private. Prefer the HTTPS address of your trusted Home Assistant server.
3. Run the following in Mac Terminal (zsh). Enter the URL and paste the token only at the hidden local prompt. This writes a two-line file outside the project. It replaces that file if you repeat the command.

```zsh
(
  umask 077
  mkdir -p ~/.config/park-ave-digital-twin
  read -r 'base?Home Assistant URL including scheme and port: '
  read -rs 'secret?Long-lived token: '
  printf '\n'
  printf '%s\n%s\n' "$base" "$secret" > ~/.config/park-ave-digital-twin/connection
)
```

Restart `npm run dev`. **Live** means the initial subscription snapshot arrived. Missing or unavailable entities show **Unavailable** and unknown values show **Unknown**. A lost connection clears readings and retries. A rejected token or subscription requires correction and restart. The model works without credentials. Never put the token in a Vite variable, project file, Git or chat.

The adapter uses the official [WebSocket API](https://developers.home-assistant.io/docs/api/websocket/) and [authentication flow](https://developers.home-assistant.io/docs/auth_api/). Over WebSocket it sends authentication, filtered entity subscriptions, an optional hourly forecast subscription for the private Park viewer and heartbeat pings. The optional private file `~/.config/park-ave-digital-twin/thermostats.json` is an array with a display `name`, a `climate.*` entity `id` and a `unit` matching the Home Assistant temperature setting. The readings stream hides restored and unavailable attributes. The private Park viewer also reads up to seven days of climate history and 24 hours of motion history on demand via filtered Home Assistant recorder GET requests. The first configured thermostat supplies the Home chart overlay. The server filters recorder attributes to measured temperature, setpoint and heat call status. Only `hvac_action: heating` contributes to recorded heating minutes. Optional `~/.config/park-ave-digital-twin/room-sensors.json` contains an array of objects with a `name` and a `metrics` map from Temperature and Humidity to sensor IDs and Motion to a binary sensor ID. Keep this file private, use Fahrenheit temperature sensors and restart the dev server after changes. Climate and lighting remain read-only. Keep the dev server on loopback. Run `npm test` for the local WebSocket tests and `npm run build` for the TypeScript and bundling check. The static build alone does not run the adapter.

### Indoor climate

The Home button shows two floors. The first uses the Office sensor for both temperature and humidity. The second uses the **current temperature** from the thermostat named `Second floor` and the mean of the available bedroom humidity readings. Mark each upstairs bedroom with `"bedroom": true` alongside its name and metrics in the private `room-sensors.json`. Missing rooms are left out of the average. When no bedrooms report, upstairs humidity is omitted.

Open Home to compare temperature and humidity on separate plots with a common time axis. Tap a room name above the plots to highlight its lines, then tap it again to show all rooms. Use the time slider to inspect a reading. The dashed temperature line is the thermostat setpoint. The orange strip shows calls for heat. Blank stretches indicate missing data. Expand a room below the plots for its range and 24-hour motion history.

### Nexus home health

See the [local monitor guide](tools/nexus/README.md) for coverage, thresholds, privacy, installation and stopping the Mac background checks.

### Family planning

To connect Google Calendar, keep the web client configuration in `~/.config/park-ave-digital-twin/google-client.json` and register `http://127.0.0.1:4478/oauth/google/callback` as its redirect URI. Set up `calendar-selection.json` in the same directory with `readOnly` set to `true` and a `calendars` array. Each entry needs an `id`, a display `label` and a `person` name or `null` for a household calendar. With the development server running, open [local calendar authorization](http://127.0.0.1:4478/oauth/google/start) on the Mac. The server stores the refresh token locally and requests read-only access to events.

Under the clock, tap the Upcoming or Weather heading to fold its card. Tap the same heading to reopen. Both settings persist independently in this browser. Upcoming stays on the left and Weather on the right across phones, tablets, the wall display and desktop. Both open cards match the height of the taller one. If space is tight, scroll inside either card. Its heading and the bottom controls stay in place. Tap inside Weather for the detailed forecast.

One row per person follows the combined calendar filters. Tap an event to see its time, location and description. Rows without an event open the personal calendar. Use the gear to choose Activity icons or Time first. Icon matching runs locally on the title and falls back to a calendar symbol. Family briefing opens with a rolling 24-hour summary, preparation advice and a shared Eastern timeline with one lane per person plus shared calendars. The agenda below includes locations and descriptions when supplied. The browser calculates the schedule and preparation cues and adds an available local assistant tip. More about today holds the daily digest. Settings → System details contains the monitor and diagnostics.

Double-click **Add shared calendar.command** and enter a unique name and Google embed URL, Google calendar ID or public HTTPS iCalendar URL. It tests access before updating the private `~/.config/park-ave-digital-twin/shared-calendars.json`. Allow two minutes for the calendar cache and refresh. Shared listings can be hidden with Calendars. A private shared source can have a `person` matching an existing profile. It then appears under that name in the family view, in the individual calendar and on the briefing timeline. They are optional and excluded from busy time, family recommendations and local model prompts.

On landscape displays at least 960 CSS pixels wide, family and personal calendars place the briefing on the left and the calendar in the larger right column. Phones and portrait displays stack the briefing above the calendar. In Family Calendar, Today lists each person’s next event directly below the synopsis, using the same filters, display preference and tap actions as Upcoming. Tomorrow highlights the first timed event when one is available. The desktop week view shows event counts for each day.

The private Family Calendar checks seven days of visible events for overlapping commitments, short transitions and preparation ideas. Overlap checks use the same assigned person or the same shared calendar and skip all-day and free entries. The dashboard requests 23 additional days of titles and event timing for milestone matching only, cached locally for up to 15 minutes. Source filters still apply. This additional window is excluded from the week grid, personal requests, local model and SQLite history.

### Private 447 profiles

Edit the private Markdown files in `~/.config/park-ave-digital-twin/profiles/` on the Mac. Each filename matches the calendar assignment name plus `.md`. Keep the existing `##` headings and write below them. Blank sections are fine. The first 400 characters of each field are used. Enter one favorite quote per line, including attribution if desired, up to 12. Reopen the person or wait for the calendar refresh. The dashboard has no profile editing or raw profile endpoint.

The private server sends one selected profile and filtered remaining activities to Nexus, powered by local Qwen. Standalone `ollama run nexus` chats do not receive dashboard context. Saving a profile invalidates its cached tip. The model chooses a line from entered favorites or original reflections. The family overview receives no profile fields. Profile edits never write to calendars, Home Assistant or model weights. The calendar stays usable when Qwen is offline.

## Curated scenes

Private 447 Explore has a scrollable icon row below the camera and lighting controls. A scene without a model displays the original house. In Ambient and Explore, tap the holiday icon in the top-right controls to open the read-aloud dialog. It appears when the active scene has a story. Its accessible name includes the holiday. Each [story](src/holidayStories.json) is drafted locally, edited and stored with its closing question. A tap reads local text without a model request. The [scene schedule](profiles/park-ave/scenes.json) supports Easter and Memorial Day rules alongside fixed dates. Automatic decoration selection skips entries without an asset.

Choose **Automatic** in the Scene menu to use today's New York date. **Original** removes all additions. A manual choice stays selected in this browser until changed. In development, use **Preview** under Automatic to try October 31 or December 25. **Today** or reloading clears the test date. The date affects only scene selection. Choose **Day** or **Night** for a reversible 6.5-second transition. **Auto** appears on sites with solar coordinates and the model's +X bearing. It computes approximate solar altitude and direction from UTC every 30 seconds, independently of the scene preview date. Below twilight the key light becomes simulated moonlight. The browser remembers lighting across scenes, yard views and reloads. Night simulates warm windows independently of live readings and physical lights.

### Read-aloud history references

- [Christmas lights at the Library of Congress](https://www.loc.gov/everyday-mysteries/browse-all-questions/item/who-invented-electric-christmas-lights/), [Esther Howland’s valentines](https://blogs.loc.gov/inside_adams/2016/03/esther-howland-and-the-business-of-love/) and [White House Easter Egg Roll](https://www.whitehousehistory.org/origins-of-the-white-house-easter-egg-roll)
- [Memorial Day at Arlington](https://cem.va.gov/history/Memorial-Day-history.asp), [Juneteenth and Houston’s Emancipation Park](https://www.houstontx.gov/parks/pdfs/2011/EmancipationParkVisualizeTheDream.pdf) and [the Declaration of Independence](https://www.archives.gov/milestone-documents/declaration-of-independence)
- [Stonewall and the first Pride march](https://www.loc.gov/item/today-in-history/june-28/), [Irish turnip lanterns](https://source.museum.ie/en-IE/Collections-Research/Collection/Top-things-to-see-in-the-Irish-Folklife-Collection/Artefact/Ghost-turnip/b202e8ea-0728-4b3d-b0f1-82660fe45ce9) and [the 1621 harvest gathering](https://plimoth.org/yath/unit-4/eye-witness-account-of-the-1621-harvest-celebration)

### Edit and export

1. In the saved v1.40 working file choose **Scene** in Blender's top bar. In the adjacent view-layer menu choose **447 | Birthday**, **447 | Christmas**, **447 | Halloween** or **ViewLayer** for the original. Hover over the 3D view and press Z, then click Rendered. For F12, temporarily enable **Use for Rendering** for the preview layer. Leave it disabled during normal work.
2. Edit the variant collection and save. For a new version, set `BLENDER_SOURCE` to its absolute path as above. Register the filename in [profiles/park-ave/scenes.json](profiles/park-ave/scenes.json) before running the named exporter. From this directory run just the desired command.

   ```sh
   npm run scene -- Birthday
   npm run scene -- Christmas
   npm run scene -- Halloween
   ```

3. Reload the dashboard or switch to Original and back. Check both yards. Only the chosen GLB in `public/park-ave/scenes/` is replaced. The background exporter uses the saved file, applies modifiers, converts inches to meters once and checks object IDs and normals before publishing. Use `npm run model` separately only for permanent model changes or initial setup.

### Add a new scene

- Give the top-level collection and its preview layer the same name, such as `447 | Pride`. Copy ViewLayer, include this collection only in its preview, and exclude other variants. Keep permanent architecture outside. Parent additions within the variant, with roots in compound world coordinates. Use visible, renderable meshes, UVs for textures and Principled BSDF materials. The export is static. Animated lights use their saved frame's intensity.
- Retain existing IDs. Assign a fresh UUID in `twin_id` to each new local data block including copies. Shared data keeps its ID. Set `variant` to the calendar name and `twin_scope` to the applicable address. Run the project's ID audit after adding assets.
- For a replacement, add `replaces_twin_id` to its mesh or parent with the original object's placement UUID. Exclude that original in the preview layer only. The loader matches the first part of each compound placement key, so a replacement hides every component of that instance. It restores prior visibility on removal. An unresolved target or failed fetch leaves the base visible.
- Use a separate emissive material for each independently adjustable channel. Give it a stable `emission_channel` string and link the object's `emission_material_id` to the material UUID. GLB extras retain these values. No live dimmer or flicker logic is included.
- In the calendar set `asset` to a unique lower-case filename such as `pride.glb`. Omit it for placeholders. Use inclusive `MM-DD` start and end, or a personal `date` with optional integer `daysBefore`. Leave unknown dates null. The special `thanksgivingWeek` rule covers Monday through Sunday around the fourth Thursday in November. Automatic chooses the first available match by personal, holiday, then season priority. File order breaks ties. With no match the original appears. The selector lists only entries with an asset filename.

## Birthday and animation

At Park Avenue choose **Birthday**, **Remy's birthday** or **Ellis's birthday** manually. All use one birthday.glb. In the site's calendar set `collection` to `Birthday` for aliases. Set `person`, optional numeric `age`, three hex `colors` and optional `date` in MM-DD format. Omit age unless known. Keep personal dates in the private calendar. Restart after editing. The GLB contains a blank cloth mesh. The browser draws the words at runtime.

[season.ts](src/season.ts) loads one variant, reverses the previous effect and restores its original placements before mounting the next. [decor.ts](src/decor.ts) reads exported Blender properties. Put the pivot at the anchor and set the root object's string property `role`. Use `grow` for a small overshoot, `fade` for opacity, `balloon` for tethered rise and sway, `banner` for a top-anchored UV mesh, and `lantern` for flickering emissive parts and a small point light. Give each animated flame its own material. A numeric `delay` from 0 to 0.4 staggers growth. Materials tagged with integer `palette` 0–2 take the event colors. A replacement root uses its planting pivot and `replaces_twin_id`.

For C9 arrays keep `bulb_spacing_inches`, a constant-offset Array modifier and `emission_material_id` on each root. Re-export Christmas after changes. The exporter reads the array count and step. One strip texture per run drives emission and small additive halos. No bulb casts a separate light. Day/night and scene motion use the demand render loop. Candles and balloons wake it periodically. Reduced motion snaps to the end state and stops those ambient updates.

## Optional exterior fixture

No exterior entity was identified in the connected installation. The Park Avenue profile associates fixture `447.front-door.01` with the opal diffuser's material and object UUIDs and the local light position in GLB meters. To enable it after confirming the physical circuit, create `.local/park-ave/lights.json` as a JSON array of records with fields `fixture` (that logical ID), `id` (verified light or switch entity) and `label` (unique display name). Restart the local server. Do not put the entity ID in the tracked site profile.

The existing subscription carries the confirmed state, brightness and RGB when supplied. Unknown, unavailable and disconnected states produce no light. Night mode only simulates the windows, sky and ambient lighting. It cannot switch the sconce on. A missing map leaves the fixture unconnected.

## Surroundings

The two editable Blender companions in the local `Project Support/Surroundings` directory link their own property for scale. Save a companion and run `npm run surroundings` for Park Avenue or `TWIN_SITE=ferguson npm run surroundings` for Ferguson. Refresh to load the optional site-local `surroundings.glb`. This works with Ambient, Explore, solar lighting and seasonal previews. Keep the linked reference out of the export. The static backdrop meshes are batched in the browser. Sky haze and the far clipping plane adapt to camera distance.

## Private Park Wi-Fi dashboard

The owner service uses HTTPS and Basic authentication on port 4479. These instructions assume an enrolled Mac with a local certificate, network settings and login agent. Run **Show Wi-Fi Login.command** on that Mac to view its current address and credentials. Keep the password private. AirDrop only the public certificate in `.local/iPhone` from this Mac and install it on the owner's phone. Follow [Apple's certificate trust steps](https://support.apple.com/en-us/102390). Never dismiss a certificate mismatch. Renew the certificate and update trusted certificates on enrolled devices before expiry.

The login agent `local.park-ave.wifi` runs a copy of `tools/private-wifi/serve.mjs` under `~/Library/Application Support/Park Avenue WiFi`. It binds one private IPv4 address and requires the enrolled home network and a same-subnet client. A new Mac address assignment or changed router can stop service. The agent starts at user login and restarts on exit. FileVault requires the first unlock after a cold boot. Screen locking is fine. Keep the Mac powered and awake. The agent includes its own calendar, media, weather, briefing, history and live sensor handlers. It runs without Terminal or the loopback development server. Only named data endpoints and the media action route are available through the authenticated server. No Vite development files, OAuth setup, guest tunnels or router forwarding belong on this listener.

On touch devices and Safari the initial view uses a day or night still from the 447 camera with live panels. Play and Explore load interactive 3D with 512 px texture limits, no real-time shadows or multisampling and a pixel ratio of one. The stills cover Original and Christmas. Other scenes are available in 3D.

After model or framing changes run `node tools/private-wifi/views.mjs` with 4478 running to capture the four house backgrounds in the ignored .local/mobile folder. Inspect them for stray overlays. For application or model changes run `node tools/private-wifi/build.mjs` from this directory to refresh the private frontend, mobile GLB, data handlers and service. Restart after building using `launchctl kickstart -k gui/$(id -u)/local.park-ave.wifi` so new asset names load. Stop with `launchctl bootout gui/$(id -u)/local.park-ave.wifi` until next login. To resume use `launchctl bootstrap gui/$(id -u) "$HOME/Library/LaunchAgents/local.park-ave.wifi.plist"`.

## Browser tours

The two-home chooser requires local thumbnails at `tools/gallery/park-ave.jpg` and `tools/gallery/ferguson.jpg`. These generated images stay outside Git. Each tour also requires the corresponding exported house and scene assets.

Run **Home Wi-Fi Tours.command** on the Mac while connected to your trusted network. Open the printed address on a device on the same network. The address changes each start. This HTTP menu on port 4480 offers both houses without any private readings. Avoid shared or public Wi-Fi. Use **Stop Wi-Fi Tours.command** to finish.

For travel, **Share Both for Seven Days.command** opens a temporary chooser and two separate house links. Keep the menu link for yourself. Send the individual park or lake link to share only that tour. The Terminal window prints the links and expiry, also saved privately in .local/trip-links.txt. Running the command again generates different links. Keep the Mac online and awake with that Terminal window open. A reboot, logout, network outage or tunnel failure can end access early. There is no permanent background service.

For a shorter demo, **Share Ferguson for One Hour.command** starts a separate Ferguson-only tour. Both commands use a [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/). Requires cloudflared on the Mac. Copy the entire printed link, including the random path and trailing slash. The recipient needs only a WebGL2 browser. Keep the Mac awake, connected and the command running. Use **Stop Guest Sharing.command** to close all guest tunnels or Control-C in the corresponding window to stop one. Each launch creates a new address. Avoid concurrent sessions. These are short tests, with no uptime guarantee.

Anyone with the complete guest link can access and save the geometry, textures and scenery. Ending the session blocks new downloads. A loaded scene or saved copy can remain usable. The link is a bearer secret. Keep it out of commits and project notes. Guest pages display the requested street addresses, approximate sun coordinates and generic holiday scenes and a Park Avenue birthday. Phones use the Camera, Light and Scene pickers. On 8113 Ferguson Rd, Christmas is a manual scene. The property profile manualScenes list applies to both local and guest calendars. The browser downloads the full-size model before the house appears. Geometry, textures, material names and architectural details can still identify a home.

Both commands use a separate in-memory Vite build and explicit file maps. Never point the tunnel at Vite, the Wi-Fi menu, the gift package or a dashboard with readings. Park has three sample temperatures in its guest Home card. Ferguson has four mock climate controls and hourly water and energy views. No personal calendar, readings endpoint, private sensor map or Home Assistant connection is used. New Blender exports should be reviewed for identifying details before another share. Private remote access to live dashboards is a separate future step.
