import { describe, expect, it } from 'vitest';
import { redactLogLine, redactText, redactValue } from './redact';

describe('redaction for public reports', () => {
  it('drops secret keys at any depth and masks LAN addresses', () => {
    expect(
      redactValue({
        req: {
          headers: { authorization: 'Bearer abc', host: '192.168.1.20:4380' },
          remoteAddress: '192.168.1.31',
        },
        token: 'secret',
        list: [{ password: 'x', ok: 1 }],
      }),
    ).toEqual({
      req: { headers: { host: 'x.x.x.x:4380' }, remoteAddress: 'lan' },
      list: [{ ok: 1 }],
    });
  });

  it('keeps version numbers that look like addresses (found in issue #79)', () => {
    expect(redactText('Chrome/142.0.0.0 Edg/142.0.3595.80')).toBe(
      'Chrome/142.0.0.0 Edg/142.0.3595.80',
    );
    expect(redactText('172.20.1.4 and 172.32.1.4, 169.254.1.1')).toBe(
      'x.x.x.x and 172.32.1.4, x.x.x.x',
    );
  });

  it('keeps this PC recognisable', () => {
    expect(redactValue({ remoteAddress: '::ffff:127.0.0.1' })).toEqual({
      remoteAddress: 'this-pc',
    });
    expect(redactText('http://127.0.0.1:4380')).toBe('http://127.0.0.1:4380');
  });

  it('masks secret query values', () => {
    expect(redactText('/api/v1/x?username=jdoe&page=2&token=abc')).toBe(
      '/api/v1/x?username=[redacted]&page=2&token=[redacted]',
    );
  });

  it('redacts pino JSON lines and plain text lines', () => {
    expect(redactLogLine('{"level":30,"req":{"remoteAddress":"10.0.0.5"}}')).toBe(
      '{"level":30,"req":{"remoteAddress":"lan"}}',
    );
    expect(redactLogLine('listening on 10.0.0.5')).toBe('listening on x.x.x.x');
  });
});
