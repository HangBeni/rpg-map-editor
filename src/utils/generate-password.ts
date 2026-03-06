export const generatePassword = async (length = 10): Promise<string> => {
  const characters =
    '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz~!@-#$';
  const randomValues = crypto.getRandomValues(new Uint32Array(length));
  const password = Array.from(randomValues)
    .map((x) => characters[x % characters.length])
    .join('');
  await navigator.clipboard.writeText(password);
  return password;
};
