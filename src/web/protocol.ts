/** "temporary" means the browser gives us nowhere to keep files after the tab closes. */
export type WebStorage = "kept" | "temporary";

export type WebRequest = { id: number } & (
  | { kind: "start" }
  | { kind: "invoke"; command: string; args: unknown }
  | { kind: "import"; zip: Blob }
  | { kind: "export"; projectPath: string; playtest?: unknown }
);

export type WebReply = { id: number } & ({ value: unknown } | { error: string } | { progress: number });
