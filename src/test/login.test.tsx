import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from '@/App';

describe('LoginPage & App /login render', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.pushState({}, '', '/login');
    vi.restoreAllMocks();
  });

  it('renders Construction CRM login screen without throwing', () => {
    render(<App />);
    expect(screen.getAllByText('Construction CRM').length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/username or email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in to workspace/i })).toBeInTheDocument();
  });
});
