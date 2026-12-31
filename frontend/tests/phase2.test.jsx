import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MemberForm from '@/modules/members/MemberForm';
import { ConfirmDialog } from '@/components/ui/dialog';
import { PreferencesProvider } from '@/context/PreferencesContext';

const wrap = (node) => render(<PreferencesProvider>{node}</PreferencesProvider>);

describe('member form', () => {
  it('validates, then submits the entered values', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    wrap(<MemberForm onSubmit={onSubmit} />);
    await user.type(screen.getByLabelText('PIN code'), '12');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    // Name and gender are both required.
    expect(await screen.findAllByText('This field is required')).toHaveLength(2);
    expect(screen.getByText('Enter a 6-digit PIN code')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('PIN code'));
    await user.type(screen.getByLabelText('Name'), 'Meena');
    await user.selectOptions(screen.getByLabelText('Gender'), 'FEMALE');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Meena', status: 'ACTIVE', phone: '' }));
  });

  it('shows the server error when saving fails', async () => {
    const user = userEvent.setup();
    wrap(<MemberForm member={{ name: 'Meena', gender: 'FEMALE', status: 'ACTIVE' }} onSubmit={() => Promise.reject({ response: { data: { error: { code: 'DUPLICATE' } } } })} />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already exists');
  });
});

describe('confirm dialog', () => {
  it('starts on Cancel and closes with Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    wrap(<ConfirmDialog title="Remove" message="Sure?" onClose={onClose} onConfirm={onConfirm} />);
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
