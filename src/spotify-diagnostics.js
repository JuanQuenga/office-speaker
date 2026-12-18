"use strict";

// Keep a short playback history independent of verbose per-item prefetch logs.
// Never include full socket payloads, URLs, account details or session IDs.
class SpotifyDiagnostics {
  entries = [];

  add(message) {
    this.entries.push(`${new Date().toISOString()} ${message}`);
    if (this.entries.length > 80) this.entries.shift();
  }

  event(event) {
    if (!["playback_state", "track_changed", "playback_changed", "options_changed", "device_changed"].includes(event.type)) return;
    const fields = [event.type];
    if (typeof event.is_active === "boolean") fields.push(`active=${event.is_active}`);
    if (["playing", "paused", "buffering", "idle"].includes(event.status)) fields.push(event.status);
    if (typeof event.options?.shuffle === "boolean") fields.push(`shuffle=${event.options.shuffle}`);
    if (event.type === "track_changed" || event.type === "playback_state") {
      fields.push(event.item?.uri?.match(/^spotify:(?:track|episode):[a-zA-Z0-9]{22}$/)?.[0] || "no track ID");
      fields.push(event.item?.decorations?.identity?.name ? "title available" : "title missing");
    }
    this.add(fields.join(" "));
  }

  line(line) {
    if (line.includes("Active error backoff for extension kind PLAYBACK_TRAIT")) {
      // This can appear hundreds of times in one millisecond for queued songs.
      if (!this.backoff) {
        this.add("Soloist PLAYBACK_TRAIT backoff");
        this.backoff = true;
      }
      return;
    }
    if (line.includes("StreamReporter: sendStreamStart:")) {
      this.backoff = false;
      const uri = line.match(/\bspotify:track:[a-zA-Z0-9]{22}\b/);
      this.add(`Soloist stream started ${uri?.[0] || "without track ID"}`);
    }
    const reason = line.match(/\breason_end:\s*(\w+)/);
    if (reason) this.add(`Soloist ending reason=${reason[1]}`);
    const error = line.match(/trackErrorCallback.*?error:\s*(\d+)/);
    if (error) this.add(`Soloist track error ${error[1]}`);
  }
}

module.exports = { SpotifyDiagnostics };
