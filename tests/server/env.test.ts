import { describe, it, expect } from 'vitest';
import { secureCookieFromEnv } from '../../src/server/env';

describe('secureCookieFromEnv', () => {
  it('is on in production by default', () => {
    expect(secureCookieFromEnv({ NODE_ENV: 'production' })).toBe(true);
  });
  it('is off outside production', () => {
    expect(secureCookieFromEnv({})).toBe(false);
  });
  it('COOKIE_SECURE=false turns it off for plain-http LAN hosts like a Raspberry Pi', () => {
    expect(secureCookieFromEnv({ NODE_ENV: 'production', COOKIE_SECURE: 'false' })).toBe(false);
    expect(secureCookieFromEnv({ NODE_ENV: 'production', COOKIE_SECURE: '0' })).toBe(false);
  });
  it('COOKIE_SECURE=true forces it on', () => {
    expect(secureCookieFromEnv({ COOKIE_SECURE: 'true' })).toBe(true);
  });
});
