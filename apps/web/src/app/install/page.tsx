import { headers } from 'next/headers';
import { networkInterfaces } from 'node:os';
import { PhoneInstall } from './phone-install';

export const metadata = { title: 'Install CreaNova Hub' };

export default async function InstallPage() {
  const host = (await headers()).get('host') ?? '';
  let lanAddress: string | undefined;
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)) {
    const interfaces = networkInterfaces();
    // Prefer Wi-Fi/Ethernet over VPN and container adapters during local development.
    const preferred = ['en0', 'wlan0', 'eth0', ...Object.keys(interfaces)];
    lanAddress = preferred.flatMap(name => interfaces[name] ?? []).find(nic =>
      !nic.internal && nic.family === 'IPv4' && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(nic.address)
    )?.address;
  }
  return <PhoneInstall lanAddress={lanAddress} />;
}
