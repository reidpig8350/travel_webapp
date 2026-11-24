import type { ItineraryItem, ExpenseItem } from '@/types';

export type NewItinerary = Omit<ItineraryItem, 'id' | 'rowIndex'>;
export type NewExpense = Omit<ExpenseItem, 'id' | 'rowIndex'>;

export interface ItineraryRepository {
  list(): Promise<ItineraryItem[]>;
  add(item: NewItinerary): Promise<ItineraryItem>;
  update(id: string, changes: Partial<NewItinerary>): Promise<void>;
  delete(id: string): Promise<void>;
  reorder(sourceId: string, destinationId: string): Promise<void>;
}

export interface ExpenseRepository {
  listExpenses(): Promise<ExpenseItem[]>;
  addExpense(item: NewExpense): Promise<ExpenseItem>;
}
