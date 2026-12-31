/** Shared by the add and edit festival forms. */
export const festivalFields = [
  { name: 'name', label: 'fest.festival', required: true },
  { name: 'nameTa', label: 'temple.nameTa' },
  { name: 'startDate', label: 'plan.start', type: 'date', required: true },
  { name: 'endDate', label: 'plan.end', type: 'date', required: true },
  { name: 'venue', label: 'fest.venue' },
  { name: 'expectedDevotees', label: 'fest.devotees', type: 'number' },
  { name: 'coordinatorName', label: 'fest.coordinator' },
  { name: 'coordinatorPhone', label: 'fest.coordinatorPhone', type: 'tel' },
  { name: 'permissionNumber', label: 'fest.permission', wide: true },
  { name: 'notes', label: 'fest.notes', wide: true },
];
