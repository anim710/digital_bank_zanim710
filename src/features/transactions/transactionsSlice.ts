import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { TransactionStatus, TransactionType } from "@/lib/types";

export type TransactionFilters = {
  q: string;
  type: TransactionType | "";
  status: TransactionStatus | "";
  from: string;
  to: string;
  flagged: "" | "true";
  page: number;
};

type FilterKey = Exclude<keyof TransactionFilters, "page">;

const initialFilters: TransactionFilters = { q: "", type: "", status: "", from: "", to: "", flagged: "", page: 1 };

const transactionsSlice = createSlice({
  name: "transactions",
  initialState: { filters: initialFilters },
  reducers: {
    setFilter(state, action: PayloadAction<{ key: FilterKey; value: string }>) {
      state.filters = { ...state.filters, [action.payload.key]: action.payload.value, page: 1 };
    },
    setPage(state, action: PayloadAction<number>) {
      state.filters.page = action.payload;
    },
    resetFilters(state) {
      state.filters = initialFilters;
    },
  },
});

export const { setFilter, setPage, resetFilters } = transactionsSlice.actions;
export default transactionsSlice.reducer;
