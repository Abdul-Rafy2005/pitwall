// Fallback team colours, keyed by Jolpica constructorId. Live pages prefer the
// team colour OpenF1 publishes for each driver; these cover the gaps (e.g. before
// a season's first session) and older seasons on the calendar.
export const teamColors = {
  red_bull: { name: 'Red Bull Racing', primary: '#4781D7' },
  ferrari: { name: 'Ferrari', primary: '#ED1131' },
  mercedes: { name: 'Mercedes', primary: '#00D7B6' },
  mclaren: { name: 'McLaren', primary: '#F47600' },
  aston_martin: { name: 'Aston Martin', primary: '#229971' },
  alpine: { name: 'Alpine', primary: '#00A1E8' },
  williams: { name: 'Williams', primary: '#1868DB' },
  rb: { name: 'Racing Bulls', primary: '#6C98FF' },
  haas: { name: 'Haas F1 Team', primary: '#9C9FA2' },
  audi: { name: 'Audi', primary: '#F50537' },
  cadillac: { name: 'Cadillac', primary: '#909090' },
};

// Earlier constructorIds for the same entries.
const ALIASES = {
  sauber: 'audi', // Sauber (Stake / Kick) became Audi in 2026
  alphatauri: 'rb',
  toro_rosso: 'rb',
  alfa: 'audi',
  racing_point: 'aston_martin',
  force_india: 'aston_martin',
  renault: 'alpine',
};

/** Primary team colour for a Jolpica constructorId, grey if unknown. */
export const colorForConstructorId = (constructorId) =>
  (teamColors[constructorId] || teamColors[ALIASES[constructorId]])?.primary || '#A0A0A0';

export default teamColors;
