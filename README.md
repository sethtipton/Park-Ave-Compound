# Digital Twin

One local viewer with independent home profiles. Only 447 at Park Avenue has readings. Blender owns the geometry. A Vite server plugin subscribes to Home Assistant and sends a small display snapshot to React over server-sent events. The WebGL canvas renders on demand, independently of that stream.

## Run on the Mac

Double-click **Open Park Avenue.command** or **Open Ferguson.command** on this Mac. Each opens its existing local dashboard or starts it first. Keep the terminal open while using the viewer.

Ambient opens on the first camera with site-local time. Tap Explore to move around, choose cameras, set lighting and select any available scenes. Drag to orbit, pinch or scroll to zoom, and pan with two fingers or the right mouse button. Tap the active view to reset it. Ambient returns to the first camera and clears temporary date previews. Manual lighting and scene choices stay local to that home. Choose Auto and Automatic for real-time behavior.

Explore eases between presets along curved paths. Select another view to redirect from the current position or start dragging, pinching or scrolling to take control. System reduced motion skips flights. During **Loading…**, the current decorations remain visible while the next asset downloads, shaders compile and textures upload. The surroundings change color in step with the decorations. A failed scene load returns to Original.

Use Node 22.13+ (Node 24 recommended) and Blender 4.5. From this directory run `npm ci` once after cloning.

- `npm run model` exports the saved master to `public/park-ave/compound.glb`. The default is `../../Blender/Working/ParkAveCompound_v1.33_447_Birthday.blend`. Override it with `export BLENDER_SOURCE="/absolute/path/to/new-master.blend"` in your terminal. Set `BLENDER_BIN` if Blender is outside /Applications.
- `npm run dev` starts the viewer and data service at [127.0.0.1:4478](http://127.0.0.1:4478/). Drag to orbit, right-drag to pan and scroll to zoom. Stop with Control-C.

- `npm run ferguson` serves the actual [Ferguson viewer](http://127.0.0.1:8113/) with eight exterior views, including Deck and Solar. It works offline and starts without readings.
- `TWIN_SITE=ferguson npm run model` exports the meter-scale 8113_V22_Birthday_Porch.blend. Use FERGUSON_SOURCE for a relocated copy. V8 exports include baked shading and a treeline mask. Re-export after moving architecture or trees. The V1 normalization pass only applies to the old shell. Use an incremented V18 copy for further work. See the [authoring notes](../../Project%20Support/Ferguson/v18/README.md) and [tree credits](FERGUSON.md).
- Run `TWIN_SITE=ferguson npm run scene -- Christmas` and repeat for Halloween and Birthday. The Birthday export uses the shared 8113 collection for private entries with garden and heritage designs. Ferguson has no generic birthday selection. The private .local/ferguson/scenes.json replaces the public template. Restart Vite and rebuild the gift after edits. Never commit the personal schedule. Porch lights and manual sunlight are visual previews. Auto uses approximate solar orientation.
- `npm run gift` on the Mac creates **dist/Ferguson Display.zip** from the Ferguson build only. Review the Ferguson calendar and public assets before copying. The [setup guide](FERGUSON.md) is included in the archive. Keep the entire dist directory on the development machine. It also contains Park Avenue.

### Weather on either dashboard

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

The adapter uses the official [WebSocket API](https://developers.home-assistant.io/docs/api/websocket/) and [authentication flow](https://developers.home-assistant.io/docs/auth_api/). It sends only authentication, a filtered subscription and heartbeat pings. There is no control endpoint. Keep the dev server on loopback. Run `npm test` for the local WebSocket tests and `npm run build` for the TypeScript and bundling check. The static build alone does not run the adapter.

## Curated scenes

Choose **Automatic** in the Scene menu to use today's New York date. **Original** removes all additions. A manual choice stays selected in this browser until changed. In development, use **Preview** under Automatic to try October 31 or December 25. **Today** or reloading clears the test date. The date affects only scene selection. Choose **Day** or **Night** for a reversible 6.5-second transition. **Auto** appears on sites with solar coordinates and the model's +X bearing. It computes approximate solar altitude and direction from UTC every 30 seconds, independently of the scene preview date. Below twilight the key light becomes simulated moonlight. The browser remembers lighting across scenes, yard views and reloads. Night simulates warm windows independently of live readings and physical lights.

### Edit and export

1. In the saved v1.33 working file choose **Scene** in Blender's top bar. In the adjacent view-layer menu choose **447 | Birthday**, **447 | Christmas**, **447 | Halloween** or **ViewLayer** for the original. Hover over the 3D view and press Z, then click Rendered. For F12, temporarily enable **Use for Rendering** for the preview layer. Leave it disabled during normal work.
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

The two [editable Blender companions](../../Project%20Support/Surroundings/README.md) link their own property for scale. Save a companion and run `npm run surroundings` for Park Avenue or `TWIN_SITE=ferguson npm run surroundings` for Ferguson. Refresh to load the optional site-local `surroundings.glb`. This works with Ambient, Explore, solar lighting and seasonal previews. Keep the linked reference out of the export. The static backdrop meshes are batched in the browser. Sky haze and the far clipping plane adapt to camera distance.

## Browser tours

Run **Home Wi-Fi Tours.command** on the Mac while connected to your trusted network. Open the printed address on a device on the same network. The address changes each start. This HTTP menu on port 4480 offers both houses without any private readings. Avoid shared or public Wi-Fi. Use **Stop Wi-Fi Tours.command** to finish.

For travel, **Share Both for Seven Days.command** opens a temporary chooser and two separate house links. Keep the menu link for yourself. Send the individual park or lake link to share only that tour. The Terminal window prints the links and expiry, also saved privately in .local/trip-links.txt. Running the command again generates different links. Keep the Mac online and awake with that Terminal window open. A reboot, logout, network outage or tunnel failure can end access early. There is no permanent background service.

For a shorter demo, **Share Ferguson for One Hour.command** starts a separate Ferguson-only tour. Both commands use a [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/). Requires cloudflared on the Mac. Copy the entire printed link, including the random path and trailing slash. The recipient needs only a WebGL2 browser. Keep the Mac awake, connected and the command running. Use **Stop Guest Sharing.command** to close all guest tunnels or Control-C in the corresponding window to stop one. Each launch creates a new address. Avoid concurrent sessions. These are short tests, with no uptime guarantee.

Anyone with the complete guest link can access and save the geometry, textures and scenery. Ending the session blocks new downloads. A loaded scene or saved copy can remain usable. The link is a bearer secret. Keep it out of commits and project notes. Guest pages display the requested street addresses, approximate sun coordinates and generic holiday scenes and a Park Avenue birthday. Phones use the Camera, Light and Scene pickers. On 8113 Ferguson Rd, Christmas is a manual scene. The property profile manualScenes list applies to both local and guest calendars. The browser downloads the full-size model before the house appears. Geometry, textures, material names and architectural details can still identify a home.

Both commands use a separate in-memory Vite build and explicit file maps. Never point the tunnel at Vite, the Wi-Fi menu, the gift package or a dashboard with readings. Park has three sample temperatures in its guest Home card. Ferguson has four mock climate controls and hourly water and energy views. No personal calendar, readings endpoint, private sensor map or Home Assistant connection is used. New Blender exports should be reviewed for identifying details before another share. Private remote access to live dashboards is a separate future step.
