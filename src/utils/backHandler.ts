const sheetCloseStack: Array<() => void> = [];

export function registerSheetClose(closeFn: () => void): () => void {
  sheetCloseStack.push(closeFn);
  return () => {
    const idx = sheetCloseStack.lastIndexOf(closeFn);
    if (idx >= 0) sheetCloseStack.splice(idx, 1);
  };
}

export function closeTopSheet(): boolean {
  const top = sheetCloseStack[sheetCloseStack.length - 1];
  if (!top) return false;
  top();
  return true;
}
