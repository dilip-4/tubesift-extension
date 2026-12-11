// Public key used ONLY for e2e builds (TUBESIFT_E2E=1) so the unpacked extension has a stable ID.
// A manifest public key is not a secret; no private key exists or is needed for unpacked loading.
// Production builds never include it (asserted by scripts/verify-manifest.mjs).
export const E2E_MANIFEST_KEY =
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAs0pz9PTG/luI5tczf/L+iPPdXINTvarJWrDwcAm396XReFcYv/mbsJtXX0kVnUlGXqGGKxE0S0UnqgAy/wJ/jDLZY/08q8ky19UxTGGDwd6bFXP8IWfXgU1svqAEvpBjh8VwgXerF4JwR+cPq6umgtytKdc4qisnfeYp8tN/gO3D/Fso0MDemddgTY3krtrJ/S9gEBxLYbmTe4AioDseVwLabb+3tCxeDJb753WrwhH14YWqBPdDxmZyri1YzB5xV3I4QlsvXz93iKBByReEd9mS2n8N6Sq0Dth/OaquyxBOBKbTKqrXEigry7ZbZuxpUBQ5msOEFj/s/eC5U01clQIDAQAB';
export const E2E_EXTENSION_ID = 'iaoilgafnhgbagjgohoeknhpcimebbki';
