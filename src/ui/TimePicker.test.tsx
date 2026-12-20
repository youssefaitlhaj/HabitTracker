import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { minuteOptions, TimePicker } from './TimePicker';

function Harness({ initial }: { initial: string | null }) {
  const [value, setValue] = useState(initial);
  return <TimePicker id="t" value={value} onChange={setValue} onClear={() => setValue(null)} />;
}

describe('TimePicker', () => {
  it('builds a time from an hour and a minute, then closes', () => {
    render(<Harness initial={null} />);
    fireEvent.click(screen.getByRole('button', { name: /no time/i }));
    const panel = screen.getByRole('dialog', { name: 'Choose a time' });
    fireEvent.click(within(within(panel).getByRole('group', { name: 'Hour' })).getByRole('button', { name: '18' }));
    fireEvent.click(within(within(panel).getByRole('group', { name: 'Minute' })).getByRole('button', { name: '45' }));
    expect(screen.getByRole('button', { name: /18:45/ })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('clears an optional time', () => {
    render(<Harness initial="07:30" />);
    fireEvent.click(screen.getByRole('button', { name: /07:30/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear time' }));
    expect(screen.getByRole('button', { name: /no time/i })).toBeInTheDocument();
  });

  it('keeps an in-between minute selectable', () => {
    expect(minuteOptions('30')).toHaveLength(12);
    expect(minuteOptions('32')).toEqual(['00', '05', '10', '15', '20', '25', '30', '32', '35', '40', '45', '50', '55']);
  });
});
