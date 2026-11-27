import { createSlice, isFulfilled, isPending, isRejected, type PayloadAction, type UnknownAction } from "@reduxjs/toolkit";
import { errorMessage } from "@/lib/api-errors";

export type Toast = { id: string; tone: "success" | "error" | "info"; title: string; body?: string };

type UiState = { sidebarOpen: boolean; inflight: number; toasts: Toast[] };

type ThunkMeta = { meta?: { arg?: { type?: string; endpointName?: string } } };

// Background polling must not flash the global progress bar.
const SILENT_ENDPOINTS = new Set(["getNotifications"]);
const isTracked = (action: UnknownAction) => !SILENT_ENDPOINTS.has((action as ThunkMeta).meta?.arg?.endpointName ?? "");
const isMutation = (action: UnknownAction) => (action as ThunkMeta).meta?.arg?.type === "mutation";

const uiSlice = createSlice({
  name: "ui",
  initialState: { sidebarOpen: false, inflight: 0, toasts: [] } as UiState,
  reducers: {
    toggleSidebar(state) {
      state.sidebarOpen = !state.sidebarOpen;
    },
    closeSidebar(state) {
      state.sidebarOpen = false;
    },
    pushToast: {
      reducer(state, action: PayloadAction<Toast>) {
        state.toasts = [...state.toasts.slice(-3), action.payload];
      },
      prepare(toast: Omit<Toast, "id">) {
        return { payload: { ...toast, id: crypto.randomUUID() } };
      },
    },
    dismissToast(state, action: PayloadAction<string>) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    },
  },
  extraReducers: (builder) => {
    // Centralised loading state: every async thunk (RTK Query included) moves this counter.
    builder
      .addMatcher(isPending, (state, action) => {
        if (isTracked(action)) state.inflight += 1;
      })
      .addMatcher(isFulfilled, (state, action) => {
        if (isTracked(action)) state.inflight = Math.max(0, state.inflight - 1);
      })
      .addMatcher(isRejected, (state, action) => {
        if (isTracked(action)) state.inflight = Math.max(0, state.inflight - 1);
        // Centralised error handling: every failed mutation surfaces as a toast with the server's message.
        if (isMutation(action) && "payload" in action) {
          state.toasts = [
            ...state.toasts.slice(-3),
            { id: crypto.randomUUID(), tone: "error", title: "Action failed", body: errorMessage(action.payload) },
          ];
        }
      });
  },
});

export const { toggleSidebar, closeSidebar, pushToast, dismissToast } = uiSlice.actions;
export default uiSlice.reducer;
