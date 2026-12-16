/**
 * Custom Hash Map implementation using Separate Chaining for collision resolution.
 *
 * Used in AlgoChat for fast O(1) average-case in-memory user lookups by
 * username or user UUID once profiles are loaded from PostgreSQL.
 *
 * Time Complexity:
 *  - Insert (set):    O(1) average | O(n) worst case (all keys collide into one bucket)
 *  - Search (get):    O(1) average | O(n) worst case
 *  - Delete (delete): O(1) average | O(n) worst case
 *  - Exists (has):    O(1) average | O(n) worst case
 *
 * Space Complexity: O(n + m), where n = number of entries and m = bucket capacity.
 */

export interface HashNode<V> {
  key: string;
  value: V;
  next: HashNode<V> | null;
}

export interface HashCharStep {
  char: string;
  charCode: number;
  prevHash: number;
  formula: string;
  nextHash: number;
}

export interface HashComputation {
  key: string;
  prime: number;
  capacity: number;
  steps: HashCharStep[];
  bucketIndex: number;
}

export type HashTraceAction =
  | 'hash'
  | 'bucket'
  | 'probe'
  | 'collision'
  | 'insert'
  | 'update'
  | 'found'
  | 'miss'
  | 'delete';

export interface HashTraceStep {
  action: HashTraceAction;
  bucketIndex: number;
  chainIndex?: number;
  key: string;
  message: string;
  hashComputation?: HashComputation;
}

export interface HashBucketEntry<V> {
  key: string;
  value: V;
  chainIndex: number;
}

export interface HashMapStats {
  size: number;
  capacity: number;
  loadFactor: number;
  usedBuckets: number;
  collisions: number;
  longestChain: number;
}

const HASH_PRIME = 31;

export class HashMap<V> {
  private buckets: Array<HashNode<V> | null>;
  private count = 0;
  private capacity: number;
  private readonly autoResize: boolean;
  private readonly maxLoadFactor = 0.75;

  constructor(initialCapacity = 16, autoResize = true) {
    this.capacity = Math.max(4, initialCapacity);
    this.autoResize = autoResize;
    this.buckets = new Array<HashNode<V> | null>(this.capacity).fill(null);
  }

  /**
   * Polynomial rolling hash function:
   *   h(i) = (h(i-1) * 31 + charCode(key[i])) mod capacity
   *
   * Returns a detailed per-character trace so the visualizer can display the
   * exact hashing math alongside the resulting bucket index.
   */
  public computeHash(key: string): HashComputation {
    let hash = 0;
    const steps: HashCharStep[] = [];

    for (let i = 0; i < key.length; i += 1) {
      const char = key[i];
      const charCode = key.charCodeAt(i);
      const prevHash = hash;
      hash = (hash * HASH_PRIME + charCode) % this.capacity;
      steps.push({
        char,
        charCode,
        prevHash,
        formula: `(${prevHash} × ${HASH_PRIME} + ${charCode}) mod ${this.capacity}`,
        nextHash: hash,
      });
    }

    return {
      key,
      prime: HASH_PRIME,
      capacity: this.capacity,
      steps,
      bucketIndex: hash,
    };
  }

  private hash(key: string): number {
    let hash = 0;
    for (let i = 0; i < key.length; i += 1) {
      hash = (hash * HASH_PRIME + key.charCodeAt(i)) % this.capacity;
    }
    return hash;
  }

  /** Inserts or updates a key-value pair. Average O(1). */
  public set(key: string, value: V): void {
    const index = this.hash(key);
    let current = this.buckets[index];

    while (current !== null) {
      if (current.key === key) {
        current.value = value;
        return;
      }
      current = current.next;
    }

    // Prepend new node to the head of the bucket's linked list (O(1)).
    this.buckets[index] = {
      key,
      value,
      next: this.buckets[index],
    };
    this.count += 1;

    if (this.autoResize && this.count / this.capacity > this.maxLoadFactor) {
      this.resize(this.capacity * 2);
    }
  }

  /** Retrieves the value associated with `key`, or `undefined` if absent. Average O(1). */
  public get(key: string): V | undefined {
    const index = this.hash(key);
    let current = this.buckets[index];

    while (current !== null) {
      if (current.key === key) {
        return current.value;
      }
      current = current.next;
    }
    return undefined;
  }

  /** Checks whether `key` exists in the map. Average O(1). */
  public has(key: string): boolean {
    return this.get(key) !== undefined;
  }

  /** Removes `key` from its bucket's linked list. Returns true if removed. Average O(1). */
  public delete(key: string): boolean {
    const index = this.hash(key);
    let current = this.buckets[index];
    let previous: HashNode<V> | null = null;

    while (current !== null) {
      if (current.key === key) {
        if (previous === null) {
          this.buckets[index] = current.next;
        } else {
          previous.next = current.next;
        }
        this.count -= 1;
        return true;
      }
      previous = current;
      current = current.next;
    }
    return false;
  }

  /** Traced insert used by the DSA Lab Hash Map visualizer. */
  public setWithTrace(key: string, value: V): HashTraceStep[] {
    const trace: HashTraceStep[] = [];
    const computation = this.computeHash(key);
    const index = computation.bucketIndex;

    trace.push({
      action: 'hash',
      bucketIndex: index,
      key,
      hashComputation: computation,
      message: `Computed hash("${key}") = ${index} using polynomial rolling hash (mod ${this.capacity}).`,
    });

    const head = this.buckets[index];
    if (head === null) {
      this.buckets[index] = { key, value, next: null };
      this.count += 1;
      trace.push({
        action: 'insert',
        bucketIndex: index,
        chainIndex: 0,
        key,
        message: `Bucket ${index} is empty. Stored "${key}" directly at head (O(1)).`,
      });
      return trace;
    }

    trace.push({
      action: 'bucket',
      bucketIndex: index,
      key,
      message: `Bucket ${index} is already occupied. Traversing its linked-list chain.`,
    });

    let current: HashNode<V> | null = head;
    let chainIndex = 0;
    while (current !== null) {
      trace.push({
        action: 'probe',
        bucketIndex: index,
        chainIndex,
        key,
        message: `Comparing "${key}" with chain node "${current.key}" at bucket ${index}[${chainIndex}].`,
      });
      if (current.key === key) {
        current.value = value;
        trace.push({
          action: 'update',
          bucketIndex: index,
          chainIndex,
          key,
          message: `Key "${key}" already exists. Updated its stored value in place.`,
        });
        return trace;
      }
      if (current.next === null) break;
      current = current.next;
      chainIndex += 1;
    }

    // Append at tail during traced inserts so the chain order stays intuitive visually.
    if (current !== null) {
      current.next = { key, value, next: null };
    }
    this.count += 1;

    trace.push({
      action: 'collision',
      bucketIndex: index,
      chainIndex: chainIndex + 1,
      key,
      message: `Hash collision at bucket ${index}. Appended "${key}" via separate chaining (position ${chainIndex + 1}).`,
    });

    if (this.autoResize && this.count / this.capacity > this.maxLoadFactor) {
      this.resize(this.capacity * 2);
    }

    return trace;
  }

  /** Traced lookup returning both the resolved value and every probe step. */
  public getWithTrace(key: string): { value: V | undefined; steps: HashTraceStep[] } {
    const steps: HashTraceStep[] = [];
    const computation = this.computeHash(key);
    const index = computation.bucketIndex;

    steps.push({
      action: 'hash',
      bucketIndex: index,
      key,
      hashComputation: computation,
      message: `Hashed "${key}" to bucket index ${index}. Jumping directly in O(1).`,
    });

    let current = this.buckets[index];
    let chainIndex = 0;

    if (current === null) {
      steps.push({
        action: 'miss',
        bucketIndex: index,
        key,
        message: `Bucket ${index} is empty. Key "${key}" is not in the Hash Map.`,
      });
      return { value: undefined, steps };
    }

    while (current !== null) {
      steps.push({
        action: 'probe',
        bucketIndex: index,
        chainIndex,
        key,
        message: `Checking node "${current.key}" at bucket ${index}[${chainIndex}].`,
      });
      if (current.key === key) {
        steps.push({
          action: 'found',
          bucketIndex: index,
          chainIndex,
          key,
          message: `Match found for "${key}" after ${chainIndex + 1} comparison${chainIndex === 0 ? '' : 's'}.`,
        });
        return { value: current.value, steps };
      }
      current = current.next;
      chainIndex += 1;
    }

    steps.push({
      action: 'miss',
      bucketIndex: index,
      key,
      message: `Reached end of bucket ${index} chain. Key "${key}" was not found.`,
    });
    return { value: undefined, steps };
  }

  /** Traced deletion showing how a linked-list node is unlinked from its bucket. */
  public deleteWithTrace(key: string): { deleted: boolean; steps: HashTraceStep[] } {
    const steps: HashTraceStep[] = [];
    const computation = this.computeHash(key);
    const index = computation.bucketIndex;

    steps.push({
      action: 'hash',
      bucketIndex: index,
      key,
      hashComputation: computation,
      message: `Hashed "${key}" to bucket ${index}.`,
    });

    let current = this.buckets[index];
    let previous: HashNode<V> | null = null;
    let chainIndex = 0;

    while (current !== null) {
      steps.push({
        action: 'probe',
        bucketIndex: index,
        chainIndex,
        key,
        message: `Inspecting bucket ${index}[${chainIndex}] ("${current.key}").`,
      });
      if (current.key === key) {
        if (previous === null) {
          this.buckets[index] = current.next;
        } else {
          previous.next = current.next;
        }
        this.count -= 1;
        steps.push({
          action: 'delete',
          bucketIndex: index,
          chainIndex,
          key,
          message: `Unlinked "${key}" from bucket ${index} and reconnected remaining chain pointers.`,
        });
        return { deleted: true, steps };
      }
      previous = current;
      current = current.next;
      chainIndex += 1;
    }

    steps.push({
      action: 'miss',
      bucketIndex: index,
      key,
      message: `Key "${key}" does not exist in bucket ${index}. Nothing deleted.`,
    });
    return { deleted: false, steps };
  }

  /** Doubles bucket array capacity and rehashes all entries when load factor grows. */
  private resize(newCapacity: number): void {
    const oldBuckets = this.buckets;
    this.capacity = newCapacity;
    this.buckets = new Array<HashNode<V> | null>(newCapacity).fill(null);
    this.count = 0;

    for (const head of oldBuckets) {
      let current = head;
      while (current !== null) {
        this.set(current.key, current.value);
        current = current.next;
      }
    }
  }

  public clear(): void {
    this.buckets = new Array<HashNode<V> | null>(this.capacity).fill(null);
    this.count = 0;
  }

  public get size(): number {
    return this.count;
  }

  public getBuckets(): Array<Array<HashBucketEntry<V>>> {
    return this.buckets.map((head) => {
      const chain: Array<HashBucketEntry<V>> = [];
      let current = head;
      let chainIndex = 0;
      while (current !== null) {
        chain.push({ key: current.key, value: current.value, chainIndex });
        current = current.next;
        chainIndex += 1;
      }
      return chain;
    });
  }

  public entries(): Array<[string, V]> {
    const result: Array<[string, V]> = [];
    for (const head of this.buckets) {
      let current = head;
      while (current !== null) {
        result.push([current.key, current.value]);
        current = current.next;
      }
    }
    return result;
  }

  public getStats(): HashMapStats {
    let usedBuckets = 0;
    let collisions = 0;
    let longestChain = 0;

    for (const head of this.buckets) {
      if (head !== null) {
        usedBuckets += 1;
        let len = 0;
        let current: HashNode<V> | null = head;
        while (current !== null) {
          len += 1;
          current = current.next;
        }
        if (len > 1) collisions += len - 1;
        if (len > longestChain) longestChain = len;
      }
    }

    return {
      size: this.count,
      capacity: this.capacity,
      loadFactor: Number((this.count / this.capacity).toFixed(2)),
      usedBuckets,
      collisions,
      longestChain,
    };
  }
}
