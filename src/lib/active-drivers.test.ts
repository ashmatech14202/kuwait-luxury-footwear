import { describe, expect, it } from 'vitest';
import { findActiveDriver } from './active-drivers';

describe('Active drivers on admin orders', () => {
  const active = { email: 'current@example.com', name: 'Current driver' };
  it('hides a deleted driver even when an old order still contains their email', () => {
    expect(findActiveDriver([active], 'deleted@example.com')).toBeUndefined();
  });
  it('keeps a current driver visible regardless of email capitalization', () => {
    expect(findActiveDriver([active], 'CURRENT@example.com')).toEqual(active);
  });
  it('hides the profile once the driver is removed from the refreshed list', () => {
    expect(findActiveDriver([active], active.email)).toEqual(active);
    expect(findActiveDriver([], active.email)).toBeUndefined();
  });
});