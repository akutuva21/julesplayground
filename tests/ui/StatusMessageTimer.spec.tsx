// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { StatusMessage } from '../../components/ui/StatusMessage';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('keeps the original deadline across parent renders and calls the latest close handler', () => {
  vi.useFakeTimers();
  const status = { type: 'success' as const, message: 'Simulation completed' };
  const first = vi.fn();
  const latest = vi.fn();
  const { rerender } = render(<StatusMessage status={status} onClose={first} />);
  act(() => vi.advanceTimersByTime(4000));
  rerender(<StatusMessage status={status} onClose={latest} />);
  act(() => vi.advanceTimersByTime(1000));
  expect(latest).toHaveBeenCalledTimes(1);
  expect(first).not.toHaveBeenCalled();
});

it('gives a replacement notice its own five seconds', () => {
  vi.useFakeTimers();
  const close = vi.fn();
  const { rerender } = render(<StatusMessage status={{ type: 'success', message: 'Parsed' }} onClose={close} />);
  act(() => vi.advanceTimersByTime(4000));
  rerender(<StatusMessage status={{ type: 'success', message: 'Ran' }} onClose={close} />);
  act(() => vi.advanceTimersByTime(4999));
  expect(close).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(close).toHaveBeenCalledTimes(1);
});
