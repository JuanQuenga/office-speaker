import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  Alert02Icon,
  ArrowDown01Icon,
  Globe02Icon,
  Cancel01Icon,
  FilterHorizontalIcon,
  Location01Icon,
  ArrowUpRight01Icon,
  CheckmarkCircle02Icon,
  Tick02Icon,
  Copy01Icon,
  Loading03Icon,
  MusicNote03Icon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PreviousIcon,
  QrCodeIcon,
  Radio01Icon,
  Refresh01Icon,
  Search01Icon,
  Settings02Icon,
  SmartPhone01Icon,
  Speaker01Icon,
  StarIcon,
  StopIcon,
  Unlink04Icon,
  UserMultipleIcon,
  VolumeHighIcon,
  VolumeLowIcon,
} from "@hugeicons/core-free-icons";

import { countryName, isActive, StationIcon, Tuner } from "./Tuner";
import appIcon from "./app-icon.png";
import "./studio.css";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import type { EngineStatus, SpeakerState, Station } from "./speaker";

type Page = "player" | "radio" | "settings";

const STATUS: Record<EngineStatus, { label: string; tone: string; live?: boolean }> = {
  unsupported: { label: "Not supported", tone: "bg-destructive" },
  setup: { label: "Needs setup", tone: "bg-amber-500" },
  installing: { label: "Installing", tone: "bg-amber-500", live: true },
  starting: { label: "Starting", tone: "bg-amber-500", live: true },
  ready: { label: "Ready", tone: "bg-primary", live: true },
  connected: { label: "Playing", tone: "bg-primary", live: true },
  expired: { label: "Updating", tone: "bg-amber-500", live: true },
  error: { label: "Problem", tone: "bg-destructive" },
};

const DASHBOARD_URL = "https://developer.spotify.com/dashboard";
const TERMS_URL = "https://www.spotify.com/legal/end-user-agreement/";
const SOLOIST_URL = "https://developer.spotify.com/documentation/soloist";
const BUILD_LIFETIME_DAYS = 90;

function Icon({ icon, className }: { icon: IconSvgElement; className?: string }) {
  return <HugeiconsIcon icon={icon} strokeWidth={2} className={className} />;
}

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-0.5 font-medium text-primary underline-offset-2 hover:underline"
    >
      {children}
      <Icon icon={ArrowUpRight01Icon} className="size-3" />
    </a>
  );
}

function formatTime(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function statusLabel(state: SpeakerState) {
  return state.status === "connected" && !state.playing ? "Paused" : STATUS[state.status].label;
}

export function App() {
  const [state, setState] = useState<SpeakerState | null>(null);
  const [page, setPage] = useState<Page>("player");
  const [settingsGroup, setSettingsGroup] = useState("General");

  useEffect(() => {
    const off = window.speaker.onState(setState);
    window.speaker.getState().then(setState);
    return off;
  }, []);

  useEffect(() => {
    if (state) document.documentElement.dataset.platform = state.platform;
  }, [state?.platform]);

  if (!state) return null;

  if (state.status === "unsupported") {
    return (
      <div className="studio drag-region grid h-screen place-items-center bg-background p-8">
        <div className="max-w-sm text-center">
          <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-destructive/10 text-destructive">
            <Icon icon={Alert02Icon} className="size-6" />
          </div>
          <h2 className="font-heading text-xl font-semibold">This computer can't run Office Speaker</h2>
          <p className="mt-2 text-sm text-muted-foreground">{state.message}</p>
        </div>
      </div>
    );
  }

  if (state.status === "setup" || state.status === "installing") {
    return <Setup state={state} />;
  }

  return (
    <div className="studio flex h-screen overflow-hidden">
      <Sidebar state={state} page={page} onNavigate={setPage} />
      <main className="flex min-w-0 flex-1 flex-col border-l bg-background">
        {page === "player" ? (
          <Player state={state} onNavigate={setPage} />
        ) : page === "radio" ? (
          <RadioPage state={state} />
        ) : (
          <Settings state={state} group={settingsGroup} setGroup={setSettingsGroup} />
        )}
      </main>
    </div>
  );
}

/** Title-bar strip for the main pane: draggable, clear of Windows' caption buttons. */
function PaneHeader({ state, title }: { state: SpeakerState; title?: string }) {
  return (
    <header
      className={cn(
        "drag-region relative z-10 flex h-18 shrink-0 items-center px-8",
        state.platform === "win32" && "pr-38",
      )}
    >
      {title && <h1 className="pane-heading">{title}</h1>}
    </header>
  );
}

/* ------------------------------------------------------------------ sidebar */

function NavItem({
  icon,
  label,
  active,
  onClick,
}: {
  icon: IconSvgElement;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
        active ? "bg-primary/12 text-primary" : "text-foreground/70 hover:bg-foreground/5 hover:text-foreground",
      )}
    >
      <Icon icon={icon} className={cn("size-4", active ? "text-primary" : "text-foreground/50")} />
      {label}
    </button>
  );
}

function SidebarUpdate({ update, active }: { update: SpeakerState["update"]; active: boolean }) {
  const [dismissed, setDismissed] = useState(false);
  const { status, version, percent, releaseNotes } = update;
  if (!["downloading", "ready", "available", "installing"].includes(status)) return null;

  const manual = status === "available";
  const busy = status === "downloading" || status === "installing";
  const label = status === "downloading" ? `Downloading ${percent}%`
    : status === "installing" ? "Restarting…" : manual ? "Download update" : "Restart to update";

  return (
    <div className="sidebar-update relative z-30 mx-3 mb-3"
      onMouseEnter={() => setDismissed(false)}
      onFocus={() => setDismissed(false)}
      onKeyDown={event => { if (event.key === "Escape") setDismissed(true); }}>
      <button type="button" aria-describedby="release-summary" aria-disabled={busy}
        onClick={() => { if (!busy) window.speaker.appUpdateInstall(); }}
        className="update-action">
        <Icon icon={busy ? Loading03Icon : manual ? ArrowUpRight01Icon : Refresh01Icon}
          className={cn("size-4", busy && "motion-safe:animate-spin")} />
        {label}
        {status === "downloading" && <span className="update-progress" style={{ width: percent + "%" }} />}
      </button>
      <div id="release-summary" role="tooltip" hidden={dismissed}
        className="absolute bottom-full left-0 w-72 pb-2">
        <div className="release-card">
          <div className="release-heading">
            <strong>What’s new</strong>
            <span>v{version}</span>
            <SoundField compact />
          </div>
          {releaseNotes?.length ? (
            <ul>
              {releaseNotes.map((note, i) => (
                <li key={i}><Icon icon={Tick02Icon} className="mt-px size-4 shrink-0 text-primary" />{note}</li>
              ))}
            </ul>
          ) : <p>No release notes were included.</p>}
          {(manual || active) && (
            <p className="border-t">
              {manual ? "Opens the Mac installer download page." : "Restarting will interrupt playback."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Sidebar({
  state,
  page,
  onNavigate,
}: {
  state: SpeakerState;
  page: Page;
  onNavigate: (page: Page) => void;
}) {
  const status = STATUS[state.status];
  const live = status.live && !(state.status === "connected" && !state.playing);
  const [copied, setCopied] = useState(false);
  const track = state.status === "connected" ? state.track : null;
  const canPause = state.playing || (state.source === "radio" && state.radio.status === "buffering");

  return (
    <aside className="sidebar-surface flex w-56 shrink-0 flex-col">
      {/* Traffic lights live here on macOS. */}
      <div className="drag-region h-13 shrink-0" />

      <div className="px-4 pb-4">
        <div className="flex items-center gap-3">
          <img className="speaker-mark" src={appIcon} alt="Office Speaker" />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold tracking-tight">{state.settings.name}</p>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="relative flex size-1.5">
                {live && <span className={cn("absolute inset-0 animate-ping rounded-full opacity-70", status.tone)} />}
                <span className={cn("relative size-1.5 rounded-full", status.tone)} />
              </span>
              {statusLabel(state)}
            </p>
          </div>
        </div>
      </div>

      <nav className="flex flex-col gap-1 px-3">
        <NavItem icon={Speaker01Icon} label="Now Playing" active={page === "player"} onClick={() => onNavigate("player")} />
        <NavItem icon={Radio01Icon} label="Radio" active={page === "radio"} onClick={() => onNavigate("radio")} />
        <NavItem icon={Settings02Icon} label="Settings" active={page === "settings"} onClick={() => onNavigate("settings")} />
      </nav>

      {state.radio.recent.length > 0 && (
        <section className="recent-stations">
          <h2>Recently played</h2>
          {state.radio.recent.map(station => (
            <button key={station.id} type="button" title={station.name}
              onClick={() => window.speaker.radioPlay(station)}>
              <StationIcon station={station} className="size-8" />
              <span className="truncate">{station.name}</span>
              {isActive(state.radio, station) && <Equalizer playing />}
            </button>
          ))}
        </section>
      )}
      <div className="flex-1" />

      {track && page !== "player" && (
        <div className="mini-player">
          <button type="button" aria-label={`Now Playing: ${track.title}`} onClick={() => onNavigate("player")}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
            {state.source === "radio" && state.radio.station ? (
              <StationIcon key={state.radio.station.id} station={state.radio.station} className="size-9" />
            ) : track.cover ? (
              <img src={track.cover} alt="" className="size-9 shrink-0 rounded-md object-cover" />
            ) : (
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-muted">
                <Icon icon={MusicNote03Icon} className="size-4 text-muted-foreground" />
              </span>
            )}
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold">{track.title}</span>
              <span className="block truncate text-[11px] text-muted-foreground">{track.artist}</span>
            </span>
          </button>
          <button type="button" className="grid size-8 place-items-center rounded-full hover:bg-muted"
            aria-label={canPause ? "Pause" : "Play"} onClick={() => window.speaker.command(canPause ? "pause" : "play")}>
            <Icon icon={canPause ? PauseIcon : PlayIcon} className="size-4" />
          </button>
        </div>
      )}

      <SidebarUpdate update={state.update} active={canPause} />

      <div className="flex items-center justify-between border-t border-foreground/8 px-4 py-2.5 text-[11px] text-muted-foreground">
        <span>Version {state.version}</span>
        <button
          type="button"
          className="flex items-center gap-1 rounded px-1 py-0.5 hover:text-foreground"
          onClick={async () => {
            await window.speaker.copyLogs();
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          <Icon icon={copied ? CheckmarkCircle02Icon : Copy01Icon} className="size-3" />
          {copied ? "Copied" : "Logs"}
        </button>
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------------ setup */

function Benefit({ icon, children }: { icon: IconSvgElement; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/15 ring-1 ring-white/20">
        <Icon icon={icon} className="size-4" />
      </span>
      <span className="pt-1.5 text-sm leading-snug text-white/90">{children}</span>
    </li>
  );
}

function Setup({ state }: { state: SpeakerState }) {
  return (
    <div className="studio onboarding flex h-screen overflow-hidden">
      <aside className="setup-art drag-region">
        <h1 className="flex items-center gap-3"><img src={appIcon} alt="" className="size-11" />Office Speaker</h1>
        <SoundField />
        <ul className="relative flex flex-col gap-4">
          <Benefit icon={SmartPhone01Icon}>Play from your phone with Spotify or AirPlay.</Benefit>
          <Benefit icon={UserMultipleIcon}>Share a Spotify Jam with the team.</Benefit>
          <Benefit icon={Speaker01Icon}>Scan a QR code to choose a radio station.</Benefit>
        </ul>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col overflow-y-auto bg-background">
        <PaneHeader state={state} />
        <SpotifySetup state={state} initial />
      </section>
    </div>
  );
}

function SpotifySetup({ state, initial = false }: { state: SpeakerState; initial?: boolean }) {
  const [name, setName] = useState(state.settings.name);
  const [apiKey, setApiKey] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const installing = Boolean(state.progress) || state.status === "installing";
  const problem = error || (initial && state.message);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const result = await window.speaker.setup({ name: initial ? name : state.settings.name, apiKey, consent });
    if (!result.ok) setError(result.error);
  };

  const skip = async () => {
    const result = await window.speaker.skipSpotify(name);
    if (!result.ok) setError(result.error);
  };

  return (
    <form onSubmit={submit} className={initial ? "mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-8 pb-6" : "rounded-xl border bg-card p-5"}>
      <h2 className="text-xl font-semibold tracking-tight">Set up Spotify</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {initial ? "Radio and AirPlay work without Spotify." : <>Add <strong>{state.settings.name}</strong> to Spotify’s device list for everyone on this Wi-Fi.</>}
      </p>
      <FieldGroup className="mt-4 gap-4">
        {initial && (
          <Field>
            <FieldLabel htmlFor="setup-name">Speaker name</FieldLabel>
            <Input
              id="setup-name"
              value={name}
              maxLength={60}
              spellCheck={false}
              autoComplete="off"
              disabled={installing}
              onChange={(event) => setName(event.target.value)}
            />
            <FieldDescription className="setup-name-hint">Choose a name people will recognize.</FieldDescription>
          </Field>
        )}

        <Field>
          <FieldLabel htmlFor="setup-key">Spotify Soloist API key</FieldLabel>
          <Input
            id="setup-key"
            type="password"
            value={apiKey}
            placeholder="Paste the key"
            autoComplete="off"
            disabled={installing}
            onChange={(event) => setApiKey(event.target.value)}
          />
          <FieldDescription>
            With Spotify Premium, open the <ExternalLink href={DASHBOARD_URL}>developer dashboard</ExternalLink>{" "}
            and select <span className="font-medium text-foreground">Spotify Soloist API Key</span>.
          </FieldDescription>
        </Field>

        <Field orientation="horizontal" className="rounded-xl border bg-muted/40 p-3">
          <Checkbox
            id="setup-consent"
            checked={consent}
            disabled={installing}
            onCheckedChange={(checked) => setConsent(checked === true)}
          />
          <FieldContent>
            <FieldLabel htmlFor="setup-consent">Download Spotify Soloist from Spotify</FieldLabel>
            <FieldDescription>
              You agree to Spotify's <ExternalLink href={TERMS_URL}>Terms of Use</ExternalLink>. Each version
              works for 90 days, so Office Speaker keeps it updated.{" "}
              <ExternalLink href={SOLOIST_URL}>About Soloist</ExternalLink>
            </FieldDescription>
          </FieldContent>
        </Field>
      </FieldGroup>

      <Button
        type="submit"
        size="lg"
        className="mt-5 w-full"
        disabled={installing || !consent || !apiKey.trim() || (initial && !name.trim())}
      >
        {installing && <Icon icon={Loading03Icon} className="animate-spin" />}
        {installing ? state.progress || "Setting up…" : "Set up Spotify"}
      </Button>
      {initial && (
        <button type="button" id="skip-spotify" onClick={skip} disabled={installing}
          className="mt-2 min-h-8 self-center px-4 text-sm font-medium text-primary hover:underline disabled:opacity-50">
          Skip for now
        </button>
      )}
      {problem && !installing && <p className="mt-3 text-center text-xs text-destructive">{problem}</p>}
    </form>
  );
}

/* ------------------------------------------------------------------ player */

function Player({ state, onNavigate }: { state: SpeakerState; onNavigate: (page: Page) => void }) {
  const connected = state.status === "connected";

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      <PaneHeader state={state} title="Now Playing" />
      {state.message && (
        <div className="relative z-10 mx-6 flex items-start gap-2 rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
          <Icon icon={Alert02Icon} className="mt-0.5 size-4 shrink-0" />
          <p>{state.message}</p>
        </div>
      )}
      {state.source === "spotify" && state.soloist.failedTrack != null && (
        <div role="status" className="relative z-10 mx-6 flex items-center gap-3 rounded-xl bg-foreground/5 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 truncate">Spotify skipped {state.soloist.failedTrack ? `“${state.soloist.failedTrack}”` : "this song"} after a playback error.</span>
          <Button size="sm" onClick={() => window.speaker.command("retry")}>Play song directly</Button>
        </div>
      )}
      {connected ? <NowPlaying state={state} /> : <Waiting state={state} onNavigate={onNavigate} />}
    </div>
  );
}

function SoundField({ compact = false }: { compact?: boolean }) {
  const gradient = useId();
  const lines = compact ? 15 : 52;
  return (
    <svg className="sound-field" aria-hidden="true" viewBox="0 0 800 210" preserveAspectRatio="none">
      <defs>
        <linearGradient id={gradient}>
          <stop stopColor="#68c9ea" stopOpacity="0" />
          <stop offset=".23" stopColor="#4fb6d7" />
          <stop offset=".5" stopColor="#768df2" />
          <stop offset=".8" stopColor="#a48aeb" />
          <stop offset="1" stopColor="#a48aeb" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g fill="none" stroke={`url(#${gradient})`} strokeWidth={compact ? 3 : 0.85}>
        {Array.from({length: lines}, (_, i) => {
          const t = i / (lines - 1);
          const bend = Math.sin(t * Math.PI);
          return <path key={i} d={`M0 105 C110 105 140 ${177 - t*132} 245 ${152 - 140*t}
            S${415 + 54*bend} ${-55 + t*316} 528 ${92 + 70*bend}
            S700 ${130 - t*64} 800 105`} />;
        })}
      </g>
    </svg>
  );
}

function PhoneAccess({ qr, name }: { qr: string; name: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="phone-access" aria-haspopup="dialog" aria-label="Enlarge QR code"
        onClick={() => dialog.current?.showModal()}>
        <img src={qr} alt="" />
        <span>Scan to pick a station</span>
      </button>
      <dialog ref={dialog} className="phone-dialog" aria-labelledby="phone-name"
        onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        <div>
          <button type="button" aria-label="Close QR code" onClick={() => dialog.current?.close()}>
            <Icon icon={Cancel01Icon} className="size-4" />
          </button>
          <h2 id="phone-name">{name}</h2>
          <p>Join this Wi-Fi and scan to pick a station.</p>
          <img src={qr} alt="QR code for the phone remote" />
        </div>
      </dialog>
    </>
  );
}

function Waiting({ state, onNavigate }: { state: SpeakerState; onNavigate: (page: Page) => void }) {
  const busy = state.status === "starting" || state.status === "expired";
  return (
    <div className="lounge">
      <SoundField />
      <div className="join">
        <div>
          <h2>{busy ? "Starting…" : state.status === "ready" ? "Ready to play" : statusLabel(state)}</h2>
          {state.spotifyDeferred
            ? <p>Choose a radio station or add Spotify in Settings → Spotify.</p>
            : <p>On the same Wi-Fi, select <strong>{state.settings.name}</strong> in Spotify’s device list.</p>}
          {(state.airplay.running || state.platform === "darwin") && (
            <p>For AirPlay, select {state.airplay.running ? "this speaker" : "this Mac"} in Control Center.</p>
          )}
        </div>
        {state.remote.qr && <PhoneAccess qr={state.remote.qr} name={state.settings.name} />}
      </div>
      <div className="quick-play">
        <button className="browse" onClick={() => onNavigate("radio")}><Icon icon={Radio01Icon} />Browse radio</button>
        {state.radio.favorites.slice(0, 3).map(station => (
          <button key={station.id} title={station.name} onClick={() => window.speaker.radioPlay(station)}>
            <StationIcon station={station} className="size-7" />
            <span className="truncate">{station.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Equalizer({ playing }: { playing: boolean }) {
  return (
    <span className="flex h-3 items-end gap-0.5" aria-hidden>
      {[0, 0.25, 0.5].map((delay) => (
        <span
          key={delay}
          className={cn("w-0.5 rounded-full bg-primary", playing ? "h-full animate-equalizer" : "h-1")}
          style={{ animationDelay: `${delay}s` }}
        />
      ))}
    </span>
  );
}

/** Interpolates Soloist's last reported position while playing. */
function usePosition(state: SpeakerState) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!state.playing) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [state.playing]);
  const position = state.position;
  const duration = state.track?.durationMs ?? 0;
  if (!position) return { ms: 0, duration };
  const elapsed = state.playing ? Math.max(0, now - position.at) * (position.speed || 1) : 0;
  return { ms: Math.min(duration || Infinity, position.ms + elapsed), duration };
}

function Progress({ state }: { state: SpeakerState }) {
  const { ms, duration } = usePosition(state);
  const fraction = duration ? Math.min(1, ms / duration) : 0;
  return (
    <div className="flex w-full items-center gap-3 text-[11px] text-muted-foreground tabular-nums">
      <span className="w-9 text-right">{formatTime(ms)}</span>
      <button
        type="button"
        aria-label="Seek"
        className="group relative h-4 flex-1 cursor-pointer"
        onClick={(event) => {
          if (!duration) return;
          const rect = event.currentTarget.getBoundingClientRect();
          window.speaker.seek(((event.clientX - rect.left) / rect.width) * duration);
        }}
      >
        <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-foreground/12 transition-[height] group-hover:h-1.5">
          <span className="block h-full rounded-full bg-foreground/80" style={{ width: `${fraction * 100}%` }} />
        </span>
      </button>
      <span className="w-9">-{formatTime(Math.max(0, duration - ms))}</span>
    </div>
  );
}

function NowPlaying({ state }: { state: SpeakerState }) {
  const track = state.track;
  const [volume, setVolume] = useState(state.volume ?? state.settings.volume);
  const dragging = useRef(false);

  useEffect(() => {
    if (!dragging.current && typeof state.volume === "number") setVolume(state.volume);
  }, [state.volume]);

  const radio = state.source === "radio";
  const station = state.radio.station;
  const favorite = Boolean(station && state.radio.favorites.some((s) => s.id === station.id));

  return (
    <div className="listening">
      {track?.cover && <img src={track.cover} className="artwork-glow" alt="" aria-hidden="true" />}
      <div className="album">
        <div className="sleeve">
          {radio && station ? <StationIcon key={station.id} station={station} className="size-full" /> :
            track?.cover ? <img src={track.cover} alt="" /> : <SoundField />}
        </div>
        <div className="song">
        <h2 className="line-clamp-2 font-heading text-2xl leading-tight font-semibold tracking-tight">
          {track?.title ?? "Nothing playing yet"}
        </h2>
        <p className="mt-1 truncate text-sm text-foreground/75">
          {[track?.artist, track?.album].filter(Boolean).join(" — ")}
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Equalizer playing={state.playing} />
          <span className="truncate">
            {radio
              ? state.radio.status === "buffering"
                ? "Tuning in…"
                : state.radio.status === "paused"
                  ? "Radio stopped"
                  : "Live radio"
              : state.source === "airplay"
              ? "Playing over AirPlay"
              : state.context && state.context !== track?.album
                ? `Playing from ${state.context} on Spotify`
                : "Playing on Spotify"}
          </span>
        </p>
      </div>

      </div>
      <div className="transport">
        {!radio && <Progress state={state} />}
        <div className="transport-row">
        {radio && station ? (
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon-lg"
              className={cn("size-11 rounded-full", favorite && "text-amber-500")}
              aria-label={favorite ? "Remove from favorites" : "Add to favorites"}
              onClick={() => window.speaker.radioFavorite(station, !favorite)}
            >
              <Icon icon={StarIcon} className={cn("size-5", favorite && "[&_path]:fill-current")} />
            </Button>
            <Button
              size="icon-lg"
              className="size-12 rounded-full bg-foreground text-background hover:bg-foreground/85"
              aria-label={state.radio.status === "paused" ? "Play" : "Stop"}
              onClick={() => window.speaker.command(state.radio.status === "paused" ? "play" : "pause")}
            >
              <Icon icon={state.radio.status === "paused" ? PlayIcon : StopIcon} className="size-6" />
            </Button>

          </div>
        ) : (
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon-lg" className="size-11 rounded-full" aria-label="Previous track" onClick={() => window.speaker.command("prev")}>
            <Icon icon={PreviousIcon} className="size-5" />
          </Button>
          <Button
            size="icon-lg"
            className="size-12 rounded-full bg-foreground text-background hover:bg-foreground/85"
            aria-label={state.playing ? "Pause" : "Play"}
            onClick={() => window.speaker.command(state.playing ? "pause" : "play")}
          >
            <Icon icon={state.playing ? PauseIcon : PlayIcon} className="size-6" />
          </Button>
          <Button variant="ghost" size="icon-lg" className="size-11 rounded-full" aria-label="Next track" onClick={() => window.speaker.command("next")}>
            <Icon icon={NextIcon} className="size-5" />
          </Button>
        </div>
        )}
        <div className="flex w-full max-w-60 items-center gap-2.5 text-muted-foreground">
          <Icon icon={VolumeLowIcon} className="size-4 shrink-0" />
          <Slider
            className="flex-1"
            aria-label="Volume"
            value={[volume]}
            min={0}
            max={100}
            onValueChange={(value) => {
              const next = Array.isArray(value) ? value[0] : value;
              dragging.current = true;
              setVolume(next);
              window.speaker.setVolume(next);
            }}
            onValueCommitted={() => {
              dragging.current = false;
            }}
          />
          <Icon icon={VolumeHighIcon} className="size-4 shrink-0" />
          <span className="w-7 text-xs tabular-nums">{volume}</span>
        </div>
        </div>
      </div>

      <Button
        variant="ghost"
        size="sm"
        className="self-end text-muted-foreground hover:text-destructive"
        onClick={() => window.speaker.command("disconnect")}
      >
        <Icon icon={radio ? StopIcon : Unlink04Icon} />
        {radio ? "Turn off radio" : "Disconnect listener"}
      </Button>
    </div>
  );
}

/* ------------------------------------------------------------------ radio */

const GENRES = ["Lofi", "Pop", "Hip Hop", "Rock", "Jazz", "Electronic", "Classical", "Country", "R&B", "Latin", "Indie", "Chill", "News"];

function StationRow({ station, state, number }: { station: Station; state: SpeakerState; number: number }) {
  const current = isActive(state.radio, station);
  const favorite = state.radio.favorites.some((s) => s.id === station.id);
  const tag = station.tags.find(tag => !/^\d+$/.test(tag) && tag.length < 18);
  return (
    <div
      className={cn(
        "station-row group flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-foreground/5 focus-within:bg-foreground/5",
        current && "bg-primary/5",
      )}
    >
      <button
        type="button"
        aria-label={`${current ? "Stop" : "Play"} ${station.name}`}
        title={station.name}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-primary"
        onClick={() => (current ? window.speaker.radioStop() : window.speaker.radioPlay(station))}
      >
        <span className="w-5 shrink-0 text-center text-xs tabular-nums text-muted-foreground">{number}</span>
        <span className="relative">
          <StationIcon station={station} className="size-10" />
          <span
            className={cn(
              "absolute inset-0 grid place-items-center rounded-lg bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100",
              current && "opacity-100",
            )}
          >
            {current && state.radio.status === "playing" ? (
              <Equalizer playing />
            ) : (
              <Icon icon={current ? StopIcon : PlayIcon} className="size-4" />
            )}
          </span>
        </span>
        <span className="min-w-0">
          <span className={cn("block truncate text-sm font-medium tracking-tight", current && "text-primary")}>{station.name}</span>
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
            {station.distanceKm != null && `${station.distanceKm} km · `}{countryName(station)}
          </span>
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-4">
          {tag && <span className="station-tag">{tag}</span>}
          <span className="quality" title={station.codec}>{station.bitrate ? `${station.bitrate} kbps` : station.codec}</span>
          <span className="grid size-7 place-items-center rounded-full bg-foreground/6 text-foreground/80 group-hover:bg-primary group-hover:text-primary-foreground">
            <Icon icon={current ? StopIcon : PlayIcon} className="size-3.5" />
          </span>
        </span>
      </button>
      <Button
        variant="ghost"
        size="icon"
        className={cn(
          "shrink-0 text-muted-foreground/75 hover:text-amber-500",
          favorite && "text-amber-500 opacity-100",
        )}
        aria-label={favorite ? "Remove from favorites" : "Add to favorites"}
        onClick={() => window.speaker.radioFavorite(station, !favorite)}
      >
        <Icon icon={StarIcon} className={cn("size-4", favorite && "[&_path]:fill-current")} />
      </Button>
    </div>
  );
}

const RADIO_TABS = [
  { name: "Discover", icon: Globe02Icon },
  { name: "Local", icon: Location01Icon },
  { name: "Favorites", icon: StarIcon },
] as const;
type RadioTab = typeof RADIO_TABS[number]["name"];
type BrowseResult = Awaited<ReturnType<typeof window.speaker.radioBrowse>>;

function RadioPage({ state }: { state: SpeakerState }) {
  const [tab, setTab] = useState<RadioTab>("Discover");
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("");
  const [retry, setRetry] = useState(0);
  const search = useRef<HTMLInputElement>(null);
  const q = query.trim();

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f") {
        event.preventDefault();
        search.current?.select();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  function select(next: RadioTab, filter = "") {
    setQuery("");
    setTab(next);
    setGenre(filter);
  }

  return (
    <div className="radio-page flex min-h-0 flex-1 flex-col">
      <header className={cn("drag-region flex h-18 shrink-0 items-center justify-between gap-4 px-8", state.platform === "win32" && "pr-38")}>
        <h1 className="pane-heading">Radio</h1>
        <div className="no-drag search-field relative w-72 max-w-[65%]">
          <Icon icon={Search01Icon} className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input ref={search} type="search" aria-label="Search radio stations" value={query}
            onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === "Escape") setQuery(""); }}
            placeholder="Search stations" className="h-9 rounded-xl pl-9" spellCheck={false} />
          {!query && <kbd>{state.platform === "darwin" ? "⌘ F" : "Ctrl F"}</kbd>}
        </div>
      </header>
      <div className="radio-toolbar">
        <div className="station-tabs segments" role="group" aria-label="Radio views">
          {RADIO_TABS.map(({ name, icon }) => (
            <button key={name} type="button" aria-pressed={!q && tab === name} onClick={() => select(name)}>
              <Icon icon={icon} className="size-4" />{name}
            </button>
          ))}
        </div>
        <label className="genre-picker">
          <Icon icon={FilterHorizontalIcon} className="size-4" />
          {genre && !q ? genre : "All genres"}
          <Icon icon={ArrowDown01Icon} className="size-3.5" />
          <select aria-label="Browse by genre" value={q ? "" : genre} onChange={event => select("Discover", event.target.value)}>
            <option value="">All genres</option>
            {GENRES.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
      </div>
      {/* A separate result pane per request keeps old results and scroll position out of the next view. */}
      <RadioResults key={JSON.stringify([tab, genre, q, state.radio.location, retry])}
        state={state} tab={tab} genre={genre} q={q} retry={() => setRetry(n => n + 1)} discover={() => select("Discover")} />
    </div>
  );
}

function RadioResults({ state, tab, genre, q, retry, discover }: {
  state: SpeakerState; tab: RadioTab; genre: string; q: string; retry: () => void; discover: () => void;
}) {
  const favorites = !q && tab === "Favorites";
  const local = !q && tab === "Local";
  const [result, setResult] = useState<BrowseResult | null>(null);
  useEffect(() => {
    if (favorites) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const response = await window.speaker.radioBrowse(q ? { q } : local ? { local: true } : genre ? { tag: genre.toLowerCase() } : {});
        if (!cancelled) setResult(response);
      } catch {
        if (!cancelled) setResult({ ok: false, error: "Couldn’t reach the radio directory.", stations: [] });
      }
    }, q ? 300 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [q, genre, favorites, local]);

  const loading = !favorites && !result;
  const stations = favorites ? state.radio.favorites : result?.stations ?? [];
  const heading = q ? `Results for “${q}”` : favorites ? "Saved stations" : local ? "Nearby stations" : genre || "Popular stations";
  return (
    <>
      {local && <LocalLocation radio={state.radio} area={result?.area || state.radio.area} loading={loading} />}
      <div className="radio-results" aria-busy={loading}>
        <div className="radio-content">
          {loading ? (
            <div className="radio-loading" role="status">
              <span className="sr-only">Loading stations</span>
              <div className="station-preview" />
              {[1, 2, 3, 4].map(i => <div key={i} className="placeholder-row" />)}
            </div>
          ) : !stations.length ? (
            <div className="empty-radio" role="status">
              <Icon icon={result?.error ? Alert02Icon : favorites ? StarIcon : local ? Location01Icon : Search01Icon} className="size-7" />
              <h2>{result?.error ? "Stations unavailable" : favorites ? "No favorites yet" : "No stations found"}</h2>
              <p>{result?.error || (favorites ? "Star a station to keep it here." : local ?
                "Choose Change location to try a nearby city, or browse all stations." : "Try another station name or genre.")}</p>
              <Button variant="outline" size="sm" onClick={result?.error ? retry : discover}>
                {result?.error ? "Try again" : "Discover stations"}
              </Button>
            </div>
          ) : (
            <>
              <Tuner stations={stations} radio={state.radio} />
              <section>
                <h2 className="truncate">{heading}</h2>
                <div className="-mx-2">
                  {stations.map((station, index) => (
                    <StationRow number={index + 1} key={station.id} station={station} state={state} />
                  ))}
                </div>
              </section>
              <p className="text-xs text-muted-foreground">
                Stations from <ExternalLink href="https://www.radio-browser.info">Radio Browser</ExternalLink>
              </p>
            </>
          )}
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ settings */

function Section({ title, footer, children }: { title: string; footer?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-[13px] font-semibold">{title}</h2>
      <div className="divide-y overflow-hidden rounded-xl border bg-card">{children}</div>
      {footer && <p className="mt-2 px-1 text-xs leading-relaxed text-muted-foreground">{footer}</p>}
    </section>
  );
}

function Row({
  label,
  description,
  htmlFor,
  children,
}: {
  label: string;
  description?: ReactNode;
  htmlFor?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-13 items-center gap-4 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <label htmlFor={htmlFor} className="block text-[13px] font-medium">
          {label}
        </label>
        {description && <div className="text-xs text-muted-foreground">{description}</div>}
      </div>
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </div>
  );
}

function AppUpdateSection({ state }: { state: SpeakerState }) {
  const { update } = state;
  if (!update.supported) return (
    <Section title="Office Speaker">
      <Row label={`Version ${state.version}`} description={state.packaged ? "This format doesn’t support automatic updates." : "Updates are available in the installed app."} />
    </Section>
  );
  const description: Record<typeof update.status, string> = {
    idle: "Checks for new versions every six hours",
    checking: "Checking…",
    downloading: `Downloading version ${update.version} (${update.percent}%)`,
    installing: "Installing the update and restarting…",
    ready: state.platform === "win32"
      ? `Version ${update.version} is ready. Restarting asks for admin approval.`
      : `Version ${update.version} is ready`,
    available: `Version ${update.version} is available. Install the new Mac app from Releases.`,
    current: "You're on the latest version",
    error: update.error,
  };
  const actionable = update.status === "ready" || update.status === "available";
  return (
    <Section title="Office Speaker">
      <Row label={`Version ${state.version}`} description={description[update.status]}>
        {actionable ? (
          <Button type="button" size="sm" onClick={() => window.speaker.appUpdateInstall()}>
            {update.status === "ready" ? "Restart to update" : "Download…"}
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={["checking", "downloading", "installing"].includes(update.status)}
            onClick={() => window.speaker.appUpdateCheck()}
          >
            <Icon icon={Refresh01Icon} className={cn(update.status === "checking" && "animate-spin")} />
            {update.status === "installing" ? "Installing…" : "Check for updates"}
          </Button>
        )}
      </Row>
    </Section>
  );
}

function LocalLocation({ radio, area, loading }: { radio: SpeakerState["radio"]; area: string; loading: boolean }) {
  const [editing, setEditing] = useState(false);
  const change = useRef<HTMLButtonElement>(null);
  function cancel() {
    setEditing(false);
    requestAnimationFrame(() => change.current?.focus());
  }
  return (
    <section className="local-location" aria-label="Local radio location">
      <div className="flex items-center gap-3">
        <Icon icon={Location01Icon} className="size-5 shrink-0 text-primary" />
        <div className="min-w-0 flex-1" aria-live="polite">
          <div className="truncate text-sm font-semibold" title={area}>
            {area || (loading ? "Finding your location…" : "Location unavailable")}
          </div>
          <div className="truncate text-xs text-muted-foreground">
            {radio.location ? `Manual · ${radio.location}` : "Automatic · Based on the speaker’s IP"}
            {area && " · 50 km radius"}
          </div>
        </div>
        {!editing && <Button ref={change} type="button" size="sm" variant="outline" onClick={() => setEditing(true)}>
          Change location
        </Button>}
      </div>
      {editing && (
        <div className="mt-3">
          <LocationForm radio={radio} onCancel={cancel} />
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground"><LocationNote /></p>
        </div>
      )}
    </section>
  );
}

function LocationNote() {
  return (
    <>
      This changes the station list on this speaker and its phone page. Automatic uses GeoJS.
      City and ZIP searches use Nominatim (©{" "}
      <ExternalLink href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</ExternalLink>).
    </>
  );
}

function LocationForm({ radio, onCancel }: { radio: SpeakerState["radio"]; onCancel?: () => void }) {
  const [input, setInput] = useState(radio.location);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const changed = input.trim() !== radio.location;

  async function save(value: string) {
    setSaving(true);
    setError("");
    try {
      const result = await window.speaker.setRadioLocation(value);
      if (result.ok) setInput(value);
      else setError(result.error);
    } catch {
      setError("Couldn’t save the location. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="space-y-3" onSubmit={event => {
      event.preventDefault();
      if (!saving && changed && input.trim()) void save(input.trim());
    }} onKeyDown={event => {
      if (event.key === "Escape" && !saving) onCancel?.();
    }}>
      <div className="flex items-center gap-2">
        <Input aria-label="City and state, or US ZIP" value={input} disabled={saving} maxLength={100}
          autoFocus={Boolean(onCancel)} onFocus={event => event.target.select()}
          placeholder="City and state, or US ZIP" onChange={event => { setInput(event.target.value); setError(""); }} />
        {onCancel && <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={onCancel}>Cancel</Button>}
        <Button size="sm" type="submit" disabled={saving || !changed || !input.trim()}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
      {radio.location && (
        <Button type="button" size="sm" variant="outline" disabled={saving} onClick={() => save("")}>
          Use automatic location
        </Button>
      )}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </form>
  );
}

function LocationSettings({ radio }: { radio: SpeakerState["radio"] }) {
  return (
    <Section title="Local radio" footer={<LocationNote />}>
      <div className="space-y-3 p-4">
        <p className="text-sm font-medium">{radio.location ? radio.area : radio.area ? `Automatic · ${radio.area}` : "Automatic location"}</p>
        <LocationForm radio={radio} />
      </div>
    </Section>
  );
}

function Settings({ state, group, setGroup }: { state: SpeakerState; group: string; setGroup: (name: string) => void }) {
  const [name, setName] = useState(state.settings.name);
  const [savingName, setSavingName] = useState(false);
  const [editingKey, setEditingKey] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [keyNote, setKeyNote] = useState("");
  const [updateNote, setUpdateNote] = useState("");
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const nameChanged = name.trim() !== state.settings.name && name.trim() !== "";

  useEffect(() => {
    if (!savingName) setName(state.settings.name);
  }, [state.settings.name]);

  const save = (patch: { name?: string; openAtLogin?: boolean; apiKey?: string; airplay?: boolean; remote?: boolean }) =>
    window.speaker.saveSettings({
      name: patch.name ?? state.settings.name,
      // Only send this when it's the switch being changed, so other saves can't flip it.
      openAtLogin: patch.openAtLogin,
      apiKey: patch.apiKey,
      airplay: patch.airplay,
      remote: patch.remote,
    });

  const saveName = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!nameChanged) return;
    setSavingName(true);
    await save({ name: name.trim() });
    setSavingName(false);
  };

  const saveKey = async (event: FormEvent) => {
    event.preventDefault();
    if (!apiKey.trim()) return;
    const result = await save({ apiKey: apiKey.trim() });
    setApiKey("");
    setEditingKey(false);
    setKeyNote(result.ok ? "Key replaced. The speaker restarted with it." : result.error);
  };

  const settingsScroll = useRef<HTMLDivElement>(null);
  useEffect(() => { settingsScroll.current?.scrollTo(0, 0); }, [group]);
  const { soloist } = state;
  const daysLeft = soloist.daysLeft === null ? null : Math.max(soloist.daysLeft, 0);
  const expiresSoon = daysLeft !== null && daysLeft <= 14;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PaneHeader state={state} title="Settings" />
      <div className="settings-nav"><div className="segments" role="group" aria-label="Settings sections">
        {["General", "Connections", "Spotify", "Maintenance"].map(name => (
          <button type="button" key={name} aria-pressed={group === name} onClick={() => setGroup(name)}>
            {name}
          </button>
        ))}
      </div></div>
      <div className="preferences" ref={settingsScroll}>
        <div hidden={group !== "General"}>
          <Section title="Speaker" footer="Renaming restarts the speaker, which disconnects whoever is playing.">
            <form onSubmit={saveName}>
              <Row label="Speaker name" htmlFor="speaker-name">
                <Input
                  id="speaker-name"
                  ref={nameRef}
                  value={name}
                  maxLength={60}
                  spellCheck={false}
                  autoComplete="off"
                  className="h-8 w-52"
                  onChange={(event) => setName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setName(state.settings.name);
                  }}
                />
                {nameChanged && (
                  <Button type="submit" size="sm" disabled={savingName}>
                    {savingName ? "Saving…" : "Save"}
                  </Button>
                )}
              </Row>
            </form>
            <Row
              label="Start with this computer"
              htmlFor="login"
              description={state.packaged ? "Back on its own after a restart" : "Only in the installed app"}
            >
              <Switch
                id="login"
                disabled={!state.packaged}
                checked={state.settings.openAtLogin}
                onCheckedChange={(checked) => save({ openAtLogin: checked })}
              />
            </Row>
          </Section>

          <LocationSettings radio={state.radio} />

        </div>
        <div hidden={group !== "Connections"}>

          <Section
            title="AirPlay"
            footer={
              state.airplay.supported
                ? "People with an iPhone, iPad or Mac can play here from Apple Music or any app. Whoever plays last takes over, whether that's AirPlay or Spotify."
                : "Macs have an AirPlay receiver built in. Turn on AirPlay Receiver and set Allow AirPlay for to Anyone on the same network. Its name is this Mac's name."
            }
          >
            {state.airplay.supported ? (
              <Row
                label="AirPlay receiver"
                htmlFor="airplay"
                description={
                  state.airplay.enabled
                    ? state.airplay.running
                      ? `Visible as ${state.settings.name}`
                      : "Starting…"
                    : "Off"
                }
              >
                <Switch
                  id="airplay"
                  checked={state.airplay.enabled}
                  onCheckedChange={(checked) => save({ airplay: checked })}
                />
              </Row>
            ) : (
              <Row label="AirPlay receiver" description="Built into macOS">
                <Button type="button" variant="outline" size="sm" onClick={() => window.speaker.openAirPlaySettings()}>
                  Open Settings…
                </Button>
              </Row>
            )}
          </Section>

          <Section
            title="Phone page"
            footer="Anyone on this Wi-Fi can open it to see what's playing and pick a radio station. No app needed."
          >
            <Row
              label="Let phones pick radio stations"
              htmlFor="remote"
              description={state.remote.enabled ? state.remote.url ?? "Starting…" : "Off"}
            >
              <Switch id="remote" checked={state.remote.enabled} onCheckedChange={(checked) => save({ remote: checked })} />
            </Row>
            {state.remote.enabled && state.remote.qr && (
              <div className="flex items-center gap-4 px-4 py-3">
                <img src={state.remote.qr} alt="QR code for the phone page" className="size-20 rounded-md bg-white p-1" />
                <p className="text-xs text-muted-foreground">
                  <Icon icon={QrCodeIcon} className="mr-1 inline size-3.5 align-[-2px]" />
                  Scan with a phone camera, or print it and stick it next to the speaker.
                </p>
              </div>
            )}
          </Section>

        </div>
        <div hidden={group !== "Spotify"}>
          {state.spotifyDeferred ? <SpotifySetup state={state} /> : (
            <Section
              title="Spotify Soloist"
              footer={
                <>
                  Spotify's official player. Each version works for 90 days, and Office Speaker installs new ones
                  between songs. <ExternalLink href={SOLOIST_URL}>About Soloist</ExternalLink>
                </>
              }
            >
              <Row label="Version" description={updateNote || undefined}>
                <span className="text-[13px] text-muted-foreground tabular-nums">{soloist.version ?? "—"}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={checking}
                  onClick={async () => {
                    setChecking(true);
                    setUpdateNote(await window.speaker.checkUpdates());
                    setChecking(false);
                  }}
                >
                  <Icon icon={Refresh01Icon} className={cn(checking && "animate-spin")} />
                  {checking ? "Checking…" : "Check for updates"}
                </Button>
              </Row>
              <Row label="Time left on this version">
                <div className="h-1.5 w-28 overflow-hidden rounded-full bg-foreground/10">
                  <div
                    className={cn("h-full rounded-full", expiresSoon ? "bg-destructive" : "bg-primary")}
                    style={{ width: `${daysLeft === null ? 0 : Math.min(1, daysLeft / BUILD_LIFETIME_DAYS) * 100}%` }}
                  />
                </div>
                <span className={cn("w-16 text-right text-[13px] text-muted-foreground tabular-nums", expiresSoon && "text-destructive")}>
                  {daysLeft === null ? "—" : `${daysLeft} days`}
                </span>
              </Row>
              {editingKey ? (
                <form onSubmit={saveKey}>
                  <Row label="API key" htmlFor="api-key">
                    <Input
                      id="api-key"
                      type="password"
                      autoFocus
                      value={apiKey}
                      placeholder="Paste the new key"
                      autoComplete="off"
                      className="h-8 w-48"
                      onChange={(event) => setApiKey(event.target.value)}
                    />
                    <Button type="button" variant="ghost" size="sm" onClick={() => setEditingKey(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" size="sm" disabled={!apiKey.trim()}>
                      Save
                    </Button>
                  </Row>
                </form>
              ) : (
                <Row
                  label="API key"
                  description={keyNote || (state.hasApiKey ? "Saved and encrypted on this computer" : "Not set")}
                >
                  <Button type="button" variant="outline" size="sm" onClick={() => setEditingKey(true)}>
                    Replace…
                  </Button>
                </Row>
              )}
            </Section>
          )}
        </div>
        <div hidden={group !== "Maintenance"}>
          <AppUpdateSection state={state} />
          <Section title="Troubleshooting">
            <Row label="Logs" description="Copy what the speaker has been doing, to share when something's wrong">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  await window.speaker.copyLogs();
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                <Icon icon={copied ? CheckmarkCircle02Icon : Copy01Icon} />
                {copied ? "Copied" : "Copy logs"}
              </Button>
            </Row>
          </Section>
        </div>
      </div>
    </div>
  );
}
