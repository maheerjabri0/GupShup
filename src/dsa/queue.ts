/**
 * Custom FIFO Queue implemented with a Singly Linked List (head and tail pointers).
 *
 * Avoids Array.prototype.shift() (which is O(n) due to shifting every remaining element).
 * Used in AlgoChat for FIFO outgoing/incoming message processing, notification
 * dispatching, and BFS traversal inside UserGraph.
 *
 * Time Complexity:
 *  - enqueue(value): O(1)
 *  - dequeue():      O(1)
 *  - peek():         O(1)
 *  - isEmpty():      O(1)
 *
 * Space Complexity: O(n), where n = number of queued items.
 */

interface QueueNode<T> {
  value: T;
  next: QueueNode<T> | null;
}

export class Queue<T> {
  private head: QueueNode<T> | null = null;
  private tail: QueueNode<T> | null = null;
  private count = 0;

  /** Adds an element to the back (tail) of the queue. O(1). */
  public enqueue(value: T): void {
    const newNode: QueueNode<T> = { value, next: null };

    if (this.tail === null) {
      this.head = newNode;
      this.tail = newNode;
    } else {
      this.tail.next = newNode;
      this.tail = newNode;
    }
    this.count += 1;
  }

  /** Removes and returns the element at the front (head) of the queue. O(1). */
  public dequeue(): T | undefined {
    if (this.head === null) {
      return undefined;
    }

    const removed = this.head.value;
    this.head = this.head.next;
    if (this.head === null) {
      this.tail = null;
    }
    this.count -= 1;
    return removed;
  }

  /** Returns the front element without removing it. O(1). */
  public peek(): T | undefined {
    return this.head?.value;
  }

  /** Returns the most recently enqueued element without removing it. O(1). */
  public peekRear(): T | undefined {
    return this.tail?.value;
  }

  /** Returns true when the queue holds zero elements. O(1). */
  public isEmpty(): boolean {
    return this.count === 0;
  }

  public get size(): number {
    return this.count;
  }

  public clear(): void {
    this.head = null;
    this.tail = null;
    this.count = 0;
  }

  /** Returns a shallow array snapshot from front (head) to rear (tail) for rendering. */
  public toArray(): T[] {
    const items: T[] = [];
    let current = this.head;
    while (current !== null) {
      items.push(current.value);
      current = current.next;
    }
    return items;
  }
}
