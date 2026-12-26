import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HTTPBuilder } from '../apps/http';

describe('HTTPBuilder', () => {
  it('continues editing beside removed rows and returns to Add when empty', async () => {
    const user = userEvent.setup();
    render(<HTTPBuilder />);
    await user.click(screen.getByRole('button', { name: /headers/i }));
    const add = screen.getByText('Add header row');
    const names = () => screen.getAllByLabelText('Header name');
    const remove = () => screen.getAllByRole('button', { name: 'Remove header' });
    const first = names()[0];
    await user.click(add);
    expect(names()[1]).toHaveFocus();
    await user.click(add);
    expect(names()[2]).toHaveFocus();
    await user.click(remove()[2]);
    expect(names()[1]).toHaveFocus();
    await user.click(remove()[1]);
    expect(first).toHaveFocus();
    await user.click(remove()[0]);
    expect(add).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(names()[0]).toHaveFocus();
  });

  it('includes headers in the generated command preview', async () => {
    const user = userEvent.setup();
    render(<HTTPBuilder />);

    await user.type(screen.getByLabelText(/url/i), 'https://api.example.com');
    await user.click(screen.getByRole('button', { name: /headers/i }));

    const nameInput = screen.getByLabelText(/header name/i);
    const valueInput = screen.getByLabelText(/header value/i);

    await user.type(nameInput, 'Accept');
    await user.type(valueInput, 'application/json');

    const preview = screen.getByTestId('command-preview');
    expect(preview.textContent).toContain("-H 'Accept: application/json'");
    expect(preview.textContent).toContain("'https://api.example.com'");
  });
});
