/** What to say when the camera does not start. Browsers only say "Permission denied". */
export function cameraProblem(error: unknown, otherWay: string): string {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError') {
    return `Your browser is not letting this site use the camera. Allow it in the browser's settings, or ${otherWay}.`;
  }
  if (name === 'NotReadableError') {
    return `Another app is using the camera. Close that app and try again, or ${otherWay}.`;
  }
  return `The camera can't be used in this browser. Instead, ${otherWay}.`;
}
