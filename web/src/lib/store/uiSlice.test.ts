import uiReducer, { toggleThemeMode, setCurrentUserToken, selectCurrentUser } from './uiSlice';

describe('Redux UI State Slice Tests', () => {
  it('should return the initial state by default', () => {
    const state = uiReducer(undefined, { type: 'unknown' });
    expect(state).toEqual({
      themeMode: 'dark',
      currentUserToken: 'token-alice',
    });
  });

  it('should toggle theme mode between light and dark', () => {
    // 1. Starting with default (dark) -> should toggle to light
    const state1 = uiReducer(undefined, toggleThemeMode());
    expect(state1.themeMode).toBe('light');

    // 2. Starting with light -> should toggle back to dark
    const state2 = uiReducer({ themeMode: 'light', currentUserToken: 'token-alice' }, toggleThemeMode());
    expect(state2.themeMode).toBe('dark');
  });

  it('should update current user token', () => {
    const state = uiReducer(undefined, setCurrentUserToken('token-david'));
    expect(state.currentUserToken).toBe('token-david');
  });

  it('should select correct user metadata based on token', () => {
    // Select David Jones
    const userDavid = selectCurrentUser('token-david');
    expect(userDavid).toEqual({
      id: 'USR-004',
      name: 'David Jones',
      role: 'Manager',
      company: 'Hines',
      token: 'token-david',
    });

    // Select Alice Vance (Brookfield Properties)
    const userAlice = selectCurrentUser('token-alice');
    expect(userAlice.name).toBe('Alice Vance');
    expect(userAlice.company).toBe('Brookfield Properties');

    // Default fallback to index 0 on invalid token
    const fallbackUser = selectCurrentUser('invalid-token');
    expect(fallbackUser.id).toBe('USR-001'); // Alice Vance
  });
});
