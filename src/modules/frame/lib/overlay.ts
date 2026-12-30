const closeStack: Array<() => void> = [];

/** Register a dismissible overlay so Android back closes UI before navigating. */
export function registerOverlayClose(close: () => void) {
  closeStack.push(close);
  return () => {
    const index = closeStack.lastIndexOf(close);
    if (index >= 0) closeStack.splice(index, 1);
  };
}

export function closeTopOverlay(): boolean {
  const close = closeStack.at(-1);
  if (!close) return false;
  close();
  return true;
}
