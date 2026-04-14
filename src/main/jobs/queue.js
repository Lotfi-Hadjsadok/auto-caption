class JobQueue {
  constructor(concurrency = 1) {
    this.running = 0;
    this.concurrency = concurrency;
    this.queue = [];
    this.active = new Map();
    /** @type {Map<string, () => void>} */
    this.cancellers = new Map();
  }

  registerCancel(id, cancelFn) {
    this.cancellers.set(id, cancelFn);
  }

  unregisterCancel(id) {
    this.cancellers.delete(id);
  }

  enqueue(id, fn) {
    return new Promise((resolve, reject) => {
      this.queue.push({ id, fn, resolve, reject });
      this._run();
    });
  }

  cancel(id) {
    const idx = this.queue.findIndex((item) => item.id === id);
    if (idx !== -1) {
      const [item] = this.queue.splice(idx, 1);
      item.reject(new Error("Job cancelled"));
      return;
    }
    const cancelFn = this.cancellers.get(id);
    cancelFn?.();
  }

  _run() {
    while (this.running < this.concurrency && this.queue.length) {
      const { id, fn, resolve, reject } = this.queue.shift();
      this.running++;
      this.active.set(id, true);
      fn()
        .then(resolve)
        .catch(reject)
        .finally(() => {
          this.running--;
          this.active.delete(id);
          this._run();
        });
    }
  }
}

export const renderQueue = new JobQueue(1);
export const processingQueue = new JobQueue(1);
