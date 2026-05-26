"use client";

import React from 'react';
import { Provider, useSelector } from 'react-redux';
import { ThemeProvider, CssBaseline } from '@mui/material';
import store, { RootState } from '../lib/store/store';
import { getTheme } from '../lib/theme/theme';

function ThemeWrapper({ children }: { children: React.ReactNode }) {
  const themeMode = useSelector((state: RootState) => state.ui.themeMode);
  
  // Re-create the theme whenever the themeMode changes
  const theme = React.useMemo(() => getTheme(themeMode), [themeMode]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Provider store={store}>
      <ThemeWrapper>
        {children}
      </ThemeWrapper>
    </Provider>
  );
}
