import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export interface SeedUser {
  id: string;
  name: string;
  role: string;
  company: string;
  token: string;
}

export const SEED_USERS: SeedUser[] = [
  { id: 'USR-001', name: 'Alice Vance', role: 'Manager', company: 'Brookfield Properties', token: 'token-alice' },
  { id: 'USR-002', name: 'Bob Miller', role: 'Technician', company: 'Brookfield Properties', token: 'token-bob' },
  { id: 'USR-003', name: 'Charlie Smith', role: 'Technician', company: 'Brookfield Properties', token: 'token-charlie' },
  { id: 'USR-004', name: 'David Jones', role: 'Manager', company: 'Hines', token: 'token-david' },
  { id: 'USR-005', name: 'Eva Green', role: 'Technician', company: 'Hines', token: 'token-eva' },
  { id: 'USR-006', name: 'Frank Suzuki', role: 'Manager', company: 'Mitsui Fudosan', token: 'token-frank' },
];

interface UIState {
  themeMode: 'light' | 'dark';
  currentUserToken: string;
}

const initialState: UIState = {
  themeMode: 'dark',
  currentUserToken: 'token-alice', // defaults to Alice Vance
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    toggleThemeMode(state) {
      state.themeMode = state.themeMode === 'light' ? 'dark' : 'light';
    },
    setCurrentUserToken(state, action: PayloadAction<string>) {
      state.currentUserToken = action.payload;
    },
  },
});

export const { toggleThemeMode, setCurrentUserToken } = uiSlice.actions;
export default uiSlice.reducer;
export const selectCurrentUser = (token: string) => 
  SEED_USERS.find((u) => u.token === token) || SEED_USERS[0];
