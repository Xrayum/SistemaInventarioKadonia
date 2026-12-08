const isLocalHost = ["localhost", "127.0.0.1", "::1"].includes(
  window.location.hostname
);

window.KADONIA_CONFIG = Object.freeze({
  apiBaseUrl: isLocalHost
    ? `${window.location.protocol}//${window.location.hostname}:3000/api`
    : `${window.location.origin}/api`
});
