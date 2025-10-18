const selfsigned = require('selfsigned');
const fs = require('fs');

// Generate self-signed certificate
console.log('Generating self-signed SSL certificate...');

const attrs = [
  { name: 'commonName', value: 'localhost' },
  { name: 'countryName', value: 'ZA' },
  { name: 'stateOrProvinceName', value: 'Gauteng' },
  { name: 'localityName', value: 'Johannesburg' },
  { name: 'organizationName', value: 'Local Development' }
];

const pems = selfsigned.generate(attrs, {
  algorithm: 'sha256',
  days: 365,
  keySize: 2048
});

// Write certificate and key to files
fs.writeFileSync('cert.pem', pems.cert);
fs.writeFileSync('key.pem', pems.private);

console.log('Certificate generated successfully!');
console.log('Files created: cert.pem, key.pem');
console.log('Certificate is valid for localhost and will expire in 365 days.');
