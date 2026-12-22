# Our Shanghai

A small offline map for one phone: colour areas, keep pins with notes and photos, show the metro and plan routes, and make large pictures for print.

## Put it online (free, once)
1. Create a public repository on GitHub, for example `shanghai-map`.
2. Choose **Add file, Upload files** and upload the files in this folder, not the folder itself.
3. Open **Settings, Pages**, pick the `main` branch and save.
4. After a minute or two the page shows your address. Open it on your phone.
5. iPhone: Safari, Share, **Add to Home Screen**. Android: Chrome menu, **Add to Home screen**.
6. Open it from the new icon, on Wi-Fi, and tap **Save Shanghai to this device**.

Always use the home screen icon: on iPhone, Safari keeps separate storage and may clear it.
The repository holds only the app. Pins and photos never leave the phone unless you save a backup.

## Decisions
- One device, no account or server. Backup is one JSON file, `our-shanghai-backup.json`; the app reminds you when one is due.
- Offline: whole city to zoom 12, centre to zoom 14 (from Hongqiao to Zhangjiang). Looking up new places needs a connection.
- Outlines: each tapped area is looked up once (Nominatim) and stored. If Overpass answers, all outlines are stored at once.
- Search uses Nominatim. Its usage policy applies: https://operations.osmfoundation.org/policies/nominatim/
  At most one request a second, no search-as-you-type, results cached, OpenStreetMap credited. Do not remove these limits.
- Exported pictures carry no map credit. Anything printed from them needs one: Map data © OpenStreetMap contributors (openstreetmap.org/copyright), map design © OpenMapTiles.

## Files
`app.js` interface, `basemap.js` map look and offline tiles, `geo.js` outlines, `names.js` English area names, `metro-data.js` stations, line order and colours (edit here when a line opens), `metro.js` routing, `metro-ui.js` metro panel, `picture.js` large print picture, `store.js` saving, `sw.js` offline app.
When you change a file, raise the number in `shanghai-app-v10` in `sw.js`.
