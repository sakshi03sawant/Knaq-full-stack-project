"use client";

import React, { useMemo } from 'react';
import {
  Box, Typography, Grid, Card, CardContent, CircularProgress, Alert, Paper, Skeleton
} from '@mui/material';
import {
  Assessment, Speed, NotificationsNone, DoneAll, CancelOutlined
} from '@mui/icons-material';
import dynamic from 'next/dynamic';
import { useGetAlertStatsQuery } from '../../features/alerts/api/alertsApi';

// Dynamically import ECharts to avoid SSR crashes
const ReactECharts = dynamic(() => import('echarts-for-react'), {
  ssr: false,
  loading: () => (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 250 }}>
      <CircularProgress size={30} />
    </Box>
  ),
});

export default function AnalyticsPage() {
  const { data: stats, isLoading, error } = useGetAlertStatsQuery();

  // 1. Donut Chart - Alerts by Status
  const statusDonutOption = useMemo(() => {
    if (!stats) return {};
    const { byStatus } = stats;
    return {
      tooltip: { trigger: 'item' },
      legend: { bottom: '0%', left: 'center', textStyle: { color: '#94a3b8' } },
      series: [
        {
          name: 'Alerts Status',
          type: 'pie',
          radius: ['40%', '70%'],
          avoidLabelOverlap: false,
          itemStyle: { borderRadius: 8, borderColor: '#1e293b', borderWidth: 2 },
          label: { show: false, position: 'center' },
          emphasis: {
            label: { show: true, fontSize: 16, fontWeight: 'bold', formatter: '{b}\n{c}' }
          },
          labelLine: { show: false },
          data: [
            { value: byStatus.new, name: 'New', itemStyle: { color: '#F44336' } },
            { value: byStatus.acknowledged, name: 'Acknowledged', itemStyle: { color: '#FFA726' } },
            { value: byStatus.resolved, name: 'Resolved', itemStyle: { color: '#66BB6A' } },
            { value: byStatus.dismissed, name: 'Dismissed', itemStyle: { color: '#94a3b8' } },
          ]
        }
      ]
    };
  }, [stats]);

  // 2. Bar Chart - Severity counts vs SLA Target (dummy SLA lines)
  const severityBarOption = useMemo(() => {
    if (!stats) return {};
    const { bySeverity } = stats;
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { top: '15%', left: '5%', right: '5%', bottom: '15%', containLabel: true },
      xAxis: {
        type: 'category',
        data: ['Critical', 'Warning', 'Info'],
        axisLine: { lineStyle: { color: '#94a3b8' } }
      },
      yAxis: {
        type: 'value',
        axisLine: { lineStyle: { color: '#94a3b8' } },
        splitLine: { lineStyle: { color: '#334155', type: 'dashed' } }
      },
      series: [
        {
          name: 'Count',
          type: 'bar',
          barWidth: '40%',
          data: [
            { value: bySeverity.critical, itemStyle: { color: '#F44336' } },
            { value: bySeverity.warning, itemStyle: { color: '#FFA726' } },
            { value: bySeverity.info, itemStyle: { color: '#29B6F6' } }
          ]
        }
      ]
    };
  }, [stats]);

  // 3. Line Chart - Alert Volume Trend over 7 days
  const trendLineOption = useMemo(() => {
    if (!stats) return {};
    const { trend } = stats;
    
    const days = trend.map(t => t.day);
    const criticalData = trend.map(t => t.critical);
    const warningData = trend.map(t => t.warning);
    const infoData = trend.map(t => t.info);

    return {
      tooltip: { trigger: 'axis' },
      legend: { top: '0%', left: 'center', textStyle: { color: '#94a3b8' } },
      grid: { top: '15%', left: '5%', right: '5%', bottom: '10%', containLabel: true },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: days,
        axisLine: { lineStyle: { color: '#94a3b8' } }
      },
      yAxis: {
        type: 'value',
        axisLine: { lineStyle: { color: '#94a3b8' } },
        splitLine: { lineStyle: { color: '#334155', type: 'dashed' } }
      },
      series: [
        {
          name: 'Critical',
          type: 'line',
          smooth: true,
          data: criticalData,
          lineStyle: { color: '#F44336', width: 3 },
          itemStyle: { color: '#F44336' },
          areaStyle: { color: 'rgba(244, 67, 54, 0.15)' }
        },
        {
          name: 'Warning',
          type: 'line',
          smooth: true,
          data: warningData,
          lineStyle: { color: '#FFA726', width: 3 },
          itemStyle: { color: '#FFA726' },
          areaStyle: { color: 'rgba(255, 167, 38, 0.15)' }
        },
        {
          name: 'Info',
          type: 'line',
          smooth: true,
          data: infoData,
          lineStyle: { color: '#29B6F6', width: 3 },
          itemStyle: { color: '#29B6F6' },
          areaStyle: { color: 'rgba(41, 182, 246, 0.15)' }
        }
      ]
    };
  }, [stats]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {/* Page Header */}
      <Box>
        <Typography variant="h4" gutterBottom sx={{ fontWeight: 800 }}>
          Resolution Analytics
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Track Mean Time To Resolution (MTTR), service level agreement status, and alert volume historical trend.
        </Typography>
      </Box>

      {error ? (
        <Alert severity="error">Failed to fetch resolution stats. Verify DB is connected.</Alert>
      ) : (
        <>
          {/* Summary Cards */}
          <Grid container spacing={3}>
            {/* Total Alerts */}
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <Card>
                <CardContent sx={{ py: '24px !important' }}>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ fontWeight: 600 }}>
                    TOTAL ALERTS INGESTED
                  </Typography>
                  <Typography variant="h3" sx={{ fontWeight: 800, mt: 1, color: 'text.primary' }}>
                    {isLoading ? <Skeleton width={65} /> : stats?.total}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1 }}>
                    <NotificationsNone fontSize="small" color="action" />
                    <Typography variant="caption" color="text.secondary">
                      Cumulative raw signals
                    </Typography>
                  </Box>
                </CardContent>
              </Card>
            </Grid>

            {/* MTTR */}
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <Card>
                <CardContent sx={{ py: '24px !important' }}>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ fontWeight: 600 }}>
                    MTTR (MEAN TIME TO RESOLVE)
                  </Typography>
                  <Typography variant="h3" sx={{ fontWeight: 800, mt: 1, color: 'primary.main' }}>
                    {isLoading ? <Skeleton width={65} /> : `${stats?.mttrMinutes} min`}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1 }}>
                    <Speed fontSize="small" color="primary" />
                    <Typography variant="caption" color="text.secondary">
                      Average resolution lifecycle
                    </Typography>
                  </Box>
                </CardContent>
              </Card>
            </Grid>

            {/* Resolved Count */}
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <Card>
                <CardContent sx={{ py: '24px !important' }}>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ fontWeight: 600 }}>
                    RESOLVED ISSUES
                  </Typography>
                  <Typography variant="h3" sx={{ fontWeight: 800, mt: 1, color: 'success.main' }}>
                    {isLoading ? <Skeleton width={65} /> : stats?.byStatus.resolved}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1 }}>
                    <DoneAll fontSize="small" color="success" />
                    <Typography variant="caption" color="text.secondary">
                      Successfully fixed by operators
                    </Typography>
                  </Box>
                </CardContent>
              </Card>
            </Grid>

            {/* Dismissal Rate */}
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <Card>
                <CardContent sx={{ py: '24px !important' }}>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ fontWeight: 600 }}>
                    DISMISSAL RATE
                  </Typography>
                  <Typography variant="h3" sx={{ fontWeight: 800, mt: 1, color: 'text.secondary' }}>
                    {isLoading ? <Skeleton width={65} /> : `${stats?.dismissalRate}%`}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1 }}>
                    <CancelOutlined fontSize="small" color="action" />
                    <Typography variant="caption" color="text.secondary">
                      False alarms or duplicate triggers
                    </Typography>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {/* Charts Grid */}
          <Grid container spacing={3}>
            {/* Alerts by Status Donut */}
            <Grid size={{ xs: 12, md: 4 }}>
              <Paper sx={{ p: 3, height: '100%', minHeight: 320 }}>
                <Typography variant="h6" gutterBottom sx={{ fontWeight: 700 }}>
                  Alerts by Status
                </Typography>
                {isLoading ? (
                  <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 250 }}>
                    <CircularProgress size={30} />
                  </Box>
                ) : (
                  <Box sx={{ height: 250 }}>
                    <ReactECharts option={statusDonutOption} style={{ height: '100%', width: '100%' }} />
                  </Box>
                )}
              </Paper>
            </Grid>

            {/* Severity Distribution Bar */}
            <Grid size={{ xs: 12, md: 4 }}>
              <Paper sx={{ p: 3, height: '100%', minHeight: 320 }}>
                <Typography variant="h6" gutterBottom sx={{ fontWeight: 700 }}>
                  Alerts by Severity
                </Typography>
                {isLoading ? (
                  <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 250 }}>
                    <CircularProgress size={30} />
                  </Box>
                ) : (
                  <Box sx={{ height: 250 }}>
                    <ReactECharts option={severityBarOption} style={{ height: '100%', width: '100%' }} />
                  </Box>
                )}
              </Paper>
            </Grid>

            {/* Trend line Chart */}
            <Grid size={{ xs: 12, md: 4 }}>
              <Paper sx={{ p: 3, height: '100%', minHeight: 320 }}>
                <Typography variant="h6" gutterBottom sx={{ fontWeight: 700 }}>
                  Alert Ingestion Trend (7 Days)
                </Typography>
                {isLoading ? (
                  <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 250 }}>
                    <CircularProgress size={30} />
                  </Box>
                ) : (
                  <Box sx={{ height: 250 }}>
                    <ReactECharts option={trendLineOption} style={{ height: '100%', width: '100%' }} />
                  </Box>
                )}
              </Paper>
            </Grid>
          </Grid>
        </>
      )}
    </Box>
  );
}
