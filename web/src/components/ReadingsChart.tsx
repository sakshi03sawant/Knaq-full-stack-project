"use client";

import React, { useMemo } from 'react';
import { Box, Typography, Paper, CircularProgress, Alert } from '@mui/material';
import { DateTime } from 'luxon';
import dynamic from 'next/dynamic';
import { useGetDeviceReadingsQuery, Device } from '../features/alerts/api/alertsApi';

// Dynamically import ECharts to prevent server-side rendering errors (window is not defined)
const ReactECharts = dynamic(() => import('echarts-for-react'), {
  ssr: false,
  loading: () => (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 300 }}>
      <CircularProgress size={30} />
    </Box>
  ),
});

interface ReadingsChartProps {
  device: Device;
  alertTimestamp: number;
  readingName?: string | null;
}

export default function ReadingsChart({ device, alertTimestamp, readingName }: ReadingsChartProps) {
  // Define time range window: 12 hours before and 12 hours after the alert
  const { startStr, endStr } = useMemo(() => {
    const alertTime = DateTime.fromMillis(alertTimestamp).setZone(device.timezone);
    const start = alertTime.minus({ hours: 12 }).toISO({ includeOffset: false });
    const end = alertTime.plus({ hours: 12 }).toISO({ includeOffset: false });
    return { startStr: start!, endStr: end! };
  }, [alertTimestamp, device.timezone]);

  // Query readings from backend
  const { data: readings = [], isLoading, error } = useGetDeviceReadingsQuery({
    id: device.device_id,
    start: startStr,
    end: endStr,
  });

  // Filter readings to only match the reading type associated with the alert
  const targetReadings = useMemo(() => {
    if (!readingName) return readings;
    return readings.filter(r => r.input_name === readingName);
  }, [readings, readingName]);

  const chartOption = useMemo(() => {
    if (targetReadings.length === 0) return {};

    const xAxisData = targetReadings.map(r => 
      DateTime.fromMillis(r.timestamp).setZone(device.timezone).toFormat('HH:mm')
    );
    const yAxisData = targetReadings.map(r => r.input_value);
    
    // Find corresponding threshold limit
    let thresholdValue: number | null = null;
    if (readingName) {
      const thresholds = device.alert_thresholds || {};
      thresholdValue = thresholds[`${readingName}_high`] ?? thresholds[`${readingName}_low`] ?? null;
    }

    return {
      tooltip: {
        trigger: 'axis',
        formatter: (params: any) => {
          const p = params[0];
          const rd = targetReadings[p.dataIndex];
          const time = DateTime.fromMillis(rd.timestamp).setZone(device.timezone).toFormat('yyyy-MM-dd HH:mm:ss');
          return `<b>Time:</b> ${time}<br/><b>Value:</b> ${rd.input_value} (threshold: ${thresholdValue ?? 'N/A'})`;
        }
      },
      grid: {
        top: '15%',
        left: '5%',
        right: '5%',
        bottom: '10%',
        containLabel: true
      },
      xAxis: {
        type: 'category',
        data: xAxisData,
        axisLine: { lineStyle: { color: '#94a3b8' } },
      },
      yAxis: {
        type: 'value',
        axisLine: { lineStyle: { color: '#94a3b8' } },
        splitLine: { lineStyle: { color: '#334155', type: 'dashed' } },
      },
      series: [
        {
          data: yAxisData,
          type: 'line',
          smooth: true,
          showSymbol: true,
          symbolSize: 6,
          lineStyle: { color: '#EFC01A', width: 3 }, // primary gold
          itemStyle: { color: '#EFC01A' },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(239, 192, 26, 0.3)' },
                { offset: 1, color: 'rgba(239, 192, 26, 0.0)' }
              ]
            }
          },
          markLine: thresholdValue !== null ? {
            symbol: ['none', 'none'],
            data: [
              {
                yAxis: thresholdValue,
                lineStyle: { color: '#F44336', type: 'solid', width: 2 },
                label: { 
                  formatter: `Threshold Limit: ${thresholdValue}`, 
                  position: 'middle',
                  color: '#F44336',
                  fontWeight: 'bold'
                }
              }
            ]
          } : undefined
        }
      ]
    };
  }, [targetReadings, device, readingName]);

  return (
    <Paper sx={{ p: 3, height: '100%' }}>
      <Typography variant="h6" gutterBottom sx={{ fontWeight: 700 }}>
        Signal Trend ({readingName || 'Sensors'})
      </Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
        Telemetry window displaying 12 hours before and after the triggered breach in device local timezone ({device.timezone}).
      </Typography>

      {isLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 300 }}>
          <CircularProgress size={30} />
        </Box>
      ) : error ? (
        <Alert severity="error">Failed to query historical data for this asset.</Alert>
      ) : targetReadings.length === 0 ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 300 }}>
          <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
            No sensor telemetry found in this time range.
          </Typography>
        </Box>
      ) : (
        <Box sx={{ height: 300 }}>
          <ReactECharts option={chartOption} style={{ height: '100%', width: '100%' }} lazyUpdate={true} />
        </Box>
      )}
    </Paper>
  );
}
