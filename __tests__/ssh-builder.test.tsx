import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SSHBuilder } from '../apps/ssh';

describe('SSH Builder UI', () => {
  it('focuses the first invalid field for both exports and prevents any download', async () => {
    const user = userEvent.setup();
    const download = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      render(<SSHBuilder />);
      const host = screen.getByLabelText(/^Host/i);
      const port = screen.getByLabelText(/^Port/i);
      await user.clear(port);
      await user.type(port, '70000');
      await user.click(screen.getByRole('button', { name: 'Export config' }));
      expect(host).toHaveFocus();
      expect(host).toHaveAccessibleDescription('Host is required.');
      await user.type(host, 'example.invalid');
      for (const name of ['Export config', 'Export command']) {
        await user.click(screen.getByRole('button', { name }));
        expect(port).toHaveFocus();
        expect(port).toHaveAttribute('aria-invalid', 'true');
        expect(port).toHaveAccessibleDescription(/Port must be an integer/);
      }
      expect(download).not.toHaveBeenCalled();
    } finally {
      download.mockRestore();
    }
  });

  it('renders the SSH builder form', () => {
    render(<SSHBuilder />);

    expect(screen.getByLabelText(/^Host/i)).toBeInTheDocument();
  });

  it('updates the command preview when the host changes', async () => {
    const user = userEvent.setup();
    render(<SSHBuilder />);

    const hostInput = screen.getByLabelText(/^Host/i);
    await user.type(hostInput, 'example.com');

    expect(screen.getByLabelText(/ssh command preview/i)).toHaveTextContent('ssh example.com');
  });

  it('disables copy until the configuration is valid', async () => {
    const user = userEvent.setup();
    render(<SSHBuilder />);

    const copyButton = screen.getByRole('button', { name: /copy command/i });
    expect(copyButton).toBeDisabled();

    await user.type(screen.getByLabelText(/^Host/i), 'example.com');
    expect(copyButton).toBeEnabled();
  });
});
