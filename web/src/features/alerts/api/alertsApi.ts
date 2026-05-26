import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type { RootState } from '../../../lib/store/store';

export interface Device {
  device_id: string;
  type: 'elevator' | 'escalator' | 'compressor';
  company: string;
  name: string;
  location: string;
  timezone: string;
  floor_count?: number;
  installed_date: string;
  reading_types: string[];
  alert_thresholds: Record<string, number>;
}

export interface Reading {
  id: number;
  device_id: string;
  timestamp: number;
  timestamp_local: string;
  input_name: string;
  input_value: number;
  is_breached: boolean;
  breached_threshold_key: string | null;
}

export interface UserSummary {
  id: string;
  name: string;
  role: string;
  company: string;
}

export interface TimelineEvent {
  id: number;
  alert_id: string;
  timestamp: number;
  action: 'created' | 'acknowledged' | 'assigned' | 'resolved' | 'dismissed' | 'reopened' | 'note' | 'recovery';
  user_name: string;
  details: string;
  note?: string;
}

export interface Alert {
  id: string;
  device_id: string;
  timestamp: number;
  alert_type: string;
  severity: 'critical' | 'warning' | 'info';
  status: 'new' | 'acknowledged' | 'resolved' | 'dismissed';
  assigned_to?: string;
  assignee?: UserSummary;
  acknowledged_at?: number;
  resolved_at?: number;
  resolution_type?: 'fixed' | 'false_alarm' | 'known_issue' | 'deferred' | 'cannot_reproduce';
  resolution_root_cause?: string;
  resolution_action_taken?: string;
  resolution_preventive_measures?: string;
  resolution_time_spent_minutes?: number;
  reading_value?: number;
  reading_name?: string;
  threshold?: number;
  device: Device;
  timeline?: TimelineEvent[];
}

export interface AlertFilters {
  severity?: string[];
  status?: string[];
  device_id?: string;
  assigned_to?: string;
  q?: string;
  from?: string;
  to?: string;
}

export interface Stats {
  total: number;
  mttrMinutes: number;
  dismissalRate: number;
  byStatus: {
    new: number;
    acknowledged: number;
    resolved: number;
    dismissed: number;
  };
  bySeverity: {
    critical: number;
    warning: number;
    info: number;
  };
  trend: Array<{
    day: string;
    critical: number;
    warning: number;
    info: number;
  }>;
}

export const alertsApi = createApi({
  reducerPath: 'alertsApi',
  baseQuery: fetchBaseQuery({
    baseUrl: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001',
    prepareHeaders: (headers, { getState }) => {
      const token = (getState() as RootState).ui.currentUserToken;
      if (token) {
        headers.set('authorization', `Bearer ${token}`);
      }
      return headers;
    },
  }),
  tagTypes: ['Alert', 'Device', 'User', 'Stats'],
  endpoints: (builder) => ({
    getUsers: builder.query<UserSummary[], void>({
      query: () => '/users',
      providesTags: ['User'],
    }),
    getDevices: builder.query<Device[], void>({
      query: () => '/devices',
      providesTags: ['Device'],
    }),
    getDevice: builder.query<Device, string>({
      query: (id) => `/devices/${id}`,
      providesTags: (result, error, id) => [{ type: 'Device', id }],
    }),
    getDeviceReadings: builder.query<Reading[], { id: string; start: string; end: string }>({
      query: ({ id, start, end }) => `/devices/${id}/readings?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`,
    }),
    getAlerts: builder.query<Alert[], AlertFilters>({
      query: (filters) => {
        const params = new URLSearchParams();
        if (filters.severity) {
          filters.severity.forEach((s) => params.append('severity', s));
        }
        if (filters.status) {
          filters.status.forEach((st) => params.append('status', st));
        }
        if (filters.device_id) {
          params.append('device_id', filters.device_id);
        }
        if (filters.assigned_to) {
          params.append('assigned_to', filters.assigned_to);
        }
        if (filters.q) {
          params.append('q', filters.q);
        }
        if (filters.from) {
          params.append('from', filters.from);
        }
        if (filters.to) {
          params.append('to', filters.to);
        }
        return `/alerts?${params.toString()}`;
      },
      providesTags: (result) =>
        result
          ? [...result.map(({ id }) => ({ type: 'Alert' as const, id })), { type: 'Alert', id: 'LIST' }]
          : [{ type: 'Alert', id: 'LIST' }],
    }),
    getAlert: builder.query<Alert, string>({
      query: (id) => `/alerts/${id}`,
      providesTags: (result, error, id) => [{ type: 'Alert', id }],
    }),
    getAlertStats: builder.query<Stats, void>({
      query: () => '/alerts/stats',
      providesTags: ['Stats'],
    }),
    acknowledgeAlert: builder.mutation<Alert, string>({
      query: (id) => ({
        url: `/alerts/${id}/acknowledge`,
        method: 'POST',
      }),
      invalidatesTags: (result, error, id) => [
        { type: 'Alert', id },
        { type: 'Alert', id: 'LIST' },
        { type: 'Stats' },
      ],
    }),
    assignAlert: builder.mutation<Alert, { id: string; assignee_id: string; note?: string }>({
      query: ({ id, assignee_id, note }) => ({
        url: `/alerts/${id}/assign`,
        method: 'POST',
        body: { assignee_id, note },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'Alert', id },
        { type: 'Alert', id: 'LIST' },
        { type: 'Stats' },
      ],
    }),
    resolveAlert: builder.mutation<
      Alert,
      {
        id: string;
        resolution_type: string;
        root_cause: string;
        action_taken: string;
        preventive_measures?: string;
        time_spent_minutes?: number;
      }
    >({
      query: ({ id, ...body }) => ({
        url: `/alerts/${id}/resolve`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'Alert', id },
        { type: 'Alert', id: 'LIST' },
        { type: 'Stats' },
      ],
    }),
    dismissAlert: builder.mutation<Alert, string>({
      query: (id) => ({
        url: `/alerts/${id}/dismiss`,
        method: 'POST',
      }),
      invalidatesTags: (result, error, id) => [
        { type: 'Alert', id },
        { type: 'Alert', id: 'LIST' },
        { type: 'Stats' },
      ],
    }),
    reopenAlert: builder.mutation<Alert, string>({
      query: (id) => ({
        url: `/alerts/${id}/reopen`,
        method: 'POST',
      }),
      invalidatesTags: (result, error, id) => [
        { type: 'Alert', id },
        { type: 'Alert', id: 'LIST' },
        { type: 'Stats' },
      ],
    }),
    addAlertNote: builder.mutation<Alert, { id: string; note: string }>({
      query: ({ id, note }) => ({
        url: `/alerts/${id}/notes`,
        method: 'POST',
        body: { note },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'Alert', id },
      ],
    }),
  }),
});

export const {
  useGetUsersQuery,
  useGetDevicesQuery,
  useGetDeviceQuery,
  useGetDeviceReadingsQuery,
  useGetAlertsQuery,
  useGetAlertQuery,
  useGetAlertStatsQuery,
  useAcknowledgeAlertMutation,
  useAssignAlertMutation,
  useResolveAlertMutation,
  useDismissAlertMutation,
  useReopenAlertMutation,
  useAddAlertNoteMutation,
} = alertsApi;
