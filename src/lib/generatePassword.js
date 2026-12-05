const UPPERCASE = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWERCASE = "abcdefghijkmnopqrstuvwxyz";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%^&*()-_=+[]{}?";
const CHARACTERS = UPPERCASE + LOWERCASE + DIGITS + SYMBOLS;

function randomIndex(max) {
  const limit = Math.floor(256 / max) * max;
  const values = new Uint8Array(1);
  do {
    globalThis.crypto.getRandomValues(values);
  } while (values[0] >= limit);
  return values[0] % max;
}

function generatePassword(length = 12) {
  if (!Number.isInteger(length) || length < 4) {
    throw new RangeError("Password length must be an integer of at least 4.");
  }

  const password = [
    UPPERCASE[randomIndex(UPPERCASE.length)],
    LOWERCASE[randomIndex(LOWERCASE.length)],
    DIGITS[randomIndex(DIGITS.length)],
    SYMBOLS[randomIndex(SYMBOLS.length)],
  ];

  while (password.length < length) {
    password.push(CHARACTERS[randomIndex(CHARACTERS.length)]);
  }

  for (let index = password.length - 1; index > 0; index -= 1) {
    const swapIndex = randomIndex(index + 1);
    [password[index], password[swapIndex]] = [password[swapIndex], password[index]];
  }

  return password.join("");
}

export { generatePassword };
