import { baseApi, qs } from "@/store/api";
import type { Notification, Paged } from "@/lib/types";

export const notificationsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getNotifications: build.query<Paged<Notification> & { unread: number }, { page?: number; pageSize?: number }>({
      query: (params) => `/notifications${qs(params)}`,
      providesTags: ["Notification"],
    }),
    markRead: build.mutation<{ updated: number }, { all: true } | { ids: string[] }>({
      query: (body) => ({ url: "/notifications/read", method: "POST", body }),
      invalidatesTags: ["Notification"],
    }),
  }),
});

export const { useGetNotificationsQuery, useMarkReadMutation } = notificationsApi;
