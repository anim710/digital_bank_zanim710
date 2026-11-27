import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { LoanStatus } from "@/lib/types";

type LoanFilters = { status: LoanStatus | ""; q: string; page: number };

const initialFilters: LoanFilters = { status: "", q: "", page: 1 };

const loansSlice = createSlice({
  name: "loans",
  initialState: { filters: initialFilters },
  reducers: {
    setLoanStatus(state, action: PayloadAction<LoanStatus | "">) {
      state.filters.status = action.payload;
      state.filters.page = 1;
    },
    setLoanSearch(state, action: PayloadAction<string>) {
      state.filters.q = action.payload;
      state.filters.page = 1;
    },
    setLoanPage(state, action: PayloadAction<number>) {
      state.filters.page = action.payload;
    },
  },
});

export const { setLoanStatus, setLoanSearch, setLoanPage } = loansSlice.actions;
export default loansSlice.reducer;
