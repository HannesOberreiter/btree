import net from 'node:net';

// Fixed-destination TCP forwarder for the disposable lab. The API remains on
// localhost; only the explicitly selected numeric IPv4 address is published.
const host = process.env.LAB_HOST;
const port = Number(process.env.LAB_API_PORT);

if (!host || !net.isIPv4(host)) {
  throw new Error('LAB_HOST must be one specific numeric IPv4 address');
}
const firstOctet = Number(host.split('.')[0]);
if (firstOctet === 0 || firstOctet === 127 || firstOctet >= 224) {
  throw new Error('LAB_HOST must be a non-loopback unicast IPv4 address');
}
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('LAB_API_PORT must be an integer between 1 and 65535');
}

const server = net.createServer((client) => {
  const upstream = net.connect({ host: 'localhost', port });
  client.on('error', () => upstream.destroy());
  upstream.on('error', () => client.destroy());
  client.on('close', () => upstream.destroy());
  // Flush buffered response bytes instead of discarding them on close.
  upstream.on('close', () => client.end());
  client.pipe(upstream);
  upstream.pipe(client);
});

server.on('error', (error) => {
  console.error(error);
  process.exitCode = 1;
});

server.listen(port, host, () => {
  console.log('Lab TCP proxy listening on ' + host + ':' + port + ' -> localhost:' + port);
});
