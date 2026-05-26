"use client";

import React, { useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button,
  List, ListItem, ListItemButton, ListItemAvatar, ListItemText, Avatar,
  TextField, InputAdornment, Box, CircularProgress, Alert
} from '@mui/material';
import { Search, Person, Check } from '@mui/icons-material';
import { useGetUsersQuery, useAssignAlertMutation } from '../features/alerts/api/alertsApi';

interface ApiError {
  data?: { error?: string };
}

interface AssignDialogProps {
  open: boolean;
  onClose: () => void;
  alertId: string;
  currentAssigneeId?: string | null;
}

export default function AssignDialog({ open, onClose, alertId, currentAssigneeId }: AssignDialogProps) {
  const { data: users, isLoading, error } = useGetUsersQuery();
  const [assignAlert, { isLoading: isAssigning, error: assignError }] = useAssignAlertMutation();
  
  const [searchTerm, setSearchTerm] = useState('');
  const [note, setNote] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(currentAssigneeId || null);

  const filteredUsers = users?.filter(user => 
    user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.role.toLowerCase().includes(searchTerm.toLowerCase())
  ) || [];

  const handleAssign = async () => {
    if (!selectedUserId) return;
    try {
      await assignAlert({ id: alertId, assignee_id: selectedUserId, note }).unwrap();
      setNote('');
      onClose();
    } catch (err) {
      console.error('Failed to assign alert:', err);
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase();
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle sx={{ fontWeight: 700 }}>Assign Operator</DialogTitle>
      
      <DialogContent dividers sx={{ p: 2 }}>
        {assignError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {(assignError as ApiError).data?.error || 'Failed to assign operator'}
          </Alert>
        )}

        {isLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress size={30} />
          </Box>
        ) : error ? (
          <Alert severity="error">Failed to load team members.</Alert>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {/* Search Input */}
            <TextField
              placeholder="Search team members..."
              size="small"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search fontSize="small" />
                    </InputAdornment>
                  ),
                }
              }}
              fullWidth
            />

            {/* Users List */}
            <List sx={{ maxHeight: 200, overflow: 'auto', border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 0 }}>
              {filteredUsers.length === 0 ? (
                <ListItem>
                  <ListItemText primary="No operators found" slotProps={{ primary: { align: 'center', color: 'text.secondary' } }} />
                </ListItem>
              ) : (
                filteredUsers.map((user) => (
                  <ListItem
                    key={user.id}
                    disablePadding
                    secondaryAction={
                      selectedUserId === user.id ? (
                        <Check color="primary" sx={{ mr: 2 }} />
                      ) : null
                    }
                  >
                    <ListItemButton
                      onClick={() => setSelectedUserId(user.id)}
                      selected={selectedUserId === user.id}
                      sx={{ pr: 8 }}
                    >
                      <ListItemAvatar>
                        <Avatar sx={{ bgcolor: selectedUserId === user.id ? 'primary.main' : 'secondary.main', color: selectedUserId === user.id ? 'primary.contrastText' : 'secondary.contrastText' }}>
                          {getInitials(user.name)}
                        </Avatar>
                      </ListItemAvatar>
                      <ListItemText
                        primary={user.name}
                        secondary={user.role}
                        slotProps={{ primary: { sx: { fontWeight: 600 } } }}
                      />
                    </ListItemButton>
                  </ListItem>
                ))
              )}
            </List>

            {/* Note Field */}
            <TextField
              label="Reason / Assignment Note"
              placeholder="e.g. Check temperature settings immediately"
              multiline
              rows={2}
              size="small"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              fullWidth
            />
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose} color="inherit">Cancel</Button>
        <Button
          onClick={handleAssign}
          variant="contained"
          color="primary"
          disabled={!selectedUserId || isAssigning}
          startIcon={isAssigning ? <CircularProgress size={16} color="inherit" /> : null}
        >
          Assign
        </Button>
      </DialogActions>
    </Dialog>
  );
}
