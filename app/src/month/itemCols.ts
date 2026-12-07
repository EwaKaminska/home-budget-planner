// Columns of an item row on computers, shared by the header and the rows: Date / Title / Place / Category / Amount / Status /
// Edit + Delete. Only Title, Place and Category stretch (Title most). Narrow cards (1024–1279 px, next to the right column)
// get smaller gaps so names keep their room (owner, 6 Dec 2026).
export const itemCols =
  'md:grid-cols-[5.5rem_minmax(0,2fr)_minmax(0,0.8fr)_minmax(0,1.2fr)_6rem_2.75rem_4rem] md:gap-x-3 lg:gap-x-2 xl:gap-x-3'
