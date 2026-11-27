import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

/** Customer account switcher: "all" aggregates every account the customer owns. */
type AccountsState = { selectedAccountId: string | "all" };

const accountsSlice = createSlice({
  name: "accounts",
  initialState: { selectedAccountId: "all" } as AccountsState,
  reducers: {
    selectAccount(state, action: PayloadAction<string | "all">) {
      state.selectedAccountId = action.payload;
    },
  },
});

export const { selectAccount } = accountsSlice.actions;
export default accountsSlice.reducer;
