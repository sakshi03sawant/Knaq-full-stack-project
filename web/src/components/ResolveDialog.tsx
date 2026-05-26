"use client";

import React from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button,
  TextField, MenuItem, FormControl, InputLabel, Select, FormHelperText,
  CircularProgress, Alert, Grid
} from '@mui/material';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import { useResolveAlertMutation } from '../features/alerts/api/alertsApi';

interface ApiError {
  data?: { error?: string };
}

interface ResolveDialogProps {
  open: boolean;
  onClose: () => void;
  alertId: string;
}

const validationSchema = Yup.object({
  resolution_type: Yup.string()
    .oneOf(['fixed', 'false_alarm', 'known_issue', 'deferred', 'cannot_reproduce'], 'Invalid resolution type')
    .required('Resolution type is required'),
  root_cause: Yup.string()
    .min(5, 'Root cause must be at least 5 characters')
    .required('Root cause is required'),
  action_taken: Yup.string()
    .min(10, 'Action taken must be at least 10 characters')
    .required('Action taken is required'),
  preventive_measures: Yup.string().optional(),
  time_spent_minutes: Yup.number()
    .transform((value, originalValue) => originalValue === "" ? undefined : value)
    .typeError('Must be a number')
    .integer('Must be an integer')
    .positive('Must be positive')
    .optional(),
});

export default function ResolveDialog({ open, onClose, alertId }: ResolveDialogProps) {
  const [resolveAlert, { isLoading, error }] = useResolveAlertMutation();

  const formik = useFormik({
    initialValues: {
      resolution_type: 'fixed',
      root_cause: '',
      action_taken: '',
      preventive_measures: '',
      time_spent_minutes: '' as number | string,
    },
    validationSchema,
    onSubmit: async (values) => {
      try {
        await resolveAlert({
          id: alertId,
          resolution_type: values.resolution_type,
          root_cause: values.root_cause,
          action_taken: values.action_taken,
          preventive_measures: values.preventive_measures || undefined,
          time_spent_minutes: values.time_spent_minutes ? parseInt(values.time_spent_minutes) : undefined,
        }).unwrap();
        formik.resetForm();
        onClose();
      } catch (err) {
        console.error('Failed to resolve alert:', err);
      }
    },
  });

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 700 }}>Resolve Alert</DialogTitle>
      
      <form onSubmit={formik.handleSubmit}>
        <DialogContent dividers sx={{ p: 3 }}>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {(error as ApiError).data?.error || 'Failed to resolve alert'}
            </Alert>
          )}

          <Grid container spacing={2}>
            {/* Resolution Type */}
            <Grid size={{ xs: 12 }}>
              <FormControl 
                fullWidth 
                size="small"
                error={formik.touched.resolution_type && Boolean(formik.errors.resolution_type)}
              >
                <InputLabel id="resolution-type-label">Resolution Type</InputLabel>
                <Select
                  labelId="resolution-type-label"
                  id="resolution_type"
                  name="resolution_type"
                  value={formik.values.resolution_type}
                  label="Resolution Type"
                  onChange={formik.handleChange}
                  onBlur={formik.handleBlur}
                >
                  <MenuItem value="fixed">Fixed</MenuItem>
                  <MenuItem value="false_alarm">False Alarm</MenuItem>
                  <MenuItem value="known_issue">Known Issue</MenuItem>
                  <MenuItem value="deferred">Deferred</MenuItem>
                  <MenuItem value="cannot_reproduce">Cannot Reproduce</MenuItem>
                </Select>
                {formik.touched.resolution_type && formik.errors.resolution_type && (
                  <FormHelperText>{formik.errors.resolution_type}</FormHelperText>
                )}
              </FormControl>
            </Grid>

            {/* Root Cause */}
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                id="root_cause"
                name="root_cause"
                label="Root Cause"
                size="small"
                value={formik.values.root_cause}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                error={formik.touched.root_cause && Boolean(formik.errors.root_cause)}
                helperText={formik.touched.root_cause && formik.errors.root_cause ? formik.errors.root_cause : undefined}
                placeholder="Describe why this alert triggered..."
              />
            </Grid>

            {/* Action Taken */}
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                id="action_taken"
                name="action_taken"
                label="Action Taken"
                multiline
                rows={3}
                size="small"
                value={formik.values.action_taken}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                error={formik.touched.action_taken && Boolean(formik.errors.action_taken)}
                helperText={formik.touched.action_taken && formik.errors.action_taken ? formik.errors.action_taken : undefined}
                placeholder="What troubleshooting steps were performed to fix the issue?"
              />
            </Grid>

            {/* Preventive Measures */}
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                id="preventive_measures"
                name="preventive_measures"
                label="Preventive Measures (Optional)"
                multiline
                rows={2}
                size="small"
                value={formik.values.preventive_measures}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                error={formik.touched.preventive_measures && Boolean(formik.errors.preventive_measures)}
                helperText={formik.touched.preventive_measures && formik.errors.preventive_measures ? formik.errors.preventive_measures : undefined}
                placeholder="Steps taken to prevent this from reoccurring..."
              />
            </Grid>

            {/* Time Spent */}
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                id="time_spent_minutes"
                name="time_spent_minutes"
                label="Time Spent (Minutes - Optional)"
                type="number"
                size="small"
                value={formik.values.time_spent_minutes}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                error={formik.touched.time_spent_minutes && Boolean(formik.errors.time_spent_minutes)}
                helperText={formik.touched.time_spent_minutes && formik.errors.time_spent_minutes ? String(formik.errors.time_spent_minutes) : undefined}
                placeholder="e.g. 30"
              />
            </Grid>
          </Grid>
        </DialogContent>

        <DialogActions sx={{ p: 2 }}>
          <Button onClick={onClose} color="inherit">Cancel</Button>
          <Button
            type="submit"
            variant="contained"
            color="primary"
            disabled={isLoading}
            startIcon={isLoading ? <CircularProgress size={16} color="inherit" /> : null}
          >
            Resolve Alert
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
