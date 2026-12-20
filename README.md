# Digital Twin

One local viewer with independent home profiles. Only 447 at Park Avenue has readings. Blender owns the geometry. A Vite server plugin subscribes to Home Assistant and sends a small display snapshot to React over server-sent events. The WebGL canvas renders on demand, independently of that stream.

## Run on the Mac

Use Node 22.13+ (Node 24 recommended) and Blender 4.5. From this directory run `npm ci` once after cloning.

- `npm run model` exports the saved master to `public/park-ave/compound.glb`. The default is `../../Blender/Working/ParkAveCompound_v1.32_447_Christmas.blend`. Override it with `export BLENDER_SOURCE="/absolute/path/to/new-master.blend"` in your terminal. Set `BLENDER_BIN` if Blender is outside /Applications.
- `npm run dev` starts the viewer and data service at [127.0.0.1:4478](http://127.0.0.1:4478/). Drag to orbit, right-drag to pan and scroll to zoom. Stop with Control-C.

- `npm run ferguson` starts a separate [sample viewer](http://127.0.0.1:8113/) with a generated house, one camera and an empty calendar. First launch uses Blender in the background to generate the sample. No property source or Home Assistant connection is used.

### Choosing a home

Leave `TWIN_SITE` unset for Park Avenue. Use `TWIN_SITE=ferguson npm run build` for the second build after generating the sample. Each server serves its own `public/<site>/` assets. Each build goes into `dist/<site>/`. Keep both private. The static build has no readings service. Unknown site IDs fail at startup.

Each folder in [profiles](profiles) supplies a site.json and scenes.json. Restart the relevant dev server after editing either file. The first named view opens on launch. Coordinates are meters, Y up, with the camera six feet above grade. Set readings to null to skip the server connection, sensor config and browser subscription. Credentials for an enabled site live in `~/.config/<site>-digital-twin/connection`. Use a separate sensor map for each home.

For private dates, copy that home's scenes.json into `.local/<site>/scenes.json` and edit the copy. It replaces the full schedule for that home, including for scene exports. It stays out of Git but is visible in the local viewer and its build. Restart after edits.

### Park Avenue authoring

Save in Blender, run `npm run model` in another terminal, then refresh. React and CSS edits hot reload. The exporter opens Scene / ViewLayer in background Blender, converts inches to meters, retains placement IDs and reuses evaluated meshes. It replaces the GLB only after a placement check. No Blender save or watcher. As in the earlier study, procedural noise finishes use approximate diffuse colors. The private model and generated assets are excluded from Git.

## Optional Home Assistant setup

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

Choose **Automatic** in the Scene menu to use today's New York date. **Original** removes all additions. A manual choice stays selected in this browser until changed. In development, use **Preview** under Automatic to try October 31 or December 25. **Today** or reloading clears the test date. The date affects only scene selection. Choose **Day** or **Night** beneath the scene menu. The browser remembers lighting across scenes, yard views and reloads. Night simulates warm windows independently of live readings and physical lights.

### Edit and export

1. In the saved v1.32 working file choose **Scene** in Blender's top bar. In the adjacent view-layer menu choose **447 | Christmas**, **447 | Halloween** or **ViewLayer** for the original. Hover over the 3D view and press Z, then click Rendered. For F12, temporarily enable **Use for Rendering** for the preview layer. Leave it disabled during normal work.
2. Edit the variant collection and save. For a new version, set `BLENDER_SOURCE` to its absolute path as above. Register the filename in [profiles/park-ave/scenes.json](profiles/park-ave/scenes.json) before running the named exporter. From this directory run just the desired command.

   ```sh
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
