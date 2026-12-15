import { useEffect, useState } from "react";
import type { SpeakerState, Station } from "./speaker";
import { HugeiconsIcon } from "@hugeicons/react";
import { NextIcon, PlayIcon, PreviousIcon, Radio01Icon, StopIcon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";

export function StationIcon({ station, className }: { station: Station; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (!station.favicon || broken) {
    return (
      <span className={cn("grid shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground", className)}>
        <HugeiconsIcon icon={Radio01Icon} className="size-1/2" />
      </span>
    );
  }
  return (
    <span className={cn("grid shrink-0 place-items-center overflow-hidden rounded-lg bg-white p-1 ring-1 ring-black/5", className)}>
      <img src={station.favicon} alt="" loading="lazy" className="max-h-full max-w-full object-contain" onError={() => setBroken(true)} />
    </span>
  );
}

export function countryName(station: Station) {
  return station.countryCode === "US" ? "United States" : station.country.replace(/^The /, "");
}

export function isActive(radio: SpeakerState["radio"], station: Station) {
  return radio.station?.id === station.id && (radio.status === "playing" || radio.status === "buffering");
}

export function Tuner({ stations, radio }: {
  stations: Station[];
  radio: SpeakerState["radio"];
}) {
  const [picked, setPicked] = useState(radio.station?.id);
  useEffect(() => {
    if (radio.station) setPicked(radio.station.id);
  }, [radio.station?.id]);
  const last = stations.length - 1;
  const index = Math.max(0, stations.findIndex(s => s.id === (picked ?? radio.station?.id)));
  const station = stations[index];
  const active = station && isActive(radio, station);
  if (!station) return null;

  return (
    <div className="station-preview" role="group" aria-label="Browse stations">
      {station.favicon && <img className="station-wash" src={station.favicon} alt="" aria-hidden="true" />}
      <StationIcon key={station.id} station={station} className="preview-logo" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs text-muted-foreground">
          {active ? radio.status === "playing" ? "Playing now" : "Connecting…" : countryName(station)}
        </div>
        <div title={station.name} className="preview-name truncate">{station.name}</div>
        <div className="station-range">
          <input type="range" aria-label="Select station" aria-valuetext={station.name} disabled={last < 1}
            min={0} max={Math.max(last, 1)} value={index}
            style={{backgroundSize: `${last ? index / last * 100 : 0}% 3px`}}
            onChange={event => setPicked(stations[event.target.valueAsNumber]?.id)} />
          <span className="text-xs text-muted-foreground tabular-nums">{index + 1} / {stations.length}</span>
        </div>
      </div>
      <div className="station-actions">
        <button aria-label="Previous station" disabled={!index} onClick={() => setPicked(stations[index-1].id)}>
          <HugeiconsIcon icon={PreviousIcon} size={18} />
        </button>
        <button className="listen" aria-label={(active ? "Stop " : "Play ") + station.name}
          onClick={() => active ? window.speaker.radioStop() : window.speaker.radioPlay(station)}>
          <HugeiconsIcon icon={active ? StopIcon : PlayIcon} size={19} />
        </button>
        <button aria-label="Next station" disabled={index >= last} onClick={() => setPicked(stations[index+1].id)}>
          <HugeiconsIcon icon={NextIcon} size={18} />
        </button>
      </div>
    </div>
  );
}
