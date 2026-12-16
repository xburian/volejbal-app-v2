import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import App from './App';
import { format } from 'date-fns';
import * as storage from './services/storage';

// Mock storage module for Calendar Date Selection tests
vi.mock('./services/storage', () => ({
  getUsers: vi.fn(),
  createUser: vi.fn(),
  updateUser: vi.fn(),
  deleteUser: vi.fn(),
  getEvents: vi.fn(),
  createEvent: vi.fn(),
  createEventsBatch: vi.fn(),
  updateEvent: vi.fn(),
  deleteEvent: vi.fn(),
  updateAttendance: vi.fn(),
  getBankAccounts: vi.fn(),
  getSportConfigs: vi.fn(),
  getIssues: vi.fn(),
  getCompactedStats: vi.fn(),
  invalidateEventsCache: vi.fn(),
}));

describe('App Integration', () => {
  beforeEach(() => {
    // Clear persisted login
    localStorage.removeItem('currentUser');
    localStorage.removeItem('selectedEventId');
    localStorage.removeItem('mobileView');
    sessionStorage.clear();
    // Reset all mocks
    vi.resetAllMocks();
    // Default mock implementations - return empty arrays for integration tests
    vi.mocked(storage.getUsers).mockResolvedValue([]);
    vi.mocked(storage.getEvents).mockResolvedValue([]);
    vi.mocked(storage.getBankAccounts).mockResolvedValue([]);
    vi.mocked(storage.getSportConfigs).mockResolvedValue([]);
    vi.mocked(storage.updateAttendance).mockResolvedValue(undefined as any);
  });

  it('shows login screen initially', async () => {
    await act(async () => {
      render(<App />);
    });

    await waitFor(() => {
      expect(screen.getByText('Vítejte v Sport Plánovači')).toBeInTheDocument();
      expect(screen.getByText('Nový hráč')).toBeInTheDocument();
    });
  });

  it('allows creating a user and logging in', async () => {
    const mockUser = { id: 'u1', name: 'Honza' };
    vi.mocked(storage.createUser).mockResolvedValue(mockUser);

    await act(async () => {
      render(<App />);
    });
    const user = userEvent.setup();

    // Wait for the login screen to fully load
    await waitFor(() => {
      expect(screen.getByText('Vítejte v Sport Plánovači')).toBeInTheDocument();
      expect(screen.getByText('Nový hráč')).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText('Vaše jméno...');
    await user.type(input, 'Honza');
    
    const createBtn = screen.getByText('Vytvořit');
    await user.click(createBtn);

    // Wait for app to transition to main screen and show user greeting
    await waitFor(() => {
      expect(screen.getAllByText('Sport Plánovač').length).toBeGreaterThan(0);
    }, { timeout: 5000 });

    // Check that user greeting is present - it's rendered as "Ahoj, Honza" together
    await waitFor(() => {
      expect(screen.getByText('Ahoj, Honza')).toBeInTheDocument();
    }, { timeout: 2000 });
  });

  it('allows creating an event and seeing it in the list', async () => {
    const testUser = { id: 'u1', name: 'Petr' };
    vi.mocked(storage.getUsers).mockResolvedValue([testUser]);
    vi.mocked(storage.getEvents).mockResolvedValue([]);
    vi.mocked(storage.createEvent).mockImplementation(async (evt) => [evt]);

    await act(async () => {
      render(<App />);
    });

    // 2. Wait for login screen to load and show the user
    await waitFor(() => {
      expect(screen.getByText('Vítejte v Sport Plánovači')).toBeInTheDocument();
      expect(screen.getByText('Petr')).toBeInTheDocument();
    }, { timeout: 3000 });

    // Find and click the Petr button
    await act(async () => {
      fireEvent.click(screen.getByText('Petr'));
    });

    // Wait for main app to load
    await waitFor(() => {
      expect(screen.getAllByText('Sport Plánovač').length).toBeGreaterThan(0);
    }, { timeout: 5000 });

    // 3. Open Modal - find the Přidat button
    const addButtons = screen.getAllByRole('button');
    const addBtn = addButtons.find(btn => btn.textContent?.includes('Přidat'));
    expect(addBtn).toBeDefined();
    await act(async () => {
      fireEvent.click(addBtn!);
    });

    await waitFor(() => {
      expect(screen.getByText('Přidat událost')).toBeInTheDocument();
    });

    // 4. Fill Form - get inputs by their position or role
    const inputs = screen.getAllByRole('textbox');
    const numberInputs = screen.getAllByRole('spinbutton');

    // First textbox should be title, first spinbutton should be cost
    fireEvent.change(inputs[0], { target: { value: 'Super Zápas' } });
    fireEvent.change(numberInputs[0], { target: { value: '2000' } });

    // 5. Submit
    await act(async () => {
      fireEvent.click(screen.getByText('Vytvořit událost'));
    });

    // 6. Verify Result
    await waitFor(() => {
      expect(screen.getAllByText('Super Zápas').length).toBeGreaterThan(0);
    }, { timeout: 5000 });
  });

  it('shows debt banner when user is in debt', async () => {
    const today = new Date();
    const pastDate = new Date();
    pastDate.setDate(today.getDate() - 10); // 10 days ago

    const testUser = { id: 'u1', name: 'Dluh' };
    const testEvent = {
      id: 'e1',
      title: 'Stará akce',
      date: pastDate.toISOString().split('T')[0],
      time: '10:00',
      location: 'Hala',
      totalCost: 1000,
      accountNumber: '123/0100',
      participants: [{ userId: 'u1', name: 'Dluh', status: 'joined' as const, hasPaid: false }]
    };

    vi.mocked(storage.getUsers).mockResolvedValue([testUser]);
    vi.mocked(storage.getEvents).mockResolvedValue([testEvent]);

    await act(async () => {
      render(<App />);
    });

    // Wait for login screen and user to appear
    await waitFor(() => {
      expect(screen.getByText('Vítejte v Sport Plánovači')).toBeInTheDocument();
      expect(screen.getByText('Dluh')).toBeInTheDocument();
    }, { timeout: 3000 });

    await act(async () => {
      fireEvent.click(screen.getByText('Dluh'));
    });

    // Wait for app to load and show banner
    await waitFor(() => {
      expect(screen.getByText(/Máte.*nezaplacené/i)).toBeInTheDocument();
    }, { timeout: 5000 });

    expect(screen.getByText(/Celkem k úhradě:/)).toBeInTheDocument();
    expect(screen.getByText('1000 Kč')).toBeInTheDocument();
  });
});

describe('Calendar Date Selection', () => {
  beforeEach(() => {
    localStorage.removeItem('currentUser');
    localStorage.removeItem('selectedEventId');
    localStorage.removeItem('mobileView');
    vi.resetAllMocks();
  });

  it('auto-selects the first event when clicking on a day with one event', async () => {
    // Setup: User and one event for today
    const today = new Date();
    const todayStr = format(today, 'yyyy-MM-dd');

    const testUser = { id: 'u1', name: 'TestUser' };
    const testEvent = {
      id: 'event1',
      title: 'Ranní volejbal',
      date: todayStr,
      time: '09:00',
      location: 'Sportovní hala',
      totalCost: 500,
      accountNumber: '123/0100',
      participants: []
    };

    vi.mocked(storage.getUsers).mockResolvedValue([testUser]);
    vi.mocked(storage.getEvents).mockResolvedValue([testEvent]);

    await act(async () => {
      render(<App />);
    });

    // Wait for login screen to load
    await waitFor(() => {
      expect(screen.getByText('Vítejte v Sport Plánovači')).toBeInTheDocument();
    });

    // Wait for users to load
    await waitFor(() => {
      expect(screen.getByText('TestUser')).toBeInTheDocument();
    }, { timeout: 5000 });

    await act(async () => {
      fireEvent.click(screen.getByText('TestUser'));
    });

    // Wait for main app to load
    await waitFor(() => {
      expect(screen.getAllByText('Sport Plánovač').length).toBeGreaterThan(0);
    }, { timeout: 5000 });

    // Click on today's date in the calendar
    const todayDay = format(today, 'd');
    const calendarButtons = screen.getAllByRole('button');
    const todayButton = calendarButtons.find(btn =>
      btn.textContent === todayDay && btn.closest('.grid-cols-7')
    );

    if (todayButton) {
      await act(async () => {
        fireEvent.click(todayButton);
      });
    }

    // Verify the event is displayed in the detail view
    await waitFor(() => {
      // The event title should appear in the event detail section (right panel)
      const eventDetails = screen.getAllByText('Ranní volejbal');
      expect(eventDetails.length).toBeGreaterThan(0);
    }, { timeout: 3000 });
  });

  it('auto-selects the earliest event (by time) when clicking on a day with multiple events', async () => {
    // Setup: User and multiple events for today
    const today = new Date();
    const todayStr = format(today, 'yyyy-MM-dd');

    const testUser = { id: 'u1', name: 'TestUser' };
    const testEvents = [
      {
        id: 'event2',
        title: 'Večerní volejbal',
        date: todayStr,
        time: '19:00',
        location: 'Sportovní hala',
        totalCost: 600,
        accountNumber: '123/0100',
        participants: []
      },
      {
        id: 'event1',
        title: 'Ranní volejbal',
        date: todayStr,
        time: '09:00',
        location: 'Sportovní hala',
        totalCost: 500,
        accountNumber: '123/0100',
        participants: []
      },
      {
        id: 'event3',
        title: 'Odpolední volejbal',
        date: todayStr,
        time: '14:00',
        location: 'Sportovní hala',
        totalCost: 550,
        accountNumber: '123/0100',
        participants: []
      }
    ];

    vi.mocked(storage.getUsers).mockResolvedValue([testUser]);
    vi.mocked(storage.getEvents).mockResolvedValue(testEvents);
    vi.mocked(storage.getBankAccounts).mockResolvedValue([]);

    await act(async () => {
      render(<App />);
    });

    // Wait for login screen to load
    await waitFor(() => {
      expect(screen.getByText('Vítejte v Sport Plánovači')).toBeInTheDocument();
    });

    // Wait for users to load
    await waitFor(() => {
      expect(screen.getByText('TestUser')).toBeInTheDocument();
    }, { timeout: 5000 });

    await act(async () => {
      fireEvent.click(screen.getByText('TestUser'));
    });

    // Wait for main app to load and events to render
    await waitFor(() => {
      expect(screen.getAllByText('Sport Plánovač').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Večerní volejbal').length).toBeGreaterThan(0);
    }, { timeout: 5000 });

    // Click on today's date in the calendar (exclude non-current-month days which have text-slate-300)
    const todayDay = format(today, 'd');
    const calendarButtons = screen.getAllByRole('button');
    const todayButton = calendarButtons.find(btn =>
      btn.textContent === todayDay &&
      btn.closest('.grid-cols-7') &&
      !btn.className.includes('text-slate-300')
    );

    expect(todayButton).toBeDefined();

    await act(async () => {
      fireEvent.click(todayButton!);
    });

    // Verify the EARLIEST event (09:00 - Ranní volejbal) is auto-selected
    // The selected event card should have the blue highlight class
    await waitFor(() => {
      const eventCards = screen.getAllByText('Ranní volejbal');
      // There should be at least one instance showing (in list and/or detail)
      expect(eventCards.length).toBeGreaterThan(0);

      // Check if the event card is highlighted (selected state)
      const eventCard = eventCards[0].closest('.bg-blue-50');
      expect(eventCard).not.toBeNull();
    }, { timeout: 3000 });
  });

  it('clears selection when clicking on a day with no events', async () => {
    // Setup: User and one event for tomorrow (not today)
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = format(tomorrow, 'yyyy-MM-dd');

    const testUser = { id: 'u1', name: 'TestUser' };
    const testEvent = {
      id: 'event1',
      title: 'Zítřejší volejbal',
      date: tomorrowStr,
      time: '09:00',
      location: 'Sportovní hala',
      totalCost: 500,
      accountNumber: '123/0100',
      participants: []
    };

    vi.mocked(storage.getUsers).mockResolvedValue([testUser]);
    vi.mocked(storage.getEvents).mockResolvedValue([testEvent]);

    await act(async () => {
      render(<App />);
    });

    // Wait for login screen to load
    await waitFor(() => {
      expect(screen.getByText('Vítejte v Sport Plánovači')).toBeInTheDocument();
    });

    // Wait for users to load
    await waitFor(() => {
      expect(screen.getByText('TestUser')).toBeInTheDocument();
    }, { timeout: 5000 });

    await act(async () => {
      fireEvent.click(screen.getByText('TestUser'));
    });

    // Wait for main app to load - event should be auto-selected (upcoming)
    await waitFor(() => {
      expect(screen.getAllByText('Sport Plánovač').length).toBeGreaterThan(0);
    }, { timeout: 5000 });

    // First click on tomorrow to select the event
    const tomorrowDay = format(tomorrow, 'd');
    let calendarButtons = screen.getAllByRole('button');
    const tomorrowButton = calendarButtons.find(btn =>
      btn.textContent === tomorrowDay && btn.closest('.grid-cols-7')
    );

    if (tomorrowButton) {
      await act(async () => {
        fireEvent.click(tomorrowButton);
      });
    }

    // Verify event is selected
    await waitFor(() => {
      expect(screen.getAllByText('Zítřejší volejbal').length).toBeGreaterThan(0);
    }, { timeout: 3000 });

    // Now click on a day 5 days from now (should have no events)
    const emptyDay = new Date(today);
    emptyDay.setDate(emptyDay.getDate() + 5);
    const emptyDayNum = format(emptyDay, 'd');

    calendarButtons = screen.getAllByRole('button');
    const emptyDayButton = calendarButtons.find(btn =>
      btn.textContent === emptyDayNum && btn.closest('.grid-cols-7')
    );

    if (emptyDayButton) {
      await act(async () => {
        fireEvent.click(emptyDayButton);
      });
    }

    // Verify the empty state message is shown (appears in both mobile + desktop layouts)
    await waitFor(() => {
      expect(screen.getAllByText('Žádné události pro tento den.').length).toBeGreaterThan(0);
    }, { timeout: 3000 });
  });
});

describe('Auto-attend on event creation', () => {
  beforeEach(() => {
    localStorage.removeItem('currentUser');
    localStorage.removeItem('selectedEventId');
    localStorage.removeItem('mobileView');
    vi.resetAllMocks();
    vi.mocked(storage.getUsers).mockResolvedValue([]);
    vi.mocked(storage.getEvents).mockResolvedValue([]);
    vi.mocked(storage.getBankAccounts).mockResolvedValue([]);
    vi.mocked(storage.getSportConfigs).mockResolvedValue([]);
    vi.mocked(storage.createEvent).mockResolvedValue(undefined as any);
    vi.mocked(storage.updateAttendance).mockResolvedValue(undefined as any);
    vi.mocked(storage.invalidateEventsCache).mockReturnValue(undefined);
  });

  const loginAs = async (user: object) => {
    vi.mocked(storage.getUsers).mockResolvedValue([user as any]);
    await act(async () => { render(<App />); });
    await waitFor(() => { expect(screen.getByText((user as any).name)).toBeInTheDocument(); }, { timeout: 5000 });
    await act(async () => { fireEvent.click(screen.getByText((user as any).name)); });
    await waitFor(() => { expect(screen.getAllByText('Sport Plánovač').length).toBeGreaterThan(0); }, { timeout: 5000 });
  };

  const openCreateModal = async () => {
    const addButtons = screen.getAllByRole('button');
    const addBtn = addButtons.find(btn => btn.textContent?.includes('Přidat'));
    expect(addBtn).toBeDefined();
    await act(async () => { fireEvent.click(addBtn!); });
    await waitFor(() => { expect(screen.getByText('Přidat událost')).toBeInTheDocument(); });
  };

  const submitEventForm = async (title: string) => {
    const inputs = screen.getAllByRole('textbox');
    fireEvent.change(inputs[0], { target: { value: title } });
    const submitBtn = screen.getByText('Vytvořit událost');
    await act(async () => { fireEvent.click(submitBtn); });
  };

  it('calls updateAttendance when created event sportType matches autoAttendSportTypes', async () => {
    const testUser = { id: 'u1', name: 'TestUser', autoAttendSportTypes: ['volejbal' as const] };
    await loginAs(testUser);
    await openCreateModal();
    await submitEventForm('Testovací volejbal');

    await waitFor(() => {
      expect(storage.updateAttendance).toHaveBeenCalledWith(
        expect.any(String),
        testUser.id,
        'joined'
      );
    }, { timeout: 3000 });
  });

  it('does not call updateAttendance when sportType not in autoAttendSportTypes', async () => {
    const testUser = { id: 'u1', name: 'TestUser', autoAttendSportTypes: ['tenis' as const] };
    await loginAs(testUser);
    await openCreateModal();
    await submitEventForm('Testovací volejbal');

    await new Promise(r => setTimeout(r, 500));
    expect(storage.updateAttendance).not.toHaveBeenCalled();
  });

  it('does not call updateAttendance when autoAttendSportTypes is empty', async () => {
    const testUser = { id: 'u1', name: 'TestUser', autoAttendSportTypes: [] };
    await loginAs(testUser);
    await openCreateModal();
    await submitEventForm('Testovací volejbal');

    await new Promise(r => setTimeout(r, 500));
    expect(storage.updateAttendance).not.toHaveBeenCalled();
  });
});

describe('Desktop Navigation & Drawers', () => {
  beforeEach(() => {
    localStorage.removeItem('currentUser');
    localStorage.removeItem('selectedEventId');
    localStorage.removeItem('mobileView');
    vi.resetAllMocks();
    vi.mocked(storage.getUsers).mockResolvedValue([{ id: 'u1', name: 'Jan' }]);
    vi.mocked(storage.getEvents).mockResolvedValue([]);
    vi.mocked(storage.getBankAccounts).mockResolvedValue([]);
    vi.mocked(storage.getSportConfigs).mockResolvedValue([]);
  });

  it('opens AppMenuDrawer when clicking desktop user menu button', async () => {
    await act(async () => { render(<App />); });
    await waitFor(() => { expect(screen.getByText('Jan')).toBeInTheDocument(); });
    await act(async () => { fireEvent.click(screen.getByText('Jan')); });

    await waitFor(() => {
      expect(screen.getByTestId('desktop-user-menu')).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('desktop-user-menu'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('app-menu-drawer')).toBeInTheDocument();
      expect(screen.getByTestId('menu-item-settings')).toBeInTheDocument();
    });
  });

  it('opens SettingsDrawer when clicking desktop settings button', async () => {
    await act(async () => { render(<App />); });
    await waitFor(() => { expect(screen.getByText('Jan')).toBeInTheDocument(); });
    await act(async () => { fireEvent.click(screen.getByText('Jan')); });

    await waitFor(() => {
      expect(screen.getByTestId('desktop-settings')).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('desktop-settings'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('settings-drawer')).toBeInTheDocument();
      expect(screen.getByTestId('tab-profile')).toBeInTheDocument();
    });
  });

  it('switches between Zápasy and Statistiky desktop tabs', async () => {
    await act(async () => { render(<App />); });
    await waitFor(() => { expect(screen.getByText('Jan')).toBeInTheDocument(); });
    await act(async () => { fireEvent.click(screen.getByText('Jan')); });

    await waitFor(() => {
      expect(screen.getByTestId('desktop-tab-stats')).toBeInTheDocument();
    });

    // Click Statistiky tab
    await act(async () => {
      fireEvent.click(screen.getByTestId('desktop-tab-stats'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('desktop-tab-stats').className).toContain('text-blue-600');
    });

    // Click Zápasy tab to return
    await act(async () => {
      fireEvent.click(screen.getByTestId('desktop-tab-events'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('desktop-tab-events').className).toContain('text-blue-600');
    });
  });

  it('shows player profile when user newly logs in', async () => {
    await act(async () => { render(<App />); });
    await waitFor(() => { expect(screen.getByText('Jan')).toBeInTheDocument(); });
    await act(async () => { fireEvent.click(screen.getByText('Jan')); });

    // After login, player dashboard should be shown immediately
    await waitFor(() => {
      expect(screen.getAllByTestId('player-dashboard').length).toBeGreaterThan(0);
      expect(screen.getByTestId('desktop-tab-profile').className).toContain('text-blue-600');
    });
  });

  it('deletes an event via ConfirmModal and handles manual refresh, changelog, and issues drawer', async () => {
    const today = new Date();
    const future = new Date(today);
    future.setDate(today.getDate() + 2);
    const futureEvent = {
      id: 'e-del',
      title: 'Zápas ke smazání',
      date: format(future, 'yyyy-MM-dd'),
      time: '18:00',
      location: 'Hala',
      totalCost: 600,
      accountNumber: '123/0100',
      participants: [],
    };
    vi.mocked(storage.getEvents).mockResolvedValue([futureEvent]);
    vi.mocked(storage.deleteEvent).mockResolvedValue([]);
    vi.mocked(storage.getIssues).mockResolvedValue([]);

    await act(async () => { render(<App />); });
    await waitFor(() => { expect(screen.getByText('Jan')).toBeInTheDocument(); });
    await act(async () => { fireEvent.click(screen.getByText('Jan')); });

    await waitFor(() => {
      expect(screen.getAllByText('Zápas ke smazání').length).toBeGreaterThan(0);
    });

    // Trigger manual refresh
    await act(async () => {
      fireEvent.click(screen.getByTestId('desktop-refresh'));
    });

    // Open AppMenuDrawer -> open Changelog
    await act(async () => {
      fireEvent.click(screen.getByTestId('desktop-user-menu'));
    });
    await waitFor(() => { expect(screen.getByTestId('app-menu-drawer')).toBeInTheDocument(); });
    await act(async () => {
      fireEvent.click(screen.getByTestId('menu-item-changelog'));
    });
    await waitFor(() => {
      expect(screen.getAllByRole('heading', { level: 1, name: 'Seznam změn' }).length).toBeGreaterThan(0);
    });

    // Open AppMenuDrawer -> open Issues
    await act(async () => {
      fireEvent.click(screen.getByTestId('desktop-user-menu'));
    });
    await waitFor(() => { expect(screen.getByTestId('menu-item-issues')).toBeInTheDocument(); });
    await act(async () => {
      fireEvent.click(screen.getByTestId('menu-item-issues'));
    });
    await waitFor(() => {
      expect(screen.getByText('Náměty a chyby')).toBeInTheDocument();
    });

    // Click delete icon on event card -> confirm in ConfirmModal
    const deleteBtns = screen.getAllByTitle('Smazat událost');
    await act(async () => {
      fireEvent.click(deleteBtns[0]);
    });
    await waitFor(() => {
      expect(screen.getByText('Smazat událost?')).toBeInTheDocument();
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Smazat' }));
    });
    expect(storage.deleteEvent).toHaveBeenCalledWith('e-del');
  });
});

