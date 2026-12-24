export interface EditorProps {
  params: unknown[];
  onChange: (index: number, value: unknown) => void;
  onDone: () => void;
}
