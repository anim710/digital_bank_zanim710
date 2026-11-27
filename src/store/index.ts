import { combineReducers, configureStore } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { useDispatch, useSelector } from "react-redux";
import { baseApi } from "./api";
import authReducer, { initialAuthState } from "@/features/auth/authSlice";
import uiReducer from "@/features/ui/uiSlice";
import accountsReducer from "@/features/accounts/accountsSlice";
import transactionsReducer from "@/features/transactions/transactionsSlice";
import loansReducer from "@/features/loans/loansSlice";
import type { SessionUser } from "@/lib/types";

const rootReducer = combineReducers({
  [baseApi.reducerPath]: baseApi.reducer,
  auth: authReducer,
  ui: uiReducer,
  accounts: accountsReducer,
  transactions: transactionsReducer,
  loans: loansReducer,
});

/** A new store per browser session (Next.js App Router pattern: never a module-level singleton on the server). */
export function makeStore(user: SessionUser | null) {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: { auth: initialAuthState(user) },
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
  });
  setupListeners(store.dispatch);
  return store;
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = AppStore["dispatch"];

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
