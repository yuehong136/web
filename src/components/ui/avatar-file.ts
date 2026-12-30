export const MAX_AVATAR_BYTES = 4 * 1024 * 1024

// Reset before validation or asynchronous reads so the same file can be picked again.
export function takeAvatarFile(input: HTMLInputElement) {
  const file = input.files?.[0]
  input.value = ''
  return file
}
