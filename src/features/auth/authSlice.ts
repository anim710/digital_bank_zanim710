import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { getSession, signIn, signOut } from "next-auth/react";
import type { SessionUser } from "@/lib/types";

type AuthState = {
  user: SessionUser | null;
  status: "anonymous" | "authenticating" | "authenticated" | "expired";
  error: string | null;
};

const LOGIN_ERRORS: Record<string, string> = {
  locked: "Too many failed attempts. Sign-in is locked for 15 minutes.",
  inactive: "This profile is inactive or blocked. Please contact the bank.",
};

export const login = createAsyncThunk<SessionUser, { email: string; password: string }, { rejectValue: string }>(
  "auth/login",
  async (credentials, { rejectWithValue }) => {
    const result = await signIn("credentials", { ...credentials, redirect: false });
    if (!result || result.error) {
      return rejectWithValue(LOGIN_ERRORS[result?.code ?? ""] ?? "Incorrect email or password.");
    }
    const session = await getSession();
    if (!session?.user?.role) return rejectWithValue("Could not start your session. Please try again.");
    const { id, name, email, role } = session.user;
    return { id, name, email, role };
  },
);

export const logout = createAsyncThunk("auth/logout", async () => {
  await signOut({ redirect: false });
});

export function initialAuthState(user: SessionUser | null): AuthState {
  return { user, status: user ? "authenticated" : "anonymous", error: null };
}

const authSlice = createSlice({
  name: "auth",
  initialState: initialAuthState(null),
  reducers: {
    sessionExpired(state) {
      if (state.status === "authenticated") state.status = "expired";
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(login.pending, (state) => {
        state.status = "authenticating";
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.status = "authenticated";
        state.user = action.payload;
      })
      .addCase(login.rejected, (state, action) => {
        state.status = "anonymous";
        state.error = action.payload ?? "Sign-in failed. Please try again.";
      })
      .addCase(logout.fulfilled, () => initialAuthState(null));
  },
});

export const { sessionExpired } = authSlice.actions;
export default authSlice.reducer;
