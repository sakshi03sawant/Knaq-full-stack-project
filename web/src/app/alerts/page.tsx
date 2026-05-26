"use client";

import React, { useState, useMemo } from 'react';
import {
  Box, Typography, Grid, Card, CardContent, Button, TextField,
  InputAdornment, FormControl, InputLabel, Select, MenuItem,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Paper, Chip, Avatar, IconButton, Checkbox, Stack, Tooltip,
  Skeleton, Alert as MuiAlert, TableSortLabel, TablePagination,
  Snackbar
} from '@mui/material';
import {
  Search, FilterList, CheckCircle, Assignment, ArrowForward,
  NotificationsActive, Done, AssignmentInd, Sort, DeleteSweep
} from '@mui/icons-material';
import { useRouter } from 'next/navigation';
import { DateTime } from 'luxon';

import {
  useGetAlertsQuery,
  useGetDevicesQuery,
  useAcknowledgeAlertMutation,
  Alert as AlertType
} from '../../features/alerts/api/alertsApi';

import AssignDialog from '../../components/AssignDialog';
import ResolveDialog from '../../components/ResolveDialog';

type Order = 'asc' | 'desc';
type OrderBy = 'severity' | 'timestamp' | 'status';

export default function AlertsQueuePage() {
  const router = useRouter();

  // Local UI Filter States
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedSeverities, setSelectedSeverities] = useState<string[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Sort State
  const [orderBy, setOrderBy] = useState<OrderBy>('timestamp');
  const [order, setOrder] = useState<Order>('desc');

  // Pagination State
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // Modal Dialog States
  const [assignAlertId, setAssignAlertId] = useState<string | null>(null);
  const [resolveAlertId, setResolveAlertId] = useState<string | null>(null);

  // Bulk Selection State
  const [selectedAlertIds, setSelectedAlertIds] = useState<string[]>([]);

  // Mutation error feedback
  const [mutationError, setMutationError] = useState<string | null>(null);

  // Fetch Alerts & Devices via RTK Query
  const { data: alerts = [], isLoading, error } = useGetAlertsQuery({});
  const { data: devices = [], isLoading: isLoadingDevices } = useGetDevicesQuery();
  
  const [acknowledgeAlert] = useAcknowledgeAlertMutation();

  // Calculations for Summary Counts
  const counts = useMemo(() => {
    const summary = { total: 0, new: 0, acknowledged: 0, resolved: 0, dismissed: 0 };
    alerts.forEach((a) => {
      summary.total++;
      if (a.status === 'new') summary.new++;
      else if (a.status === 'acknowledged') summary.acknowledged++;
      else if (a.status === 'resolved') summary.resolved++;
      else if (a.status === 'dismissed') summary.dismissed++;
    });
    return summary;
  }, [alerts]);

  // Apply filters on the fetched alerts array
  const filteredAlerts = useMemo(() => {
    let result = [...alerts];

    // Filter by status summary chip clicks
    if (selectedStatuses.length > 0) {
      result = result.filter((a) => selectedStatuses.includes(a.status));
    }

    // Filter by severity chips
    if (selectedSeverities.length > 0) {
      result = result.filter((a) => selectedSeverities.includes(a.severity));
    }

    // Filter by Device ID
    if (selectedDeviceId !== 'all') {
      result = result.filter((a) => a.device_id === selectedDeviceId);
    }

    // Filter by Search Query (Device Name, Location, Alert Type)
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (a) =>
          a.alert_type.toLowerCase().includes(q) ||
          a.device.name.toLowerCase().includes(q) ||
          a.device.location.toLowerCase().includes(q)
      );
    }

    // Sorting
    const severityWeight = { critical: 3, warning: 2, info: 1 };
    const statusWeight = { new: 4, acknowledged: 3, resolved: 2, dismissed: 1 };

    result.sort((a, b) => {
      let comparison = 0;
      if (orderBy === 'timestamp') {
        comparison = a.timestamp - b.timestamp;
      } else if (orderBy === 'severity') {
        comparison = severityWeight[a.severity] - severityWeight[b.severity];
      } else if (orderBy === 'status') {
        comparison = statusWeight[a.status] - statusWeight[b.status];
      }

      return order === 'desc' ? -comparison : comparison;
    });

    return result;
  }, [alerts, selectedStatuses, selectedSeverities, selectedDeviceId, searchQuery, orderBy, order]);

  // Paginated Alerts
  const paginatedAlerts = useMemo(() => {
    const startIdx = page * rowsPerPage;
    return filteredAlerts.slice(startIdx, startIdx + rowsPerPage);
  }, [filteredAlerts, page, rowsPerPage]);

  const handleRequestSort = (property: OrderBy) => {
    const isAsc = orderBy === property && order === 'asc';
    setOrder(isAsc ? 'desc' : 'asc');
    setOrderBy(property);
  };

  const handleStatusFilterToggle = (status: string) => {
    setSelectedStatuses((prev) =>
      prev.includes(status) ? prev.filter((s) => s !== status) : [...prev, status]
    );
    setPage(0);
  };

  const handleSeverityToggle = (severity: string) => {
    setSelectedSeverities((prev) =>
      prev.includes(severity) ? prev.filter((s) => s !== severity) : [...prev, severity]
    );
    setPage(0);
  };

  const handleSelectAllClick = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.checked) {
      const newSelecteds = paginatedAlerts.map((n) => n.id);
      setSelectedAlertIds(newSelecteds);
      return;
    }
    setSelectedAlertIds([]);
  };

  const handleAlertCheckboxClick = (id: string) => {
    setSelectedAlertIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Bulk Quick Action: Acknowledge selected
  const handleBulkAcknowledge = async () => {
    const failures: string[] = [];
    const promises = selectedAlertIds.map(async (id) => {
      const alert = alerts.find((a) => a.id === id);
      if (alert && alert.status === 'new') {
        try {
          await acknowledgeAlert(id).unwrap();
        } catch {
          failures.push(id);
        }
      }
    });
    await Promise.all(promises);
    setSelectedAlertIds([]);
    if (failures.length > 0) {
      setMutationError(`Failed to acknowledge ${failures.length} alert(s). Refresh and try again.`);
    }
  };

  const handleAcknowledge = async (id: string) => {
    try {
      await acknowledgeAlert(id).unwrap();
    } catch (err: unknown) {
      const apiErr = err as { data?: { error?: string } };
      setMutationError(apiErr?.data?.error || 'Failed to acknowledge alert. Check status and try again.');
    }
  };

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

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {/* Page Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Box>
          <Typography variant="h4" gutterBottom sx={{ fontWeight: 800 }}>
            Alert Triage Queue
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Monitor real-time device signals, parse warnings, and assign operators to breaches.
          </Typography>
        </Box>
      </Box>

      {/* 1. Status Summary Cards */}
      <Grid container spacing={2}>
        {[
          { key: 'new', label: 'New Alerts', count: counts.new, color: 'error.main', bg: 'error.light' },
          { key: 'acknowledged', label: 'Acknowledged', count: counts.acknowledged, color: 'warning.main', bg: 'warning.light' },
          { key: 'resolved', label: 'Resolved Issues', count: counts.resolved, color: 'success.main', bg: 'success.light' },
          { key: 'dismissed', label: 'Dismissed', count: counts.dismissed, color: 'text.secondary', bg: 'action.disabledBackground' },
        ].map((card) => {
          const isSelected = selectedStatuses.includes(card.key);
          return (
            <Grid size={{ xs: 12, sm: 6, md: 3 }} key={card.key}>
              <Card 
                onClick={() => handleStatusFilterToggle(card.key)}
                sx={{ 
                  cursor: 'pointer',
                  border: '2px solid',
                  borderColor: isSelected ? card.color : 'transparent',
                  bgcolor: isSelected ? 'action.selected' : 'background.paper',
                  transition: 'all 0.2s',
                  '&:hover': {
                    transform: 'translateY(-2px)',
                    boxShadow: 3
                  }
                }}
              >
                <CardContent sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: '20px !important' }}>
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ fontWeight: 600 }}>
                      {card.label}
                    </Typography>
                    <Typography variant="h3" sx={{ fontWeight: 800, mt: 1, color: card.color }}>
                      {isLoading ? <Skeleton width={40} /> : card.count}
                    </Typography>
                  </Box>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: card.bg, display: 'flex', opacity: 0.8 }}>
                    <NotificationsActive sx={{ color: card.color }} />
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          );
        })}
      </Grid>

      {/* 2. Filter Bar */}
      <Card sx={{ p: 3 }}>
        <Grid container spacing={3} sx={{ alignItems: 'center' }}>
          {/* Search Query */}
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField
              fullWidth
              size="small"
              placeholder="Search by device, type, or location..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(0); }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search color="action" />
                    </InputAdornment>
                  ),
                }
              }}
            />
          </Grid>

          {/* Device Dropdown */}
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <FormControl fullWidth size="small">
              <InputLabel id="device-select-label">Asset / Device</InputLabel>
              <Select
                labelId="device-select-label"
                id="device-select"
                value={selectedDeviceId}
                label="Asset / Device"
                onChange={(e) => { setSelectedDeviceId(e.target.value); setPage(0); }}
              >
                <MenuItem value="all">All Assets</MenuItem>
                {devices.map((dev) => (
                  <MenuItem key={dev.device_id} value={dev.device_id}>
                    {dev.device_id} - {dev.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          {/* Severity Multi-select Chips */}
          <Grid size={{ xs: 12, sm: 6, md: 5 }}>
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
              <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                Severity:
              </Typography>
              {['critical', 'warning', 'info'].map((sev) => {
                const isSelected = selectedSeverities.includes(sev);
                return (
                  <Chip
                    key={sev}
                    label={sev.toUpperCase()}
                    color={getSeverityColor(sev)}
                    variant={isSelected ? 'filled' : 'outlined'}
                    onClick={() => handleSeverityToggle(sev)}
                    sx={{ fontWeight: 700 }}
                  />
                );
              })}
              {(selectedStatuses.length > 0 || selectedSeverities.length > 0 || selectedDeviceId !== 'all' || searchQuery !== '') && (
                <Button 
                  size="small" 
                  onClick={() => {
                    setSelectedStatuses([]);
                    setSelectedSeverities([]);
                    setSelectedDeviceId('all');
                    setSearchQuery('');
                    setPage(0);
                  }}
                  sx={{ ml: 'auto' }}
                >
                  Clear Filters
                </Button>
              )}
            </Stack>
          </Grid>
        </Grid>
      </Card>

      {/* 3. Bulk Actions Toolbar */}
      {selectedAlertIds.length > 0 && (
        <Paper sx={{ p: 2, bgcolor: 'primary.light', color: 'primary.contrastText', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderRadius: 2 }}>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
            <CheckCircle />
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              {selectedAlertIds.length} Alerts Selected
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1}>
            <Button
              variant="contained"
              color="inherit"
              size="small"
              onClick={handleBulkAcknowledge}
              startIcon={<Done />}
              sx={{ color: 'primary.light', bgcolor: 'primary.contrastText', '&:hover': { bgcolor: 'primary.contrastText', opacity: 0.9 } }}
            >
              Acknowledge Selected
            </Button>
            <Button
              variant="outlined"
              color="inherit"
              size="small"
              onClick={() => setSelectedAlertIds([])}
            >
              Cancel
            </Button>
          </Stack>
        </Paper>
      )}

      {/* 4. Table Queue */}
      <TableContainer component={Paper}>
        {error ? (
          <Box sx={{ p: 4, textAlign: 'center' }}>
            <MuiAlert severity="error">Failed to fetch alert logs from backend. Verify database is active.</MuiAlert>
          </Box>
        ) : isLoading ? (
          <Box sx={{ p: 0 }}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox"><Checkbox disabled /></TableCell>
                  <TableCell>Severity</TableCell>
                  <TableCell>Alert Trigger</TableCell>
                  <TableCell>Source Asset</TableCell>
                  <TableCell>Triggered</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Operator</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {[...Array(5)].map((_, index) => (
                  <TableRow key={index}>
                    <TableCell padding="checkbox"><Checkbox disabled /></TableCell>
                    <TableCell><Skeleton width={80} height={30} /></TableCell>
                    <TableCell><Skeleton width={200} /></TableCell>
                    <TableCell><Skeleton width={150} /></TableCell>
                    <TableCell><Skeleton width={80} /></TableCell>
                    <TableCell><Skeleton width={90} height={30} /></TableCell>
                    <TableCell><Skeleton width={100} /></TableCell>
                    <TableCell align="right"><Skeleton width={80} height={30} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        ) : filteredAlerts.length === 0 ? (
          <Box sx={{ py: 8, px: 2, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
            <NotificationsActive sx={{ fontSize: 60, color: 'text.secondary', opacity: 0.5 }} />
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              Queue is completely clear!
            </Typography>
            <Typography variant="body2" color="text.secondary">
              No active alerts matching your criteria. Outstanding equipment is running normally.
            </Typography>
          </Box>
        ) : (
          <Box sx={{ overflowX: 'auto' }}>
            <Table sx={{ minWidth: 800 }}>
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox">
                    <Checkbox
                      color="primary"
                      indeterminate={selectedAlertIds.length > 0 && selectedAlertIds.length < paginatedAlerts.length}
                      checked={paginatedAlerts.length > 0 && selectedAlertIds.length === paginatedAlerts.length}
                      onChange={handleSelectAllClick}
                    />
                  </TableCell>
                  <TableCell>
                    <TableSortLabel
                      active={orderBy === 'severity'}
                      direction={orderBy === 'severity' ? order : 'asc'}
                      onClick={() => handleRequestSort('severity')}
                    >
                      Severity
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>Alert Trigger</TableCell>
                  <TableCell>Source Asset</TableCell>
                  <TableCell>
                    <TableSortLabel
                      active={orderBy === 'timestamp'}
                      direction={orderBy === 'timestamp' ? order : 'asc'}
                      onClick={() => handleRequestSort('timestamp')}
                    >
                      Triggered
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>
                    <TableSortLabel
                      active={orderBy === 'status'}
                      direction={orderBy === 'status' ? order : 'asc'}
                      onClick={() => handleRequestSort('status')}
                    >
                      Status
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>Operator</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {paginatedAlerts.map((row) => {
                  const isItemSelected = selectedAlertIds.includes(row.id);
                  return (
                    <TableRow
                      key={row.id}
                      hover
                      selected={isItemSelected}
                      sx={{ '&:last-child td, &:last-child th': { border: 0 } }}
                    >
                      <TableCell padding="checkbox">
                        <Checkbox
                          color="primary"
                          checked={isItemSelected}
                          onChange={() => handleAlertCheckboxClick(row.id)}
                        />
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={row.severity.toUpperCase()}
                          size="small"
                          color={getSeverityColor(row.severity)}
                          sx={{ fontWeight: 800 }}
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                          {row.alert_type.replace(/_/g, ' ')}
                        </Typography>
                        {row.reading_value !== null && row.threshold !== null && (
                          <Typography variant="caption" color="text.secondary">
                            Value: {row.reading_value} / Threshold: {row.threshold}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {row.device.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                          {row.device.location.split(',')[0]}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                          {getRelativeTime(row.timestamp)}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={row.status.toUpperCase()}
                          size="small"
                          color={getStatusColor(row.status)}
                          sx={{ fontWeight: 700 }}
                        />
                      </TableCell>
                      <TableCell>
                        {row.assignee ? (
                          <Tooltip title={`${row.assignee.name} - ${row.assignee.role}`}>
                            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                              <Avatar sx={{ width: 24, height: 24, fontSize: '0.75rem', bgcolor: 'secondary.main' }}>
                                {row.assignee.name.split(' ').map((n: string) => n[0]).join('')}
                              </Avatar>
                              <Typography variant="body2" sx={{ display: { xs: 'none', lg: 'inline' } }}>
                                {row.assignee.name.split(' ')[0]}
                              </Typography>
                            </Stack>
                          </Tooltip>
                        ) : (
                          <Typography variant="caption" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                            Unassigned
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                          {row.status === 'new' && (
                            <Tooltip title="Acknowledge Alert">
                              <IconButton 
                                size="small" 
                                color="warning"
                                onClick={() => handleAcknowledge(row.id)}
                              >
                                <Done fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {row.status === 'acknowledged' && (
                            <Tooltip title="Resolve Alert">
                              <IconButton 
                                size="small" 
                                color="success"
                                onClick={() => setResolveAlertId(row.id)}
                              >
                                <CheckCircle fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {(row.status === 'new' || row.status === 'acknowledged') && (
                            <Tooltip title="Assign User">
                              <IconButton 
                                size="small" 
                                color="secondary"
                                onClick={() => setAssignAlertId(row.id)}
                              >
                                <AssignmentInd fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          <Tooltip title="View Alert Details">
                            <IconButton 
                              size="small" 
                              onClick={() => router.push(`/alerts/${row.id}`)}
                            >
                              <ArrowForward fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Box>
        )}
        <TablePagination
          rowsPerPageOptions={[5, 10, 25]}
          component="div"
          count={filteredAlerts.length}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={(_, newPage) => setPage(newPage)}
          onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
        />
      </TableContainer>

      {/* 5. Modals / Dialogs */}
      {assignAlertId && (
        <AssignDialog
          open={Boolean(assignAlertId)}
          onClose={() => setAssignAlertId(null)}
          alertId={assignAlertId}
          currentAssigneeId={alerts.find(a => a.id === assignAlertId)?.assigned_to}
        />
      )}

      {resolveAlertId && (
        <ResolveDialog
          open={Boolean(resolveAlertId)}
          onClose={() => setResolveAlertId(null)}
          alertId={resolveAlertId}
        />
      )}

      <Snackbar
        open={Boolean(mutationError)}
        autoHideDuration={6000}
        onClose={() => setMutationError(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <MuiAlert onClose={() => setMutationError(null)} severity="error" variant="filled" sx={{ width: '100%' }}>
          {mutationError}
        </MuiAlert>
      </Snackbar>
    </Box>
  );
}
