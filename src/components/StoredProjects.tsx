import { useCallback, useEffect, useState, type ReactNode } from "react";
import { confirmEditor } from "../services/editorDialog";
import { deleteStoredProject, listStoredProjects, type StoredProject } from "../services/archiveApi";
import { formatBytes } from "../services/formatBytes";
import { projectPathIdentity } from "../services/recentProject";
import { isWebApp } from "../services/runtime";
import "./StoredProjects.css";

const TITLE = isWebApp ? "Your projects" : "Projects on this phone";

interface Props {
  currentPath: string | null;
  disabled: boolean;
  onOpen: (path: string) => void;
  onDeleted: (path: string) => void;
  /** Shown when the app keeps no copies of its own, as on a computer. */
  fallback?: ReactNode;
}

/** Every copy made by importing a ZIP. They stay until deleted here. */
export function StoredProjects({ currentPath, disabled, onOpen, onDeleted, fallback = null }: Props) {
  const [projects, setProjects] = useState<StoredProject[]>([]);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setProjects(await listStoredProjects());
    } catch {
      setProjects([]);
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh, currentPath]);

  if (projects.length === 0) return <>{fallback}</>;

  const remove = async (project: StoredProject, when: string) => {
    if (!(await confirmEditor(`Delete this copy of ${project.name}, last changed ${when}? `
      + "Any changes you have not exported as a ZIP will be lost."))) return;
    setDeleting(project.path);
    setError(null);
    try {
      await deleteStoredProject(project.path);
      onDeleted(project.path);
    } catch (cause) {
      setError(`Could not delete ${project.name}: ${String(cause)}`);
    } finally {
      setDeleting(null);
      await refresh();
    }
  };

  const current = currentPath === null ? null : projectPathIdentity(currentPath);
  return (
    <section className="stored-projects" aria-label={TITLE}>
      <h2>{TITLE}</h2>
      <ul>
        {projects.map((project) => {
          const when = new Date(project.modified).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
          const open = projectPathIdentity(project.path) === current;
          return (
            <li key={project.path}>
              <button type="button" className="stored-project-open" disabled={disabled || open || deleting !== null}
                onClick={() => onOpen(project.path)}>
                <strong>{project.name}</strong>
                <span>{open ? "Open now" : when} · {formatBytes(project.bytes)}</span>
              </button>
              {!open && (
                <button type="button" className="stored-project-delete" disabled={disabled || deleting !== null}
                  aria-label={`Delete ${project.name} from ${when}`} onClick={() => void remove(project, when)}>
                  {deleting === project.path ? "Deleting…" : "Delete"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
