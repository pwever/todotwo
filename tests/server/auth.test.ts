import { it, expect } from 'vitest';
import { makeToken, verifyToken, createLimiter, limiterKey } from '../../src/server/auth';

it('changing the passcode invalidates existing sessions', () => {
  const t = makeToken('secret', 'old-passcode');
  expect(verifyToken('secret', 'old-passcode', t)).toBe(true);
  expect(verifyToken('secret', 'new-passcode', t)).toBe(false);
});

it('IPv6 addresses are limited per /64', () => {
  expect(limiterKey('2001:db8:1:2:aaaa::1')).toBe(limiterKey('2001:db8:1:2:bbbb::9'));
  expect(limiterKey('2001:db8:1:3::1')).not.toBe(limiterKey('2001:db8:1:2::1'));
  expect(limiterKey('9.9.9.9')).toBe('9.9.9.9');
});

it('a global cap stops attacks spread over many addresses', () => {
  const l = createLimiter();
  for (let i = 0; i < 50; i++) l.fail(`10.0.0.${i}`);
  expect(l.blocked('10.0.1.1')).toBe(true);
});

it('old entries are pruned', () => {
  const l = createLimiter();
  l.fail('1.1.1.1', 0);
  expect(l.blocked('1.1.1.1', 16 * 60 * 1000)).toBe(false);
  expect(l.size()).toBe(0);
});
