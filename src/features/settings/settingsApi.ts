import { baseApi } from "@/store/api";
import type { Profile, Settings } from "@/lib/types";

export type SettingsBody = Record<
  "dailyTransferLimit" | "maxSingleTransaction" | "minimumBalance" | "transferFee" | "otpThreshold" | "largeTxnThreshold",
  string
>;

export const settingsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getSettings: build.query<Settings, void>({
      query: () => "/settings",
      providesTags: ["Settings"],
    }),
    updateSettings: build.mutation<Settings, SettingsBody>({
      query: (body) => ({ url: "/settings", method: "PUT", body }),
      invalidatesTags: ["Settings"],
    }),
    getProfile: build.query<Profile, void>({
      query: () => "/me",
      providesTags: ["Profile"],
    }),
    setPin: build.mutation<void, { password: string; pin: string; confirmPin: string }>({
      query: (body) => ({ url: "/me/pin", method: "PUT", body }),
      invalidatesTags: ["Profile", "Notification"],
    }),
  }),
});

export const { useGetSettingsQuery, useUpdateSettingsMutation, useGetProfileQuery, useSetPinMutation } = settingsApi;
