import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EventCommentsSection } from './EventCommentsSection';
import { SportEvent, User } from '@/types';
import * as storage from '@/services/storage';

vi.mock('@/services/storage', () => ({
  addEventComment: vi.fn(),
  deleteEventComment: vi.fn(),
}));

const currentUser: User = { id: 'u1', name: 'Alice' };

const baseEvent: SportEvent = {
  id: 'evt-1',
  title: 'Volejbal',
  date: '2026-05-20',
  time: '18:00',
  location: 'Hala',
  totalCost: 1000,
  accountNumber: '123/0100',
  participants: [],
  comments: [
    {
      id: 'c1',
      userId: 'u1',
      userName: 'Alice',
      text: 'Beru 2 míče.',
      tag: 'equipment',
      createdAt: 1700000000000,
    },
    {
      id: 'c2',
      userId: 'u2',
      userName: 'Bob',
      text: 'Mám 2 místa v autě z Centra.',
      tag: 'carpool',
      createdAt: 1700000060000,
    },
  ],
};

describe('EventCommentsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders existing comments with tags and delete button only for own comments', () => {
    render(<EventCommentsSection event={baseEvent} currentUser={currentUser} onUpdate={vi.fn()} />);

    expect(screen.getByText('Beru 2 míče.')).toBeInTheDocument();
    expect(screen.getByText('Mám 2 místa v autě z Centra.')).toBeInTheDocument();
    expect(screen.getByTestId('delete-comment-c1')).toBeInTheDocument();
    expect(screen.queryByTestId('delete-comment-c2')).not.toBeInTheDocument();
  });

  it('adds a new carpool comment and calls storage.addEventComment', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn();
    vi.mocked(storage.addEventComment).mockResolvedValue([
      ...(baseEvent.comments || []),
      { id: 'c3', userId: 'u1', userName: 'Alice', text: 'Jedu z Vinohrad', tag: 'carpool', createdAt: 1700000100000 },
    ]);

    render(<EventCommentsSection event={baseEvent} currentUser={currentUser} onUpdate={onUpdate} />);

    await user.click(screen.getByTestId('comment-tag-carpool'));
    await user.type(screen.getByTestId('comment-input'), 'Jedu z Vinohrad');
    await user.click(screen.getByTestId('comment-submit-btn'));

    await waitFor(() => {
      expect(storage.addEventComment).toHaveBeenCalledWith(
        'evt-1',
        expect.objectContaining({
          userId: 'u1',
          userName: 'Alice',
          text: 'Jedu z Vinohrad',
          tag: 'carpool',
        }),
      );
    });
    expect(onUpdate).toHaveBeenCalled();
  });

  it('deletes own comment when delete button is clicked', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn();
    vi.mocked(storage.deleteEventComment).mockResolvedValue([baseEvent.comments![1]]);

    render(<EventCommentsSection event={baseEvent} currentUser={currentUser} onUpdate={onUpdate} />);

    await user.click(screen.getByTestId('delete-comment-c1'));

    await waitFor(() => {
      expect(storage.deleteEventComment).toHaveBeenCalledWith('evt-1', 'c1');
    });
    expect(onUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        comments: [baseEvent.comments![1]],
      }),
    );
  });
});
