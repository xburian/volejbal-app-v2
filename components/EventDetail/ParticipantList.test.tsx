import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ParticipantList } from './ParticipantList';
import type { ParticipantsState } from './hooks/useParticipants';
import type { PhotoUploadState } from './hooks/usePhotoUpload';
import { DEFAULT_SPORT_CONFIGS, Participant, User } from '@/types.ts';

const currentUser: User = { id: 'u1', name: 'Jan Novák', photoUrl: '/p/u1' };
const sportConfig = { ...DEFAULT_SPORT_CONFIGS[0], minPlayers: 6 };

const makeParticipantsState = (overrides: Partial<ParticipantsState> = {}): ParticipantsState => ({
  isLoading: false,
  isMarkingAllPaid: false,
  savingUsers: new Set(),
  capacityError: null,
  currentUserParticipant: { userId: 'u1', name: 'Jan Novák', status: 'joined', hasPaid: false },
  isCurrentUserJoined: true,
  refreshEventData: vi.fn(),
  handleStatusChange: vi.fn(),
  handlePaymentToggle: vi.fn(),
  handleMarkAllPaid: vi.fn(),
  ...overrides,
});

const makePhotoUpload = (overrides: Partial<PhotoUploadState> = {}): PhotoUploadState => ({
  isUploadingPhoto: false,
  photoError: null,
  handlePhotoChange: vi.fn(),
  handleRemovePhoto: vi.fn(),
  ...overrides,
});

describe('ParticipantList', () => {
  it('renders empty state and join button when user has not joined', () => {
    const participants = makeParticipantsState({
      isCurrentUserJoined: false,
      currentUserParticipant: undefined,
    });
    render(
      <ParticipantList
        sortedParticipants={[]}
        currentUser={currentUser}
        sportConfig={sportConfig}
        countJoined={0}
        costPerPerson={0}
        isAtCapacity={false}
        isPastEvent={false}
        participants={participants}
        photoUpload={makePhotoUpload()}
      />
    );

    expect(screen.getByText('Zatím žádní účastníci.')).toBeInTheDocument();
    const joinBtn = screen.getByTestId('participant-list-join-btn');
    expect(joinBtn).toHaveTextContent('Jdu hrát');
    fireEvent.click(joinBtn);
    expect(participants.handleStatusChange).toHaveBeenCalledWith('u1', 'joined');
  });

  it('renders capacity warning, photo/capacity errors, mark-all-paid, and player click callback', () => {
    const list: Participant[] = [
      { userId: 'u1', name: 'Jan Novák', photoUrl: '/p/u1', status: 'joined', hasPaid: false },
      { userId: 'u2', name: 'Petr Svoboda', status: 'joined', hasPaid: true },
      { userId: 'u3', name: 'Karel', status: 'waitlist', hasPaid: false },
      { userId: 'u4', name: 'Eva', status: 'declined', hasPaid: false }, // hidden for non-me
    ];
    const participants = makeParticipantsState({
      capacityError: 'Kapacita je plná',
    });
    const photoUpload = makePhotoUpload({
      photoError: 'Příliš velký obrázek',
    });
    const onSelectUser = vi.fn();

    render(
      <ParticipantList
        sortedParticipants={list}
        currentUser={currentUser}
        sportConfig={sportConfig}
        countJoined={2}
        costPerPerson={500}
        isAtCapacity={true}
        isPastEvent={false}
        participants={participants}
        photoUpload={photoUpload}
        onSelectUser={onSelectUser}
      />
    );

    expect(screen.getByText('Plná kapacita')).toBeInTheDocument();
    expect(screen.getByText('Příliš velký obrázek')).toBeInTheDocument();
    expect(screen.getByText('Kapacita je plná')).toBeInTheDocument();
    expect(screen.getByText('1/2')).toBeInTheDocument();
    expect(screen.queryByText('Eva')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('mark-all-paid-btn'));
    expect(participants.handleMarkAllPaid).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('participant-avatar-u2'));
    fireEvent.click(screen.getByTestId('participant-name-u2'));
    expect(onSelectUser).toHaveBeenCalledTimes(2);
    expect(onSelectUser).toHaveBeenCalledWith('u2');

    // Remove photo button for currentUser
    fireEvent.click(screen.getByTitle('Odebrat fotku'));
    expect(photoUpload.handleRemovePhoto).toHaveBeenCalledTimes(1);

    // Inline Jdu/Nejdu buttons + payment checkbox
    fireEvent.click(screen.getByRole('button', { name: 'Nejdu' }));
    expect(participants.handleStatusChange).toHaveBeenCalledWith('u1', 'declined');

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);
    expect(participants.handlePaymentToggle).toHaveBeenCalledWith('u1', false);
  });

  it('shows "Všichni zaplatili" badge when all joined participants have paid', () => {
    const list: Participant[] = [
      { userId: 'u1', name: 'Jan Novák', status: 'joined', hasPaid: true },
    ];
    render(
      <ParticipantList
        sortedParticipants={list}
        currentUser={currentUser}
        sportConfig={sportConfig}
        countJoined={1}
        costPerPerson={1000}
        isAtCapacity={false}
        isPastEvent={false}
        participants={makeParticipantsState()}
        photoUpload={makePhotoUpload()}
      />
    );

    expect(screen.getByTestId('all-paid-badge')).toHaveTextContent('Všichni zaplatili');
  });
});
