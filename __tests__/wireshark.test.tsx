import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Bytes } from '../components/apps/wireshark/Inspection';
import WiresharkApp from '../components/apps/wireshark';

describe('WiresharkApp', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('persists filter expressions via localStorage', async () => {
    const packets = [
      { timestamp: '1', src: '1.1.1.1', dest: '2.2.2.2', protocol: 6, info: 'foo' },
      { timestamp: '2', src: '3.3.3.3', dest: '4.4.4.4', protocol: 17, info: 'bar' },
    ];
    const user = userEvent.setup();
    const { unmount } = render(<WiresharkApp initialPackets={packets} />);

    const filterInput = screen.getByRole('textbox', {name: 'Display filter'});
    await user.type(filterInput, 'bar');

    // Only packets matching the filter should remain
    expect(screen.getByText('bar')).toBeInTheDocument();
    expect(screen.queryByText('foo')).not.toBeInTheDocument();
    expect(window.localStorage.getItem('wireshark-filter')).toBe('bar');

    // Unmount and remount to ensure the filter persists
    unmount();
    render(<WiresharkApp initialPackets={packets} />);
    expect(screen.getByRole('textbox', {name: 'Display filter'})).toHaveValue('bar');
    expect(screen.getByText('bar')).toBeInTheDocument();
    expect(screen.queryByText('foo')).not.toBeInTheDocument();
  });

  it('applies coloring rules for filter expressions', async () => {
    const packets = [
      { timestamp: '1', src: '1.1.1.1', dest: '2.2.2.2', protocol: 6, info: 'tcp packet' },
      { timestamp: '2', src: '3.3.3.3', dest: '8.8.8.8', protocol: 17, info: 'udp packet' },
    ];

    const user = userEvent.setup();
    render(<WiresharkApp initialPackets={packets} />);

    await user.click(screen.getByRole('button',{name:'View'}));
    await user.click(screen.getByRole('menuitem',{name:/coloring rules/i}));
    const addBtn = screen.getByRole('button', { name: /add rule/i });
    await user.click(addBtn);
    let exprInputs = screen.getAllByPlaceholderText(/filter expression/i);
    let colorSelects = screen.getAllByRole('combobox',{name:'Color'});
    await user.type(exprInputs[0], 'tcp');
    await user.selectOptions(colorSelects[0], 'Red');

    await user.click(addBtn);
    exprInputs = screen.getAllByPlaceholderText(/filter expression/i);
    colorSelects = screen.getAllByRole('combobox',{name:'Color'});
    await user.type(exprInputs[1], 'ip.addr == 8.8.8.8');
    await user.selectOptions(colorSelects[1], 'Blue');

    const tcpRow = screen.getByText('tcp packet').closest('tr');
    const udpRow = screen.getByText('udp packet').closest('tr');
    expect(tcpRow).toHaveClass('text-red-500');
    expect(udpRow).toHaveClass('text-blue-500');
    await user.click(screen.getByRole('button', { name: 'Close panel' }));
    await user.click(screen.getByRole('button', { name: 'Toggle packet coloring' }));
    expect(tcpRow).not.toHaveClass('text-red-500');
    expect(udpRow).not.toHaveClass('text-blue-500');
  });

  it('keeps a multi-page payload on the inspected byte page', () => {
    const packet = { data: new Uint8Array(2070) };
    const field = { start: 40, size: 2030 };
    const layers = [{ rows: [] }, { rows: [field] }];
    const pick = jest.fn();
    const props = { layers, pick, packet };
    const { container, rerender } = render(<Bytes {...props} field={null} />);
    fireEvent.click(screen.getByText('Next bytes'));
    fireEvent.click(container.querySelector('[data-byte="2050"]')!);
    expect(pick).toHaveBeenCalledWith(field);
    rerender(<Bytes {...props} field={field} />);
    expect(container.querySelector('mark[data-byte="2050"]')).toBeTruthy();
    rerender(<Bytes {...props} field={{ start: 4, size: 2 }} />);
    expect(container.querySelector('mark[data-byte="4"]')).toBeTruthy();
  });

  it('filters packets by protocol expressions', async () => {
    const packets = [
      { timestamp: '1', src: '1.1.1.1', dest: '2.2.2.2', protocol: 6, info: 'tcp packet' },
      { timestamp: '2', src: '3.3.3.3', dest: '4.4.4.4', protocol: 17, info: 'udp packet' },
    ];
    const user = userEvent.setup();
    render(<WiresharkApp initialPackets={packets} />);

    await user.click(screen.getByRole('button',{name:/Expression/}));
    const udpChip = screen.getByRole('button', { name: /^udp$/i });
    await user.click(udpChip);

    expect(screen.getByText('udp packet')).toBeInTheDocument();
    expect(screen.queryByText('tcp packet')).not.toBeInTheDocument();
  });

  it('shows supplied training annotations without requesting a key file', async () => {
    const packets = [
      {
        timestamp: '1',
        src: '1.1.1.1',
        dest: '2.2.2.2',
        protocol: 6,
        info: 'foo',
        plaintext: 'secret',
      },
    ];
    const user = userEvent.setup();
    render(<WiresharkApp initialPackets={packets} />);

    expect(screen.queryByText(/plaintext/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button',{name:'Show sample annotation'}));

    expect(await screen.findByText(/plaintext/i)).toBeInTheDocument();
    expect(screen.getByText('secret')).toBeInTheDocument();
  });

  it('provides quick search and docs link', () => {
    render(<WiresharkApp initialPackets={[]} />);
    expect(screen.getByRole('textbox', {name: 'Display filter'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:/Expression/}));
    const link = screen.getByRole('link', { name: /display filter docs/i });
    expect(link).toHaveAttribute(
      'href',
      'https://www.wireshark.org/docs/dfref/'
    );
  });

  it('shows traffic insights and allows focusing on a top host', async () => {
    const packets = [
      { timestamp: '1', src: '10.0.0.2', dest: '8.8.8.8', protocol: 17, info: 'dns query' },
      { timestamp: '2', src: '10.0.0.2', dest: '8.8.8.8', protocol: 17, info: 'dns response' },
      { timestamp: '3', src: '10.0.0.5', dest: '10.0.0.2', protocol: 6, info: 'tcp packet' },
    ];

    const user = userEvent.setup();
    render(<WiresharkApp initialPackets={packets} />);

    await user.click(screen.getByRole('button',{name:'Traffic insights'}));
    expect(screen.getByText(/traffic insights/i)).toBeInTheDocument();
    expect(screen.getByText(/unique hosts: 3/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /focus host 8.8.8.8/i }));

    expect(screen.getByRole('textbox', {name: 'Display filter'})).toHaveValue('ip.addr == 8.8.8.8');
    expect(window.localStorage.getItem('wireshark-filter')).toBe('ip.addr == 8.8.8.8');
    expect(screen.queryByText('tcp packet')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /clear all filters/i })).toBeInTheDocument();
  });

  it('imports and exports color rules via JSON', async () => {
    const packets = [
      { timestamp: '1', src: '1.1.1.1', dest: '2.2.2.2', protocol: 6, info: 'tcp packet' },
    ];
    const writeText = jest.fn();
    if (navigator.clipboard) {
      jest.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeText);
    } else {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText },
        configurable: true,
      });
    }
    const user = userEvent.setup();
    render(<WiresharkApp initialPackets={packets} />);

    const file = new File(
      [JSON.stringify([{ expression: 'tcp', color: 'Red' }])],
      'rules.json',
      { type: 'application/json' }
    );
    await user.click(screen.getByRole('button',{name:'View'}));
    await user.click(screen.getByRole('menuitem',{name:/coloring rules/i}));
    const input = screen.getByLabelText(/color rules json file/i);
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() =>
      expect(screen.getByText('tcp packet').closest('tr')).toHaveClass('text-red-500')
    );

    const exportBtn = screen.getByRole('button', { name: /export json/i });
    await user.click(exportBtn);
    expect(writeText).toHaveBeenCalledWith(
      JSON.stringify([{ expression: 'tcp', color: 'Red' }], null, 2)
    );
  });
});
