import { useRef } from "react";
import {
  GlassButton,
  GlassGroup,
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverPopup,
  GlassPopoverTitle,
  GlassPopoverTrigger,
  GlassSegmented,
  GlassSegmentedItem,
  GlassSlider,
  GlassSwitch,
} from "liquidui/react";
import type { AppSettings, AudioMode, ProviderMode } from "../types";

const ACCENTS = ["#ff5a36", "#0091ff", "#34c759", "#af52de", "#ff2d55", "#f59e0b"];

interface SettingsPopoverProps {
  settings: AppSettings;
  onChange: (patch: Partial<AppSettings>) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export function SettingsPopover({
  settings,
  onChange,
  onExportBackup,
  onImportBackup,
}: SettingsPopoverProps) {
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <GlassPopover>
      <GlassPopoverTrigger aria-label="Liquid Glass settings">Glass</GlassPopoverTrigger>
      <GlassPopoverPopup width={300}>
        <GlassPopoverTitle>Liquid Glass &amp; Options</GlassPopoverTitle>

        <div className="popover-row">
          <span>Dark Appearance</span>
          <GlassSwitch
            aria-label="Dark appearance"
            checked={settings.appearance === "dark"}
            onCheckedChange={(checked) => onChange({ appearance: checked ? "dark" : "light" })}
          />
        </div>

        <div className="popover-row">
          <span>Specular Highlights</span>
          <GlassSwitch
            aria-label="Specular highlights"
            checked={settings.specular}
            onCheckedChange={(checked) => onChange({ specular: checked })}
          />
        </div>

        <div className="popover-row">
          <span>Hide Episode Titles</span>
          <GlassSwitch
            aria-label="Hide episode titles to avoid spoilers"
            checked={settings.hideEpTitles}
            onCheckedChange={(checked) => onChange({ hideEpTitles: checked })}
          />
        </div>

        <div style={{ padding: "8px 0" }}>
          <div className="popover-row" style={{ padding: 0, marginBottom: 6 }}>
            <span>Glass Tint</span>
            <span>{Math.round(settings.tintAmount * 100)}%</span>
          </div>
          <GlassSlider
            aria-label="Glass tint amount"
            min={0}
            max={100}
            step={1}
            value={Math.round(settings.tintAmount * 100)}
            onValueChange={(val) => onChange({ tintAmount: val / 100 })}
          />
        </div>

        <div style={{ padding: "6px 0" }}>
          <div style={{ fontSize: 13.5, marginBottom: 4 }}>Accent Color</div>
          <div className="accent-row">
            {ACCENTS.map((hex) => (
              <button
                key={hex}
                type="button"
                className={`accent-dot ${settings.accent === hex ? "active" : ""}`}
                style={{ backgroundColor: hex }}
                aria-label={`Set accent color ${hex}`}
                onClick={() => onChange({ accent: hex })}
              />
            ))}
          </div>
        </div>

        <div style={{ padding: "6px 0" }}>
          <div style={{ fontSize: 13.5, marginBottom: 6 }}>Default Audio</div>
          <GlassSegmented
            kind="radio"
            aria-label="Default stream audio"
            value={settings.defaultAudio}
            onValueChange={(v) => onChange({ defaultAudio: v as AudioMode })}
          >
            <GlassSegmentedItem value="sub">Sub</GlassSegmentedItem>
            <GlassSegmentedItem value="dub">Dub</GlassSegmentedItem>
            <GlassSegmentedItem value="hindi">Hindi</GlassSegmentedItem>
          </GlassSegmented>
        </div>

        <div style={{ padding: "6px 0 10px" }}>
          <div style={{ fontSize: 13.5, marginBottom: 6 }}>Default Provider</div>
          <GlassSegmented
            kind="radio"
            aria-label="Default streaming provider"
            value={settings.defaultProvider}
            onValueChange={(v) => onChange({ defaultProvider: v as ProviderMode })}
          >
            <GlassSegmentedItem value="anime">VidNest</GlassSegmentedItem>
            <GlassSegmentedItem value="animepahe">AnimePahe</GlassSegmentedItem>
          </GlassSegmented>
        </div>

        <div style={{ padding: "6px 0 12px" }}>
          <div style={{ fontSize: 13.5, marginBottom: 6 }}>Library Backup (JSON)</div>
          <GlassGroup spacing={8} style={{ display: "flex", gap: 6 }}>
            <GlassButton onClick={onExportBackup}>Export</GlassButton>
            <GlassButton onClick={() => fileRef.current?.click()}>Import</GlassButton>
          </GlassGroup>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            style={{ display: "none" }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportBackup(f);
              e.target.value = "";
            }}
          />
        </div>

        <GlassPopoverClose>Done</GlassPopoverClose>
      </GlassPopoverPopup>
    </GlassPopover>
  );
}
