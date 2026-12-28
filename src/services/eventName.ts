/** Essentials v22 leaves an event clear of tall grass when its name has this in it. */
const AIRBORNE = /[\s,([]*airborne[)\]]*/gi;
export const isAirborne = (name: string) => /airborne/i.test(name);
export const withAirborne = (name: string, on: boolean) =>
  on === isAirborne(name) ? name : on ? `${name} airborne`.trim() : name.replace(AIRBORNE, "").trim();
