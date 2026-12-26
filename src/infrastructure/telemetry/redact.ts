/** Removes what must not leave the server: query strings (sign-in codes travel in them) and phone numbers. */
export const redact = (text: string) =>
  text
    .replace(/(https?:\/\/[^\s?"']+|\/[\w./-]+)\?[^\s"']*/g, "$1")
    .replace(/(?<!\w)(\+?91)?[6-9]\d{9}(?!\w)/g, "[number]");
