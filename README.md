# Digital Twin

Local, read-only view of the assembled Park Avenue compound. Only 447 has readings. Blender owns the geometry. A Vite server plugin subscribes to Home Assistant and sends a small display snapshot to React over server-sent events. The WebGL canvas renders on demand, independently of that stream.

## Run on the Mac

Use Node 22.13+ (Node 24 recommended) and Blender 4.5. From this directory run `npm ci` once after cloning.

- `npm run model` exports the saved master to `public/compound.glb`. The default is `../../Blender/Working/ParkAveCompound_v1.30_True_North_and_Sun.blend`. Override it with `export BLENDER_SOURCE="/absolute/path/to/new-master.blend"` in your terminal. Set `BLENDER_BIN` if Blender is outside /Applications.
- `npm run dev` starts the viewer and data service at [127.0.0.1:4478](http://127.0.0.1:4478/). Drag to orbit, right-drag to pan and scroll to zoom. Stop with Control-C.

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
