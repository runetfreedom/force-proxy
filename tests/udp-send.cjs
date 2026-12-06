const assert = require('node:assert/strict');
const net = require('node:net');
const dgram = require('node:dgram');
const path = require('node:path');
const { spawn } = require('node:child_process');

const dll = process.argv[2];
if (!dll) {
  console.error('Usage: node tests/udp-send.cjs <force-proxy.dll> [expected-byte-count=32]');
  process.exit(1);
}
const expectedBytes = Number(process.argv[3] || 32);
const timeout = setTimeout(() => {
  console.error('UDP regression test timed out');
  process.exit(1);
}, 15000);

async function main() {
  const udp = dgram.createSocket('udp4');
  const packets = [];
  udp.on('message', packet => packets.push(packet));
  await new Promise(resolve => udp.bind(0, '127.0.0.1', resolve));

  const socks = net.createServer(socket => {
    let state = 0;
    let buffer = Buffer.alloc(0);
    socket.on('data', data => {
      buffer = Buffer.concat([buffer, data]);
      if (state === 0 && buffer.length >= 2 && buffer.length >= 2 + buffer[1]) {
        buffer = buffer.subarray(2 + buffer[1]);
        socket.write(Buffer.from([5, 0]));
        state = 1;
      }
      if (state === 1 && buffer.length >= 10) {
        assert.equal(buffer[1], 3, 'Expected UDP ASSOCIATE');
        const reply = Buffer.from([5, 0, 0, 1, 127, 0, 0, 1, 0, 0]);
        reply.writeUInt16BE(udp.address().port, 8);
        socket.write(reply);
        state = 2;
      }
    });
  });
  await new Promise(resolve => socks.listen(0, '127.0.0.1', resolve));

  const result = await new Promise((resolve, reject) => {
    const child = spawn(process.env.PSH_EXE || 'powershell.exe', [
      '-NoProfile', '-File', path.join(__dirname, 'udp-send-client.ps1'),
      '-Dll', path.resolve(dll), '-Port', String(socks.address().port),
    ], { windowsHide: true });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', data => { stdout += data; });
    child.stderr.on('data', data => { stderr += data; });
    child.on('error', reject);
    child.on('close', code => {
      try {
        if (code !== 0) throw new Error(stderr || `Client exited with ${code}`);
        resolve(JSON.parse(stdout));
      } catch (error) {
        reject(error);
      }
    });
  });

  for (let i = 0; i < 50 && packets.length < 2; i++) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.equal(packets.length, 2);
  const payload = Buffer.from(Array.from({ length: 32 }, (_, i) => i + 1));
  for (const packet of packets) {
    assert.equal(packet.length, 42);
    assert.equal(packet.subarray(0, 10).toString('hex'), '00000001c00002011234');
    assert.deepEqual(packet.subarray(10), payload);
  }
  assert.equal(result.sendto, expectedBytes, 'sendto payload byte count');
  assert.equal(result.WSASendToStatus, 0);
  assert.equal(result.WSASendToBytes, expectedBytes, 'WSASendTo payload byte count');
  console.log(JSON.stringify({ ...result, wireBytes: 42, packetPayloadVerified: true }, null, 2));
  socks.close();
  udp.close();
  clearTimeout(timeout);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
