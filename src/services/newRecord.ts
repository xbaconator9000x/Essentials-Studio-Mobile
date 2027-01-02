/** IDs for records that are not saved yet, made from their names. */
const plain = (name: string) => {
  const letters = name.normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return /^\d/.test(letters) ? `_${letters}` : letters;
};

export function idFromName(name: string, taken: readonly string[]): string {
  const base = plain(name) || "NEW";
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}${n}`;
  return id;
}

/** What changing the name changes. The ID follows until it has been saved or typed by hand. */
export function renameNew<T extends { id: string; name: string; namePlural?: string }>(
  record: T, name: string, taken: readonly string[], saved: boolean,
): { id?: string; name: string; namePlural?: string } {
  if (saved) return { name };
  const others = taken.filter((id) => id !== record.id);
  return {
    name,
    ...(name.trim() && idFromName(record.name, others) === record.id ? { id: idFromName(name, others) } : {}),
    ...(record.namePlural === `${record.name}s` ? { namePlural: `${name}s` } : {}),
  };
}
