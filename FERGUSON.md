8113 Ferguson Rd • Start here

Unzip the entire folder on a computer with Node.js 24 and a modern browser with hardware acceleration. On macOS open “Open Ferguson.command”. On Windows open “Open Ferguson.cmd”. Or open a terminal in this folder and run

    node start.mjs --open

Keep the terminal running. If the browser does not open, visit http://127.0.0.1:8113/ on the same computer. Stop with Ctrl+C. Opening index.html directly will not work.

Ambient opens with a clock. Use the corners icon for full screen. Tap Explore to orbit, zoom or pan. Tap Tour for a slow, repeating three-minute camera ride. Tap Stop, drag, zoom or press Escape to take over at the current angle. Choose a camera name to leave the tour and move to that view. Day, Dusk and Night are visual previews. Auto follows approximate local sunlight. Tap Ambient to return to the front lawn. Window lighting is illustrative.

Home, Calendar and Photo Memories share the bottom bar with Full screen and Explore. On smaller screens, tap Home, Calendar or Photos to open one window above the bar. Tap again to dismiss it. Tap a title to switch between summary and detail. Use − to minimize, + to reopen or × to close. Restore a closed window using its name. Drag or tap a dotted grip to swap Calendar and Photo Memories or focus it and press the left or right arrow. This browser remembers the order, minimized windows and closed windows.

Calendar starts with examples. Add the first appointment to replace them. Enter times for the house in Eastern time. Past appointments drop out of view.

This private package includes eight family photos in display/memories. Keep the zip and extracted files private. Captions and dates come from album.json in that folder. The viewer crops each photo to a full 4 × 3 frame. The photos change every eight seconds. Reduced motion starts the slideshow paused. Open Photo Memories to play, pause, browse or edit the current caption. You can add JPEG, PNG or WebP files to the rotation. Remove deletes only a browser-added copy.

Appointments, caption overrides and added photos stay in this browser profile at this local address. Anyone using that profile can see them. Clearing site data removes those changes. Browser changes do not travel with the zip. Public tours exclude this album and dashboard. Keep your originals.

Tap Climate, Water or Energy to open a sample panel. Tap Home to collapse it. All settings reset on reload and never operate equipment.

- Climate compares four room readings with their targets. Try Heat, Cool or Off and use the arrows to see how many zones would request heating or cooling. Sample room temperatures stay fixed.
- Water shows gallons through the selected hour, hourly average flow, hot water temperature and softener salt. Test leak simulates a wet sensor at the water heater. Clear test resets it.
- Energy shows solar, household demand, storage and grid exchange. Switch the EV schedule off to compare an entire day without charging. Drag the hour slider in Water or Energy to change both summaries. Choose Explore → Solar for the proposed racks.

Connecting a local sensor list replaces the sample dashboard with separate read-only readings. Useful first choices are room temperature (°F), humidity (%), daily water consumption (gal), solar output and household load (kW). The preview controls and leak test have no live connection.

Try Explore → Deck for the seating area or Lake to look toward the water. Choose Christmas in the scene menu for a temporary Manual weather preset. It starts with rain off, at least 36% snowfall and 58% snow cover. Both sliders can go down to zero. Reset brings back the Christmas preset. Leaving Christmas restores your usual weather. Tap Weather again to close the controls. Rain, snow, wind and fog also work with the original house. Wind is shown in mph and points of origin. Choose Disabled to clear the effects. Outside Christmas, Reset restores Automatic. Your choices carry over to Ambient.

Automatic uses a local weather source if you connect one. Without it, the sky stays clear. Weather effects are illustrative. Snow cover is a manual visual setting.

Independent installation

One small local computer can host the files and render the house in its browser. A touchscreen monitor uses that computer's graphics hardware. Connect video and touch input as required by the display. A touchscreen PC can do both jobs. The viewer listens only on the local computer. A separate tablet cannot browse to this loopback address on another machine.

No network, hub, login or development Mac is needed for the 3D display after installation. A future Home Assistant hub on the home network would supply sensor states. It does not need to serve or render the model.

Optional readings

Use a private folder under the display user's home directory, outside this package.

    .config/ferguson-digital-twin/

Create sensors.json there with a JSON array of actual local entities. Example only

    [{"label":"Indoor temperature","id":"sensor.replace_with_real_entity"}]

To enable live weather, include a weather entity from this house, for example {"label":"Outside","id":"weather.replace_me"}. Use the actual entity ID. The first available weather entry supplies the sky conditions. In the same private directory create a file named connection. Put the local Home Assistant base URL on line one and a dedicated, limited-access long-lived token on line two. Keep both files readable only by the display user. Restart the launcher. Removing sensors.json from this directory and restarting disables the connection. Without readings, the model remains fully usable.

Before gifting, test the screen's resolution, touch gestures, full screen, sleep and restart behavior. If desired, add the launcher to the display user's login items after testing. Keep this folder private.

Seasonal display

Explore → Automatic uses the local Eastern calendar. Halloween runs October 15–31. Choose Christmas manually under Scene to show the snowmen and lights. Choose Automatic to return to the calendar. Personal birthdays take priority for the day. Choose Porch to see the personalized greeting, flowers and brass lanterns. Night brings out the candlelight. Reduced motion keeps it steady. Select a scene directly to see it at any time. Original clears the decorations. Try Night to see the porch lamps, pumpkins or roof lights. The lighting is illustrative. Keep the personalized folder private because the browser includes the family calendar.

Tree credits

The model uses adapted trees with changes to scale, materials and foliage. All three are licensed under Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/).

Deciduous Tree with Leaves (medium-Poly) by Sereib
https://sketchfab.com/3d-models/6bdc8e61d3c441af872d6fb3f20fd99b
Maple Tree by evolveduk
https://sketchfab.com/3d-models/b5e945e7abcc471da6547c04e314774c
Spruce tree by intice184
https://sketchfab.com/3d-models/7a5db417827244d98827459bce0cc944
