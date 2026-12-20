Ferguson Road • Start here

Unzip the entire folder on a computer with Node.js 24 and a modern browser with hardware acceleration. On macOS open “Open Ferguson.command”. On Windows open “Open Ferguson.cmd”. Or open a terminal in this folder and run

    node start.mjs --open

Keep the terminal running. If the browser does not open, visit http://127.0.0.1:8113/ on the same computer. Stop with Ctrl+C. Opening index.html directly will not work.

Ambient opens with a clock. Use the corners icon for full screen. Tap Explore to orbit, zoom or pan. Tap a camera name to reset the view. Day and Night are visual previews. Auto follows approximate local sunlight. Tap Ambient to return to the front lawn. Window lighting is illustrative.

Independent installation

One small local computer can host the files and render the house in its browser. A touchscreen monitor uses that computer's graphics hardware. Connect video and touch input as required by the display. A touchscreen PC can do both jobs. The viewer listens only on the local computer. A separate tablet cannot browse to this loopback address on another machine.

No network, hub, login or development Mac is needed for the 3D display after installation. A future Home Assistant hub on the home network would supply sensor states. It does not need to serve or render the model.

Optional readings

Use a private folder under the display user's home directory, outside this package.

    .config/ferguson-digital-twin/

Create sensors.json there with a JSON array of actual local entities. Example only

    [{"label":"Indoor temperature","id":"sensor.replace_with_real_entity"}]

Use sensor or weather entities. In the same private directory create a file named connection. Put the local Home Assistant base URL on line one and a dedicated, limited-access long-lived token on line two. Keep both files readable only by the display user. Restart the launcher. Removing sensors.json from this directory and restarting disables the connection. Without readings, the model remains fully usable.

Before gifting, test the screen's resolution, touch gestures, full screen, sleep and restart behavior. If desired, add the launcher to the display user's login items after testing. Keep this folder private.

Seasonal display

Explore → Automatic uses the local Eastern calendar. Halloween runs October 15–31 and Christmas runs December 1–31. Personal birthdays take priority for the day. Select a scene directly to see it at any time. Original clears the decorations. Try Night to see the porch lamps, pumpkins or roof lights. The lighting is illustrative. Keep the personalized folder private because the browser includes the family calendar.

Tree credits

The model uses adapted trees with changes to scale, materials and foliage. All three are licensed under Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/).

Deciduous Tree with Leaves (medium-Poly) by Sereib
https://sketchfab.com/3d-models/6bdc8e61d3c441af872d6fb3f20fd99b
Maple Tree by evolveduk
https://sketchfab.com/3d-models/b5e945e7abcc471da6547c04e314774c
Spruce tree by intice184
https://sketchfab.com/3d-models/7a5db417827244d98827459bce0cc944
