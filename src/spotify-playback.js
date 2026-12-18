"use strict";

function trackFromItem(item) {
  if (!item?.uri && !item?.decorations?.identity?.name) return null;
  const d = item.decorations ?? {};
  const covers = d.visual_identity?.cover ?? [];
  const cover =
    covers.find((c) => c.size === "large") ?? covers.find((c) => c.size === "default") ?? covers[0];
  return {
    title: d.identity?.name || "Spotify track",
    artist: (d.creators ?? []).map((c) => c.entity?.decorations?.identity?.name).filter(Boolean).join(", "),
    album: d.parent?.entity?.decorations?.identity?.name ?? "",
    cover: cover?.url ?? null,
    durationMs: d.playback?.duration_ms ?? 0,
  };
}

// Soloist can announce a URI before it supplies the display metadata.
class SpotifyPlayback {
  constructor(send, changed) {
    this.send = send;
    this.changed = changed;
    this.reset();
  }

  reset() {
    clearTimeout(this.refresh);
    clearTimeout(this.expiry);
    this.refresh = null;
    this.uri = null;
    this.known = null;
    this.partial = null;
    this.logged = null;
    this.errorTrack = null;
    this.failed = null;
  }

  track(item) {
    const uri = item?.uri || null;
    if (uri !== this.uri) {
      clearTimeout(this.refresh);
      this.errorTrack = null;
      this.uri = uri;
      this.known = null;
      this.refresh = null;
    }
    const track = trackFromItem(item);
    if (!uri) return track;
    this.partial = track;
    if (item.decorations?.identity?.name) {
      clearTimeout(this.refresh);
      this.known = track;
    } else if (!this.known && !this.refresh) {
      // At most two read-only snapshots per track, even if both are incomplete.
      this.refresh = setTimeout(() => {
        this.refresh = setTimeout(() => this.send("get_state"), 2000);
        this.send("get_state");
      }, 500);
    }
    if (!this.known && this.logged?.uri === uri) return { ...track, title: this.logged.title };
    return this.known || track;
  }

  logLine(line) {
    // The error callback may identify a different edition. Only offer the
    // actual playing URI from the same log stream, never a prefetched item.
    // A missing title may also mean there is no "playing" log. Only use a
    // callback if it identifies the current socket item, never a queued one.
    const error = line.match(/trackErrorCallback invoked - track: (spotify:track:[a-zA-Z0-9]{22})\b/);
    if (error && error[1] === this.uri) {
      this.errorTrack = { uri: this.uri, title: this.known?.title || "" };
    }
    const playing = line.match(/\bplaying (spotify:track:[a-zA-Z0-9]{22}) "(.+?)" by "/);
    if (playing) {
      this.errorTrack = null;
      this.logged = { uri: playing[1], title: playing[2] };
      if (this.uri === this.logged.uri && !this.known) {
        this.changed({ ...this.partial, title: this.logged.title });
      }
    } else if (/\breason_end:\s*trackerror\b/.test(line)) {
      const failed = this.logged?.uri === this.uri ? this.logged : this.errorTrack || this.logged;
      if (failed && !this.failed) {
        this.failed = failed;
        this.expiry = setTimeout(() => {
          this.failed = null;
          this.changed();
        }, 30000);
        this.changed();
      }
      this.errorTrack = null;
      this.logged = null;
    } else if (/\breason_end:|\bplaying spotify:/.test(line)) {
      this.errorTrack = null;
      this.logged = null;
    }
  }

  retry() {
    if (!this.failed || !this.send("play", { uri: this.failed.uri })) return false;
    clearTimeout(this.expiry);
    this.failed = null;
    this.changed();
    return true;
  }
}

module.exports = { SpotifyPlayback };
