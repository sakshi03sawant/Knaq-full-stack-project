"use client";

import React, { useState } from 'react';
import {
  Box, Typography, Grid, Card, CardContent, Button, TextField,
  Avatar, Chip, Stack, IconButton, CircularProgress, Alert, Paper, Divider
} from '@mui/material';
import {
  ArrowBack, CheckCircle, AssignmentInd, Done,
  Cancel, Undo, Comment, Info, Settings, Schedule, Place, Event
} from '@mui/icons-material';
import { useParams, useRouter } from 'next/navigation';
import { DateTime } from 'luxon';
import { useFormik } from 'formik';
import * as Yup from 'yup';

import {
  useGetAlertQuery,
  useAcknowledgeAlertMutation,
  useDismissAlertMutation,
  useReopenAlertMutation,
  useAddAlertNoteMutation,
  TimelineEvent
} from '../../../features/alerts/api/alertsApi';

import AssignDialog from '../../../components/AssignDialog';
import ResolveDialog from '../../../components/ResolveDialog';
import ReadingsChart from '../../../components/ReadingsChart';

export default function AlertDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const { data: alert, isLoading, error } = useGetAlertQuery(id);
  const [acknowledgeAlert, { isLoading: isAcknowledging }] = useAcknowledgeAlertMutation();
  const [dismissAlert, { isLoading: isDismissing }] = useDismissAlertMutation();
  const [reopenAlert, { isLoading: isReopening }] = useReopenAlertMutation();
  const [addAlertNote, { isLoading: isAddingNote }] = useAddAlertNoteMutation();

  const [assignOpen, setAssignOpen] = useState(false);
  const [resolveOpen, setResolveOpen] = useState(false);

  // Formik for Add Note Form
  const formik = useFormik({
    initialValues: { note: '' },
    validationSchema: Yup.object({
      note: Yup.string().trim().required('Note content cannot be empty'),
    }),
    onSubmit: async (values, { resetForm }) => {
      try {
        await addAlertNote({ id, note: values.note }).unwrap();
        resetForm();
      } catch (err) {
        console.error('Failed to add note:', err);
      }
    },
  });

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress size={50} />
      </Box>
    );
  }

  if (error || !alert) {
    return (
      <Box sx={{ py: 4 }}>
        <Alert severity="error" action={<Button color="inherit" onClick={() => router.push('/alerts')}>Go Back</Button>}>
          Alert details not found or you do not have permission to view it.
        </Alert>
      </Box>
    );
  }

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'error';
      case 'warning': return 'warning';
      default: return 'info';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'new': return 'error';
      case 'acknowledged': return 'warning';
      case 'resolved': return 'success';
      default: return 'default';
    }
  };

  const getRelativeTime = (millis: number) => {
    return DateTime.fromMillis(millis).toRelative();
  };

  const formatAbsoluteTime = (millis: number) => {
    return DateTime.fromMillis(millis).setZone(alert.device.timezone).toFormat('yyyy-MM-dd HH:mm:ss ZZZZ');
  };

  // Get timeline icons depending on action type
  const getTimelineIcon = (action: string) => {
    switch (action) {
      case 'created': return <Place sx={{ color: 'error.main' }} />;
      case 'acknowledged': return <Done sx={{ color: 'warning.main' }} />;
      case 'assigned': return <AssignmentInd sx={{ color: 'secondary.main' }} />;
      case 'resolved': return <CheckCircle sx={{ color: 'success.main' }} />;
      case 'dismissed': return <Cancel sx={{ color: 'text.secondary' }} />;
      case 'reopened': return <Undo sx={{ color: 'info.main' }} />;
      case 'recovery': return <Info sx={{ color: 'success.main' }} />;
      default: return <Comment sx={{ color: 'text.secondary' }} />;
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {/* Back Button */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <IconButton onClick={() => router.push('/alerts')} color="inherit">
          <ArrowBack />
        </IconButton>
        <Typography variant="body1" sx={{ fontWeight: 600, color: 'text.secondary' }}>
          Back to Queue
        </Typography>
      </Box>

      {/* Header Info */}
      <Box>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { xs: 'flex-start', md: 'center' }, justifyContent: 'space-between' }}>
          <Box>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
              <Chip label={alert.severity.toUpperCase()} color={getSeverityColor(alert.severity)} sx={{ fontWeight: 800 }} />
              <Chip label={alert.status.toUpperCase()} color={getStatusColor(alert.status)} sx={{ fontWeight: 700 }} />
            </Stack>
            <Typography variant="h3" sx={{ fontWeight: 800, mb: 1 }}>
              {alert.alert_type.replace(/_/g, ' ')}
            </Typography>
            <Typography variant="body1" color="text.secondary">
              Asset: <b>{alert.device.name}</b> ({alert.device.device_id}) &middot; Location: <b>{alert.device.location}</b>
            </Typography>
          </Box>

          {/* Action buttons based on status */}
          <Stack direction="row" spacing={1.5} sx={{ width: { xs: '100%', md: 'auto' } }}>
            {alert.status === 'new' && (
              <>
                <Button
                  variant="contained"
                  color="warning"
                  onClick={() => acknowledgeAlert(alert.id)}
                  disabled={isAcknowledging}
                  startIcon={<Done />}
                >
                  Acknowledge
                </Button>
                <Button
                  variant="outlined"
                  color="secondary"
                  onClick={() => setAssignOpen(true)}
                  startIcon={<AssignmentInd />}
                >
                  Assign
                </Button>
                <Button
                  variant="text"
                  color="error"
                  onClick={() => dismissAlert(alert.id)}
                  disabled={isDismissing}
                  startIcon={<Cancel />}
                >
                  Dismiss
                </Button>
              </>
            )}

            {alert.status === 'acknowledged' && (
              <>
                <Button
                  variant="contained"
                  color="success"
                  onClick={() => setResolveOpen(true)}
                  startIcon={<CheckCircle />}
                >
                  Resolve
                </Button>
                <Button
                  variant="outlined"
                  color="secondary"
                  onClick={() => setAssignOpen(true)}
                  startIcon={<AssignmentInd />}
                >
                  Reassign
                </Button>
                <Button
                  variant="text"
                  color="error"
                  onClick={() => dismissAlert(alert.id)}
                  disabled={isDismissing}
                  startIcon={<Cancel />}
                >
                  Dismiss
                </Button>
              </>
            )}

            {(alert.status === 'resolved' || alert.status === 'dismissed') && (
              <Button
                variant="contained"
                color="info"
                onClick={() => reopenAlert(alert.id)}
                disabled={isReopening}
                startIcon={<Undo />}
              >
                Reopen Alert
              </Button>
            )}
          </Stack>
        </Stack>
      </Box>

      {/* Grid Layout */}
      <Grid container spacing={3}>
        
        {/* Left Side: Telemetry Details & Trend Chart */}
        <Grid size={{ xs: 12, lg: 8 }} sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          
          {/* Telemetry Metric Card */}
          <Grid container spacing={2}>
            {alert.reading_value !== null && (
              <Grid size={{ xs: 12, sm: 6 }}>
                <Card>
                  <CardContent>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: 'block', mb: 1 }}>
                      TRIGGERING READING
                    </Typography>
                    <Typography variant="h4" sx={{ fontWeight: 800 }}>
                      {alert.reading_value} <Typography component="span" variant="h6" color="text.secondary">{alert.reading_name}</Typography>
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            )}

            {alert.threshold !== null && (
              <Grid size={{ xs: 12, sm: 6 }}>
                <Card>
                  <CardContent>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: 'block', mb: 1 }}>
                      BREACH THRESHOLD
                    </Typography>
                    <Typography variant="h4" sx={{ fontWeight: 800, color: 'error.main' }}>
                      {alert.threshold} <Typography component="span" variant="h6" color="text.secondary">{alert.reading_name}</Typography>
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            )}
          </Grid>

          {/* Historical Readings Chart */}
          <ReadingsChart
            device={alert.device}
            alertTimestamp={alert.timestamp}
            readingName={alert.reading_name}
          />

          {/* Operator Timeline */}
          <Paper sx={{ p: 4 }}>
            <Typography variant="h6" gutterBottom sx={{ fontWeight: 800, mb: 3 }}>
              Audit Timeline
            </Typography>

            <Box sx={{ position: 'relative', pl: 4 }}>
              {/* Vertical connecting line */}
              <Box 
                sx={{ 
                  position: 'absolute', 
                  left: '16px', 
                  top: '12px', 
                  bottom: '12px', 
                  width: '2px', 
                  bgcolor: 'divider' 
                }} 
              />

              {(alert.timeline ?? []).map((evt: TimelineEvent, index: number) => (
                <Box key={evt.id} sx={{ position: 'relative', mb: index === (alert.timeline ?? []).length - 1 ? 0 : 4 }}>
                  
                  {/* Timeline icon dot */}
                  <Box 
                    sx={{ 
                      position: 'absolute', 
                      left: '-32px', 
                      top: '2px', 
                      width: '32px', 
                      height: '32px', 
                      borderRadius: '50%', 
                      bgcolor: 'background.paper',
                      border: '1px solid',
                      borderColor: 'divider',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      zIndex: 1
                    }}
                  >
                    {getTimelineIcon(evt.action)}
                  </Box>

                  {/* Timeline Event Content */}
                  <Box>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {evt.user_name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        &bull; {getRelativeTime(evt.timestamp)} ({formatAbsoluteTime(evt.timestamp)})
                      </Typography>
                    </Stack>
                    <Typography variant="body2" sx={{ mt: 0.5, fontWeight: 500 }}>
                      {evt.details}
                    </Typography>
                    {evt.note && (
                      <Paper sx={{ mt: 1, p: 2, bgcolor: 'action.hover', borderLeft: '3px solid', borderColor: 'primary.main' }}>
                        <Typography variant="body2" color="text.primary" sx={{ fontStyle: 'italic' }}>
                          "{evt.note}"
                        </Typography>
                      </Paper>
                    )}
                  </Box>
                </Box>
              ))}
            </Box>
          </Paper>

          {/* Add Note Form */}
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom sx={{ fontWeight: 700, mb: 2 }}>
              Add Operator Note
            </Typography>
            <form onSubmit={formik.handleSubmit}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <TextField
                  fullWidth
                  id="note"
                  name="note"
                  placeholder="Leave details about diagnostic checks, measurements, or physical observations..."
                  multiline
                  rows={3}
                  size="small"
                  value={formik.values.note}
                  onChange={formik.handleChange}
                  onBlur={formik.handleBlur}
                  error={formik.touched.note && Boolean(formik.errors.note)}
                  helperText={formik.touched.note && formik.errors.note ? formik.errors.note : undefined}
                />
                <Button
                  type="submit"
                  variant="outlined"
                  color="primary"
                  sx={{ alignSelf: 'flex-end' }}
                  disabled={isAddingNote}
                  startIcon={isAddingNote ? <CircularProgress size={16} /> : null}
                >
                  Post Note
                </Button>
              </Box>
            </form>
          </Paper>
        </Grid>

        {/* Right Side: Assignment and Asset Info */}
        <Grid size={{ xs: 12, lg: 4 }} sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          
          {/* Operator Assignment Card */}
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="subtitle2" color="text.secondary" sx={{ fontWeight: 700, mb: 2 }}>
                ASSIGNED OPERATOR
              </Typography>
              {alert.assignee ? (
                <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                  <Avatar sx={{ width: 48, height: 48, fontSize: '1.25rem', bgcolor: 'primary.main', color: 'primary.contrastText' }}>
                    {alert.assignee.name.split(' ').map((n: string) => n[0]).join('')}
                  </Avatar>
                  <Box sx={{ flexGrow: 1 }}>
                    <Typography variant="h6" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                      {alert.assignee.name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {alert.assignee.role}
                    </Typography>
                  </Box>
                  {alert.status !== 'resolved' && alert.status !== 'dismissed' && (
                    <Button size="small" variant="text" onClick={() => setAssignOpen(true)}>
                      Change
                    </Button>
                  )}
                </Stack>
              ) : (
                <Stack direction="row" spacing={2} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                    No operator assigned yet.
                  </Typography>
                  {alert.status !== 'resolved' && alert.status !== 'dismissed' && (
                    <Button variant="outlined" size="small" startIcon={<AssignmentInd />} onClick={() => setAssignOpen(true)}>
                      Assign
                    </Button>
                  )}
                </Stack>
              )}
            </CardContent>
          </Card>

          {/* Resolution Details Card (only if resolved) */}
          {alert.status === 'resolved' && (
            <Card sx={{ borderLeft: '4px solid', borderColor: 'success.main' }}>
              <CardContent sx={{ p: 3 }}>
                <Typography variant="subtitle2" color="success.main" sx={{ fontWeight: 700, mb: 2 }}>
                  RESOLUTION SUMMARY
                </Typography>
                <Stack spacing={2}>
                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: 'block' }}>
                      TYPE
                    </Typography>
                    <Chip label={alert.resolution_type?.toUpperCase()} color="success" size="small" sx={{ fontWeight: 700, mt: 0.5 }} />
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                      ROOT CAUSE
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500, mt: 0.5 }}>
                      {alert.resolution_root_cause}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                      ACTION TAKEN
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500, mt: 0.5 }}>
                      {alert.resolution_action_taken}
                    </Typography>
                  </Box>
                  {alert.resolution_preventive_measures && (
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                        PREVENTIVE MEASURES
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 500, mt: 0.5 }}>
                        {alert.resolution_preventive_measures}
                      </Typography>
                    </Box>
                  )}
                  {alert.resolution_time_spent_minutes && (
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                        TIME SPENT
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 700, mt: 0.5 }}>
                        {alert.resolution_time_spent_minutes} minutes
                      </Typography>
                    </Box>
                  )}
                </Stack>
              </CardContent>
            </Card>
          )}

          {/* Asset Metadata Card */}
          <Card>
            <CardContent sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Typography variant="subtitle2" color="text.secondary" sx={{ fontWeight: 700 }}>
                ASSET METADATA
              </Typography>
              <Divider />
              <Stack spacing={1.5}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Name</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{alert.device.name}</Typography>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">ID</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{alert.device.device_id}</Typography>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Type</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600, textTransform: 'capitalize' }}>{alert.device.type}</Typography>
                </Box>
                {alert.device.floor_count !== null && (
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Floors</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{alert.device.floor_count}</Typography>
                  </Box>
                )}
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Timezone</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{alert.device.timezone}</Typography>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Installed</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{alert.device.installed_date}</Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Dialogs */}
      {assignOpen && (
        <AssignDialog
          open={assignOpen}
          onClose={() => setAssignOpen(false)}
          alertId={alert.id}
          currentAssigneeId={alert.assigned_to}
        />
      )}

      {resolveOpen && (
        <ResolveDialog
          open={resolveOpen}
          onClose={() => setResolveOpen(false)}
          alertId={alert.id}
        />
      )}
    </Box>
  );
}
