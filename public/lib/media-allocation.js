// Publishers gather ICE before allocating their short-lived SFU session.
export function mediaAllocation(pc, { initialId = '', allocate, onAllocated, onClosed }) {
  let id = initialId;
  let pending;
  let disposed = false;
  return {
    peerConnection: pc,
    get sessionId() { return id; },
    async ensureSession() {
      if (disposed || pc.connectionState === 'closed') throw new Error('Media session is closed');
      if (id) return id;
      pending ||= Promise.resolve().then(allocate).then((created) => {
        if (!created || typeof created !== 'string') throw new Error('Media service returned no session ID');
        if (disposed || pc.connectionState === 'closed') {
          onClosed?.(created);
          throw new Error('Media session closed during allocation');
        }
        id = created;
        onAllocated?.(id, pc);
        return id;
      });
      return pending;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (id) onClosed?.(id);
    },
  };
}
