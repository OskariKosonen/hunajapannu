const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createMask } = require('../lib/address-mask');

// A documentation address (RFC 5737), like every address in these tests.
const mask = createMask(['203.0.113.77']);

describe('createMask', () => {
  test('the spelling found in captured commands', () => {
    assert.equal(
      mask('echo "===TOKEN_INI:VULN_PROOF_1775216954_203_0_113_77==="'),
      'echo "===TOKEN_INI:VULN_PROOF_1775216954_x_x_x_x==="'
    );
  });

  for (const [name, text, expected] of [
    ['dots', 'ping 203.0.113.77;', 'ping x.x.x.x;'],
    ['dashes', 'host-203-0-113-77.example.net', 'host-x-x-x-x.example.net'],
    ['defanged', '203[.]0[.]113[.]77', 'x[.]x[.]x[.]x'],
    ['one defanged dot', '203.0.113[.]77', 'x.x.x[.]x'],
    ['percent-encoded', 'u=203%2E0%2e113%2E77', 'u=x%2Ex%2ex%2Ex'],
    ['reversed, as in DNS', '77.113.0.203.in-addr.arpa', 'x.x.x.x.in-addr.arpa'],
    ['hexadecimal', '0xcb00714d', '0xcb00714d'.replace('cb00714d', 'x')],
    ['with digits added, as a password', '203.0.113.771234', 'x.x.x.x1234'],
    ['its first three numbers', 'root203.0.113', 'rootx.x.x'],
    ['zero-padded', '203.000.113.077', 'x.x.x.x'],
    ['doubled separators', '203..0..113..77', 'x..x..x..x'],
    ['one number, in a URL', 'http://3405803853/a', 'http://x/a'],
    ['a provider line name', 'dsl-cb0071-77.example.net', 'dsl-x-x.example.net'],
  ]) {
    test(name, () => assert.equal(mask(text), expected));
  }

  test('other addresses stay', () => {
    // 203.0.11 is the start of the next one, and not a network of its own.
    const near = createMask(['203.0.11.77']);
    for (const other of ['203.0.113.5', '203.0.11.5', '203_0_113_5']) assert.equal(near(other), other);
    for (const other of ['203.0.113.78', '203.0.113.7', '203.0.114.77', '203.0.113.200']) {
      assert.equal(mask(other), other);
    }
  });

  test('the numbers bots add do not hide a short last octet', () => {
    const short = createMask(['26.0.113.7']);
    assert.equal(short('26.0.113.71234'), 'x.x.x.x1234');
    assert.equal(short('9926.0.113.7'), '99x.x.x.x');
    assert.equal(short('126.0.113.7 26.0.113.71 26.0.113.712'), '126.0.113.7 26.0.113.71 26.0.113.712');
  });

  test('a hash that contains the hexadecimal form stays', () => {
    const sha = `aa${'cb00714d'}${'0'.repeat(54)}`;
    assert.equal(mask(sha), sha);
  });

  test('finished JSON is still JSON', () => {
    const body = JSON.stringify({
      figures: [203, 0, 113, 77],
      strings: ['203', '0', '113', '77'],
      command: 'curl http://203.0.113.77/"a"\\.sh',
      total: 203,
    });
    assert.deepEqual(JSON.parse(mask(body)), {
      figures: [203, 0, 113, 77],
      strings: ['203', '0', '113', '77'],
      command: 'curl http://x.x.x.x/"a"\\.sh',
      total: 203,
    });
  });

  test('an address right behind a control character', () => {
    assert.equal(mask(JSON.stringify('\u0001203.0.113.77')), '"\\u0001x.x.x.x"');
  });

  test('figures and times that happen to read like an address stay', () => {
    // 84.1.2.3 is 54010203 in hexadecimal, and 12.13.50.123 is a time of day.
    const body = '{"total":54010203,"n":3405803853,"at":"2026-12-24T12:13:50.123Z"}';
    assert.equal(createMask(['84.1.2.3', '12.13.50.123', '203.0.113.77'])(body), body);
    assert.equal(createMask(['84.1.2.3'])('0x54010203'), '0xx');
  });

  test('several addresses, IPv6 among them', () => {
    const both = createMask(['203.0.113.77', '198.51.100.9', '2001:db8::1']);
    assert.equal(both('203.0.113.77 198_51_100_9 [2001:DB8::1] 2001:db8::12'), 'x.x.x.x x_x_x_x [x:x::x] 2001:db8::12');
  });

  test('with nothing to mask, nothing changes', () => {
    assert.equal(createMask([])('203.0.113.77'), '203.0.113.77');
  });
});
