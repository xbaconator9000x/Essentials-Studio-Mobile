/**
 * PbsEntityEditor — entity-based PBS editor.
 * Replaces the file-based PbsEditor with a sidebar-navigated shell
 * where each section (Pokémon, Moves, Abilities, Items, Types, Trainers,
 * Encounters, World, Settings) loads/saves its own set of PBS files.
 */
import { usePhoneLayout } from "../../hooks/usePhoneLayout";
import { useBackToClose } from "../../hooks/useBackToClose";
import { confirmEditor } from "../../services/editorDialog";
import { useState, useEffect, useCallback } from "react";
import { buildPbsIndex } from "../../services/pbsIndex";
import { useProjectSave } from "../../context/ProjectSaveContext";
import { hasPendingPbsWrite } from "../../services/pbsSaveGuards";
import { PbsEntityContext } from "./PbsEntityContext";
import { PokemonPanel } from "./panels/PokemonPanel";
import { MovesPanel } from "./panels/MovesPanel";
import { AbilitiesPanel } from "./panels/AbilitiesPanel";
import { ItemsPanel } from "./panels/ItemsPanel";
import { TypesPanel } from "./panels/TypesPanel";
import { TrainersPanel } from "./panels/TrainersPanel";
import { EncountersPanel } from "./panels/EncountersPanel";
import { WorldPanel } from "./panels/WorldPanel";
import { TownMapPanel } from "./panels/TownMapPanel";
import { AnimationsPanel } from "./panels/AnimationsPanel";
import { SettingsPanel } from "./panels/SettingsPanel";
import { OtherFilesPanel } from "./panels/OtherFilesPanel";
import { RenameRecordDialog } from "./RenameRecordDialog";
import { NewPokemonScreen } from "./NewPokemonScreen";
import { TeachScreen } from "./TeachScreen";
import { NewTrainerScreen } from "../Trainers/NewTrainerScreen";
import { findPbsRecord, selectAfterLoad } from "../../services/pbsTargets";
import type { PbsSectionId as SectionId } from "../../services/pbsTargets";
import { KIND_BASE } from "../../services/pbsReferences";
import type { RecordKind } from "../../services/pbsReferences";
import type { PbsIndex } from "../../services/pbsIndex";
import { SaveBar } from "../shared/SaveBar";
import "./PbsEntityEditor.css";

interface Props {
  projectPath: string;
  mapNames: Map<number, string>;
  /** Section to open on. The record itself is set with selectAfterLoad. */
  initialSection?: SectionId;
  onClose: () => void;
}

interface NavItem {
  id: SectionId;
  label: string;
  icon: string;
  dirtyPrefix: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: "pokemon",    label: "Pokémon",   icon: "🐾", dirtyPrefix: "pbs-pokemon" },
  { id: "moves",      label: "Moves",     icon: "⚡", dirtyPrefix: "pbs-moves" },
  { id: "abilities",  label: "Abilities", icon: "✨", dirtyPrefix: "pbs-abilities" },
  { id: "items",      label: "Items",     icon: "🎒", dirtyPrefix: "pbs-items" },
  { id: "types",      label: "Types",     icon: "🔷", dirtyPrefix: "pbs-types" },
  { id: "trainers",   label: "Trainers",  icon: "👤", dirtyPrefix: "pbs-trainer" },
  { id: "encounters", label: "Encounters",icon: "🌿", dirtyPrefix: "pbs-encounters" },
  { id: "world",      label: "World",     icon: "🗺",  dirtyPrefix: "pbs-world" },
  { id: "town",       label: "Town map",  icon: "📍", dirtyPrefix: "pbs-town" },
  { id: "animations", label: "Animations",icon: "🎬", dirtyPrefix: "pbs-animations" },
  { id: "settings",   label: "Settings",  icon: "⚙",  dirtyPrefix: "pbs-settings" },
  { id: "other",      label: "Other files", icon: "📄", dirtyPrefix: "pbs-other" },
];

export function PbsEntityEditor({ projectPath, mapNames, initialSection = "pokemon", onClose }: Props) {
  const [activeSection, setActiveSection] = useState<SectionId>(initialSection);
  // These two read pictures or a lot of files, so they wait until they are asked for.
  const [visited, setVisited] = useState<ReadonlySet<SectionId>>(() => new Set([initialSection]));
  const phone = usePhoneLayout();
  const [recordsOpen, setRecordsOpen] = useState(false);
  // Record lists become an on-demand drawer on phones. Settings has no list.
  const hasRecordList = activeSection !== "settings";
  const switchSection = (id: SectionId) => {
    // Trainers have no record chosen to begin with, so a phone starts on their list.
    setRecordsOpen(phone && id === "trainers");
    setActiveSection(id);
    setVisited((seen) => new Set(seen).add(id));
  };
  const [pbsIndex, setPbsIndex] = useState<PbsIndex>(new Map());
  useBackToClose(() => setRecordsOpen(true), phone && !recordsOpen && hasRecordList);
  const [saving, setSaving] = useState(false);
  const { dirtyIds, saveAll, discardAll } = useProjectSave();

  const hasDirty = Array.from(dirtyIds).some((id) => id.startsWith("pbs-"));

  // Build cross-reference index on mount
  const [version, setVersion] = useState(0);
  useEffect(() => {
    buildPbsIndex(projectPath).then(setPbsIndex).catch(() => {});
  }, [projectPath, version]);

  const handleApply = useCallback(async (): Promise<boolean> => {
    if (hasPendingPbsWrite()) return false;
    setSaving(true);
    try {
      await saveAll("pbs-");
      // New records can now be chosen in other lists, and renamed properly.
      buildPbsIndex(projectPath).then(setPbsIndex).catch(() => {});
      return true;
    } catch {
      // Save failed — the persistent "Unsaved changes" badge signals it and the
      // dialog stays open so edits aren't lost.
      return false;
    } finally {
      setSaving(false);
    }
  }, [saveAll, projectPath]);

  // Confirm before discarding unsaved edits, then discard and close.
  const requestClose = useCallback(async () => {
    // Global Ctrl+S can start a write without toggling this modal's saving flag.
    if (saving || hasPendingPbsWrite()) {
      window.alert("Wait for the PBS save to finish before closing.");
      return;
    }
    if (hasDirty && !(await confirmEditor("You have unsaved PBS changes. Discard them and close?"))) return;
    discardAll("pbs-");
    onClose();
  }, [saving, hasDirty, discardAll, onClose]);

  const [renaming, setRenaming] = useState<{ kind: RecordKind; id: string } | null>(null);
  // Renaming works on the files, so anything typed here has to be in them first.
  const startRename = useCallback(async (kind: RecordKind, id: string) => {
    if (hasDirty && !(await confirmEditor("Renaming needs your other game data edits saved first. Save them now?"))) return;
    if (hasDirty && !(await handleApply())) return;
    setRenaming({ kind, id });
  }, [hasDirty, handleApply]);
  const [adding, setAdding] = useState<"pokemon" | "trainer" | null>(null);
  // It writes to the same files, so other edits go in first.
  const startAdding = useCallback(async (what: "pokemon" | "trainer") => {
    if (hasDirty && !(await confirmEditor(`Adding a ${what === "pokemon" ? "Pokémon" : "trainer"} needs your other game data edits saved first. Save them now?`))) return;
    if (hasDirty && !(await handleApply())) return;
    setAdding(what);
  }, [hasDirty, handleApply]);
  const startNewPokemon = useCallback(() => void startAdding("pokemon"), [startAdding]);
  const startNewTrainer = useCallback(() => void startAdding("trainer"), [startAdding]);
  const [teaching, setTeaching] = useState<{ move: string; from: { kind: RecordKind; id: string } } | null>(null);
  const startTeaching = useCallback(async (move: string, from: { kind: RecordKind; id: string }) => {
    if (hasDirty && !(await confirmEditor("Choosing who learns a move needs your other game data edits saved first. Save them now?"))) return;
    if (hasDirty && !(await handleApply())) return;
    setTeaching({ move, from });
  }, [hasDirty, handleApply]);
  const finishRename = (kind: RecordKind, id: string) => {
    setRenaming(null);
    selectAfterLoad(findPbsRecord(`${KIND_BASE[kind]}.txt`, id));
    setVersion((current) => current + 1);
  };

  const isSaved = (kind: RecordKind, id: string) => pbsIndex.get(`${KIND_BASE[kind]}.txt`)?.includes(id) ?? false;

  return (
    <PbsEntityContext.Provider value={{ pbsIndex, projectPath, mapNames, isSaved, onRename: startRename, onTeach: startTeaching, onNewPokemon: startNewPokemon, onNewTrainer: startNewTrainer }}>
      <div className={`pbs-entity-editor${recordsOpen ? " records-open" : ""}`}>
        {/* Header */}
        <div className="pbs-entity-header">
          <span className="pbs-entity-title">PBS Data Editor</span>
          {hasDirty && <span className="pbs-entity-dirty-badge">Unsaved changes</span>}
          <div className="pbs-mobile-workspace-controls" role="group" aria-label="Mobile PBS navigation">
            <select className="pbs-mobile-category-picker" aria-label="PBS category"
              value={activeSection} onChange={(event) => switchSection(event.target.value as SectionId)}>
              {NAV_ITEMS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
            {hasRecordList && (
              <button type="button" className="pbs-mobile-records-toggle"
                aria-label={recordsOpen ? "Close record picker" : "Browse PBS records"}
                aria-expanded={recordsOpen} aria-controls="pbs-mobile-record-list"
                onClick={() => setRecordsOpen(open => !open)}>
                {recordsOpen ? "Close list" : "Records"}
              </button>
            )}
          </div>
          <button className="pbs-entity-close" aria-label="Close PBS editor" onClick={() => void requestClose()} disabled={saving}>×</button>
        </div>

        <div className="pbs-entity-body">
          {/* Sidebar navigation */}
          <nav className="pbs-entity-sidebar">
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              const isDirty = Array.from(dirtyIds).some((id) => id.startsWith(item.dirtyPrefix));
              return (
                <button
                  key={item.id}
                  className={`pbs-entity-nav-item${isActive ? " active" : ""}`}
                  onClick={() => switchSection(item.id)}
                >
                  <span className="pbs-entity-nav-icon">{item.icon}</span>
                  <span className="pbs-entity-nav-label">{item.label}</span>
                  {isDirty && <span className="pbs-entity-nav-dirty" />}
                </button>
              );
            })}
          </nav>

          {/* Section panels — all always mounted, toggled via display:none */}
          <div className="pbs-entity-panels" id="pbs-mobile-record-list" key={version}
            onClickCapture={(event) => {
              const target = event.target as HTMLElement;
              if (recordsOpen && target.closest(".pbs-entity-list [role='option']") &&
                  !target.closest("button")) setRecordsOpen(false);
              // A new one opens, rather than waiting out of sight at the end of the list.
              if (recordsOpen && target.closest(".pbs-entity-add")) setRecordsOpen(false);
            }}
            onKeyDownCapture={(event) => {
              if (recordsOpen && (event.key === "Enter" || event.key === " ") &&
                  (event.target as HTMLElement).closest(".pbs-entity-list [role='option']")) {
                setRecordsOpen(false);
              }
            }}>
            <div style={{ display: activeSection === "pokemon"    ? "contents" : "none" }}><PokemonPanel /></div>
            <div style={{ display: activeSection === "moves"      ? "contents" : "none" }}><MovesPanel /></div>
            <div style={{ display: activeSection === "abilities"  ? "contents" : "none" }}><AbilitiesPanel /></div>
            <div style={{ display: activeSection === "items"      ? "contents" : "none" }}><ItemsPanel /></div>
            <div style={{ display: activeSection === "types"      ? "contents" : "none" }}><TypesPanel /></div>
            <div style={{ display: activeSection === "trainers"   ? "contents" : "none" }}><TrainersPanel /></div>
            <div style={{ display: activeSection === "encounters" ? "contents" : "none" }}><EncountersPanel /></div>
            <div style={{ display: activeSection === "world"      ? "contents" : "none" }}><WorldPanel /></div>
            <div style={{ display: activeSection === "town"       ? "contents" : "none" }}>{visited.has("town") && <TownMapPanel />}</div>
            <div style={{ display: activeSection === "animations" ? "contents" : "none" }}>{visited.has("animations") && <AnimationsPanel />}</div>
            <div style={{ display: activeSection === "settings"   ? "contents" : "none" }}><SettingsPanel /></div>
            <div style={{ display: activeSection === "other"      ? "contents" : "none" }}><OtherFilesPanel /></div>
          </div>
        </div>

        {renaming && (
          <RenameRecordDialog projectPath={projectPath} mapNames={mapNames} kind={renaming.kind} id={renaming.id}
            onClose={() => setRenaming(null)} onDone={(id) => finishRename(renaming.kind, id)} />
        )}

        {teaching && <TeachScreen move={teaching.move} onClose={() => setTeaching(null)} onDone={() => {
          setTeaching(null);
          finishRename(teaching.from.kind, teaching.from.id);
        }} />}
        {adding === "pokemon" && <NewPokemonScreen onClose={() => setAdding(null)} onDone={(id) => {
          setAdding(null);
          setRecordsOpen(false);
          finishRename("species", id);
        }} />}
        {adding === "trainer" && <NewTrainerScreen projectPath={projectPath} onClose={() => setAdding(null)} onDone={(id) => {
          setAdding(null);
          setRecordsOpen(false);
          selectAfterLoad(findPbsRecord("trainers.txt", id));
          setVersion((current) => current + 1);
        }} />}

        {/* Bottom bar */}
        <SaveBar dirty={hasDirty} saving={saving} onSave={handleApply} onDiscard={() => discardAll("pbs-")}
          onCancel={() => void requestClose()} onClose={onClose}
          className="pbs-entity-bottom-bar" saveClass="pbs-btn pbs-btn-primary" cancelClass="pbs-btn" />
      </div>
    </PbsEntityContext.Provider>
  );
}
