// Example data so every screen has something real to show in a demo or usability test.
// Warranty and reminder dates are relative to today so "Needs your attention" always has content.

import { addDays, todayISO } from '@/lib/dates';

import type { Item, PaperDocument, Property, Reminder, ServiceRecord } from './types';

const today = todayISO();

export const seedProperties: Property[] = [
  { id: 'home', name: 'Home · 412 Maple St' },
  { id: 'vehicles', name: 'Vehicles' },
];

export const seedItems: Item[] = [
  { id: 'furnace', name: 'Furnace', propertyId: 'home', location: 'Basement' },
  { id: 'water-heater', name: 'Water heater', propertyId: 'home', location: 'Basement' },
  { id: 'dryer', name: 'Dryer', propertyId: 'home', location: 'Laundry room' },
  { id: 'roof', name: 'Roof', propertyId: 'home' },
  { id: 'car', name: 'Family car', propertyId: 'vehicles' },
];

export const seedRecords: ServiceRecord[] = [
  { id: 'r1', itemId: 'furnace', date: '2024-01-09', vendor: 'Comfort Pro HVAC', cost: 4850, work: 'New furnace installed' },
  { id: 'r2', itemId: 'furnace', date: '2025-10-14', vendor: 'Brightside Heating & Cooling', cost: 165, work: 'Annual tune-up' },
  { id: 'r3', itemId: 'furnace', date: '2026-03-12', vendor: 'Brightside Heating & Cooling', cost: 0, work: 'Igniter replaced', paidByWarranty: true },
  { id: 'r4', itemId: 'water-heater', date: '2025-06-18', vendor: 'Clearwater Plumbing', cost: 120, work: 'Tank flushed' },
  { id: 'r5', itemId: 'dryer', date: '2026-05-02', vendor: 'ClearFlow Vent Co.', cost: 139, work: 'Dryer vent cleaned' },
  { id: 'r6', itemId: 'roof', date: '2024-04-04', vendor: 'Summit Roofing', cost: 150, work: 'Roof inspected' },
  { id: 'r7', itemId: 'car', date: '2026-08-02', vendor: 'Main Street Auto', cost: 64, work: 'Oil change' },
];

export const seedDocuments: PaperDocument[] = [
  {
    id: 'd1', kind: 'warranty', title: 'Water heater warranty', detail: 'Tank and labor',
    itemId: 'water-heater', expires: addDays(today, 24), covers: ['Leaks from the tank', 'Parts and labor for repairs'],
  },
  {
    id: 'd2', kind: 'warranty', title: 'Furnace warranty', detail: 'Parts only',
    itemId: 'furnace', expires: '2029-01-09', covers: ['Replacement parts'],
  },
  {
    id: 'd3', kind: 'warranty', title: 'Roof warranty', detail: 'Shingles',
    itemId: 'roof', expires: '2044-04-04', covers: ['Shingle defects'],
  },
  { id: 'd4', kind: 'ownership', title: 'Family car title', detail: 'Proof of ownership', itemId: 'car' },
  { id: 'd5', kind: 'ownership', title: 'Home deed', detail: '412 Maple St' },
  { id: 'd6', kind: 'receipt', title: 'Dryer purchase receipt', detail: 'Bought Mar 3, 2021', itemId: 'dryer' },
];

export const seedReminders: Reminder[] = [
  { id: 'm1', itemId: 'furnace', label: 'Replace the furnace filter', due: addDays(today, 10) },
  { id: 'm2', itemId: 'dryer', label: 'Clean the dryer vent', due: '2027-05-02' },
];
