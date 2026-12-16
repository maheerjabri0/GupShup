/**
 * Custom LIFO Stack implemented with a Singly Linked List (top pointer).
 *
 * Used in AlgoChat for tracking recent navigation history, undoing supported
 * UI actions (such as cleared reply/draft or view transitions), and iterative
 * DFS traversal inside UserGraph.
 *
 * Time Complexity:
 *  - push(value): O(1)
 *  - pop():       O(1)
 *  - peek():      O(1)
 *  - isEmpty():   O(1)
 *
 * Space Complexity: O(n), where n = number of stacked items.
 */

interface StackNode<T> {
  value: T;
  next: StackNode<T> | null;
}

export class Stack<T> {
  private top: StackNode<T> | null = null;
  private count = 0;

  /** Pushes a new element onto the top of the stack. O(1). */
  public push(value: T): void {
    this.top = { value, next: this.top };
    this.count += 1;
  }

  /** Pops and returns the top element, or `undefined` if empty. O(1). */
  public pop(): T | undefined {
    if (this.top === null) {
      return undefined;
    }
    const removed = this.top.value;
    this.top = this.top.next;
    this.count -= 1;
    return removed;
  }

  /** Returns the top element without removing it. O(1). */
  public peek(): T | undefined {
    return this.top?.value;
  }

  /** Returns true when the stack is empty. O(1). */
  public isEmpty(): boolean {
    return this.count === 0;
  }

  public get size(): number {
    return this.count;
  }

  public clear(): void {
    this.top = null;
    this.count = 0;
  }

  /** Returns an array ordered from top (index 0) down to bottom. */
  public toArray(): T[] {
    const items: T[] = [];
    let current = this.top;
    while (current !== null) {
      items.push(current.value);
      current = current.next;
    }
    return items;
  }
}
