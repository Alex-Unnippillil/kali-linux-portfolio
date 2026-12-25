import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react';
import PasswordGenerator from '../apps/password_generator';

describe('PasswordGenerator', () => {
  it('generates password of specified length', () => {
    const { getByText, getByLabelText, getByTestId } = render(<PasswordGenerator />);
    fireEvent.change(getByLabelText(/Length/i), { target: { value: '8' } });
    fireEvent.click(getByText('Generate'));
    const value = (getByTestId('password-display') as HTMLInputElement).value;
    expect(value).toHaveLength(8);
  });

  it('copies password to clipboard', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    // @ts-ignore
    Object.assign(navigator, { clipboard: { writeText } });
    const { getByText, getByTestId } = render(<PasswordGenerator />);
    fireEvent.click(getByText('Generate'));
    const value = (getByTestId('password-display') as HTMLInputElement).value;
    fireEvent.click(getByText('Copy'));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(value);
    });
  });

  it('uses Web Crypto, invalidates stale copies and reports unavailable clipboard access', async () => {
    const random = jest.spyOn(globalThis.crypto, 'getRandomValues');
    Reflect.deleteProperty(navigator, 'clipboard');
    const { getByText, getByRole, getByTestId, getByLabelText } = render(<PasswordGenerator />);
    fireEvent.click(getByText('Generate'));
    expect(random).toHaveBeenCalled();
    random.mockRestore();
    fireEvent.click(getByText('Copy'));
    expect(await waitFor(() => getByRole('alert'))).toHaveTextContent(/copy/i);
    fireEvent.click(getByLabelText(/Include numbers/i));
    expect(getByTestId('password-display')).toHaveValue('');
    expect(getByText('Copy')).toBeDisabled();
    fireEvent.click(getByLabelText(/Include uppercase/i));
    fireEvent.click(getByLabelText(/Include lowercase/i));
    expect(getByText('Generate')).toBeDisabled();
    expect(getByRole('alert')).toHaveTextContent(/character/i);
  });

  it('reports missing randomness without a weak fallback', () => {
    const random = jest.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation(() => {
      throw new Error('disabled');
    });
    const { getByText, getByRole, getByTestId } = render(<PasswordGenerator />);
    fireEvent.click(getByText('Generate'));
    expect(getByRole('alert')).toHaveTextContent(/unavailable/i);
    expect(getByTestId('password-display')).toHaveValue('');
    random.mockRestore();
  });

  it('updates entropy when options change', () => {
    const { getByLabelText, getByText } = render(<PasswordGenerator />);
    const initial = getByText(/bits/i).textContent;
    fireEvent.change(getByLabelText(/Length/i), { target: { value: '20' } });
    const updated = getByText(/bits/i).textContent;
    expect(updated).not.toBe(initial);
  });

  it('applies preset configuration', () => {
    const { getByRole, getByLabelText } = render(<PasswordGenerator />);
    fireEvent.click(getByRole('button', { name: /High security/i }));
    expect((getByLabelText(/Length/i) as HTMLInputElement).value).toBe('20');
    expect((getByLabelText(/Symbols/i) as HTMLInputElement).checked).toBe(true);
    expect((getByLabelText(/Numbers/i) as HTMLInputElement).checked).toBe(true);
  });

  it('updates entropy label when presets change', () => {
    const { getByRole, getByText, getAllByText } = render(<PasswordGenerator />);
    const initial = getByText(/bits/i).textContent;
    fireEvent.click(getByRole('button', { name: /Memorable/i }));
    const afterPreset = getByText(/bits/i).textContent;
    expect(afterPreset).not.toBe(initial);
    expect(getAllByText(/Weak/i).length).toBeGreaterThan(0);
  });
});
