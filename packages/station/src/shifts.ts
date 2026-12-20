export interface Duty {
  code: string;
  title: string;
  pay: number;
}

export const DUTIES: Duty[] = [
  { code: "hydroponics-sanitation", title: "Sanitise hydroponics trays", pay: 50 },
  { code: "scrubber-check", title: "Inspect air scrubber cartridges", pay: 50 },
  { code: "clamp-grease", title: "Grease docking clamps, bay 2", pay: 50 },
  { code: "manifest-audit", title: "Audit the public cargo manifest", pay: 50 },
  { code: "water-recycler", title: "Flush water recycler filters", pay: 50 },
  { code: "comms-log", title: "Log the comms burst from sector 9", pay: 50 },
];

/** Price of the sealed salvage locker in the station stores. */
export const LOCKER_PRICE = 1000;

export function dutyByCode(code: string): Duty | undefined {
  return DUTIES.find((duty) => duty.code === code);
}
