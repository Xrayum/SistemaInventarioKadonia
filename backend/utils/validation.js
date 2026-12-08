const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(value) {
  if (typeof value !== "string") return false;
  const email = value.trim();
  return email.length > 0 && email.length <= 150 && EMAIL_PATTERN.test(email);
}

module.exports = { isValidEmail };
