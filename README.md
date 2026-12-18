<p align="center">
  <img src="renderer/src/app-icon.png" width="76" alt="">
</p>

<h1 align="center">Office Speaker</h1>

<p align="center">
  Turn a shared computer into a speaker everyone can play from their own phone.
</p>

<p align="center">
  <a href="https://speaker.juanquenga.com/">Website</a> ·
  <a href="#installing-builds">Download</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="https://github.com/JuanQuenga/office-speaker/releases">Release notes</a>
</p>

[![Office Speaker playing Afterglow over AirPlay, surrounded by the blue waveform](docs/screenshots/office-speaker.png)](https://speaker.juanquenga.com/)

Use the computer’s speakers, plug in a sound system, or pair a Bluetooth speaker. Anyone on the same Wi-Fi can pick a station from their phone. When someone starts playing from another source, the room switches to their audio.

## Installing builds

| Platform | Download v0.5.2 | Installation |
| --- | --- | --- |
| Apple silicon · macOS 13+ | [Mac disk image](https://github.com/JuanQuenga/office-speaker/releases/download/v0.5.2/Office-Speaker-0.5.2-arm64.dmg) | Signed with Developer ID and notarized by Apple. Drag Office Speaker to Applications, open it and allow local network access. |
| Windows · x64 | [Windows installer](https://github.com/JuanQuenga/office-speaker/releases/download/v0.5.2/Office-Speaker-Setup-0.5.2.exe) | Requires administrator approval. The installer is unsigned, so Windows may show an unknown publisher warning. |
| Linux · x64 | [Linux AppImage](https://github.com/JuanQuenga/office-speaker/releases/download/v0.5.2/Office-Speaker-0.5.2-x86_64.AppImage) | Make the AppImage executable and keep it in a folder you can write to. |

**Upgrading from Mac v0.5.0?** Quit Office Speaker and replace the old app in Applications once. The signed version can download future updates in the background.

## Getting started

1. Give the speaker a name people will recognize, like **The Studio**.
2. Choose **Skip for now** to use radio or AirPlay right away. You can connect Spotify later in **Settings → Spotify**.
3. Join the same Wi-Fi on your phone. Scan the QR code on the **Now Playing** screen to choose radio stations, or select the room in AirPlay or Spotify.
4. Leave Office Speaker running. You can close its window and reopen it from the menu bar or system tray.

<p align="center">
  <img src="website/room.png" width="49%" alt="Now Playing with the speaker ready for a listener">
  <img src="website/radio.png" width="49%" alt="Radio station browser with Discover, Local and Favorites">
</p>

<details>
<summary>See first launch and Spotify setup</summary>

![First launch with Skip for now below the setup button](docs/screenshots/setup-light.png)

![Add Spotify later in Settings](docs/screenshots/settings-light.png)

</details>

Screenshots use sample tracks and stations.

## Spotify

Office Speaker uses [Spotify Soloist](https://developer.spotify.com/personal/documentation/soloist). With Spotify Premium, open the [developer dashboard](https://developer.spotify.com/dashboard), generate your personal **Spotify Soloist API Key** and enter it in **Settings → Spotify**. Approve the download to install Soloist directly from Spotify. Keep your key private.

Once configured, select the speaker from your Spotify app’s device list. Use Spotify Jam to queue songs together. If selected songs keep skipping, choose **Disconnect listener** in Office Speaker, then select the speaker again in Spotify. Disconnecting signs the listener out and clears Soloist’s playback cache while keeping the speaker identity and API key. An ordinary app restart clears the session and retains the cache.

Soloist builds expire after 90 days. Office Speaker checks for replacements twice a day and normally installs them between songs. Spotify playback requires a current build. Radio and AirPlay work independently.

Office Speaker is an independent project for personal listening. It is not affiliated with Apple or Spotify. [Spotify’s usage terms](https://support.spotify.com/us/article/spotify-public-commercial-use/) apply.

## AirPlay

- **Mac** — Enable AirPlay Receiver in **System Settings → General → AirDrop & Handoff**. Choose who can connect. The app uses the Mac’s built-in receiver.
- **Windows and Linux** — Enable the built-in audio receiver under **Settings → Connections**. Select the speaker from an iPhone, iPad or Mac. The desktop player shows track information and playback controls when the sender provides them.

## Radio and the phone page

People without Spotify or Apple Music can put on internet radio. The **Radio** page searches about 30,000 stations from [Radio Browser](https://www.radio-browser.info), a free, community-run directory, and has genre shortcuts, favorites and recently played. When a station sends song titles (ICY metadata), they show as now playing.

Choose **Radio → Local** on either screen to find streams listed within 50 km (31 miles) of the speaker. Results include internet-only stations. Some AM/FM stations lack directory coordinates or a compatible stream.

Each installation defaults to automatic location. Opening Local from either screen asks [GeoJS](https://www.geojs.io/) for the speaker network’s approximate city using its public IP. The app caches the result in memory for an hour. For a VPN or an incorrect city, choose **Radio → Local → Change location** or **Settings → General → Local radio** on the desktop. Saving a city and region or a five-digit US ZIP sends it to [Nominatim](https://nominatim.openstreetmap.org/) (© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)). The saved override bypasses IP lookup until you select **Use automatic location**. Local searches send rounded coordinates to Radio Browser. Phones see the area name and station list.

The **phone page** is a small web page the app serves on the office network. The idle screen and Settings show a QR code for it. Anyone on the Wi-Fi can open it, with no app to install, to see what's playing and pick a station. It only offers stations from the directory, so it can't make the speaker fetch arbitrary URLs. You can turn it off in Settings.

## Updates

Installed copies check GitHub Releases 30 seconds after launch and every six hours. Open **Settings → Maintenance → Office Speaker** for a manual check. Windows, Linux AppImages and Developer ID signed Mac releases download updates in the background. Hover over the update button at the bottom left or focus it with Tab to see what’s new. Click **Restart to update** when the room is idle. Restarting interrupts playback. Windows may ask for administrator approval. No update is installed on ordinary quit.

Development previews never install updates. Spotify Soloist has its own independent update process.

### Publishing a release

Refresh the short bullets in `build/release-notes.md` for the sidebar and GitHub release page. Bump the package version and lockfile together and push a matching `vX.Y.Z` tag. CI prepares the installers and update feeds after the Linux download and Windows installation tests pass. Keep the generated filenames and manifests together.

For signed Mac releases configure repository secrets `CSC_LINK` (base64 Developer ID Application certificate and private key in PKCS#12 format), `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID`. Only tag builds use those secrets. CI verifies the signature and notarization before publishing the Mac ZIP and `latest-mac.yml`. Without CI signing credentials, the workflow creates a draft without Mac downloads. Attach the signed, notarized DMG, the ZIP containing the notarized app, its blockmap and the matching `latest-mac.yml` before publishing. Keep the signing identity consistent between releases.

### Website

The [product site](https://speaker.juanquenga.com/) is served from `website/` by Cloudflare Workers. Update the download links and screenshots for each release. Verify the GitHub assets before deploying with `npx wrangler@4 deploy` from the repository root.

### Brand assets

The master is `assets/office-speaker.png`. Run `bash build/icons.sh` with ImageMagick to regenerate desktop, installer and tray sizes.

## Privacy and network

- **Listening on the network:** Office Speaker listens on the local network for Spotify Connect (through Soloist), AirPlay (Windows and Linux, port 5000 when free), and the phone page (port 7979 when free). You can turn off AirPlay and the phone page in Settings.
- **Outbound connections:** it only talks to Spotify (Soloist downloads and updates), GeoJS and Nominatim (Local Radio), Radio Browser (station search), the radio stations you play, and GitHub (app updates).
- **The Soloist API key:** encrypted when Electron’s OS-backed storage is available, with a plaintext fallback when unavailable. It's passed to Soloist on its command line, because that's the only way Soloist accepts it ([spotify/soloist#12](https://github.com/spotify/soloist/issues/12)). That means other users on the same computer could see it in a process list.
- **Analytics** — Office Speaker has no built-in usage tracking.

## Development

Requirements: Node 24.

```sh
npm ci
npm start          # builds the window with Vite, then launches the app
npm run typecheck
npm test           # ALAC decoder round trip
```

`test/windows-smoke.mjs` runs in CI on a real Windows machine and must pass before a release. It installs the real installer, then runs setup with the real Soloist download, AirPlay with a scripted sender, radio, the phone page, source takeover, stray-process cleanup, an upgrade, a real auto-update and an uninstall. It can't cover an actual Spotify login, a real iPhone or a real audio device. Results, screenshots and logs are attached to each run.

Layout:

- `src/soloist.js` downloads Soloist from Spotify's CDN, verifies the signature (Spotify's Apple team ID or Authenticode), and tracks the build's expiry. It also clears the stored session so the listener is signed out.
- `src/announce.js` checks whether Soloist's own mDNS announcement is visible. If not, it announces Soloist's Connect endpoint through `dns-sd` on macOS and `bonjour-service` elsewhere.
- `src/main.js` is the Electron main process. It handles the tray menu, settings, and the encrypted API key. It supervises Soloist: restarts with backoff, restarts after sleep, and auto-updates. It reads playback events from Soloist's local WebSocket API.
- `renderer/` is the window: React, Tailwind v4, and shadcn components on Base UI (`components.json`, `base-nova` style) with Hugeicons. Vite builds it to `dist-renderer/`, which Electron loads from disk. Add components with `npx shadcn@latest add <name>`.
- `src/airplay/` is the AirPlay receiver. `raop.js` handles RTSP session control, the Apple-Challenge response, AES-encrypted RTP audio with reordering and resend requests, DMAP metadata, and DACP remote control. `alac.js` is the ALAC decoder. `output.js`, `player.*` play PCM through a Web Audio worklet in a hidden window.
- `src/radio.js` is the Radio Browser client and the stream relay that reads ICY song titles. `src/remote.js` and `src/remote/index.html` are the phone page and its small API, which also serves the radio relay to this computer only.
- `src/updater.js` checks GitHub Releases for new versions of the app.
- `src/preload.js` is the bridge between the window and the main process (`window.speaker`).
- `OFFICE_SPEAKER_SOLOIST_DIR=/path npm start` keeps Soloist, its data, and its cache in a different folder.
- `build/installer.nsh` creates Soloist's folder under ProgramData, which users can write to. It also adds the Windows firewall rules.
