"use client";

import React from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { 
  AppBar, Toolbar, Typography, Button, IconButton, Box, Container, 
  Select, MenuItem, FormControl, Chip, Stack
} from '@mui/material';
import { LightMode, DarkMode, Assessment, ListAlt, Router } from '@mui/icons-material';
import { useRouter, usePathname } from 'next/navigation';
import { RootState } from '../lib/store/store';
import { toggleThemeMode, setCurrentUserToken, SEED_USERS, selectCurrentUser } from '../lib/store/uiSlice';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const dispatch = useDispatch();
  
  const themeMode = useSelector((state: RootState) => state.ui.themeMode);
  const currentUserToken = useSelector((state: RootState) => state.ui.currentUserToken);
  
  const activeUser = React.useMemo(() => selectCurrentUser(currentUserToken), [currentUserToken]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <AppBar position="sticky" color="default" elevation={1} sx={{ borderBottom: (theme) => `1px solid ${theme.palette.divider}` }}>
        <Container maxWidth="xl">
          <Toolbar disableGutters sx={{ justifyContent: 'space-between', flexWrap: 'wrap', py: { xs: 1, md: 0 } }}>
            {/* Logo / Brand */}
            <Box sx={{ display: 'flex', alignItems: 'center', cursor: 'pointer', mr: 4 }} onClick={() => router.push('/alerts')}>
              <Typography 
                variant="h5" 
                noWrap 
                sx={{ 
                  fontWeight: 800, 
                  letterSpacing: '.1rem', 
                  color: 'primary.main',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1
                }}
              >
                ⚡ KNAQ
              </Typography>
              <Typography variant="body2" sx={{ ml: 1, fontWeight: 500, color: 'text.secondary', display: { xs: 'none', sm: 'inline-block' } }}>
                IoT Triage
              </Typography>
            </Box>

            {/* Navigation Links */}
            <Stack direction="row" spacing={1} sx={{ flexGrow: 1, display: { xs: 'none', md: 'flex' } }}>
              <Button 
                startIcon={<ListAlt />} 
                onClick={() => router.push('/alerts')}
                color={pathname.startsWith('/alerts') ? 'primary' : 'inherit'}
                sx={{ fontWeight: pathname.startsWith('/alerts') ? 700 : 500 }}
              >
                Alert Queue
              </Button>
              <Button 
                startIcon={<Assessment />} 
                onClick={() => router.push('/analytics')}
                color={pathname.startsWith('/analytics') ? 'primary' : 'inherit'}
                sx={{ fontWeight: pathname.startsWith('/analytics') ? 700 : 500 }}
              >
                Analytics
              </Button>
            </Stack>

            {/* Controls Right */}
            <Stack direction="row" spacing={2} sx={{ alignItems: 'center', ml: 'auto', mt: { xs: 1, sm: 0 }, width: { xs: '100%', sm: 'auto' }, justifyContent: 'flex-end' }}>
              
              {/* Tenant / User Selector */}
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <FormControl size="small" variant="outlined" sx={{ minWidth: 160 }}>
                  <Select
                    value={currentUserToken}
                    onChange={(e) => dispatch(setCurrentUserToken(e.target.value))}
                    sx={{ borderRadius: 2, fontSize: '0.875rem' }}
                  >
                    {SEED_USERS.map((user) => (
                      <MenuItem key={user.token} value={user.token}>
                        {user.name} ({user.role})
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                
                <Chip 
                  label={activeUser.company} 
                  color="secondary" 
                  size="small" 
                  variant="outlined" 
                  sx={{ display: { xs: 'none', lg: 'inline-flex' }, fontWeight: 600 }}
                />
              </Box>

              {/* Theme Toggle */}
              <IconButton onClick={() => dispatch(toggleThemeMode())} color="inherit">
                {themeMode === 'light' ? <DarkMode /> : <LightMode />}
              </IconButton>
            </Stack>
          </Toolbar>
        </Container>
      </AppBar>

      {/* Main Content */}
      <Box component="main" sx={{ flexGrow: 1, py: 4, px: { xs: 2, md: 3 } }}>
        <Container maxWidth="xl">
          {/* Responsive Nav for mobile/tablet */}
          <Stack direction="row" spacing={2} sx={{ display: { xs: 'flex', md: 'none' }, mb: 3, justifyContent: 'center' }}>
            <Button 
              fullWidth
              variant={pathname.startsWith('/alerts') ? 'contained' : 'outlined'}
              startIcon={<ListAlt />} 
              onClick={() => router.push('/alerts')}
            >
              Queue
            </Button>
            <Button 
              fullWidth
              variant={pathname.startsWith('/analytics') ? 'contained' : 'outlined'}
              startIcon={<Assessment />} 
              onClick={() => router.push('/analytics')}
            >
              Analytics
            </Button>
          </Stack>
          {children}
        </Container>
      </Box>

      {/* Footer */}
      <Box component="footer" sx={{ py: 3, borderTop: (theme) => `1px solid ${theme.palette.divider}`, mt: 'auto', textAlign: 'center' }}>
        <Typography variant="body2" color="text.secondary">
          &copy; {new Date().getFullYear()} Knaq Equipment Monitoring Inc. All rights reserved.
        </Typography>
      </Box>
    </Box>
  );
}
